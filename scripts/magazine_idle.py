"""Local-only admission checks. Never offload a busy Mac's queue to a cloud model."""
import calendar
import fcntl
import json
import os
from pathlib import Path
import re
import subprocess
import urllib.request

HOME = Path.home() / 'Golf Content' / 'KL Fairway'


def output(*args):
    return subprocess.check_output(args, text=True, timeout=8)


def lock(wait=False):
    HOME.mkdir(mode=0o700, parents=True, exist_ok=True)
    handle = (HOME / 'production.lock').open('a')
    try:
        fcntl.flock(handle, fcntl.LOCK_EX | (0 if wait else fcntl.LOCK_NB))
    except OSError:
        handle.close()
        raise
    return handle


def available(now):
    if not 9 <= now.hour < 18:
        return False
    # Leave room for the existing 15:00 month-end equipment audit.
    if now.day == calendar.monthrange(now.year, now.month)[1] and 14 <= now.hour <= 15:
        return False
    idle = re.search(r'"HIDIdleTime" = (\d+)', output('/usr/sbin/ioreg', '-r', '-c', 'IOHIDSystem'))
    if not idle or int(idle[1]) < 300_000_000_000 or os.getloadavg()[0] > (os.cpu_count() or 1) * .45:
        return False
    if output('/usr/sbin/sysctl', '-n', 'kern.memorystatus_vm_pressure_level').strip() != '1':
        return False
    free = re.search(r'free percentage:\s*(\d+)%', output('/usr/bin/memory_pressure', '-Q'))
    if not free or int(free[1]) < 45:
        return False
    processes = output('/bin/ps', '-axo', 'command=')
    if re.search(r'(?:^|/| )(?:(?:daily_sync|monthly_gear_sync)\.sh|(?:update_news|update_player_profiles|update_gear_releases|local_ai)\.py)(?: |$)', processes, re.M):
        return False
    with urllib.request.urlopen('http://127.0.0.1:11434/api/ps', timeout=4) as resp:
        return not json.load(resp)['models']


if __name__ == '__main__':
    # A sleeping computer can wake into a missed morning run during the day.
    with lock(wait=True):
        raise SystemExit(subprocess.call(['/bin/bash', str(Path(__file__).with_name('daily_sync.sh')), '--locked']))
