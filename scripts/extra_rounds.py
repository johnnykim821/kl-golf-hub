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


def trace(day, event):
    """Only caller-controlled labels, times and counts. Never log server messages or identifiers."""
    if not isinstance(day, str) or not day.replace("-", "").isdigit() or len(day) != 10:
        day = "unknown"
    stamp = now()
    line = f"[{stamp.isoformat(timespec='milliseconds')}] {day} {event}"
    try:
        path = BASE / f"booking-{day}.log"
        with os.fdopen(os.open(path, os.O_CREAT | os.O_APPEND | os.O_WRONLY, 0o600), "a") as fp:
            print(line, file=fp)
    except OSError:
        print(line, file=sys.stderr, flush=True)


def notify(day, message):
    # Wait for the local delivery command before launchd tears down this job.
    trace(day, "提醒 " + message)
    try:
        subprocess.run([
            "/usr/bin/osascript", "-e", "on run argv",
            "-e", 'display notification (item 1 of argv) with title "吉隆坡高球志 · 加场抢位"',
            "-e", "end run", f"{day} {message}",
        ], capture_output=True, timeout=3, check=True)
    except (OSError, subprocess.SubprocessError):
        trace(day, "系统通知发送失败")


def service_alert(job, day):
    # The sync worker starts a fresh process every 25 seconds. Rate-limit across runs.
    marker = BASE / (job + ".alert")
    try:
        if marker.exists() and time.time() - marker.stat().st_mtime < 900:
            return
        marker.touch(mode=0o600)
    except OSError:
        pass
    notify(day, "加场调度或同步异常，请查看日志并核对球场 App，勿重复下单。")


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
        trace(day, f"创建本机定时任务 预检={start.isoformat()}")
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


def report(sb, job, day="unknown"):
    path = BASE / (job + ".json")
    # A previous process may have died between submitting and saving the reply.
    result = json.loads(path.read_text()) if path.exists() else {"status":"uncertain"}
    day = result.get("day", day)
    status = result["status"]
    try:
        if not rpc(sb, status, job, p_time=result.get("tee",""), p_box=result.get("box","")):
            raise RuntimeError("云端未确认结果")
    except (requests.RequestException, RuntimeError, ValueError):
        trace(day, f"云端上报失败 status={status}，等待同步服务重报")
        service_alert(job, day)
        raise
    trace(day, f"云端已确认 status={status}")
    if status == "failed":
        notify(day, "抢位失败，请查看本机日志和球场 App。")
    elif status == "uncertain":
        notify(day, "可能已有订单，已停止提交。请核对球场 App。")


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
                    report(sb, job, item["date"])
            elif item["status"] in ("pending", "scheduled"):
                schedule(job, item["date"])
                if item["status"] == "pending":
                    rpc(sb, "ack", job)
        except BlockingIOError:
            continue
        except Exception as exc:
            trace(item["date"], f"调度或回报异常 {type(exc).__name__}，等待下轮重试")
            service_alert(job, item["date"])
            print("临时球局调度将重试", item["date"], type(exc).__name__, flush=True)


def ok(value):
    return value in (True, "true", "True", "1", 1)


# GolfGetBooking with both empty IDs returns this exact envelope for an empty
# account. A missing Result, an exception, or just Status=false is not enough.
EMPTY_LIST_FIELDS = frozenset([
    "Result", "ResultDetail", "Aging", "Ads", "Outlet", "Order", "MenuGroup",
    "GuestType", "Modifier", "MenuItemGuestType", "ItemModifier", "Url", "Token",
])
RETRYABLE = (requests.RequestException, RuntimeError, ValueError)


class OrderCheckError(ValueError):
    """Only static, non-sensitive diagnostics may be used here."""


class SessionExpired(OrderCheckError):
    pass


