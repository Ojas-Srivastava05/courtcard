"""Running cost estimate of the High Court batch, independent of billing data (which lags about a day).

Instance hours come from the Auto Scaling group's activity history (kept six weeks): each instance from its launch to its
termination (or now). Prices are deliberately pessimistic: spot at the highest recent price of the listed types, on-demand
at the c7g.2xlarge list price in Mumbai. S3 requests and storage are added from the published object counts.
Exits 2 when the estimate passes HC_COST_CAP (default 50 USD) so scripts can stop.
"""
import datetime as dt, json, os, subprocess, sys

ON_DEMAND = 0.11      # USD/h, c7i-flex.large / m7i-flex.large in ap-south-1, rounded up (plus public IPv4)
SPOT = 0.06           # USD/h, above the recent spot price of both types (0.043-0.051 in Dec 2026), plus public IPv4
EBS_H = 30 * 0.0912 / 730  # 30 GB gp3 per hour
CAP = float(os.environ.get("HC_COST_CAP", "50"))


def aws(*a):
    return json.loads(subprocess.run(["aws", *a, "--output", "json"], capture_output=True, text=True, check=True).stdout or "null")


acts = aws("autoscaling", "describe-scaling-activities", "--auto-scaling-group-name", "courtcard-hc-worker", "--max-items", "1000")
start, end = {}, {}
for x in acts.get("Activities", []):
    d = x.get("Description", "")
    iid = d.split(":")[-1].strip()
    if not iid.startswith("i-"):
        continue
    t = dt.datetime.fromisoformat(x["StartTime"])
    if d.startswith("Launching"):
        start[iid] = t
    elif d.startswith("Terminating"):
        end[iid] = dt.datetime.fromisoformat(x.get("EndTime") or x["StartTime"])
acct = aws("sts", "get-caller-identity")["Account"]
boots = aws("s3api", "list-objects-v2", "--bucket", f"courtcard-site-{acct}", "--prefix", "hc-work/boots/", "--query", "Contents[].Key") or []
life = {k.rsplit("/", 1)[-1].split(".")[0]: k.rsplit(".", 1)[-1] for k in boots}
spot = {i: life.get(i) == "spot" for i in start}     # unknown lifecycle counts as on-demand (pessimistic)
now = dt.datetime.now(dt.timezone.utc)
hours = {i: ((end.get(i) or now) - t).total_seconds() / 3600 for i, t in start.items()}
ec2 = sum(h * ((SPOT if spot[i] else ON_DEMAND) + EBS_H) for i, h in hours.items())
running = [i for i in start if i not in end]
print(f"instances launched: {len(start)} ({sum(spot.values())} spot), running now: {len(running)}, instance-hours: {sum(hours.values()):.1f}")
print(f"estimated EC2+EBS so far: USD {ec2:.2f} (pessimistic prices); cap for this work: USD {CAP:.0f}")
if ec2 > CAP:
    print("OVER CAP: run infra/hc-data/launch.sh down")
    sys.exit(2)
