"""One launchd timer per authorized extra round. The club credentials stay on this Mac."""
from __future__ import annotations

import fcntl
import json
import os
import plistlib
import subprocess
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID

import requests

if __package__:
    from .golf_edit_booking import API_URL, CLIENT_IP, BukitJalilClient, load_env_files, normalize_iso_date
else:
    from golf_edit_booking import API_URL, CLIENT_IP, BukitJalilClient, load_env_files, normalize_iso_date

KL = timezone(timedelta(hours=8))
BASE = Path.home() / ".local/share/kl-golf-hub/extra-rounds"
DOMAIN = f"gui/{os.getuid()}"
PREFIX = "com.klgolfhub.extra-"


def now():
    return datetime.now(KL)


def rpc(sb, action, job=None, **args):
    return sb.rpc("kl_extra_worker", dict(p_bot_secret=sb.bot_secret, p_action=action,
                                          p_id=job, **args))


def opening(day):
    d = date.fromisoformat(day)
    if d.weekday() == 5:
        raise ValueError("固定周六不能加场")
    return datetime(d.year, d.month, d.day, tzinfo=KL) - timedelta(days=3)


def launch(*args):
    return subprocess.run(["/bin/launchctl", *args], capture_output=True, timeout=10)


def schedule(job, day):
    start = opening(day) - timedelta(minutes=2)
    label = PREFIX + job
    path = BASE / (label + ".plist")
    service = DOMAIN + "/" + label
    spec = dict(Label=label, ProgramArguments=[
        "/usr/bin/caffeinate", "-i", sys.executable, "-B", str(Path(__file__).resolve()),
        "--dispatch", job
    ], Umask=0o077, StartCalendarInterval=dict(
        Month=start.month, Day=start.day, Hour=start.hour, Minute=start.minute))
    if not path.exists():
        path.write_bytes(plistlib.dumps(spec))
    if plistlib.loads(path.read_bytes()) != spec:
        raise ValueError("已有不同的加场配置")
    if launch("print", service).returncode:
        launch("bootstrap", DOMAIN, str(path)).check_returncode()
    if now() >= start:
        # Without -k this never restarts a running job. Handles wake/reboot and late requests.
        launch("kickstart", service).check_returncode()
    launch("print", service).check_returncode()


def save(job, status, tee="", box="", bid="", day=""):
    dest = BASE / (job + ".json")
    tmp = dest.with_suffix(".tmp")
    payload = dict(status=status, tee=tee, box=box, bid=bid)
    if day:
        payload["day"] = day
    with tmp.open("w") as fp:
        json.dump(payload, fp)
        fp.flush()
        os.fsync(fp.fileno())
    tmp.replace(dest)


def local_booking_id(play_date: str) -> str | None:
    """Return the latest locally recorded private BookingID for an extra-round date."""
    if not BASE.exists():
        return None
    matches: list[tuple[float, str]] = []
    for path in BASE.glob("*.json"):
        try:
            data = json.loads(path.read_text())
        except (OSError, ValueError):
            continue
        if not isinstance(data, dict) or data.get("status") != "booked":
            continue
        bid = str(data.get("bid") or "").strip()
        if not bid:
            continue
        day = str(data.get("day") or "").strip()
        if not day:
            prefix = bid.split("-", 1)[0]
            if len(prefix) == 8 and prefix.isdigit():
                day = f"{prefix[4:8]}-{prefix[2:4]}-{prefix[0:2]}"
        if day == play_date:
            try:
                mtime = path.stat().st_mtime
            except OSError:
                mtime = 0.0
            matches.append((mtime, bid))
    if not matches:
        return None
    matches.sort(key=lambda item: item[0], reverse=True)
    return matches[0][1]


