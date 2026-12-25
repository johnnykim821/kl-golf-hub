"""Read the public season tables and fixtures embedded in the TGL website."""
import datetime as dt
import json
import re
import sys

MYT = dt.timezone(dt.timedelta(hours=8))


def module(html, kind):
    script = re.search(r'<script\b[^>]*\bid="__NEXT_DATA__"[^>]*>(.*?)</script>', html or "", re.S)
    if not script:
        raise ValueError("missing page data")
    page = json.loads(script[1])["props"]["pageProps"]["pageData"]["page"]
    return next(item for item in page["content"] if item.get("__typename") == kind)


def local_time(value):
    stamp = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    if not stamp.tzinfo:
        raise ValueError("missing timezone")
    return stamp.astimezone(MYT)


def number(value):
    if type(value) is not int or value < 0:
        raise ValueError("invalid numeric field")
    return value


def team(row):
    played = number(row["matchCount"])
    won, lost, ot = (number(row[key]) for key in ("matchesWon", "matchesLost", "overtimesLost"))
    if (played != won + lost + ot or not isinstance(row["teamName"], str)
            or not row["teamName"].strip() or not re.fullmatch(r"[A-Z]{2,5}", row["abbreviation"])):
        raise ValueError("inconsistent team record")
    return dict(rank=number(row["rank"]), code=row["abbreviation"], name=row["teamName"],
                played=played, points=number(row["points"]), won=won, lost=lost,
                otLost=ot, holesWon=number(row["holesWon"]))


def standings(html, previous):
    block = module(html, "StandingsWithGlossary")
    # The official default tab can still be last season after next year's table opens.
    seasons = {season["year"]: season for season in previous}
    for meta in block["standingsSeasons"]["seasons"]:
        year = number(meta["year"])
        table = block["content"].get(str(meta["id"]))
        if not table or not table["standings"]:
            continue
        teams = [team(row) for row in table["standings"]]
        old = seasons.get(year, {})
        codes = {row["code"] for row in teams}
        if len(codes) != len(teams) or len(codes) < max(2, len(old.get("teams", []))):
            raise ValueError("incomplete team list")
        as_of = local_time(table["time"]).date().isoformat()
        if as_of < old.get("asOf", ""):
            continue
        seasons[year] = dict(year=year, asOf=as_of, teams=teams, matches=old.get("matches", []))
    if not seasons:
        raise ValueError("no standings")
    return sorted(seasons.values(), key=lambda s: s["year"], reverse=True)


def add_matches(html, seasons, results):
    block = module(html, "ScheduleAndResults")["initialScheduleContent"]
    season = next(s for s in seasons if s["year"] == int(block["seasonYear"]))
    codes = {team["code"] for team in season["teams"]}
    groups = block["content"]["schedule"]["Final" if results else "combined"]
    matches = {m["id"]: m for m in season["matches"]}
    incoming = {}
    for group in groups.values():
        for row in group:
            if row["matchStatus"] != ("Closed" if results else "Upcoming"):
                continue
            a, b = row["teams"]
            if not a or not b or not a.get("teamCode") or not b.get("teamCode"):
                continue  # Undecided playoff pairings.
            if not {a["teamCode"], b["teamCode"]} <= codes or a["teamCode"] == b["teamCode"]:
                raise ValueError("unexpected teams")
            match = dict(id=number(row["matchId"]), away=a["teamCode"], home=b["teamCode"])
            if row["startTime"]:
                match["start"] = local_time(row["startTime"]).isoformat(timespec="minutes")
            else:
                # The published date is in US Eastern time until a time is confirmed.
                match["dateET"] = dt.date.fromisoformat(row["startDate"]).isoformat()
            if results:
                match["score"] = [number(a["score"]), number(b["score"])]
                if isinstance(row.get("matchType"), str):
                    match["stage"] = row["matchType"]
            incoming[match["id"]] = match
    if not results:
        if not incoming and any(m.get("start", "") > dt.datetime.now(MYT).isoformat()
                                and "score" not in m for m in matches.values()):
            raise ValueError("empty schedule before last fixture")
        # Replace the fixture list, retaining finals even if the schedule cache lags.
        matches = {**incoming, **{k: v for k, v in matches.items() if "score" in v}}
    else:
        matches.update(incoming)
    season["matches"] = sorted(matches.values(), key=lambda m: m.get("start") or m["dateET"])


def sync_tgl(data, fetch):
    seasons = data.get("tgl", [])
    for path in ("standings", "schedule", "results"):
        try:
            html = fetch("https://tglgolf.com/" + path)
            if path == "standings":
                seasons = standings(html, seasons)
            elif seasons:
                add_matches(html, seasons, path == "results")
        except (AttributeError, KeyError, IndexError, TypeError, ValueError, OverflowError, StopIteration) as exc:
            print(f"[WARN] TGL {path}: retained previous snapshot ({exc})", file=sys.stderr)
    if seasons:
        data["tgl"] = seasons
