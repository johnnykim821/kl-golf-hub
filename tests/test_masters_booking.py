"""用临时日志和内存 RPC 检查年终赛分组，禁止连接真实球场或数据库。"""
import json
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import Mock, patch

from scripts import booking_sync_worker as worker

START = "启动年终赛双组，目标日期: 2026/12/26\n"
JMH = "预约大获成功！时间: 1899-12-30T07:33:00 (TeeBox: 10), 订单号: 26122026-001\n"
LMZ = "LMZ 预约成功！时间: 1899-12-30T07:39:00 (TeeBox: 10), 订单号: 26122026-002\n"
JAN = "预约大获成功！时间: 1899-12-30T07:45:00 (TeeBox: 1), 订单号: 02012027-003\n"


class MastersBookingTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "booking.log"
        self.sb = Mock(spec=worker.SupabaseBotClient)
        self.enterContext(patch.object(worker, "LOG_SYNC_STATE_PATH", self.path.with_suffix(".json")))
        self.enterContext(patch.object(worker, "datetime")).now.return_value = datetime(2026, 12, 23)
        self.enterContext(patch.object(worker, "log"))
        self.club = self.enterContext(patch.object(worker, "BukitJalilClient"))

    def sync(self, lines):
        with self.path.open("a") as f:
            f.write(lines)
        worker.sync_from_booking_log(log_path=self.path, sb=self.sb)
        self.club.assert_not_called()

    def test_incremental_pair_then_next_saturday(self):
        self.sync(START + "尝试双锁 Tee 10  JMH 07:33 / LMZ 07:39\n")
        self.sb.report_sync.assert_not_called()
        self.sync(JMH)
        self.assertEqual(self.sb.report_sync.call_args.kwargs["pax"], 3)
        self.sync(LMZ)
        result = self.sb.report_sync.call_args.kwargs
        self.assertEqual(result["play_date"], "2026-12-26")
        self.assertEqual(result["pax"], 6)
        self.assertNotIn("26122026-", json.dumps(result))
        self.assertEqual([(p["squadMemberId"], p["flight"]) for p in result["synced_players"]], [
            ("jmh", {"teeTime": "07:33", "teeBox": "10"}),
            ("lmz", {"teeTime": "07:39", "teeBox": "10"}),
        ])
        self.sync(LMZ + "双组完成\n")
        self.assertEqual(self.sb.report_sync.call_count, 2)
        self.sync(JAN)
        self.assertEqual(self.sb.report_sync.call_count, 3)
        regular = self.sb.report_sync.call_args.kwargs
        self.assertEqual(regular["play_date"], "2027-01-02")
        self.assertEqual(regular["booking_id"], "02012027-003")
        self.assertEqual(regular["tee_time"], "07:45")

    def test_replay_protected_by_server(self):
        self.sb.report_sync.return_value = {"skipped": True}
        self.sync(JAN)
        self.sync("log updated\n")
        self.sb.report_sync.assert_called_once()
        worker.log.assert_called_once_with("保留网站已有球局，跳过旧抢坑记录: 2027-01-02")

    def test_only_second_then_first(self):
        self.sync(START + LMZ)
        players = self.sb.report_sync.call_args.kwargs["synced_players"]
        self.assertEqual([p["squadMemberId"] for p in players], ["lmz"])
        self.sync(JMH)
        self.assertEqual(self.sb.report_sync.call_args.kwargs["pax"], 6)

    def test_duplicate_order_does_not_confirm_pair(self):
        self.sync(START + JMH + LMZ.replace("-002", "-001"))
        self.assertEqual(self.sb.report_sync.call_args.kwargs["pax"], 3)

    def test_legacy_queued_edit_cannot_change_event(self):
        worker.execute_edit_task(
            {"playDate": "2026-12-26", "bookingId": "26122026-001"},
            sb=self.sb, bj_username="", bj_password="", alias_map={},
        )
        self.club.assert_not_called()
        self.assertEqual(self.sb.report_sync.call_args.kwargs["edit_status"], "failed")
