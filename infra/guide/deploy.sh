#!/usr/bin/env bash
# Deploys the Courtcard guide (Lambda + Function URL + DynamoDB counters + daily kill-switch reset).
# Idempotent: re-run to update the code or settings. Touches only resources named courtcard-guide*.
#   AWS_PROFILE=kohra ./infra/guide/deploy.sh
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-kohra}" AWS_REGION="${AWS_REGION:-ap-south-1}" AWS_PAGER=""
cd "$(dirname "$0")"

FN=courtcard-guide
TABLE=courtcard-guide-limits
ROLE=courtcard-guide-lambda
SROLE=courtcard-guide-scheduler
TAGS_KV="project=courtcard"
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
FN_ARN="arn:aws:lambda:$AWS_REGION:$ACCOUNT:function:$FN"
ORIGINS="https://ojas-srivastava05.github.io,https://courtcard-ten.vercel.app,http://localhost:3000,http://127.0.0.1:3000"
MODEL_ID="${MODEL_ID:-in.anthropic.claude-haiku-5-5}"
KEY_PARAM=/courtcard/guide/llm-key   # SSM SecureString holding the OpenAI-compatible API key (stored by the owner)

echo "== DynamoDB counters table"
if ! aws dynamodb describe-table --table-name $TABLE >/dev/null 2>&1; then
  # Provisioned (not on-demand) so a flood is throttled instead of billed; 4 writes/s is ~100x normal use.
  aws dynamodb create-table --table-name $TABLE \
    --attribute-definitions AttributeName=k,AttributeType=S --key-schema AttributeName=k,KeyType=HASH \
    --provisioned-throughput ReadCapacityUnits=1,WriteCapacityUnits=4 \
    --tags Key=project,Value=courtcard >/dev/null
  aws dynamodb wait table-exists --table-name $TABLE
  aws dynamodb update-time-to-live --table-name $TABLE --time-to-live-specification Enabled=true,AttributeName=exp >/dev/null
fi
TABLE_ARN=$(aws dynamodb describe-table --table-name $TABLE --query Table.TableArn --output text)

echo "== IAM role for the function"
if ! aws iam get-role --role-name $ROLE >/dev/null 2>&1; then
  aws iam create-role --role-name $ROLE --tags Key=project,Value=courtcard --assume-role-policy-document \
    '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}' >/dev/null
  sleep 10
fi
aws iam put-role-policy --role-name $ROLE --policy-name guide --policy-document "$(cat <<JSON
{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":["logs:CreateLogStream","logs:PutLogEvents"],"Resource":"arn:aws:logs:$AWS_REGION:$ACCOUNT:log-group:/aws/lambda/$FN:*"},
 {"Effect":"Allow","Action":"dynamodb:UpdateItem","Resource":"$TABLE_ARN"},
 {"Effect":"Allow","Action":["bedrock:InvokeModel","bedrock:Converse"],"Resource":[
   "arn:aws:bedrock:$AWS_REGION:$ACCOUNT:inference-profile/$MODEL_ID",
   "arn:aws:bedrock:*::foundation-model/anthropic.claude-haiku-*"]},
 {"Effect":"Allow","Action":["aws-marketplace:ViewSubscriptions","aws-marketplace:Subscribe"],"Resource":"*"},
 {"Effect":"Allow","Action":"lambda:PutFunctionConcurrency","Resource":"$FN_ARN"},
 {"Effect":"Allow","Action":"ssm:GetParameter","Resource":"arn:aws:ssm:$AWS_REGION:$ACCOUNT:parameter$KEY_PARAM"},
 {"Effect":"Allow","Action":"kms:Decrypt","Resource":"*","Condition":{
   "StringEquals":{"kms:ViaService":"ssm.$AWS_REGION.amazonaws.com",
                   "kms:EncryptionContext:PARAMETER_ARN":"arn:aws:ssm:$AWS_REGION:$ACCOUNT:parameter$KEY_PARAM"}}}
]}
JSON
)"

echo "== Log group (7-day retention, no conversation text is logged)"
aws logs create-log-group --log-group-name /aws/lambda/$FN --tags project=courtcard 2>/dev/null || true
aws logs put-retention-policy --log-group-name /aws/lambda/$FN --retention-in-days 7

echo "== Package"
ZIP=$(mktemp -d)/guide.zip
python3 - "$ZIP" <<'PY'
import sys, zipfile, pathlib
with zipfile.ZipFile(sys.argv[1], "w", zipfile.ZIP_DEFLATED) as z:
    for p in sorted(pathlib.Path("lambda").glob("*.py")):
        z.write(p, p.name)
PY

