"""Publication checks shared by both feeds and the independent daily audit."""
import json
import re
from difflib import SequenceMatcher
from urllib.parse import urlsplit


def translated(row):
    title, summary = row.get('titleZh'), row.get('summaryZh')
    return (isinstance(title, str) and isinstance(summary, str)
            and not title.strip().startswith(('【', '['))
            and title.strip() != row.get('titleEn')
            and len(re.findall('[一-鿿]', title)) >= 2
            and len(re.findall('[一-鿿]', summary)) >= 6)


def words(title):
    title = re.sub(r'\btiger(?: woods)?\b', 'woods', title.lower())
    title = re.sub(r'\bfinals\b', 'final', title)
    return re.findall(r'[a-z0-9]+', title)


def same_story(a, b):
    u, v = (urlsplit(x['url']) for x in (a, b))
    if a['url'] == b['url'] or (
        (u.netloc, u.path.rstrip('/')) == (v.netloc, v.path.rstrip('/'))
        and len(u.path) > 1 and not (u.query or v.query)
    ):
        return True
    x, y = (words(i['titleEn']) for i in (a, b))
    if x == y:
        return True
    # Near-identical review headlines can refer to distinct models.
    if any(row.get('categoryLabel') or row.get('category') == 'GEAR' for row in (a, b)):
        return False
    left, right = set(x), set(y)
    common = left & right
    years = [{w for w in side if re.fullmatch(r'20\d\d', w)} for side in (left, right)]
    if all(years) and years[0] != years[1]:
        return False
    # Distinguish successive rounds, the series opener, and the title itself.
    stages = [{'first', 'opener', 'start', 'opening'}, {'second'}, {'third'}, {'champion', 'title'}]
    if any(bool(left & stage) != bool(right & stage) for stage in stages) and 'exemption' not in common:
        return False
    stop = set('the and to in of a on for how at is golf tour with from as his her new after'.split())
    keywords = common - stop
    if 'exemption' in common and any(w.isalpha() and len(w) >= 4 and w not in
                                     {'exemption', 'money', 'career', 'play', 'more', 'takes', 'season'}
                                     for w in keywords):
        return True
    if {w for w in x if w.isdigit()} != {w for w in y if w.isdigit()}:
        return False
    if a.get('publishedAt') == b.get('publishedAt') and len(keywords) >= 4:
        if 'final' in keywords and any(w in keywords for w in ('wtgl', 'tgl', 'lpga', 'pga')):
            return True
        if len(keywords) >= .75 * min(len(left - stop), len(right - stop)):
            return True
    return len(keywords) >= 4 and SequenceMatcher(None, x, y).ratio() >= .85


def unique(items):
    kept = []
    for item in items:
        if not any(same_story(item, old) for old in kept):
            kept.append(item)
    return kept


def faithful(raw, row):
    source = (raw['titleEn'] + ' ' + raw.get('rawDesc', '')).lower()
    zh = row['titleZh'] + row['summaryZh']
    if 'chrome tour x' in source and '球杆' in zh and 'club' not in source:
        return False
    if re.search(r'career (?:money|earnings)', source) and re.search('终身|永久', zh):
        return False
    if 'par putt' in source and 'birdie' not in source and re.search('小鸟|抓鸟|鸟推', zh):
        return False
    if 'birdie putt' in source and 'par putt' not in source and '保帕' in zh:
        return False
    return True


def publish(path, data):
    tmp = path.with_suffix('.json.tmp')
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    tmp.replace(path)


# Parse labelled club lists directly. Never infer a model or shaft from prose.
CLUBS = {
    "driver": "一号木", "mini driver": "迷你一号木", "fairway wood": "球道木",
    "hybrid": "铁木杆", "hybrids": "铁木杆", "utility": "长铁", "utility iron": "长铁",
    "irons": "铁杆组", "wedges": "挖起杆", "wedge": "挖起杆", "putter": "推杆", "putters": "推杆",
    "ball": "用球", "shaft": "杆身", "shafts": "杆身", "grip": "", "grips": "",
    **{f"{n}-wood": f"{n}号木" for n in range(3, 12)},
}


def parse_bag(text):
    fields = re.split(r'\b(' + '|'.join(CLUBS) + r'):\s*', text, flags=re.I)
    bag = []
    for i in range(1, len(fields), 2):
        label = CLUBS[fields[i].lower()]
        value = re.split(r'\b(?:Check out|See more|More photos|Up top|The post|Photos? of|Read more)\b',
                         fields[i + 1], flags=re.I)[0].strip()
        if not label:
            continue
        if not value or len(value) > 200 or '...' in value:
            continue
        value = re.sub(r'(?<=\d)\.? degrees?', '°', value)
        if label == "杆身":
            if bag:
                bag[-1]['shaft'] = value
        else:
            bag.append(dict(category=label, club=value))
    return bag


def bag_summary(title, text):
    match = re.match(r"^(?:BK.s Breakdowns: )?(.+?)(?:.s winning)? WITB\b", title, re.I)
    bag = parse_bag(text)
    if not match or not bag:
        return None
    lines = []
    for item in bag[:3]:
        line = item['category'] + '为 ' + item['club']
        if 'shaft' in item:
            line += '，搭配 ' + item['shaft'] + ' 杆身'
        if lines and len(''.join(lines)) + len(line) > 180:
            break
        lines.append(line)
    return match[1] + ' 的球包配置', '这套球包中，' + '。'.join(lines) + '。'
