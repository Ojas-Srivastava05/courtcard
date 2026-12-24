#!/usr/bin/env bash
# High Court batch on EC2 (ap-south-1): one Auto Scaling group of small instances that parse the dataset into
# s3://courtcard-site-ACCT/hc-work/ and publish courtcard/hc-data/v1/. Each instance removes itself when no work is left.
#   AWS_PROFILE=kohra infra/hc-data/launch.sh up [SPOT] [ONDEMAND] [WORKER-ARGS]   # upload code, set worker args, start instances
#   AWS_PROFILE=kohra infra/hc-data/launch.sh down                                 # stop everything now (progress is kept)
#   AWS_PROFILE=kohra infra/hc-data/launch.sh status                               # instances, progress, rough cost so far
# Run infra/hc-data/guard.sh first (budget, roles). Quotas in ap-south-1: 8 spot + 8 on-demand vCPUs.
set -euo pipefail
cd "$(dirname "$0")/../.."
export AWS_REGION=ap-south-1
ACCT=$(aws sts get-caller-identity --query Account --output text)
B=courtcard-site-$ACCT
NAME=courtcard-hc-worker
MAX_HOURS=${MAX_HOURS:-48}
# The account is on the AWS Free plan, which launches only free-tier types: of those, the 2-vCPU "flex" ones are the
# useful workers. With 8 spot + 8 on-demand vCPUs that is 4 spot + 4 on-demand instances at most.
TYPES=${TYPES:-"c7i-flex.large m7i-flex.large"}
ARCH=${ARCH:-amd64}
TAGS="Key=project,Value=courtcard"

code() {
  COPYFILE_DISABLE=1 tar czf /tmp/hc.tgz pipeline/hc_s3.py pipeline/hc_load.py pipeline/hc_counsel.py pipeline/hc.py pipeline/hc_kinds.py pipeline/hc_names.py
  aws s3 cp --quiet /tmp/hc.tgz s3://$B/hc-work/code/hc.tgz
}

template() {
  local ami ud
  ami=$(aws ssm get-parameter --name /aws/service/canonical/ubuntu/server/24.04/stable/current/$ARCH/hvm/ebs-gp3/ami-id --query Parameter.Value --output text)
  ud=$(sed -e "s/__BUCKET__/$B/" -e "s/__MAX_HOURS__/$MAX_HOURS/" infra/hc-data/userdata.sh | base64 | tr -d '\n')
  cat > /tmp/lt.json <<EOF
{"ImageId":"$ami","IamInstanceProfile":{"Name":"$NAME"},"UserData":"$ud",
 "InstanceInitiatedShutdownBehavior":"terminate",
 "MetadataOptions":{"HttpTokens":"required","HttpEndpoint":"enabled"},
 "BlockDeviceMappings":[{"DeviceName":"/dev/sda1","Ebs":{"VolumeSize":30,"VolumeType":"gp3","DeleteOnTermination":true}}],
 "TagSpecifications":[{"ResourceType":"instance","Tags":[{"Key":"project","Value":"courtcard"},{"Key":"Name","Value":"$NAME"}]},
                      {"ResourceType":"volume","Tags":[{"Key":"project","Value":"courtcard"}]}]}
EOF
  if aws ec2 describe-launch-templates --launch-template-names $NAME >/dev/null 2>&1; then
    aws ec2 create-launch-template-version --launch-template-name $NAME --launch-template-data file:///tmp/lt.json --query LaunchTemplateVersion.VersionNumber --output text >/dev/null
    aws ec2 modify-launch-template --launch-template-name $NAME --default-version '$Latest' >/dev/null
  else
    aws ec2 create-launch-template --launch-template-name $NAME --launch-template-data file:///tmp/lt.json \
      --tag-specifications "ResourceType=launch-template,Tags=[{$TAGS}]" >/dev/null
  fi
}

group() {  # spot, on-demand
  local subnets overrides
  subnets=$(aws ec2 describe-subnets --filters Name=default-for-az,Values=true --query 'Subnets[].SubnetId' --output text | tr '\t' ',')
  overrides=$(for t in $TYPES; do printf '{"InstanceType":"%s"},' $t; done | sed 's/,$//')
  local total=$(( $1 + $2 ))
  cat > /tmp/mip.json <<EOF
{"LaunchTemplate":{"LaunchTemplateSpecification":{"LaunchTemplateName":"$NAME","Version":"\$Default"},"Overrides":[$overrides]},
 "InstancesDistribution":{"OnDemandBaseCapacity":$2,"OnDemandPercentageAboveBaseCapacity":0,"SpotAllocationStrategy":"price-capacity-optimized"}}
EOF
  if [ "$(aws autoscaling describe-auto-scaling-groups --auto-scaling-group-names $NAME --query 'length(AutoScalingGroups)' --output text)" = "0" ]; then
    aws autoscaling create-auto-scaling-group --auto-scaling-group-name $NAME --mixed-instances-policy file:///tmp/mip.json \
      --min-size 0 --max-size $total --desired-capacity $total --vpc-zone-identifier "$subnets" \
      --capacity-rebalance --tags "ResourceId=$NAME,ResourceType=auto-scaling-group,Key=project,Value=courtcard,PropagateAtLaunch=true"
  else
    aws autoscaling update-auto-scaling-group --auto-scaling-group-name $NAME --mixed-instances-policy file:///tmp/mip.json \
      --min-size 0 --max-size $total --desired-capacity $total
  fi
}