# Keep the existing salt so per-visitor counters survive redeploys; create one the first time. Never printed.
SALT=$(aws lambda get-function-configuration --function-name $FN --query 'Environment.Variables.IP_SALT' --output text 2>/dev/null || true)
if [ -z "$SALT" ] || [ "$SALT" = "None" ]; then SALT=$(python3 -c 'import secrets; print(secrets.token_hex(24))'); fi
# Settings: values exported when running this script win; otherwise the function's current values are kept;
# otherwise the defaults below (Gemini Flash through its OpenAI-compatible endpoint).
CURRENT=$(aws lambda get-function-configuration --function-name $FN --query 'Environment.Variables' --output json 2>/dev/null || echo '{}')
ENVJSON=$(SALT="$SALT" ORIGINS="$ORIGINS" MODEL_ID="$MODEL_ID" KEY_PARAM="$KEY_PARAM" CURRENT="$CURRENT" python3 <<'PY'
import json, os
cur = json.loads(os.environ.get("CURRENT") or "{}") or {}
defaults = {
    "GUIDE_PROVIDER": "openai",
    "GUIDE_LLM_BASE_URL": "https://generativelanguage.googleapis.com/v1beta/openai",
    # Gemini 3 models always think; thinking tokens count as output, so MAX_TOKENS covers thinking + answer.
    "GUIDE_LLM_MODEL": "gemini-3.5-flash-lite",
    "GUIDE_LLM_EXTRA": '{"reasoning_effort": "low"}',
    "GUIDE_LLM_MAX_TOKENS_PARAM": "max_tokens",
    "MAX_TOKENS": "1200",
    # gemini-3.5-flash-lite paid list price ($0.30 in / $2.50 out per million) plus 10%. gemini-3.8-flash answered 503.
    "PRICE_IN_PER_M": "0.33", "PRICE_OUT_PER_M": "2.75",
    "DAY_USD": "0.30", "MONTH_USD": "8.00", "IP_MSGS": "25", "DAY_MSGS": "1000",
}
v = {k: os.environ.get(k) or cur.get(k) or d for k, d in defaults.items()}
v.update({"TABLE": "courtcard-guide-limits", "MODEL_ID": os.environ["MODEL_ID"], "IP_SALT": os.environ["SALT"],
          "ALLOWED_ORIGINS": os.environ["ORIGINS"], "SITE_URL": "https://courtcard-ten.vercel.app",
          "GUIDE_LLM_KEY_PARAM": os.environ["KEY_PARAM"]})
for k in ("MODEL_EXTRA",):
    if os.environ.get(k) or cur.get(k):
        v[k] = os.environ.get(k) or cur.get(k)
print(json.dumps({"Variables": v}))
PY
)

echo "== Function"
if aws lambda get-function --function-name $FN >/dev/null 2>&1; then
  aws lambda update-function-code --function-name $FN --zip-file "fileb://$ZIP" >/dev/null
  aws lambda wait function-updated-v2 --function-name $FN
  aws lambda update-function-configuration --function-name $FN --environment "$ENVJSON" --timeout 60 --memory-size 256 >/dev/null
else
  aws lambda create-function --function-name $FN --runtime python3.13 --architectures arm64 --handler handler.handler \
    --role "arn:aws:iam::$ACCOUNT:role/$ROLE" --zip-file "fileb://$ZIP" --timeout 60 --memory-size 256 \
    --environment "$ENVJSON" --tags project=courtcard \
    --logging-config LogFormat=Text,LogGroup=/aws/lambda/$FN >/dev/null
fi
aws lambda wait function-updated-v2 --function-name $FN

echo "== Function URL (public, CORS limited to the site's origins)"
CORS="{\"AllowOrigins\":[\"${ORIGINS//,/\",\"}\"],\"AllowMethods\":[\"POST\"],\"AllowHeaders\":[\"content-type\"],\"MaxAge\":86400}"
if aws lambda get-function-url-config --function-name $FN >/dev/null 2>&1; then
  aws lambda update-function-url-config --function-name $FN --auth-type NONE --cors "$CORS" >/dev/null
else
  aws lambda create-function-url-config --function-name $FN --auth-type NONE --cors "$CORS" >/dev/null
  aws lambda add-permission --function-name $FN --statement-id public-url --action lambda:InvokeFunctionUrl \
    --principal '*' --function-url-auth-type NONE >/dev/null
  aws lambda add-permission --function-name $FN --statement-id public-url-invoke --action lambda:InvokeFunction \
    --principal '*' --invoked-via-function-url >/dev/null 2>&1 || true
fi

echo "== Daily reset of the kill switch (00:05 IST): removes a zero concurrency reservation"
if ! aws iam get-role --role-name $SROLE >/dev/null 2>&1; then
  aws iam create-role --role-name $SROLE --tags Key=project,Value=courtcard --assume-role-policy-document \
    '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"scheduler.amazonaws.com"},"Action":"sts:AssumeRole"}]}' >/dev/null
  sleep 10
fi
aws iam put-role-policy --role-name $SROLE --policy-name reset --policy-document \
  "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Action\":\"lambda:DeleteFunctionConcurrency\",\"Resource\":\"$FN_ARN\"}]}"
TARGET="{\"Arn\":\"arn:aws:scheduler:::aws-sdk:lambda:deleteFunctionConcurrency\",\"RoleArn\":\"arn:aws:iam::$ACCOUNT:role/$SROLE\",\"Input\":\"{\\\"FunctionName\\\":\\\"$FN\\\"}\"}"
if aws scheduler get-schedule --name courtcard-guide-reset >/dev/null 2>&1; then
  aws scheduler update-schedule --name courtcard-guide-reset --schedule-expression "cron(5 0 * * ? *)" \
    --schedule-expression-timezone Asia/Kolkata --flexible-time-window Mode=OFF --target "$TARGET" >/dev/null
else
  aws scheduler create-schedule --name courtcard-guide-reset --schedule-expression "cron(5 0 * * ? *)" \
    --schedule-expression-timezone Asia/Kolkata --flexible-time-window Mode=OFF --target "$TARGET" >/dev/null
fi

URL=$(aws lambda get-function-url-config --function-name $FN --query FunctionUrl --output text)
echo
echo "Endpoint: $URL"
echo "Build the site with NEXT_PUBLIC_GUIDE_URL=$URL"
