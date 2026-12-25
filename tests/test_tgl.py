"""Offline tests for the official TGL standings, fixtures and results feeds."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import tgl


def page(kind, **fields):
    block = dict(__typename=kind, **fields)
    data = {"props": {"pageProps": {"pageData": {"page": {"content": [{}, block]}}}}}
    return '<script id="__NEXT_DATA__" type="application/json">' + json.dumps(data) + '</script>'


def table(year, played=0):
    rows = [dict(rank=1, teamName=code + " Club", abbreviation=code, matchCount=played,
                 matchesWon=played if code == "AA" else 0, matchesLost=0,
                 overtimesLost=played if code == "BB" else 0,
                 points=played * (2 if code == "AA" else 1), holesWon=0) for code in ("AA", "BB")]
    return dict(time=f"{year}-01-01T18:00:00Z", standings=rows)


def board(current):
    return page("StandingsWithGlossary", standingsSeasons=dict(
        activeSeasonId=5, seasons=[dict(id=5, year=2026), dict(id=6, year=2027)]),
        content={"5": table(2026, 1), "6": current})


def fixtures(*rows, results=False):
    schedule = {"Final" if results else "combined": {"Sunday": rows}}
    return page("ScheduleAndResults", initialScheduleContent=dict(
        seasonYear=2027, content=dict(schedule=schedule)))


def match(mid, final=False):
    return dict(matchId=mid, startTime="2026-12-27T18:00:00.000000Z", startDate="2026-12-27",
                matchStatus="Closed" if final else "Upcoming", matchType="Regular",
                teams=[dict(teamCode="AA", score=5), dict(teamCode="BB", score=0)])


class TglTest(unittest.TestCase):
    def setUp(self):
        block = tgl.module(tgl.page_data(board(table(2027))), "StandingsWithGlossary")
        self.seasons = tgl.standings(block, [])

    def test_season_rollover_and_overtime(self):
        current, past = self.seasons
        self.assertEqual([current["year"], past["year"]], [2027, 2026])
        self.assertEqual(current["asOf"], "2027-01-02")
        self.assertEqual(current["teams"][0]["played"], 0)
        self.assertEqual(past["teams"][1]["otLost"], 1)
        self.assertEqual(past["teams"][1]["points"], 1)

    def test_myt_and_unconfirmed_dates(self):
        tgl.add_matches(fixtures(match(1), dict(match(2), startTime=None)), self.seasons, False)
        matches = {m["id"]: m for m in self.seasons[0]["matches"]}
        self.assertEqual(matches[1]["start"], "2026-12-28T02:00+08:00")
        self.assertEqual(matches[2]["dateET"], "2026-12-27")
        self.assertNotIn("start", matches[2])
        self.assertEqual(self.seasons[1]["matches"], [])

    def test_results_supersede_stale_schedule(self):
        for _ in range(2):
            tgl.add_matches(fixtures(match(1), match(2)), self.seasons, False)
            tgl.add_matches(fixtures(match(1, True), results=True), self.seasons, True)
        matches = self.seasons[0]["matches"]
        self.assertEqual(len(matches), 2)
        self.assertEqual(matches[0]["score"], [5, 0])
        self.assertNotIn("score", matches[1])

    def test_bad_feed_does_not_erase_or_mix_snapshots(self):
        tgl.add_matches(fixtures(match(1)), self.seasons, False)
        data = dict(tgl=deepcopy(self.seasons))
        bad = table(2027)
        bad["standings"].pop()
        for invalid in [None, "<html/>", board(bad)]:
            with self.subTest(invalid=bool(invalid)):
                def fetch(url):
                    if url.endswith("/standings"):
                        return invalid
                    if url.endswith("/schedule"):
                        return fixtures(match(2), dict(match(3), teams=[]))
                    return None
                tgl.sync_league(data, fetch, "tgl")
                self.assertEqual(data["tgl"], self.seasons)

    def test_results_failure_does_not_block_standings(self):
        data = dict(tgl=self.seasons)
        tgl.sync_league(data, lambda u: board(table(2027, 1)) if u.endswith("/standings") else None, "tgl")
        self.assertEqual(data["tgl"][0]["teams"][0]["points"], 2)

    def test_only_current_roster_and_no_duplicates_or_wrong_team(self):
        html = tgl.page_data(board(table(2027)))
        block = tgl.module(html, "StandingsWithGlossary")
        block["standingsSeasons"]["currentSeasonId"] = 6
        people = html["playersFeedData"] = {}
        rows = block["content"]["6"]["standings"]
        for row in rows:
            code = row["teamId"] = row["abbreviation"]
            row["team"] = {"players": []}
            for i in range(5):
                pid = code + str(i)
                people[pid] = dict(firstName="Demo", lastName=pid, country="USA", teamId=code)
                row["team"]["players"].append(dict(playerId=pid))

        def read(previous=None):
            return tgl.current_roster(html, block, self.seasons[0], previous)

        previous = read()
        self.assertEqual(previous["year"], 2027)
        self.assertEqual(previous["teams"]["AA"][0], dict(name="Demo AA0", country="USA"))
        people["AA0"]["teamId"] = "BB"
        with self.assertRaises(ValueError):
            read()
        people["AA0"]["teamId"] = "AA"
        members = rows[0]["team"]["players"]
        members.pop()
        with self.assertRaises(ValueError):
            read(previous)
        members.append(members[0])
        with self.assertRaises(ValueError):
            read()
        block["standingsSeasons"]["currentSeasonId"] = 5
        with self.assertRaises(ValueError):
            read()

    def test_missing_roster_does_not_erase_saved_roster_or_block_scores(self):
        roster = dict(year=2027, teams={"AA": [dict(name="Demo One", country="USA")]})
        data = dict(tgl=self.seasons, tglRoster=deepcopy(roster))
        tgl.sync_league(data, lambda u: board(table(2027, 1)) if u.endswith("/standings") else None, "tgl")
        self.assertEqual(data["tglRoster"], roster)
        self.assertEqual(data["tgl"][0]["teams"][0]["points"], 2)

    def test_combined_results_are_isolated_and_preserve_playoffs(self):
        data = {"tgl": deepcopy(self.seasons), "wtgl": deepcopy(self.seasons)}
        final = dict(match(290, True), matchType="Championship")
        tgl.add_matches(fixtures(final, results=True), data["wtgl"], True)
        combined = fixtures(match(1, True), match(2))
        for _ in range(2):
            tgl.sync_tgl(data, lambda url: combined if url.startswith("https://wtglgolf.com/") else None)
        self.assertEqual(data["tgl"], self.seasons)
        rows = {m["id"]: m for m in data["wtgl"][0]["matches"]}
        self.assertEqual(set(rows), {1, 2, 290})
        self.assertEqual(rows[1]["score"], [5, 0])
        self.assertNotIn("score", rows[2])
        self.assertEqual(rows[290]["stage"], "Championship")