case "${1:-status}" in
  up)
    SPOT=${2:-1}; OD=${3:-0}; ARGS=${4:-}
    aws s3 rm --quiet s3://$B/hc-work/STOP || true
    code
    printf '%s' "$ARGS" | aws s3 cp --quiet - s3://$B/hc-work/config/worker-args
    template
    group "$SPOT" "$OD"
    echo "started $SPOT spot + $OD on-demand; args: '${ARGS}'" ;;
  down)
    echo stop | aws s3 cp --quiet - s3://$B/hc-work/STOP
    aws autoscaling update-auto-scaling-group --auto-scaling-group-name $NAME --min-size 0 --max-size 0 --desired-capacity 0 2>/dev/null || true
    ids=$(aws ec2 describe-instances --filters Name=tag:project,Values=courtcard Name=tag:Name,Values=$NAME Name=instance-state-name,Values=pending,running --query 'Reservations[].Instances[].InstanceId' --output text)
    [ -n "$ids" ] && aws ec2 terminate-instances --instance-ids $ids --query 'TerminatingInstances[].InstanceId' --output text
    echo down ;;
  schedule)   # weekly refresh: Sunday 22:30 IST, one spot instance parses new archives, rebuilds, uploads changes, leaves
    code
    printf '' | aws s3 cp --quiet - s3://$B/hc-work/config/worker-args
    template
    aws autoscaling describe-auto-scaling-groups --auto-scaling-group-names $NAME --query 'AutoScalingGroups[0].AutoScalingGroupName' --output text | grep -q $NAME || group 0 0
    cat > /tmp/sched-trust.json <<EOF
{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"scheduler.amazonaws.com"},"Action":"sts:AssumeRole","Condition":{"StringEquals":{"aws:SourceAccount":"$ACCT"}}}]}
EOF
    cat > /tmp/sched-pol.json <<EOF
{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":"autoscaling:UpdateAutoScalingGroup","Resource":"*","Condition":{"StringEquals":{"aws:ResourceTag/project":"courtcard"}}}]}
EOF
    aws iam get-role --role-name courtcard-hc-scheduler >/dev/null 2>&1 || { aws iam create-role --role-name courtcard-hc-scheduler \
      --assume-role-policy-document file:///tmp/sched-trust.json --tags Key=project,Value=courtcard >/dev/null; sleep 10; }
    aws iam put-role-policy --role-name courtcard-hc-scheduler --policy-name courtcard-hc-scheduler --policy-document file:///tmp/sched-pol.json
    TARGET="{\"Arn\":\"arn:aws:scheduler:::aws-sdk:autoscaling:updateAutoScalingGroup\",\"RoleArn\":\"arn:aws:iam::$ACCT:role/courtcard-hc-scheduler\",\"Input\":\"{\\\"AutoScalingGroupName\\\":\\\"$NAME\\\",\\\"MinSize\\\":0,\\\"MaxSize\\\":1,\\\"DesiredCapacity\\\":1}\"}"
    if aws scheduler get-schedule --name courtcard-hc-refresh >/dev/null 2>&1; then op=update-schedule; else op=create-schedule; fi
    aws scheduler $op --name courtcard-hc-refresh --schedule-expression "cron(0 17 ? * SUN *)" --schedule-expression-timezone UTC \
      --flexible-time-window Mode=OFF --target "$TARGET" >/dev/null
    echo "weekly refresh scheduled (Sundays 17:00 UTC)" ;;
  status)
    aws ec2 describe-instances --filters Name=tag:project,Values=courtcard Name=instance-state-name,Values=pending,running \
      --query 'Reservations[].Instances[].[InstanceId,InstanceType,InstanceLifecycle||`on-demand`,LaunchTime,State.Name]' --output text
    PY=python3; [ -x .venv/bin/python ] && PY=.venv/bin/python
    $PY pipeline/hc_s3.py status || true
    python3 infra/hc-data/cost.py || true ;;
esac
