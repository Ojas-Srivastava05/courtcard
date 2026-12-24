"""Upload the built site to S3, sending only files whose content changed, and refresh CloudFront.

    python pipeline/s3_sync.py web/out --bucket courtcard-site-333347373216 --prefix courtcard [--cloudfront EXXXX]

A fresh CI checkout gives every file a new timestamp, so `aws s3 sync` would re-upload all ~40,000 files each night.
This compares each file's MD5 with the object's ETag instead (single-part uploads only, which is all this script makes).
"""
import argparse, concurrent.futures as cf, hashlib, mimetypes, os, sys, time

import boto3

TYPES = {".json": "application/json", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8", ".webp": "image/webp",
         ".woff2": "font/woff2", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json",
         ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript"}


def kind(path):
    ext = os.path.splitext(path)[1].lower()
    ctype = TYPES.get(ext) or mimetypes.guess_type(path)[0] or "application/octet-stream"
    # hashed build assets never change; pages and data refresh nightly
    cache = "public, max-age=31536000, immutable" if "/_next/static/" in "/" + path else "public, max-age=300"
    return ctype, cache


def md5(path):
    h = hashlib.md5()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


# Published into the same prefix by other jobs, so the sync neither removes nor overwrites them.
KEEP = ("hc-data/", "data/causelists/")
# A build that would remove more than this many files is far more likely a mistake than a real change.
MAX_REMOVE = 5000


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("root"); ap.add_argument("--bucket", required=True); ap.add_argument("--prefix", default="")
    ap.add_argument("--cloudfront", default=""); ap.add_argument("--workers", type=int, default=32)
    a = ap.parse_args()
    prefix = a.prefix.strip("/") + "/" if a.prefix.strip("/") else ""
    s3 = boto3.client("s3")

    remote = {}
    for page in s3.get_paginator("list_objects_v2").paginate(Bucket=a.bucket, Prefix=prefix):
        for o in page.get("Contents", []):
            remote[o["Key"]] = o["ETag"].strip('"')

    local = {}
    for d, _, files in os.walk(a.root):
        for fn in files:
            full = os.path.join(d, fn)
            if os.path.relpath(full, a.root).replace(os.sep, "/").startswith(KEEP):
                continue
            local[prefix + os.path.relpath(full, a.root).replace(os.sep, "/")] = full

    t = time.time()
    with cf.ThreadPoolExecutor(a.workers) as ex:
        sums = dict(zip(local, ex.map(md5, local.values())))
    changed = [k for k in local if remote.get(k) != sums[k]]
    keep = tuple(prefix + k for k in KEEP)
    gone = [k for k in remote if k not in local and not k.startswith(keep)]
    if len(gone) > MAX_REMOVE:
        print(f"::warning::sync would remove {len(gone)} files (limit {MAX_REMOVE}); none removed", file=sys.stderr)
        gone = []
    print(f"{len(local)} files, {len(changed)} changed, {len(gone)} removed (hashed in {time.time()-t:.0f}s)", file=sys.stderr)

    def put(key):
        ctype, cache = kind(key)
        with open(local[key], "rb") as f:
            s3.put_object(Bucket=a.bucket, Key=key, Body=f, ContentType=ctype, CacheControl=cache)

    # upload new pages before removing old ones, so a visitor never meets a gap
    with cf.ThreadPoolExecutor(a.workers) as ex:
        for _ in ex.map(put, changed):
            pass
    for i in range(0, len(gone), 1000):
        s3.delete_objects(Bucket=a.bucket, Delete={"Objects": [{"Key": k} for k in gone[i:i + 1000]], "Quiet": True})

    if a.cloudfront and (changed or gone):
        # one wildcard path counts as one of the 1,000 free invalidation paths a month
        s3_ref = str(int(time.time()))
        boto3.client("cloudfront").create_invalidation(
            DistributionId=a.cloudfront,
            InvalidationBatch={"Paths": {"Quantity": 1, "Items": [f"/{prefix}*"]}, "CallerReference": s3_ref})
        print("CloudFront refresh requested", file=sys.stderr)
    print(f"done in {time.time()-t:.0f}s", file=sys.stderr)


if __name__ == "__main__":
    main()
