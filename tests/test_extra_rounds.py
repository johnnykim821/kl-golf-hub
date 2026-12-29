"""Synthetic club responses and a fake launchd. No live requests or bookings."""
import json
import plistlib
import tempfile
import unittest
from datetime import timedelta
from pathlib import Path
from unittest.mock import Mock, patch
from uuid import uuid4

import requests
from scripts import booking_sync_worker as worker
from scripts import extra_rounds as extra


class ExtraRoundTests(unittest.TestCase):
    def setUp(self):
        tmp=self.enterContext(tempfile.TemporaryDirectory())
        self.base=Path(tmp)
        self.enterContext(patch.object(extra,"BASE",self.base))
        self.enterContext(patch.object(requests.Session,"request",side_effect=AssertionError("network")))
        self.osascript = self.enterContext(patch.object(extra.subprocess, "run"))
        self.job=str(uuid4())
        self.day="2027-01-01"
        self.open=extra.opening(self.day)
        self.clock=self.open-timedelta(minutes=2)
        self.enterContext(patch.object(extra,"now",lambda:self.clock))
        self.enterContext(patch.object(extra.time,"sleep",self.sleep))
        self.client=Mock(username="mock")
        self.client.login.return_value={"Status":True}
        self.client.get_bookings.return_value=[]
        self.client.booking_response.side_effect = lambda: extra.BukitJalilClient.booking_response(self.client)
        self.plan={"date":self.day,"stop":"2026-12-29T23:58:00"}
        self.events=[]
        self.sb=Mock(bot_secret="fake")
        self.sb.rpc.side_effect=self.rpc
        self.reply={"Status":True,"Reason":"Successful","Result":[{"BookingID":"private"}]}
        self.client._post.side_effect=self.post
        self.attempts=[]
        self.submissions=[]
        self.claim=True

    def rpc(self,name,args):
        self.assertEqual(name,"kl_extra_worker")
        self.events.append(args)
        act=args['p_action']
        if act=="claim":
            self.assertGreaterEqual(self.clock,self.open)
            return self.plan if self.claim else False
        if act=="prepare":
            return self.plan
        return True

    def sleep(self,s):
        self.clock+=timedelta(seconds=s)

    def post(self,url,payload):
        if payload["Type"]=="GolfGetBooking":
            self.assertEqual(payload["Input"],{"AccountID":"mock","BookingID":"","ChitID":""})
            return {"Status":True,"Result":self.client.get_bookings.return_value}
        self.assertGreaterEqual(self.clock,self.open)
        data=payload["Input"]
        self.assertEqual(data["TxnDate"],"2027/01/01")
        def slot(t,b):
            return dict(Session="Morning",TeeTime="1899-12-30T"+t+":00",TeeBox=b,Status="N")
        if payload["Type"]=="GolfGetTeeTime":
            return {"Status":True,"Result":[slot("07:15",1),slot("07:33",10),slot("07:33",1),slot("13:00",1)]}
        if payload["Type"]=="GolfCheckTeeTimeStatus":
            self.attempts.append((data["TeeTime"][11:16],data["TeeBox"]))
            return {"Status":len(self.attempts)>1}
        self.assertEqual(payload["Type"],"GolfNewBooking2")
        self.assertEqual(data["TotalGuest"],3)
        self.assertEqual(data["AccountID"],"mock")
        self.assertEqual(data["Golfer2MemberID"],"")
        self.assertEqual(json.loads((self.base/(self.job+".json")).read_text())["status"],"uncertain")
        self.submissions.append(data)
        if self.reply is None:
            raise requests.Timeout()
        return self.reply

    def execute(self):
        extra.dispatch(self.sb,self.job,self.client)

    @staticmethod
    def empty_account():
        return dict(Status=False, Reason="", Result=None, ResultDetail=None, Aging=None,
                    Ads=None, Outlet=None, Order=None, MenuGroup=None, GuestType=None,
                    Modifier=None, MenuItemGuestType=None, ItemModifier=None, Url=None, Token=None)

    def test_authenticated_empty_account_requires_second_read(self):
        self.client.booking_response.side_effect = None
        self.client.booking_response.return_value = self.empty_account()
        self.execute()
        self.assertEqual(self.client.booking_response.call_count, 4)  # early + final checks
        self.assertEqual(len(self.submissions), 1)
        self.assertEqual(self.events[-1]['p_action'], 'booked')
        self.osascript.assert_not_called()

    def test_second_read_finds_existing_booking(self):
        self.client.booking_response.side_effect = [
            self.empty_account(), {"Status":True, "Result":[{"TxnDate":"2027/01/01"}]}
        ]
        self.execute()
        self.assertFalse(self.attempts)
        self.assertEqual(self.events[-1]['p_action'], 'uncertain')
        self.osascript.assert_called_once()

    def test_manual_booking_during_countdown(self):
        self.client.booking_response.side_effect = [
            {"Status":True, "Result":[]}, {"Status":True, "Result":[{"TxnDate":self.day}]}
        ]
        self.execute()
        self.assertFalse(self.attempts)
        self.assertEqual(self.events[-1]['p_action'], 'uncertain')

    def test_rejection_rechecks_before_trying_another_slot(self):
        self.reply = {"Status":False, "Reason":"Rejected"}
        self.client.booking_response.side_effect = [
            {"Status":True,"Result":[]}, {"Status":True,"Result":[]},
            {"Status":True,"Result":[{"TxnDate":self.day}]}
        ]
        self.execute()
        self.assertEqual(len(self.submissions), 1)
        self.assertEqual(self.events[-1]["p_action"], "uncertain")

    def test_expired_session_with_empty_list_requires_login(self):
        self.client.booking_response.side_effect = [
            {"Status":True,"Result":[],"Reason":"Session expired"},
            {"Status":True,"Result":[{"TxnDate":self.day}]}
        ]
        self.execute()
        self.assertEqual(self.client.login.call_count, 2)
        self.assertFalse(self.attempts)
        self.assertEqual(self.events[-1]["p_action"], "uncertain")

    def test_sync_outage_replays_report_only(self):
        self.sb.rpc.side_effect = [self.plan, self.plan, self.plan, requests.Timeout()]
        with self.assertRaises(requests.Timeout):
            self.execute()
        self.osascript.assert_called_once()
        self.sb.rpc.side_effect = [[dict(id=self.job,date=self.day,status="running")],True]
        extra.sync_jobs(self.sb)
        self.assertEqual(self.sb.rpc.call_args.args[1]["p_action"], "booked")
        self.assertEqual(len(self.submissions), 1)

    def test_no_slots_notifies_at_deadline(self):
        self.clock = self.open
        self.plan["stop"] = "2026-12-29T00:00:02"
        self.client._post.side_effect = lambda url,payload: {"Status":True,"Result":[]}
        self.execute()
        self.assertEqual(self.events[-1]["p_action"], "failed")
        self.osascript.assert_called_once()

    def test_invalid_preflight_recovers_after_opening_no_sensitive_logs(self):
        self.clock = self.open - timedelta(seconds=7)
        self.client.booking_response.side_effect = [
            {"Status":False,"Reason":"Object reference not set to an instance of an object."},
            requests.Timeout("never-print"),
            {"Status":False,"Reason":"","Result":None},
            {"Status":True,"Result":[{"TxnDate":"invalid"}]},
            {"Status":True,"Result":None},
            {"Status":False,"Reason":"No bookings found."},
        ]
        self.execute()
        self.assertGreater(self.clock, self.open)
        self.assertEqual(self.events[-1]['p_action'], 'booked')
        self.assertEqual(len(self.submissions), 1)
        self.osascript.assert_called_once()
        log = (self.base / f"booking-{self.day}.log").read_text()
        self.assertIn("重试=5", log)
        self.assertIn("订场成功", log)
        for secret in ("private","never-print","mock","fake","Object reference",self.job):
            self.assertNotIn(secret, log + str(self.osascript.call_args))

    def test_persistent_error_stops_at_deadline_without_claim(self):
        self.clock = self.open
        self.plan["stop"] = "2026-12-29T00:00:45"
        self.client.booking_response.side_effect = None
        self.client.booking_response.return_value = dict(self.empty_account(), Error="failed")
        self.execute()
        self.assertEqual(self.clock, self.open+timedelta(seconds=45))
        self.assertFalse(self.attempts)
        self.assertGreater(self.client.booking_response.call_count, 3)
        self.assertTrue(all(ev["p_action"] == "prepare" for ev in self.events))
        self.assertEqual(self.osascript.call_count, 2)

    def test_retry_respects_cancellation(self):
        self.client.login.side_effect = RuntimeError("secret")
        self.sb.rpc.side_effect = [self.plan, False]
        self.execute()
        self.assertLess(self.clock, self.open)
        self.assertFalse(self.attempts)
        self.client.booking_response.assert_not_called()

    def test_duplicate_guard_checks_local_ledger(self):
        extra.save("previous", "booked", "07:33", "1", "private", self.day)
        self.execute()
        self.assertFalse(self.attempts)
        self.assertEqual(self.events[-1]["p_action"], "uncertain")

    def test_notification_failure_does_not_change_outcome(self):
        self.osascript.side_effect = OSError()
        self.reply = None
        self.execute()
        self.execute()
        self.assertEqual(len(self.submissions), 1)
        self.assertEqual(self.events[-2]['p_action'], 'uncertain')
        self.assertIn("系统通知发送失败", (self.base / f"booking-{self.day}.log").read_text())

    def test_success_and_replay(self):
        self.execute()
        self.execute()
        self.assertEqual(self.attempts,[("07:33","1"),("07:33","10")])
        self.assertEqual(len(self.submissions),1)
        result=self.events[-2]
        self.assertEqual((result['p_action'],result["p_time"],result["p_box"]),("booked","07:33","10"))
        self.assertNotIn("private",str(self.events))

    def test_timeout_stops_and_reports(self):
        self.reply=None
        self.execute()
        self.assertEqual(self.events[-1]['p_action'],"uncertain")
        self.assertEqual(len(self.submissions),1)

    def test_cancel_during_prelogin(self):
        self.claim=False
        self.execute()
        self.assertEqual(self.events[-1]['p_action'],"claim")
        self.assertFalse(self.attempts)

    def test_cancel_before_prepare(self):
        self.sb.rpc.side_effect=None
        self.sb.rpc.return_value=False
        self.execute()
        self.client.login.assert_not_called()

    def test_existing_order(self):
        self.client.get_bookings.return_value=[{"TxnDate":"2027-01-01T00:00:00"}]
        self.execute()
        self.assertEqual(self.events[-1]['p_action'],"uncertain")
        self.assertFalse(self.attempts)

    def test_schedule_and_cancel(self):
        self.clock-=timedelta(days=1)
        self.sb.rpc.side_effect=[[dict(id=self.job,date=self.day,status="pending")],True,[]]
        with patch.object(extra,"launch") as launch:
            launch.side_effect=[Mock(returncode=1)]+[Mock(returncode=0) for _ in range(4)]
            extra.sync_jobs(self.sb)
            path=next(self.base.glob("*.plist"))
            spec=plistlib.loads(path.read_bytes())
            self.assertEqual(spec["StartCalendarInterval"],dict(Month=12,Day=28,Hour=23,Minute=58))
            self.assertNotIn("fake",str(spec))
            self.assertEqual(self.sb.rpc.call_args.args[1]["p_action"],"ack")
            extra.sync_jobs(self.sb)
            self.assertFalse(path.exists())
            self.assertEqual(launch.call_args.args[0],"bootout")

    def test_recovery_skips_running_process(self):
        self.sb.rpc.side_effect=None
        self.sb.rpc.return_value=[dict(id=self.job,date=self.day,status="running")]
        with extra.lock(self.job):
            extra.sync_jobs(self.sb)
            self.assertEqual(self.sb.rpc.call_count,1)
        extra.sync_jobs(self.sb)
        self.assertEqual(self.sb.rpc.call_args.args[1]["p_action"],"uncertain")

    def test_regular_worker_still_polls(self):
        with patch("extra_rounds.sync_jobs",side_effect=RuntimeError()), patch.object(worker,"log"):
            self.sb.pull_pending_tasks.return_value=[]
            worker.run_cycle(sb=self.sb,bj_username="",bj_password="",alias_map={},
                             log_path=self.base/"absent",force_sync_log=False)
            self.sb.pull_pending_tasks.assert_called_once()

    def test_saturday_and_late(self):
        with self.assertRaises(ValueError):
            extra.opening("2027-01-02")
        self.clock=self.open+timedelta(hours=1)
        self.execute()
        self.assertEqual(self.events[-1]['p_action'],"booked")
        self.assertEqual(extra.local_booking_id(self.day),"private")

    def test_local_booking_id_legacy_and_status_filtering(self):
        (self.base/"failed.json").write_text(json.dumps(dict(status="failed",bid="01012027-001",day="2027-01-01")))
        (self.base/"legacy.json").write_text(json.dumps(dict(status="booked",bid="01012027-009")))
        self.assertEqual(extra.local_booking_id("2027-01-01"),"01012027-009")
        self.assertIsNone(extra.local_booking_id("2027-01-02"))

    def test_pull_pending_extra_tasks_filters_and_skips_state_when_idle(self):
        sb=worker.SupabaseBotClient("https://example.supabase.co","anon","secret")
        calls=[]
        def fake_rpc(name,payload):
            calls.append(name)
            if name=="kl_extra_games":
                return {"online":True,"rounds":[{"date":"2027-01-01","status":"scheduled","teeTime":""}]}
            raise AssertionError("kl_get_state should not be called when no extra round has teeTime")
        with patch.object(sb,"rpc",side_effect=fake_rpc):
            self.assertEqual(sb.pull_pending_extra_tasks(),[])
        self.assertEqual(calls,["kl_extra_games"])

        def fake_rpc_booked(name,payload):
            if name=="kl_extra_games":
                return {"online":True,"rounds":[
                    {"date":"2027-01-01","status":"booked","teeTime":"07:33"},
                    {"date":"2027-01-02","status":"booked","teeTime":"07:33"},
                    {"date":"2026-12-26","status":"booked","teeTime":"07:33"},
                ]}
            self.assertEqual(name,"kl_get_state")
            return {"weeklyBookings":[
                {"playDate":"2027-01-01","bookingId":"","teeTime":"07:33","editStatus":"pending","selectedPartners":["adx","jhm"],"requireBuggy":False},
                {"playDate":"2027-01-02","bookingId":"","teeTime":"07:33","editStatus":"pending","selectedPartners":["adx"]},
                {"playDate":"2026-12-26","bookingId":"","teeTime":"07:33","editStatus":"pending","selectedPartners":["adx"]},
                {"playDate":"2027-01-03","bookingId":"03012027-001","teeTime":"07:33","editStatus":"pending","selectedPartners":["adx"]},
            ]}
        with patch.object(sb,"rpc",side_effect=fake_rpc_booked):
            tasks=sb.pull_pending_extra_tasks()
        self.assertEqual(tasks,[{
            "playDate":"2027-01-01","bookingId":"","selectedPartners":["adx","jhm"],
            "requireBuggy":False,"isExtraRound":True,
        }])

    def test_execute_extra_edit_uses_private_id_without_leaking(self):
        extra.save(self.job,"booked","07:33","10","01012027-008",day="2027-01-01")
        fake_client=Mock()
        fake_client.get_bookings.return_value=[{
            "BookingID":"01012027-008","CourseID":"BJ01","TxnDate":"2027-01-01T00:00:00",
            "Session":"Morning","TeeBox":"10","TeeTime":"1899-12-30T07:33:00","Hole":18,
        }]
        header={"CourseID":"BJ01","BookingDate":"2027-01-01T00:00:00","Session":"Morning",
                "TeeBox":"10","TeeTime":"1899-12-30T07:33:00","Hole":18,"Pax":3,"RequireBuggy":False}
        players=[
            {"Counter":1,"GuestType":"Member","MemberNo":"BJ6052-N","Name":"JMH"},
            {"Counter":2,"GuestType":"Member","MemberNo":"BJ0576-N","Name":"ADX"},
            {"Counter":3,"GuestType":"Member","MemberNo":"BJ2835-N","Name":"JHM"},
        ]
        fake_client.get_booking_detail.side_effect=[(header,[]),(header,players)]
        fake_client.set_slot_lock.return_value={"Status":True}
        fake_client.edit_booking.return_value={"Status":True,"Reason":"Successful"}
        sb=Mock()
        with patch.object(worker,"BukitJalilClient",return_value=fake_client), patch.object(worker,"log"):
            worker.execute_edit_task(
                {"playDate":"2027-01-01","bookingId":"","selectedPartners":["adx","jhm"],"requireBuggy":False,"isExtraRound":True},
                bj_username="BJ6052-N",bj_password="pw",
                alias_map={"jmh":"BJ6052-N","adx":"BJ0576-N","jhm":"BJ2835-N"},sb=sb,
            )
        fake_client.edit_booking.assert_called_once()
        self.assertEqual(fake_client.edit_booking.call_args.kwargs["booking_id"],"01012027-008")
        self.assertEqual(fake_client.edit_booking.call_args.kwargs["partner_member_ids"],["BJ0576-N","BJ2835-N"])
        self.assertEqual(sb.report_sync.call_count,2)
        first,final=sb.report_sync.call_args_list
        self.assertEqual(first.kwargs["edit_status"],"running")
        self.assertEqual(final.kwargs["edit_status"],"synced")
        self.assertEqual(final.kwargs["booking_id"],"")
        self.assertNotIn("01012027-008",final.kwargs["edit_message"])
        self.assertIn("JMH / ADX / JHM",final.kwargs["edit_message"])

    def test_execute_extra_edit_falls_back_by_date_and_redacts_errors(self):
        fake_client=Mock()
        fake_client.get_bookings.return_value=[
            {"BookingID":"01012027-002","TxnDate":"2027-01-01T00:00:00"},
            {"BookingID":"01012027-003","TxnDate":"2027-01-01T00:00:00"},
        ]
        sb=Mock()
        with patch.object(worker,"BukitJalilClient",return_value=fake_client), patch.object(worker,"log"):
            worker.execute_edit_task(
                {"playDate":"2027-01-01","bookingId":"","selectedPartners":["adx"],"requireBuggy":False,"isExtraRound":True},
                bj_username="BJ6052-N",bj_password="pw",
                alias_map={"jmh":"BJ6052-N","adx":"BJ0576-N"},sb=sb,
            )
        final=sb.report_sync.call_args_list[-1].kwargs
        self.assertEqual(final["edit_status"],"failed")
        self.assertEqual(final["booking_id"],"")
        self.assertNotIn("01012027-002",final["edit_message"])
        self.assertNotIn("01012027-003",final["edit_message"])

    def test_extra_edit_never_touches_saturday_and_isolated_in_cycle(self):
        sb=Mock()
        with patch.object(worker,"BukitJalilClient") as cli, patch.object(worker,"log"):
            worker.execute_edit_task(
                {"playDate":"2027-01-02","bookingId":"","selectedPartners":["adx"],"isExtraRound":True},
                bj_username="BJ6052-N",bj_password="pw",
                alias_map={"jmh":"BJ6052-N","adx":"BJ0576-N"},sb=sb,
            )
        cli.assert_not_called()
        sb.report_sync.assert_not_called()

        with patch("extra_rounds.sync_jobs"), patch.object(worker,"log"):
            sb.pull_pending_tasks.return_value=[]
            sb.pull_pending_extra_tasks.side_effect=RuntimeError("offline")
            worker.run_cycle(sb=sb,bj_username="",bj_password="",alias_map={},
                             log_path=self.base/"absent",force_sync_log=False)
            sb.pull_pending_tasks.assert_called_once()

    def test_empty_teetime_before_open_uses_fast_retry_not_error_backoff(self):
        self.clock = self.open
        calls = 0
        def slow_open(url, payload):
            nonlocal calls
            if payload["Type"] == "GolfGetTeeTime":
                calls += 1
                if calls <= 2:
                    return {"Status": False, "Reason": "", "Result": None}
            return self.post(url, payload)
        self.client._post.side_effect = slow_open
        self.execute()
        self.assertEqual(calls, 3)
        self.assertEqual(self.events[-1]["p_action"], "booked")
        # Two 0.5s fast retries + 0.2s lock delay = ~1.2s, never 2s+4s error backoff.
        self.assertLess((self.clock - self.open).total_seconds(), 2.0)
        self.osascript.assert_not_called()

    def test_execute_edit_redacts_member_ids_and_explains_same_day_conflict(self):
        fake_client = Mock()
        fake_client.get_bookings.return_value = [{
            "BookingID": "01012027-011", "CourseID": "BJ01", "TxnDate": "2027-01-01T00:00:00",
            "Session": "Morning", "TeeBox": "1", "TeeTime": "1899-12-30T07:51:00", "Hole": 18,
        }]
        header = {"CourseID": "BJ01", "BookingDate": "2027-01-01T00:00:00", "Session": "Morning",
                  "TeeBox": "1", "TeeTime": "1899-12-30T07:51:00", "Hole": 18, "Pax": 3, "RequireBuggy": False}
        fake_client.get_booking_detail.return_value = (header, [])
        fake_client.set_slot_lock.return_value = {"Status": True}
        fake_client.edit_booking.return_value = {
            "Status": False, "Reason": "Member number BJ2835-N have booking in the same day."
        }
        sb = Mock()
        with patch.object(worker, "BukitJalilClient", return_value=fake_client), patch.object(worker, "log"):
            worker.execute_edit_task(
                {"playDate": "2027-01-01", "bookingId": "", "selectedPartners": ["adx", "jhm", "csl"],
                 "requireBuggy": False, "isExtraRound": True},
                bj_username="BJ6052-N", bj_password="pw",
                alias_map={"jmh": "BJ6052-N", "adx": "BJ0576-N", "jhm": "BJ2835-N", "csl": "BJ5982-N"},
                sb=sb,
            )
        final = sb.report_sync.call_args_list[-1].kwargs
        self.assertEqual(final["edit_status"], "failed")
        self.assertNotIn("BJ2835-N", final["edit_message"])
        self.assertNotIn("01012027-011", final["edit_message"])
        self.assertIn("JHM 当天在球场已有其他订单", final["edit_message"])

    def test_claim_tolerates_brief_clock_skew_at_midnight(self):
        claims = 0
        def skewed_rpc(name, args):
            nonlocal claims
            if args["p_action"] == "claim":
                claims += 1
                if claims == 1:
                    return False  # DB clock still 100ms before 00:00:00
                if claims == 2:
                    raise requests.Timeout()
            return self.rpc(name, args)
        self.sb.rpc.side_effect = skewed_rpc
        self.execute()
        self.assertEqual(claims, 3)
        self.assertEqual(self.events[-1]["p_action"], "booked")
        self.assertEqual(len(self.submissions), 1)
        self.assertLess((self.clock - self.open).total_seconds(), 2.0)

    def test_manual_only_booking_is_never_pulled_or_edited_by_worker(self):
        sb = worker.SupabaseBotClient("https://example.supabase.co", "anon", "secret")
        def fake_rpc(name, payload):
            if name == "kl_extra_games":
                return {"online": True, "rounds": [{"date": "2027-01-01", "status": "booked", "teeTime": "07:33"}]}
            return {"weeklyBookings": [{
                "playDate": "2027-01-01", "bookingId": "", "teeTime": "07:33",
                "editStatus": "pending", "manualOnly": True,
                "selectedPartners": ["jhm", "adx", "csl", "lmz"], "requireBuggy": False,
            }]}
        with patch.object(sb, "rpc", side_effect=fake_rpc):
            self.assertEqual(sb.pull_pending_extra_tasks(), [])

        mock_sb = Mock()
        with patch.object(worker, "BukitJalilClient") as cli, patch.object(worker, "log"):
            worker.execute_edit_task(
                {"playDate": "2027-01-01", "bookingId": "", "selectedPartners": ["jhm", "adx"],
                 "manualOnly": True, "isExtraRound": True},
                bj_username="BJ6052-N", bj_password="pw",
                alias_map={"jmh": "BJ6052-N", "jhm": "BJ2835-N", "adx": "BJ0576-N"},
                sb=mock_sb,
            )
        cli.assert_not_called()
        mock_sb.report_sync.assert_not_called()
