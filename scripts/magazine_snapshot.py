"""Publish a rolling, parentless Pages data snapshot. No magazine binaries in main."""
import datetime as dt
import json
from pathlib import Path
import re
import subprocess
import sys

from magazine import ARCHIVE, MYT, START, tasks, stored, publish, feature_day, WEEKDAYS
from magazine_quiz import quiz

PREFIX = 'refs/heads/fairway-edition/'
LIMIT = 6 * 1024 * 1024


def snapshot(today):
    files = {}

    def story(day, stem):
        path = stored(day, stem)
        data = json.loads(path.read_text())
        if not all(url.startswith('https://') for url in data['sources']):
            raise ValueError('Invalid reference')
        if data['date'] != day.isoformat() or not data['body'] or not data['sources']:
            raise ValueError('Invalid magazine entry')
        for image in data['images']:
            name = image.pop('file')
            if not re.fullmatch(stem + r'-\d\.webp', name):
                raise ValueError('Unexpected media')
            dest = f'{day}-{name}'
            files[dest] = (path.parent / name).read_bytes()
            image['src'] = 'magazine/' + dest
        return data

    stars = [story(day, 'star') for delta in range(7)
             if (day := today - dt.timedelta(days=delta)) >= START]
    if len(set(s['slug'] for s in stars)) != len(stars):
        raise ValueError('Duplicate cover')
    features = []
    for day, stem in tasks(today)[1:]:
        # A late weekly feature must not hold back a completed daily issue.
        # Keep the actual byline date until its replacement is ready.
        if stem in WEEKDAYS:
            while day > START and not stored(day, stem).is_file():
                day = feature_day(day - dt.timedelta(days=1), stem)
        features.append(story(day, stem))
    root = dict(date=today.isoformat(), stars=stars, features=features, quiz=quiz((today-START).days))
    files['index.json'] = json.dumps(root, ensure_ascii=False, separators=(',', ':')).encode()
    if sum(map(len, files.values())) > LIMIT or len(files['index.json']) > 150000:
        raise ValueError('Magazine exceeds size limit')
    return files


def git(*args, data=None):
    return subprocess.check_output(['git', *args], input=data).decode().strip()


def publish_snapshot(today):
    files = snapshot(today)
    entries = []
    for key, data in sorted(files.items()):
        oid = git('hash-object', '-w', '--stdin', data=data)
        entries.append(f'100644 blob {oid}\t{key}\n')
    tree = git('mktree', data=''.join(entries).encode())
    receipt = ARCHIVE / 'snapshot.json'
    previous = json.loads(receipt.read_text()) if receipt.exists() else None
    remote = git('ls-remote', '--heads', 'origin', PREFIX + '*')
    ref = PREFIX + str(today) + '-' + tree[:12]
    if remote and remote.split()[1:] == [ref]:
        oid = remote.split()[0]
        if not previous or previous != dict(oid=oid, ref=ref):
            raise ValueError('Unknown existing snapshot. Verify before adopting.')
    else:
        changes = []
        if remote:
            # Remove only the last generated snapshot recorded on this Mac.
            # Never replace a modified branch, user content, or main.
            if not previous or remote.split() != [previous['oid'],previous['ref']] or not re.fullmatch(
                    re.escape(PREFIX) + r'\d{4}-\d\d-\d\d-[a-f0-9]{12}', previous['ref']):
                raise ValueError('Unrecognized magazine ref. Leave remote intact.')
            if previous['ref'][len(PREFIX):len(PREFIX)+10] > today.isoformat():
                raise ValueError('Cannot publish older issue')
            changes = [':' + previous['ref']]
        oid = git('commit-tree', tree, '-m', 'KL Fairway edition ' + str(today))
        git('push', '--atomic', 'origin', oid + ':' + ref, *changes)
    publish(receipt, dict(oid=oid, ref=ref))
    publish(stored(today, 'sent'), dict(date=str(today), tree=tree))
    print('Edition', ref, len(files), sum(map(len, files.values())))


def install(path):
    remote = git('ls-remote', '--heads', 'origin', PREFIX + '*').split()
    if len(remote) != 2 or not re.fullmatch(re.escape(PREFIX) + r'\d{4}-\d\d-\d\d-[a-f0-9]{12}',remote[1]):
        raise ValueError('Missing or ambiguous edition')
    oid, ref = remote
    git('fetch', '--no-tags', '--depth=1', 'origin', ref)
    if git('rev-parse','FETCH_HEAD') != oid or not git('rev-parse', oid + '^{tree}').startswith(ref[-12:]):
        raise ValueError('Snapshot changed')
    files = git('ls-tree','--name-only',oid).splitlines()
    if 'index.json' not in files or any(not re.fullmatch(r'index\.json|\d{4}-\d\d-\d\d-(?:star|course)-\d\.webp', f) for f in files):
        raise ValueError('Unexpected magazine file')
    path.mkdir(parents=True,exist_ok=True)
    for name in files:
        (path / name).write_bytes(subprocess.check_output(['git','show',oid + ':' + name]))


if __name__ == '__main__':
    if sys.argv[1:] == ['install']:
        install(Path('dist/magazine'))
    elif sys.argv[1:] == ['publish']:
        publish_snapshot(dt.datetime.now(MYT).date())
