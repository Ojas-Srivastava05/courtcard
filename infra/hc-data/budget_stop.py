"""courtcard-budget-stop: run by the Courtcard budget at 100% (through SNS), or by hand.

Stops Courtcard spending without touching anything else in the account:
  * every Auto Scaling group tagged project=courtcard is set to 0 instances,
  * every EC2 instance tagged project=courtcard is terminated (they keep no state; progress lives in S3),
  * the deny-all policy courtcard-deny-all is attached to every IAM role whose name starts with "courtcard-"
    (except this function's own role and the budget's action role, so the guard keeps working).
Undo by detaching courtcard-deny-all from the roles (see docs/hc-data-v1.md).
"""
import os

import boto3

ACCOUNT = os.environ.get("ACCOUNT_ID") or boto3.client("sts").get_caller_identity()["Account"]
DENY = f"arn:aws:iam::{ACCOUNT}:policy/courtcard-deny-all"
SPARE = {"courtcard-budget-stop", "courtcard-budget-action"}
TAG = [{"Name": "tag:project", "Values": ["courtcard"]}]


def handler(event=None, context=None):
    dry = isinstance(event, dict) and event.get("dry_run")   # {"dry_run": true}: only report what would be done
    done = []
    for region in os.environ.get("REGIONS", "ap-south-1").split(","):
        asg = boto3.client("autoscaling", region_name=region)
        for g in asg.get_paginator("describe_auto_scaling_groups").paginate(
                Filters=[{"Name": "tag:project", "Values": ["courtcard"]}]).search("AutoScalingGroups"):
            dry or asg.update_auto_scaling_group(AutoScalingGroupName=g["AutoScalingGroupName"], MinSize=0, MaxSize=0, DesiredCapacity=0)
            done.append(f"asg {g['AutoScalingGroupName']} -> 0")
        ec2 = boto3.client("ec2", region_name=region)
        ids = [i["InstanceId"] for r in ec2.describe_instances(
            Filters=TAG + [{"Name": "instance-state-name", "Values": ["pending", "running", "stopping", "stopped"]}])["Reservations"]
            for i in r["Instances"]]
        if ids:
            dry or ec2.terminate_instances(InstanceIds=ids)
            done.append(f"terminated {ids} in {region}")
    iam = boto3.client("iam")
    for page in iam.get_paginator("list_roles").paginate():
        for r in page["Roles"]:
            n = r["RoleName"]
            if n.startswith("courtcard-") and n not in SPARE:
                dry or iam.attach_role_policy(RoleName=n, PolicyArn=DENY)
                done.append(f"denied {n}")
    print(done)
    return done


if __name__ == "__main__":
    handler({"dry_run": True})
