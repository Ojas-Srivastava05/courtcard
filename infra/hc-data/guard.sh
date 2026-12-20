#!/usr/bin/env bash
# Spending guard for everything Courtcard runs on AWS (idempotent; safe to re-run).
#   AWS_PROFILE=kohra infra/hc-data/guard.sh
# Alerts: 50% and 80% go to courtcard-budget-alerts; 100% goes to courtcard-budget-stop (which runs the Lambda);
# subscribe an email to both topics to hear about all three.
# Creates, all named courtcard-* and tagged project=courtcard:
#   * courtcard-deny-all          IAM policy that denies every action (attached only when the budget is used up)
#   * courtcard-hc-worker         IAM role + instance profile for the High Court batch instances
#   * courtcard-budget-alerts     SNS topic for the 50/80/100% alerts (subscribe an email to receive them)
#   * courtcard-budget-stop       SNS topic + Lambda run at 100%: Courtcard instances/ASGs to 0, deny-all on courtcard-* roles
#   * budget "courtcard"          USD 100 on cost tagged project=courtcard, credits excluded, with a budget action at 100%
# Nothing outside these names is changed; the account's other project is not touched.
set -euo pipefail
cd "$(dirname "$0")"
REGION=ap-south-1
ACCT=$(aws sts get-caller-identity --query Account --output text)
LIMIT=${LIMIT:-100}
BUCKET=courtcard-site-$ACCT
TAGS='[{"Key":"project","Value":"courtcard"}]'
T=$(mktemp -d)

echo "== cost allocation tag 'project' (needs the tag to have reached billing data; retried by later runs)"
aws ce update-cost-allocation-tags-status --region us-east-1 --cost-allocation-tags-status TagKey=project,Status=Active 2>&1 | tail -1 || true

echo "== deny-all policy"
DENY=arn:aws:iam::$ACCT:policy/courtcard-deny-all
aws iam get-policy --policy-arn "$DENY" >/dev/null 2>&1 || aws iam create-policy --policy-name courtcard-deny-all --tags "$TAGS" \
  --description "Attached by the Courtcard budget at 100% to stop all Courtcard spending" \
  --policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Deny","Action":"*","Resource":"*"}]}' >/dev/null

role() {  # name, trusted service, inline policy file
  aws iam get-role --role-name "$1" >/dev/null 2>&1 || aws iam create-role --role-name "$1" --tags "$TAGS" \
    --assume-role-policy-document "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Principal\":{\"Service\":\"$2\"},\"Action\":\"sts:AssumeRole\"}]}" >/dev/null
  aws iam put-role-policy --role-name "$1" --policy-name "$1" --policy-document "file://$3"
}

echo "== worker role courtcard-hc-worker"
cat > $T/worker.json <<EOF
{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":["s3:GetObject","s3:PutObject","s3:DeleteObject"],
  "Resource":["arn:aws:s3:::$BUCKET/hc-work/*","arn:aws:s3:::$BUCKET/courtcard/hc-data/*"]},
 {"Effect":"Allow","Action":"s3:ListBucket","Resource":"arn:aws:s3:::$BUCKET",
  "Condition":{"StringLike":{"s3:prefix":["hc-work/*","courtcard/hc-data/*"]}}},
 {"Effect":"Allow","Action":["autoscaling:TerminateInstanceInAutoScalingGroup","autoscaling:SetDesiredCapacity","autoscaling:UpdateAutoScalingGroup"],
  "Resource":"*","Condition":{"StringEquals":{"aws:ResourceTag/project":"courtcard"}}},
 {"Effect":"Allow","Action":["autoscaling:DescribeAutoScalingGroups","autoscaling:DescribeAutoScalingInstances","ec2:DescribeTags"],"Resource":"*"}
]}
EOF
role courtcard-hc-worker ec2.amazonaws.com $T/worker.json
aws iam get-instance-profile --instance-profile-name courtcard-hc-worker >/dev/null 2>&1 || {
  aws iam create-instance-profile --instance-profile-name courtcard-hc-worker --tags "$TAGS" >/dev/null
  aws iam add-role-to-instance-profile --instance-profile-name courtcard-hc-worker --role-name courtcard-hc-worker; }

echo "== SNS topics"
topic() {
  local arn; arn=$(aws sns create-topic --region $REGION --name "$1" --tags "$TAGS" --query TopicArn --output text)
  aws sns set-topic-attributes --region $REGION --topic-arn "$arn" --attribute-name Policy --attribute-value \
    "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Principal\":{\"Service\":\"budgets.amazonaws.com\"},\"Action\":\"SNS:Publish\",\"Resource\":\"$arn\",\"Condition\":{\"StringEquals\":{\"aws:SourceAccount\":\"$ACCT\"}}}]}"
  echo "$arn"
}
ALERTS=$(topic courtcard-budget-alerts)
STOP=$(topic courtcard-budget-stop)

