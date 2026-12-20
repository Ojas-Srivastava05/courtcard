#!/usr/bin/env bash
# Deploy web/out to a private S3 bucket behind CloudFront (Origin Access Control).
# Idempotent: re-running reuses the bucket, function and distribution and only syncs changed files.
#   deploy/aws.sh            # region from AWS config (default ap-south-1)
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=web/out
REGION=${AWS_REGION:-$(aws configure get region || echo ap-south-1)}
ACCT=$(aws sts get-caller-identity --query Account --output text)
BUCKET=${BUCKET:-courtcard-site-$ACCT}
STATE=deploy/.aws-state   # remembers the distribution id
mkdir -p deploy
[ -d "$OUT" ] || { echo "build first: cd web && npx next build"; exit 1; }

echo "== bucket $BUCKET ($REGION)"
if ! aws s3api head-bucket --bucket "$BUCKET" 2>/dev/null; then
  aws s3api create-bucket --bucket "$BUCKET" --region "$REGION" \
    --create-bucket-configuration LocationConstraint="$REGION" >/dev/null
fi
aws s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

echo "== CloudFront function (directory -> index.html)"
FN=courtcard-index
cat > /tmp/courtcard-fn.js <<'EOF'
function handler(event) {
  var r = event.request, u = r.uri;
  if (u.endsWith('/')) r.uri = u + 'index.html';
  else if (u.lastIndexOf('.') < u.lastIndexOf('/')) {
    return { statusCode: 301, statusDescription: 'Moved', headers: { location: { value: u + '/' + (r.querystring && Object.keys(r.querystring).length ? '?' + Object.keys(r.querystring).map(function (k) { return k + '=' + r.querystring[k].value; }).join('&') : '') } } };
  }
  return r;
}
EOF
if ETAG=$(aws cloudfront describe-function --name $FN --query ETag --output text 2>/dev/null); then
  ETAG=$(aws cloudfront update-function --name $FN --if-match "$ETAG" --function-code fileb:///tmp/courtcard-fn.js \
    --function-config Comment="index rewrite",Runtime=cloudfront-js-2.0 --query ETag --output text)
else
  ETAG=$(aws cloudfront create-function --name $FN --function-code fileb:///tmp/courtcard-fn.js \
    --function-config Comment="index rewrite",Runtime=cloudfront-js-2.0 --query ETag --output text)
fi
aws cloudfront publish-function --name $FN --if-match "$ETAG" >/dev/null
FN_ARN=$(aws cloudfront describe-function --name $FN --stage LIVE --query FunctionSummary.FunctionMetadata.FunctionARN --output text)

DIST_ID=$(cat $STATE 2>/dev/null || true)
if [ -z "$DIST_ID" ]; then
  echo "== origin access control"
  OAC=$(aws cloudfront list-origin-access-controls --query "OriginAccessControlList.Items[?Name=='courtcard-oac'].Id" --output text)
  [ -n "$OAC" ] && [ "$OAC" != "None" ] || OAC=$(aws cloudfront create-origin-access-control --origin-access-control-config \
    Name=courtcard-oac,SigningProtocol=sigv4,SigningBehavior=always,OriginAccessControlOriginType=s3 --query OriginAccessControl.Id --output text)

  echo "== distribution"
  cat > /tmp/courtcard-dist.json <<EOF
{
  "CallerReference": "courtcard-$(date +%s)",
  "Comment": "Courtcard static site",
  "Enabled": true,
  "DefaultRootObject": "index.html",
  "PriceClass": "PriceClass_200",
  "HttpVersion": "http2and3",
  "Origins": { "Quantity": 1, "Items": [{
    "Id": "s3", "DomainName": "$BUCKET.s3.$REGION.amazonaws.com",
    "OriginAccessControlId": "$OAC", "S3OriginConfig": { "OriginAccessIdentity": "" } }] },
  "DefaultCacheBehavior": {
    "TargetOriginId": "s3", "ViewerProtocolPolicy": "redirect-to-https", "Compress": true,
    "CachePolicyId": "658327ea-f89d-4fab-a63d-7e88639e58f6",
    "AllowedMethods": { "Quantity": 2, "Items": ["GET","HEAD"], "CachedMethods": { "Quantity": 2, "Items": ["GET","HEAD"] } },
    "FunctionAssociations": { "Quantity": 1, "Items": [{ "EventType": "viewer-request", "FunctionARN": "$FN_ARN" }] }
  },
  "CustomErrorResponses": { "Quantity": 2, "Items": [
    { "ErrorCode": 403, "ResponsePagePath": "/404.html", "ResponseCode": "404", "ErrorCachingMinTTL": 60 },
    { "ErrorCode": 404, "ResponsePagePath": "/404.html", "ResponseCode": "404", "ErrorCachingMinTTL": 60 } ] }
}
EOF
  DIST_ID=$(aws cloudfront create-distribution --distribution-config file:///tmp/courtcard-dist.json --query Distribution.Id --output text)
  echo "$DIST_ID" > $STATE
fi
DIST_ARN="arn:aws:cloudfront::$ACCT:distribution/$DIST_ID"

echo "== bucket policy (CloudFront only)"
aws s3api put-bucket-policy --bucket "$BUCKET" --policy "{
  \"Version\": \"2012-10-17\",
  \"Statement\": [{ \"Effect\": \"Allow\", \"Principal\": {\"Service\": \"cloudfront.amazonaws.com\"},
    \"Action\": \"s3:GetObject\", \"Resource\": \"arn:aws:s3:::$BUCKET/*\",
    \"Condition\": {\"StringEquals\": {\"AWS:SourceArn\": \"$DIST_ARN\"}} }]
}"

echo "== upload"
# hashed build assets: cache for a year; everything else: 5 minutes
aws s3 sync "$OUT/_next/static" "s3://$BUCKET/_next/static" --only-show-errors \
  --cache-control "public,max-age=31536000,immutable"
aws s3 sync "$OUT" "s3://$BUCKET" --only-show-errors --delete --exclude "_next/static/*" \
  --cache-control "public,max-age=300"
# RSC payload files (.txt) must be served as text/x-component for client navigation
aws s3 cp "$OUT" "s3://$BUCKET" --recursive --only-show-errors --exclude "*" --include "*.txt" \
  --content-type "text/x-component" --cache-control "public,max-age=300" --metadata-directive REPLACE

aws cloudfront create-invalidation --distribution-id "$DIST_ID" --paths "/*" >/dev/null
DOMAIN=$(aws cloudfront get-distribution --id "$DIST_ID" --query Distribution.DomainName --output text)
echo "== done: https://$DOMAIN  (first deploy takes ~5-10 min to propagate)"
