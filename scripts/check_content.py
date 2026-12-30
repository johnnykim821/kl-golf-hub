"""Read-only checks. Use --live after deployment, --allow-yesterday before local sync."""
import argparse
import datetime as dt
import hashlib
import json
from pathlib import Path
import re
import sys
import time
import urllib.request

from content_quality import local_translation, unique
from update_gear_releases import valid_details

ROOT = Path(__file__).resolve().parents[1]
MYT = dt.timezone(dt.timedelta(hours=8))
SITE = 'https://johnnykim821.github.io/kl-golf-hub/'


def issues(root, today, grace=0):
    errors = []
    for name in ('news', 'gearReleasesDynamic', 'rankings'):
        try:
            data = json.loads((root / 'src/data' / (name + '.json')).read_text(encoding='utf-8'))
            updated = dt.datetime.strptime(data['updatedAt'], '%Y-%m-%d %H:%M MYT').date()
            if not 0 <= (today - updated).days <= grace:
                errors.append(f'{name} 停更或日期异常，最后同步于 {updated}')
            if name == 'rankings':
                for key in ['menWorldRanking', 'womenWorldRanking']:
                    rows = data[key]
                    if len(rows) != 100 or len({r['player'] for r in rows}) != 100:
                        errors.append(f'{key} 前 100 名缺失或重复')
                continue
            rows = data['items']
            if len(rows) < 3:
                errors.append(f'{name} 数据异常，仅有 {len(rows)} 条')
                continue
            dates = [dt.date.fromisoformat(row['publishedAt']) for row in rows]
            if max(dates) > today + dt.timedelta(days=1) or (today - max(dates)).days > 3:
                errors.append(f'{name} 稿源日期异常，最新为 {max(dates)}')
            if len({r['url'] for r in rows}) < len(rows) or len(unique(rows)) < len(rows):
                errors.append(f'{name} 存在重复报道')
            for i, row in enumerate(rows, 1):
                if name == 'gearReleasesDynamic' and not valid_details(row.get('detailsZh')):
                    errors.append(f'{name} 第 {i} 条装备详读缺失或不完整')
                if not local_translation(row):
                    errors.append(f'{name} 第 {i} 条本机翻译记录缺失、内容被修改或译文不完整')
                if not row['url'].startswith(('https://', 'http://')):
                    errors.append(f'{name} 第 {i} 条来源地址异常')
                if row.get('image') and not (root / 'public' / row['image']).is_file():
                    errors.append(f'{name} 第 {i} 条图片丢失')
            print(f'{name}: {len(rows)} 条，更新于 {data["updatedAt"]}')
        except (KeyError, ValueError, TypeError, OSError, AttributeError) as exc:
            errors.append(f'{name} 数据损坏或缺失 ({type(exc).__name__})')
    return errors


def build_id(root):
    # Mirror computeAppContentHash in vite.config.ts (public live data is separate).
    digest = hashlib.sha256()
    def add(path):
        if path.is_dir():
            for child in sorted(path.iterdir()):
                if not child.name.startswith('.') and child.name != 'node_modules':
                    add(child)
        else:
            digest.update(path.relative_to(root).as_posix().encode() + b'\0' + path.read_bytes() + b'\0')
    for entry in ('index.html', 'package.json', 'src'):
        add(root / entry)
    return digest.hexdigest()[:16]


def check_live(expected):
    def read(path):
        with urllib.request.urlopen(SITE + path + '?audit=' + str(time.time_ns()), timeout=20) as r:
            return r.read()
    actual = json.loads(read('version.json'))['version']
    if expected != actual:
        raise ValueError(f'线上部署落后，期望 {expected}，实际 {actual}')
    match = re.search(rb'src="\./(assets/index-[\w-]+\.js)"', read(''))
    if not match or expected.encode() not in read(match[1].decode()):
        raise ValueError('线上首页未加载当前版本')
    edition = json.loads(read('magazine/index.json'))
    if edition['date'] != dt.datetime.now(MYT).date().isoformat():
        raise ValueError('杂志尚未更新，检查 Mac 空闲队列')
    if not 1 <= len(edition['stars']) <= 7 or len(edition['features']) != 4 or not edition['quiz']['options']:
        raise ValueError('杂志栏目或期数异常')
    print('Pages', actual, 'Magazine', edition['date'])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--live', action='store_true')
    parser.add_argument('--allow-yesterday', action='store_true')
    args = parser.parse_args()
    errors = issues(ROOT, dt.datetime.now(MYT).date(), int(args.allow_yesterday))
    if args.live:
        for attempt in range(3):
            try:
                check_live(build_id(ROOT))
                break
            except (OSError, KeyError, ValueError) as exc:
                if attempt == 2:
                    errors.append(f'线上检查失败 {exc}')
                else:
                    time.sleep(15)
    for message in errors:
        print(f'::error::{message}', file=sys.stderr)
    return int(bool(errors))


if __name__ == '__main__':
    raise SystemExit(main())
