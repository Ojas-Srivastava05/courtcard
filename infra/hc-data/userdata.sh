#!/bin/bash
# Boot script of a courtcard-hc-worker instance (Ubuntu 24.04). Runs pipeline/hc_s3.py work, then removes itself.
# Hard limits: the machine powers off (and, with shutdown behaviour "terminate", is deleted) after MAX_HOURS whatever happens,
# and refuses to work when too many instances have booted in the last day (a crash loop under the Auto Scaling group).
B=__BUCKET__
MAX_HOURS=__MAX_HOURS__
exec > >(tee -a /var/log/hc.log) 2>&1
shutdown -h +$((MAX_HOURS * 60)) "courtcard hard stop"
set -x
export DEBIAN_FRONTEND=noninteractive HOME=/root PYTHONUNBUFFERED=1
fallocate -l 8G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile   # the build of a large court can pass 4 GB
apt-get update -q && apt-get install -y -q poppler-utils python3-venv
python3 -m venv /opt/v && /opt/v/bin/pip install -q boto3 pandas pyarrow

cat > /opt/ctl.py <<'EOF'
import sys, time, urllib.request, boto3
def md(p):
    t = urllib.request.urlopen(urllib.request.Request("http://169.254.169.254/latest/api/token", method="PUT", headers={"X-aws-ec2-metadata-token-ttl-seconds": "60"})).read().decode()
    return urllib.request.urlopen(urllib.request.Request("http://169.254.169.254/latest/" + p, headers={"X-aws-ec2-metadata-token": t})).read().decode()
iid, region = md("meta-data/instance-id"), "ap-south-1"
s3, asg = boto3.client("s3", region_name=region), boto3.client("autoscaling", region_name=region)
B = sys.argv[2]
def group():
    r = asg.describe_auto_scaling_instances(InstanceIds=[iid])["AutoScalingInstances"]
    return r[0]["AutoScalingGroupName"] if r else None
if sys.argv[1] == "boot":     # record the boot; too many boots in 24 h means a crash loop: stop the group
    s3.put_object(Bucket=B, Key=f"hc-work/boots/{time.strftime('%Y%m%d')}/{iid}.{md('meta-data/instance-life-cycle')}", Body=b"")
    n = sum(1 for d in (time.strftime('%Y%m%d'), time.strftime('%Y%m%d', time.gmtime(time.time() - 86400)))
            for _ in s3.list_objects_v2(Bucket=B, Prefix=f"hc-work/boots/{d}/").get("Contents", []))
    if n > int(sys.argv[3]):
        g = group()
        if g: asg.update_auto_scaling_group(AutoScalingGroupName=g, MinSize=0, DesiredCapacity=0)
        print(f"{n} boots in a day: group stopped"); sys.exit(1)
elif sys.argv[1] == "log":
    s3.upload_file("/var/log/hc.log", B, f"hc-work/logs/{time.strftime('%Y%m%d')}-{iid}.log")
elif sys.argv[1] == "done":   # leave the group (one fewer wanted), or just power off when not in one
    g = group()
    if g:
        asg.terminate_instance_in_auto_scaling_group(InstanceId=iid, ShouldDecrementDesiredCapacity=True)
EOF
P=/opt/v/bin/python
finish() { $P /opt/ctl.py log $B; $P /opt/ctl.py done $B || true; sleep 60; shutdown -h now; }
trap finish EXIT
$P /opt/ctl.py boot $B 40 || exit 1
( while sleep 300; do $P /opt/ctl.py log $B; done ) &
mkdir -p /opt/hc && cd /opt/hc
$P -c "import boto3; boto3.client('s3').download_file('$B', 'hc-work/code/hc.tgz', '/opt/hc/hc.tgz')" && tar xzf hc.tgz
ARGS=$($P -c "import boto3; print(boto3.client('s3').get_object(Bucket='$B', Key='hc-work/config/worker-args')['Body'].read().decode().strip())" 2>/dev/null)
mkdir -p /mnt/tmp && export HC_TMP=/mnt/tmp HC_BUCKET=$B
eval "$P pipeline/hc_s3.py work --hours $((MAX_HOURS - 1)) $ARGS"
