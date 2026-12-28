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
        self.job=str(uuid4())
        self.day="2027-01-01"
        self.open=extra.opening(self.day)
        self.clock=self.open-timedelta(minutes=2)
        self.enterContext(patch.object(extra,"now",lambda:self.clock))
        self.enterContext(patch.object(extra.time,"sleep",self.sleep))
        self.client=Mock(username="mock")
        self.client.login.return_value={"Status":True}
        self.client.get_bookings.return_value=[]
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