def has_booking(client, day):
    if local_booking_id(day):
        return True
    for _ in range(2):
        reply = client.booking_response()
        if not isinstance(reply, dict):
            raise OrderCheckError("订单响应格式异常")
        rows = reply.get("Result")
        reason = str(reply.get("Reason") or "").strip().lower().rstrip(".")
        if any(key in reason for key in ("expired", "token", "relogin", "session")):
            raise SessionExpired("订单查询登录失效")
        if reason.startswith("object reference not set"):
            raise OrderCheckError("球场订单接口空引用")
        if isinstance(rows, list) and ok(reply.get("Status")):
            for row in rows:
                if not isinstance(row, dict):
                    raise OrderCheckError("订单记录格式异常")
                booked_day = date.fromisoformat(normalize_iso_date(str(row.get("TxnDate", ""))))
                if booked_day.isoformat() == day:
                    return True
            return False
        if rows in (None, []) and reason in (
            "no bookings found", "no booking found", "no records found", "no record found"
        ):
            return False
        if not (reply.get("Status") is False and reply.get("Reason") == ""
                and reply.keys() == EMPTY_LIST_FIELDS | {"Status", "Reason"}
                and all(reply[k] is None for k in EMPTY_LIST_FIELDS)):
            raise OrderCheckError("订单状态无法确认")
        # Repeat only this unusual, otherwise ambiguous, empty response.
    trace(day, "连续两次确认空订单响应")
    return False


