#!/usr/bin/env bash
# Deploy the cause-list fetcher: AWS_PROFILE=kohra infra/causelists/deploy.sh   (safe to run again)
set -euo pipefail
cd "$(dirname "$0")/../.."
export AWS_REGION=ap-south-1
N=courtcard-causelists; T="Key=project,Value=courtcard"
ACCT=$(aws sts get-caller-identity --query Account --output text); B=courtcard-site-$ACCT
HCDB_URL=${HCDB_URL:-https://d2d3jf42rb85gn.cloudfront.net/courtcard/data/hcdb/index.json}
W=$(mktemp -d)
python3 -m pip install -q --target "$W" --platform manylinux_2_28_x86_64 --platform manylinux2014_x86_64 --python-version 3.12 --only-binary=:all: pymupdf
mkdir -p "$W/pipeline"; touch "$W/pipeline/__init__.py"
cp -R pipeline/causelists "$W/pipeline/"; rm -rf "$W/pipeline/causelists/samples" "$W/pipeline/causelists/__pycache__"
cp infra/causelists/handler.py "$W/"
(cd "$W" && zip -qr fn.zip . -x '*.pyc')
aws s3 cp --quiet "$W/fn.zip" "s3://$B/hc-work/code/causelists.zip"
trust() { echo "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Principal\":{\"Service\":\"$1.amazonaws.com\"},\"Action\":\"sts:AssumeRole\"}]}"; }
role() { aws iam get-role --role-name "$1" >/dev/null 2>&1 || { aws iam create-role --role-name "$1" --tags "$T" --assume-role-policy-document "$(trust "$2")" >/dev/null; sleep 12; }; }
role $N lambda
aws iam attach-role-policy --role-name $N --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole
aws iam put-role-policy --role-name $N --policy-name $N --policy-document "{\"Version\":\"2012-10-17\",\"Statement\":[
 {\"Effect\":\"Allow\",\"Action\":[\"s3:GetObject\",\"s3:PutObject\",\"s3:DeleteObject\"],\"Resource\":\"arn:aws:s3:::$B/courtcard/data/causelists/*\"},
 {\"Effect\":\"Allow\",\"Action\":\"s3:GetObject\",\"Resource\":\"arn:aws:s3:::$B/courtcard/hc-data/v1/*\"},
 {\"Effect\":\"Allow\",\"Action\":\"s3:ListBucket\",\"Resource\":\"arn:aws:s3:::$B\",\"Condition\":{\"StringLike\":{\"s3:prefix\":[\"courtcard/data/causelists/*\",\"courtcard/hc-data/v1/*\"]}}}]}"
aws lambda get-function --function-name $N >/dev/null 2>&1 || { aws lambda create-function --function-name $N --runtime python3.12 --architectures x86_64 \
  --handler handler.handler --role "arn:aws:iam::$ACCT:role/$N" --code "S3Bucket=$B,S3Key=hc-work/code/causelists.zip" --tags project=courtcard >/dev/null; aws lambda wait function-active-v2 --function-name $N; }
aws lambda update-function-code --function-name $N --s3-bucket "$B" --s3-key hc-work/code/causelists.zip >/dev/null; aws lambda wait function-updated-v2 --function-name $N
aws lambda update-function-configuration --function-name $N --handler handler.handler --timeout 900 --memory-size 1024 \
  --environment "Variables={BUCKET=$B,HCDB_URL=$HCDB_URL,HC_DATA_S3=$B/courtcard/hc-data/v1/}" >/dev/null; aws lambda wait function-updated-v2 --function-name $N
aws lambda put-function-event-invoke-config --function-name $N --maximum-retry-attempts 0 >/dev/null
role $N-schedule scheduler
aws iam put-role-policy --role-name $N-schedule --policy-name invoke --policy-document "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Action\":\"lambda:InvokeFunction\",\"Resource\":\"arn:aws:lambda:$AWS_REGION:$ACCT:function:$N\"}]}"
aws scheduler get-schedule --name $N >/dev/null 2>&1 && op=update-schedule || op=create-schedule
aws scheduler $op --name $N --schedule-expression "cron(15 7,20 * * ? *)" --schedule-expression-timezone Asia/Kolkata --flexible-time-window Mode=OFF \
  --target "{\"Arn\":\"arn:aws:lambda:$AWS_REGION:$ACCT:function:$N\",\"RoleArn\":\"arn:aws:iam::$ACCT:role/$N-schedule\",\"RetryPolicy\":{\"MaximumRetryAttempts\":0}}" >/dev/null
echo "deployed $N; runs 07:15 and 20:15 IST"
