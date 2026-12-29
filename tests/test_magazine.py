import datetime as dt
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import magazine as mag
import magazine_idle as idle
from magazine_quiz import quiz, BANK
import magazine_snapshot as snap
import update_news as news
from feature_sources import paragraphs, allowed


class MagazineTests(unittest.TestCase):
    def test_order_and_frequency(self):
        self.assertEqual([mag.star_order(i, {}, set())[0] for i in range(3)],
                         ['tiger-woods','rory-mcilroy','tommy-fleetwood'])
        pool = {'a':dict(nameEn='A',tour='LPGA Tour'),'b':dict(nameEn='B', tour='PGA Tour')}
        with patch.object(Path,'is_file',return_value=True):
            self.assertEqual(mag.star_order(3, pool, set()), ['a'])
            self.assertEqual(mag.star_order(4, pool, set()), ['b'])
        for i in range(50):
            tasks = mag.tasks(mag.START + dt.timedelta(days=i))
            self.assertEqual(len(tasks),5)
            self.assertEqual(tasks[0][0],tasks[1][0])
            for (date, stem), weekday in zip(tasks[2:], [0, 2, 4]):
                self.assertTrue(date == mag.START or date.weekday() == weekday)
                self.assertIn((tasks[0][0]-date).days,range(7))
                self.assertEqual(mag.feature_day(date,stem),date)
        self.assertEqual([d.isoformat() for d,_ in mag.tasks(dt.date(2027,1,4))[2:]],
                         ['2027-01-04','2026-12-30','2027-01-01'])
        for i in range(len(BANK)):
            item = quiz(i)
            self.assertIn(item['correct'],range(len(item['options'])))
            self.assertIn('randa.org/',item['url'])
            self.assertNotEqual(item,quiz(i+1))

    def test_idle_and_mutual_exclusion(self):
        now = dt.datetime(2026,12,29,11,30)
        info = {'ioreg':'"HIDIdleTime" = 350000000000','sysctl':'1','memory_pressure':'free percentage: 65%', 'ps':''}
        with tempfile.TemporaryDirectory() as path, patch.object(idle,'HOME',Path(path)), \
             patch.object(idle,'output',side_effect=lambda cmd,*args:info[Path(cmd).name]), \
             patch.object(idle.os,'getloadavg',return_value=(0.,0.,0.)), \
             patch.object(idle.urllib.request,'urlopen',side_effect=lambda *a,**k:io.BytesIO(b'{"models":[]}')):
            with idle.lock():
                with self.assertRaises(BlockingIOError):
                    idle.lock()
            self.assertTrue(idle.available(now))
            self.assertFalse(idle.available(now.replace(hour=6)))
            self.assertFalse(idle.available(now.replace(hour=18)))
            self.assertFalse(idle.available(now.replace(day=31, hour=14)))
            self.assertFalse(idle.available(now.replace(day=31, hour=15)))
            for field,value in [('ps','bash daily_sync.sh'),('ioreg','"HIDIdleTime" = 2000'),('sysctl','2'),('memory_pressure','free percentage: 22%')]:
                with patch.dict(info,{field:value}):
                    self.assertFalse(idle.available(now))

    def test_rolling_git_snapshot(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(mag,'ARCHIVE',Path(folder)/'archive'), \
             patch.object(snap,'ARCHIVE',Path(folder)/'archive'):
            initial = Path.cwd()
            try:
                os.chdir(folder)
                def git(*args):
                    subprocess.run(['git',*args],check=True,stdout=subprocess.PIPE)
                git('init','-q','--bare','remote.git')
                git('init','-q','client')
                os.chdir('client')
                git('config','user.name','Offline')
                git('config','user.email','test@example.invalid')
                git('remote','add','origin','../remote.git')
                for offset in range(8):
                    today = mag.START + dt.timedelta(days=offset)
                    for date,stem in mag.tasks(today):
                        f = mag.stored(date,stem)
                        f.parent.mkdir(exist_ok=True,parents=True)
                        f.write_text(json.dumps(dict(slug=str(offset),date=str(date),images=[],body=['test'],sources=['https://example.org'])))
                    if offset == 1:
                        draft = mag.stored(today, 'bag')
                        saved = draft.read_bytes()
                        draft.unlink()
                        late = json.loads(snap.snapshot(today)['index.json'])
                        self.assertEqual(late['features'][2]['date'], str(mag.START))
                        self.assertEqual(late['date'], str(today))
                        draft.write_bytes(saved)
                    if offset in (0,6,7):
                        snap.publish_snapshot(today)
                        snap.publish_snapshot(today)
                self.assertEqual(len(snap.git('ls-remote','--heads','origin').splitlines()),1)
                snap.install(Path('out'))
                live = json.loads(Path('out/index.json').read_text())
                self.assertEqual([s['slug'] for s in live['stars']],list('7654321'))
                self.assertTrue(mag.stored(mag.START,'star').exists())
                self.assertEqual(len(snap.git('rev-list','FETCH_HEAD').splitlines()),1)
                with self.assertRaises(FileNotFoundError):
                    snap.publish_snapshot(today + dt.timedelta(days=1))
            finally:
                os.chdir(initial)

    def test_queue_resumes_and_uses_local_archive(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(mag, 'ARCHIVE',Path(folder)):
            first = list(mag.queue(mag.START))
            self.assertEqual(first[:5],mag.tasks(mag.START))
            self.assertEqual(len(first),len(set(first)))
            self.assertTrue(all(d <= mag.START + dt.timedelta(days=7) for d,_ in first))
            for task in first[:5]:
                f = mag.stored(*task)
                f.parent.mkdir(exist_ok=True)
                f.write_text('{}')
            self.assertEqual(next(mag.queue(mag.START)), (mag.START + dt.timedelta(days=1),'star'))

    def test_incomplete_text_is_rejected(self):
        self.assertTrue(mag.complete_paragraphs(['已经完稿。','好球！']))
        self.assertFalse(mag.complete_paragraphs(['已经完稿。','这是']))
        self.assertFalse(mag.complete_paragraphs([]))
        self.assertFalse(mag.complete_paragraphs(['这一段句子一直在错误地循环重复。' * 5]))

    def test_detail_integrity(self):
        from content_quality import translation_record, local_translation
        data = dict(titleZh='胜负一线', titleEn='Test', summaryZh='进入最后一轮比赛。',detailsZh=['第一段','第二段'])
        data['translation'] = translation_record(data,mag.MODEL)
        self.assertTrue(local_translation(data))
        data['detailsZh'].pop()
        self.assertFalse(local_translation(data))

    def test_source_controls(self):
        self.assertFalse(allowed('https://example.org/?golf.com'))
        self.assertFalse(allowed('https://golf.com.example.org/article'))
        self.assertFalse(allowed('http://localhost'))
        self.assertTrue(allowed('https://www.golf.com/'))
        self.assertEqual(paragraphs('<p>'+'A'*120+'</p><script><p>'+'B'*100+'</p></script>'),['A'*120])
        with patch.object(news,'generate_local') as call:
            self.assertIsNone(news.summarize_with_ollama({'rawDesc':'tiny'},'local'))
            call.assert_not_called()