def edit_lock(play_date: str):
    BASE.mkdir(parents=True, mode=0o700, exist_ok=True)
    fp = (BASE / f"edit-{play_date}.lock").open("a")
    try:
        fcntl.flock(fp, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        fp.close()
        raise
    return fp


def report(sb, job):
    path = BASE / (job + ".json")
    # A previous process may have died between submitting and saving the reply.
    result = json.loads(path.read_text()) if path.exists() else {"status":"uncertain"}
    rpc(sb, result["status"], job, p_time=result.get("tee",""), p_box=result.get("box",""))


def lock(job):
    fp = (BASE / (job + ".lock")).open("a")
    try:
        fcntl.flock(fp, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        fp.close()
        raise
    return fp


def sync_jobs(sb):
    jobs = rpc(sb, "poll")
    if not isinstance(jobs, list):
        raise ValueError("无效加场任务")
    BASE.mkdir(parents=True, mode=0o700, exist_ok=True)
    active = {str(UUID(item["id"])) for item in jobs}
    for path in BASE.glob(PREFIX + "*.plist"):
        key = path.stem[len(PREFIX):]
        if key not in active and str(UUID(key)) == key:
            service = DOMAIN + "/" + path.stem
            if not launch("print", service).returncode:
                launch("bootout", service).check_returncode()
            path.unlink(missing_ok=True)
    for item in jobs:
        job = str(UUID(item["id"]))
        try:
            if item["status"] == "running" and (BASE / (job + ".lock")).exists():
                # Only recover a result after the submitting process has released its lock.
                with lock(job):
                    report(sb, job)
            elif item["status"] in ("pending", "scheduled"):
                schedule(job, item["date"])
                if item["status"] == "pending":
                    rpc(sb, "ack", job)
        except BlockingIOError:
            continue
        except Exception as exc:
            print("临时球局调度将重试", item["date"], type(exc).__name__, flush=True)


def ok(value):
    return value in (True, "true", "True", "1", 1)


def candidates(rows, day):
    slots = {}
    for row in rows or []:
        if not isinstance(row, dict) or row.get("Session") != "Morning":
            continue
        box = str(row.get("TeeBox"))
        try:
            dt = datetime.fromisoformat(row["TeeTime"])
        except (KeyError, TypeError, ValueError):
            continue
        if box not in ("1","10") or dt.hour >= 12:
            continue
        hhmm = dt.strftime("%H:%M")
        key = (hhmm != "07:33", hhmm, box)
        if key not in slots or row.get("Status") != "N":
            slots[key] = row if row.get("Status") == "N" else None
    for (_, hhmm, box), slot in sorted(slots.items()):
        if slot and day+"T"+hhmm > now().strftime("%Y-%m-%dT%H:%M"):
            yield hhmm, box, slot["TeeTime"]


def submit(client, job, fields, hhmm, box, stop, day=""):
    # A durable marker always precedes the first byte of a possibly successful submission.
    save(job, "uncertain", hhmm, box, day=day)
    if now() >= stop:
        save(job, "failed", day=day)
        return True
    data = client._post(API_URL, {"Type":"GolfNewBooking2", "Input":{
        **fields, "AccountID":client.username, "TotalGuest":3,
        "Golfer2MemberID":"", "Golfer3MemberID":"", "Golfer4MemberID":"",
        "Golfer1Caddy":"", "Golfer2Caddy":"", "Golfer3Caddy":"", "Golfer4Caddy":"",
        "RequireBuggy":False,"IPaddress":CLIENT_IP,"Holes":18}})
    rows = data.get("Result") or []
    bid = next((r["BookingID"] for r in (rows if isinstance(rows,list) else [rows])
                if isinstance(r,dict) and r.get("BookingID")),None)
    if ok(data.get("Status")) and data.get("Reason")=="Successful" and bid:
        save(job, "booked", hhmm, box, str(bid), day=day)
    elif (not bid and data.get("Status") in (False, "false", "False", "0", 0)
          and data.get("Reason") and data["Reason"] != "Successful"):
        save(job, "failed", day=day)
        return False
    return True


def attempt(client, job, day, stop):
    course = dict(CourseID="BJ01", TxnDate=day.replace("-","/"))
    started = now()
    while now() < stop:
        try:
            data = client._post(API_URL, {"Type":"GolfGetTeeTime","Input":course})
            if any(k in str(data.get("Reason","")).lower() for k in ("expired","token","relogin","session")):
                client.login()
                time.sleep(1)
                continue
            for hhmm, box, tee in candidates(data.get("Result"),day):
                if now() >= stop:
                    return
                fields = dict(**course,Session="Morning",TeeBox=box,TeeTime=tee)
                status = client._post(API_URL, {"Type":"GolfCheckTeeTimeStatus","Input":{
                    **fields,"UserName":client.username,"IPAddress":CLIENT_IP,"Action":0}})
                if not ok(status.get("Status")):
                    continue
                time.sleep(0.2)
                if submit(client,job,fields,hhmm,box,stop,day=day):
                    return
        except (ValueError, requests.RequestException):
            if json.loads((BASE / (job+".json")).read_text())["status"] != "failed":
                return
        time.sleep(0.5 if (now()-started).total_seconds()<180 else 5)


def dispatch(sb, job, client):
    with lock(job):
        plan = rpc(sb, "prepare", job)
        if not plan or (BASE / (job+".json")).exists():
            return
        day = plan["date"]
        start = opening(day)
        stop = datetime.fromisoformat(plan["stop"]).replace(tzinfo=KL)
        if not start-timedelta(minutes=2) <= now() < stop:
            return
        ready = False
        previous = False
        for _ in range(3):
            if now() >= stop:
                return
            try:
                if not ok(client.login().get("Status")):
                    raise ValueError("登录未确认")
                existing = client._post(API_URL, {"Type":"GolfGetBooking",
                    "Input":{"AccountID":client.username, "BookingID":""}})
                rows = existing.get("Result") or []
                no_orders = str(existing.get("Reason","")).strip().lower().rstrip(".") in (
                    "no bookings found", "no booking found", "no records found", "no record found")
                if (not ok(existing.get("Status")) and not no_orders) or not isinstance(rows,list):
                    raise ValueError("无法核对已有订单")
                dates = [date.fromisoformat(normalize_iso_date(str(row.get("TxnDate",""))))
                         for row in rows]
                previous = date.fromisoformat(day) in dates
                ready = True
                break
            except (requests.RequestException,RuntimeError,ValueError):
                time.sleep(5)
        while now() < start:
            time.sleep(0.05)
        # The server serializes cancellation and claiming, including other Macs.
        if now() >= stop or rpc(sb,"claim",job) != plan:
            return
        save(job, "uncertain" if previous else "failed", day=day)
        try:
            if ready and not previous:
                attempt(client,job,day,stop)
        finally:
            report(sb,job)


def main():
    if len(sys.argv)!=3 or sys.argv[1]!="--dispatch":
        raise SystemExit("仅由已授权的加场任务启动。")
    from booking_sync_worker import SupabaseBotClient
    os.umask(0o077)
    load_env_files()
    job = str(UUID(sys.argv[2]))
    sb = SupabaseBotClient(*(os.environ[k] for k in
        ("VITE_SUPABASE_URL","VITE_SUPABASE_ANON_KEY","BOOKING_BOT_SECRET")))
    client = BukitJalilClient(os.environ["BJ_USERNAME"],os.environ["BJ_PASSWORD"])
    client.session.max_redirects = 0
    dispatch(sb,job,client)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        raise SystemExit("加场任务停止，请核对状态。"+type(error).__name__) from None