echo "== stop Lambda"
cat > $T/stop.json <<EOF
{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":["logs:CreateLogGroup","logs:CreateLogStream","logs:PutLogEvents"],"Resource":"arn:aws:logs:*:$ACCT:log-group:/aws/lambda/courtcard-budget-stop*"},
 {"Effect":"Allow","Action":["ec2:DescribeInstances","autoscaling:DescribeAutoScalingGroups","iam:ListRoles"],"Resource":"*"},
 {"Effect":"Allow","Action":"ec2:TerminateInstances","Resource":"*","Condition":{"StringEquals":{"ec2:ResourceTag/project":"courtcard"}}},
 {"Effect":"Allow","Action":"autoscaling:UpdateAutoScalingGroup","Resource":"*","Condition":{"StringEquals":{"aws:ResourceTag/project":"courtcard"}}},
 {"Effect":"Allow","Action":"iam:AttachRolePolicy","Resource":"arn:aws:iam::$ACCT:role/courtcard-*","Condition":{"ArnEquals":{"iam:PolicyARN":"$DENY"}}}
]}
EOF
role courtcard-budget-stop lambda.amazonaws.com $T/stop.json
(cd $T && cp "$OLDPWD/budget_stop.py" . && zip -q fn.zip budget_stop.py)
if aws lambda get-function --region $REGION --function-name courtcard-budget-stop >/dev/null 2>&1; then
  aws lambda update-function-code --region $REGION --function-name courtcard-budget-stop --zip-file fileb://$T/fn.zip >/dev/null
else
  sleep 10   # new role propagation
  aws lambda create-function --region $REGION --function-name courtcard-budget-stop --runtime python3.12 --handler budget_stop.handler \
    --role arn:aws:iam::$ACCT:role/courtcard-budget-stop --zip-file fileb://$T/fn.zip --timeout 120 \
    --environment "Variables={ACCOUNT_ID=$ACCT,REGIONS=$REGION}" --tags project=courtcard >/dev/null
fi
FN=arn:aws:lambda:$REGION:$ACCT:function:courtcard-budget-stop
aws lambda add-permission --region $REGION --function-name courtcard-budget-stop --statement-id sns-stop \
  --action lambda:InvokeFunction --principal sns.amazonaws.com --source-arn "$STOP" >/dev/null 2>&1 || true
aws sns subscribe --region $REGION --topic-arn "$STOP" --protocol lambda --notification-endpoint "$FN" >/dev/null

echo "== budget action role"
cat > $T/act.json <<EOF
{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":["iam:AttachRolePolicy","iam:DetachRolePolicy"],"Resource":"arn:aws:iam::$ACCT:role/courtcard-*","Condition":{"ArnEquals":{"iam:PolicyARN":"$DENY"}}}
]}
EOF
role courtcard-budget-action budgets.amazonaws.com $T/act.json

echo "== budget courtcard (USD $LIMIT, tag project=courtcard, credits excluded)"
cat > $T/budget.json <<EOF
{"BudgetName":"courtcard","BudgetType":"COST","TimeUnit":"ANNUALLY",
 "BudgetLimit":{"Amount":"$LIMIT","Unit":"USD"},
 "CostFilters":{"TagKeyValue":["user:project\$courtcard"]},
 "CostTypes":{"IncludeCredit":false,"IncludeRefund":false,"IncludeDiscount":true,"IncludeTax":true,"IncludeSupport":true,
   "IncludeOtherSubscription":true,"IncludeSubscription":true,"IncludeRecurring":true,"IncludeUpfront":true,"UseBlended":false,"UseAmortized":false}}
EOF
if aws budgets describe-budget --account-id $ACCT --budget-name courtcard >/dev/null 2>&1; then
  aws budgets update-budget --account-id $ACCT --new-budget file://$T/budget.json
else
  N=""
  for p in 50 80; do
    N="$N{\"Notification\":{\"NotificationType\":\"ACTUAL\",\"ComparisonOperator\":\"GREATER_THAN\",\"Threshold\":$p,\"ThresholdType\":\"PERCENTAGE\"},\"Subscribers\":[{\"SubscriptionType\":\"SNS\",\"Address\":\"$ALERTS\"}]},"
  done
  N="$N{\"Notification\":{\"NotificationType\":\"ACTUAL\",\"ComparisonOperator\":\"GREATER_THAN\",\"Threshold\":100,\"ThresholdType\":\"PERCENTAGE\"},\"Subscribers\":[{\"SubscriptionType\":\"SNS\",\"Address\":\"$STOP\"}]},"
  N="$N{\"Notification\":{\"NotificationType\":\"FORECASTED\",\"ComparisonOperator\":\"GREATER_THAN\",\"Threshold\":100,\"ThresholdType\":\"PERCENTAGE\"},\"Subscribers\":[{\"SubscriptionType\":\"SNS\",\"Address\":\"$ALERTS\"}]}"
  echo "[${N}]" > $T/notes.json
  aws budgets create-budget --account-id $ACCT --budget file://$T/budget.json --notifications-with-subscribers file://$T/notes.json \
    --resource-tags Key=project,Value=courtcard
fi
if [ "$(aws budgets describe-budget-actions-for-budget --account-id $ACCT --budget-name courtcard --query 'length(Actions)' --output text)" = "0" ]; then
  sleep 10
  aws budgets create-budget-action --account-id $ACCT --budget-name courtcard --notification-type ACTUAL \
    --action-type APPLY_IAM_POLICY --action-threshold ActionThresholdValue=100,ActionThresholdType=PERCENTAGE \
    --definition "IamActionDefinition={PolicyArn=$DENY,Roles=[courtcard-github-deploy,courtcard-hc-worker]}" \
    --execution-role-arn arn:aws:iam::$ACCT:role/courtcard-budget-action --approval-model AUTOMATIC \
    --subscribers SubscriptionType=SNS,Address=$STOP >/dev/null
fi
aws budgets describe-budget-actions-for-budget --account-id $ACCT --budget-name courtcard --query 'Actions[].[ActionId,ActionType,Status]' --output text
echo "guard in place. Alerts: $ALERTS (no subscribers yet: add an email with aws sns subscribe --protocol email)"
rm -rf $T
