"""Unit tests for Saturday skip cache, live guard, and worker isolation. No live requests."""
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import Mock, patch

import requests
from scripts import booking_sync_worker as worker
from scripts import saturday_guard as guard

KL = timezone(timedelta(hours=8))


class SaturdaySkipTests(unittest.TestCase):
    def setUp(self):
        tmp = self.enterContext(tempfile.TemporaryDirectory())
        self.base = Path(tmp)
        self.cache = self.base / "skipped_saturdays.json"
        self.enterContext(patch.object(guard, "CACHE_PATH", self.cache))
        self.enterContext(patch.object(requests.Session, "request", side_effect=AssertionError("network")))

    def test_next_saturday_matches_v2_script(self):
        self.assertEqual(guard.next_saturday_iso(datetime(2026, 12, 29, 23, 58, tzinfo=KL)), "2027-01-02")
        self.assertEqual(guard.next_saturday_iso(datetime(2026, 12, 30, 0, 1, tzinfo=KL)), "2027-01-02")
        self.assertEqual(guard.next_saturday_iso(datetime(2027, 1, 2, 7, 0, tzinfo=KL)), "2027-01-09")
        self.assertEqual(guard.next_saturday_iso(datetime(2027, 1, 3, 12, 0, tzinfo=KL)), "2027-01-09")

    def test_cache_filters_non_saturdays_and_handles_corrupt_file(self):
        guard.save_cache(["2027-01-01", "2027-01-02", "2027-01-09", "2027-01-02", "bad"])
        self.assertEqual(guard.load_cache(), {"2027-01-02", "2027-01-09"})
        self.cache.write_text("{corrupt", encoding="utf-8")
        self.assertEqual(guard.load_cache(), set())

    def test_sync_skipped_saturdays_writes_cache(self):
        sb = Mock()
        sb.rpc.return_value = ["2027-01-16", "2027-01-23", "2027-01-15"]
        days = guard.sync_skipped_saturdays(sb)
        self.assertEqual(days, ["2027-01-16", "2027-01-23"])
        self.assertEqual(guard.load_cache(), {"2027-01-16", "2027-01-23"})

    def test_live_cloud_overrides_stale_cache(self):
        guard.save_cache(["2027-01-02"])
        resp = Mock(ok=True)
        resp.json.return_value = ["2027-01-09"]
        with patch.object(guard.requests, "post", return_value=resp):
            skip, source = guard.should_skip_saturday(
                "2027-01-02", base_url="https://example.supabase.co", anon_key="anon"
            )
            self.assertEqual((skip, source), (False, "cloud"))
            self.assertEqual(guard.load_cache(), {"2027-01-09"})

    def test_falls_back_to_cache_when_cloud_fails(self):
        guard.save_cache(["2027-01-16"])
        with patch.object(guard.requests, "post", side_effect=requests.Timeout()):
            self.assertEqual(
                guard.should_skip_saturday("2027-01-16", base_url="https://example.supabase.co", anon_key="anon"),
                (True, "cache"),
            )
            self.assertEqual(
                guard.should_skip_saturday("2027-01-23", base_url="https://example.supabase.co", anon_key="anon"),
                (False, "cache"),
            )

    def test_main_skips_or_execs_booking_command(self):
        with patch.object(guard, "load_env_files"), patch.object(guard, "log"), patch.object(
            guard, "should_skip_saturday", return_value=(True, "cloud")
        ), patch.object(guard.os, "execv") as execv:
            rc = guard.main(["--date", "2027-01-16", "--", "/usr/bin/python3", "book.py"])
            self.assertEqual(rc, 0)
            execv.assert_not_called()

        with patch.object(guard, "load_env_files"), patch.object(guard, "log"), patch.object(
            guard, "should_skip_saturday", return_value=(False, "cloud")
        ), patch.object(guard.os, "execv") as execv:
            rc = guard.main(["--date", "2027-01-23", "--", "/usr/bin/python3", "book.py"])
            self.assertEqual(rc, 0)
            execv.assert_called_once_with("/usr/bin/python3", ["/usr/bin/python3", "book.py"])

    def test_worker_cycle_unaffected_if_skip_sync_fails(self):
        sb = Mock()
        sb.pull_pending_tasks.return_value = []
        sb.pull_pending_extra_tasks.return_value = []
        with patch("extra_rounds.sync_jobs"), patch(
            "saturday_guard.sync_skipped_saturdays", side_effect=RuntimeError("not installed")
        ), patch.object(worker, "log"):
            worker.run_cycle(
                sb=sb,
                bj_username="",
                bj_password="",
                alias_map={},
                log_path=self.base / "absent",
                force_sync_log=False,
            )
            sb.pull_pending_tasks.assert_called_once()
