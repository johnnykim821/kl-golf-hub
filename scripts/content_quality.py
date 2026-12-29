"""Publication checks shared by both feeds and the independent daily audit."""
import hashlib
import http.client
import json
import re
from difflib import SequenceMatcher
from urllib.parse import urlsplit


def generate_local(payload, timeout):
    """Translation stays on this machine. No HTTP proxies or redirected requests."""
    if not local_model(payload.get("model")):
        raise ValueError("A local Ollama model is required")
    conn = http.client.HTTPConnection("127.0.0.1", 11434, timeout=timeout)
    try:
        conn.request("POST", "/api/generate", json.dumps(payload).encode("utf-8"),
                     {"Content-Type": "application/json"})
        response = conn.getresponse()
        if response.status != 200:
            raise ValueError(f"Local Ollama returned HTTP {response.status}")
        result = json.loads(response.read())
        if not result.get("done") or result.get("remote_host") or result.get("remote_model"):
            raise ValueError("Expected a completed local response")
        return result["response"]
    finally:
        conn.close()


def local_model(model):
    return (isinstance(model, str) and bool(model.strip()) and "cloud" not in model.lower()
            and "://" not in model)


def translation_record(row, model):
    # Detect edited text and legacy caches. This is a change detector, not a signature.
    fields = ("url", "titleEn", "titleZh", "summaryZh", "keyTakeaway", "tags")
    if "detailsZh" in row:
        fields += ("detailsZh",)
    content = json.dumps([model, *(row.get(k) for k in fields)], ensure_ascii=False)
    return {"provider": "local-ollama", "model": model,
            "checksum": hashlib.sha256(content.encode("utf-8")).hexdigest()}


def local_translation(row):
    record = row.get("translation")
    if not isinstance(record, dict) or not local_model(record.get("model")):
        return False
    return record == translation_record(row, record["model"]) and translated(row)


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
    if 'mcilroy' in source and '麦金罗' in zh:
        return False
    if 'tgl' in source and re.search('前[三3]洞.{0,28}后[六6]洞', ''.join(row.get('detailsZh', []))):
        return False
    if re.search(r'\bnext .{0,35}start\b', source + ' ' + raw.get('article', '')[:500].lower()) and '首秀' in zh:
        return False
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