def verify_orders(client, day, stop, *, still_active=None, logged_in=False):
    """Retry only read operations. Before claim, cancellation remains possible."""
    failures = 0
    check_at = now() if logged_in else now() + timedelta(seconds=20)
    while now() < stop:
        phase = "任务状态核对"
        try:
            if still_active and now() >= check_at:
                if not still_active():
                    trace(day, "任务已取消或不再可领取")
                    return None
                check_at = now() + timedelta(seconds=20)
            phase = "登录"
            if not logged_in:
                login = client.login()
                if not isinstance(login, dict) or not ok(login.get("Status")):
                    raise ValueError("登录未确认")
                logged_in = True
            phase = "订单预检"
            previous = has_booking(client, day)
            trace(day, f"预检完成 重试={failures} 同日订单={int(previous)}")
            return previous
        except RETRYABLE as exc:
            failures += 1
            delay = min(60, 5 * (2 ** min(4, (failures - 1) // 3)))
            if failures <= 3 or failures % 10 == 0:
                detail = str(exc) if isinstance(exc, OrderCheckError) else type(exc).__name__
                trace(day, f"{phase}异常 {detail} 次数={failures} 重试间隔={delay}秒")
            if failures == 3 and now() < stop:
                notify(day, f"{phase}连续失败，正在重试，尚未下单。")
            # Bound load on the booking service, including repeated login failures.
            if failures % 3 == 0 or isinstance(exc, SessionExpired):
                logged_in = False
            time.sleep(min(delay, max(0, (stop - now()).total_seconds())))
    trace(day, "预检重试已到截止时间")
    return None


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
    trace(day, f"提交请求 时间={hhmm} 发球台={box}")
    data = client._post(API_URL, {"Type":"GolfNewBooking2", "Input":{
        **fields, "AccountID":client.username, "TotalGuest":3,
        "Golfer2MemberID":"", "Golfer3MemberID":"", "Golfer4MemberID":"",
        "Golfer1Caddy":"", "Golfer2Caddy":"", "Golfer3Caddy":"", "Golfer4Caddy":"",
        "RequireBuggy":False,"IPaddress":CLIENT_IP,"Holes":18}})
    if not isinstance(data, dict):
        raise ValueError("提交返回格式异常")
    rows = data.get("Result") or []
    bid = next((r["BookingID"] for r in (rows if isinstance(rows,list) else [rows])
                if isinstance(r,dict) and r.get("BookingID")),None)
    if ok(data.get("Status")) and data.get("Reason")=="Successful" and bid:
        save(job, "booked", hhmm, box, str(bid), day=day)
        trace(day, f"订场成功 时间={hhmm} 发球台={box}")
    elif (not bid and data.get("Status") in (False, "false", "False", "0", 0)
          and data.get("Reason") and data["Reason"] != "Successful"):
        trace(day, "提交被拒，重新核对订单")
        save(job, "failed", day=day)
        return False
    else:
        trace(day, "提交结果不明确，停止继续提交")
    return True


def attempt(client, job, day, stop):
    course = dict(CourseID="BJ01", TxnDate=day.replace("-","/"))
    started = checked = now()
    scans = errors = 0
    log_at = started

    def clear_to_continue():
        previous = verify_orders(client, day, stop, logged_in=True)
        if previous:
            save(job, "uncertain", day=day)
        return previous is False and now() < stop

    while now() < stop:
        phase = "订单复核"
        try:
            if (now() - checked).total_seconds() >= 60:
                if not clear_to_continue():
                    return
                checked = now()
            scans += 1
            phase = "查早场"
            data = client._post(API_URL, {"Type":"GolfGetTeeTime","Input":course})
            if not isinstance(data, dict):
                raise ValueError("场次响应格式异常")
            if any(k in str(data.get("Reason","")).lower() for k in ("expired","token","relogin","session")):
                phase = "刷新登录"
                client.login()
                raise ValueError("会话已刷新")
            rows = data.get("Result")
            if not ok(data.get("Status")):
                # At 00:00:00 before the club opens slots, GolfGetTeeTime can return
                # Status=false with an empty/null Result. Retry at the fast 0.5s cadence
                # like the Saturday V2 script instead of exponential error backoff.
                if rows in (None, []):
                    slots = []
                else:
                    raise ValueError("未取得场次")
            elif rows is None:
                slots = []
            elif isinstance(rows, list):
                slots = list(candidates(rows, day))
            else:
                raise ValueError("未取得场次")
            if now() >= log_at:
                trace(day, f"扫描轮数={scans} 可选早场={len(slots)}")
                log_at = now() + timedelta(minutes=1)
            for hhmm, box, tee in slots:
                if now() >= stop:
                    return
                fields = dict(**course,Session="Morning",TeeBox=box,TeeTime=tee)
                phase = "查球位"
                status = client._post(API_URL, {"Type":"GolfCheckTeeTimeStatus","Input":{
                    **fields,"UserName":client.username,"IPAddress":CLIENT_IP,"Action":0}})
                if not isinstance(status, dict) or not ok(status.get("Status")):
                    continue
                time.sleep(0.2)
                phase = "提交"
                if submit(client,job,fields,hhmm,box,stop,day=day):
                    return
                # A rejection can also mean the account already has a booking.
                phase = "拒单后复核"
                if not clear_to_continue():
                    return
                checked = now()
            errors = 0
        except RETRYABLE as exc:
            errors += 1
            if errors == 1 or errors % 30 == 0:
                trace(day, f"{phase}异常 {type(exc).__name__} 次数={errors}")
            if json.loads((BASE / (job+".json")).read_text())["status"] != "failed":
                return
            if errors == 3:
                notify(day, f"{phase}连续失败，正在重试。")
        pause = 0.5 if (now()-started).total_seconds() < 180 else 5
        if errors:
            pause = min(30, errors * 2)
        time.sleep(min(pause, max(0, (stop-now()).total_seconds())))
    trace(day, f"抢位窗口结束 共扫描={scans}")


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
        trace(day, f"任务启动 开抢={start.isoformat()} 截止={stop.isoformat()}")

        def active():
            return rpc(sb, "prepare", job) == plan

        previous = verify_orders(client, day, stop, still_active=active)
        # Refresh an early pre-login check just before the opening, not after it.
        refresh_at = start - timedelta(seconds=5)
        if previous is False and now() < refresh_at:
            time.sleep(max(0, (refresh_at-now()).total_seconds()))
            previous = verify_orders(client, day, stop, still_active=active, logged_in=True)
        if now() >= stop:
            notify(day, "已到抢位截止时间，订单预检未完成，未提交。")
            return
        if previous is None:
            return
        while now() < start:
            time.sleep(0.05)
        # Leave the task cancellable during retries. Only the winner may touch a tee.
        # Tolerate brief Mac-ahead-of-DB clock skew or transient RPC hiccup at 00:00:00.
        claimed = False
        skew_until = min(stop, start + timedelta(seconds=3))
        while now() < stop:
            try:
                if rpc(sb, "claim", job) == plan:
                    claimed = True
                    break
            except requests.RequestException as exc:
                trace(day, f"领取任务网络异常 {type(exc).__name__}，重试中")
            if now() >= skew_until:
                break
            time.sleep(0.25)
        if not claimed:
            trace(day, "未领取任务，不提交")
            return
        trace(day, "已领取加场任务")
        save(job, "uncertain" if previous else "failed", day=day)
        try:
            if not previous:
                attempt(client, job, day, stop)
        except Exception as exc:
            trace(day, f"抢位中断 {type(exc).__name__}")
            raise
        finally:
            report(sb, job, day)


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
    try:
        dispatch(sb,job,client)
    except BlockingIOError:
        return  # Another process already holds the job lock.
    except Exception as exc:
        trace("unknown", f"加场进程异常 {type(exc).__name__}")
        service_alert(job, "临时球局")
        raise


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        raise SystemExit("加场任务停止，请核对状态。"+type(error).__name__) from None
