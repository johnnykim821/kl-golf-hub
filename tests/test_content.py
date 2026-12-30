"""Offline feed and alarm regressions. No real model, URLs or accounts required."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import check_content as audit
import content_quality as quality
import update_gear_releases as gear
import update_news as news
import update_player_profiles as profiles


BODY = [str(i) + '模拟数据用于验证正文与缓存。' * 5 for i in range(3)]


def story(headline, n=0):
    return dict(id=str(n), titleEn=headline, titleZh='装备测试', summaryZh='新品已正式公布。',
                url=f'https://example.org/story/{n}', publishedAt='2026-12-23', category='PGA')


class ContentTest(unittest.TestCase):
    def test_cross_feed(self):
        items = [story(title, i) for i, title in enumerate([
            'Woods to use career money exemption to play on 2027 Tour',
            "Tiger to use exemption in '27, opening the door for more tournament play",
            'Woods could play extended PGA Tour schedule after taking up exemption',
            'Wilson, New York take down Motor City in feisty start to WTGL Finals',
            'Wilson seals win for New York in feisty first WTGL Final',
            'Wilson leads New York to WTGL final title',
            'New York and Wilson in second WTGL final',
            'TaylorMade Qi4D driver review', 'TaylorMade Qi35 driver review',
        ])]
        self.assertEqual([x['id'] for x in quality.unique(items)], ['0','3','5','6','7','8'])

    def test_accuracy(self):
        for source, error in [('18-foot par putt', '小鸟推'), ('career money exemption', '终身豁免'),
                              ('Chrome Tour X', '球杆')]:
            self.assertFalse(quality.faithful(story(source), dict(titleZh=error, summaryZh='')))
        self.assertFalse(quality.translated(dict(titleZh='【铁杆】New product', summaryZh='新品发布测试样本')))
        self.assertFalse(quality.translated(dict(titleZh='中文标题', summaryZh='raw English')))

    def test_classification(self):
        for t in ['USGA shares recap of museum acquisitions', '5 Golf Game Tips for 2027',
                  'Tournament recap 2026', 'How to hit a wedge', 'Championship betting odds']:
            self.assertFalse(gear.is_gear_article(t, 'New TaylorMade wedge and driver 2026')[0])
        self.assertEqual(gear.is_gear_article('Player WITB', 'Driver: Demo Shaft: Demo')[2], 'witb')
        self.assertEqual(gear.is_gear_article('Demo Iron Review', 'New shaft')[2], 'iron')
        self.assertEqual(gear.is_gear_article('Golf ball test', '')[2], 'ball')

    def test_directory(self):
        with patch.object(profiles, 'fetch_text', return_value='<option value="players/j-demo-witb-whats-in-the-bag">John Demo</option>'):
            directory = profiles.tracker_directory()
            self.assertEqual(directory.get('john-demo'), 'j-demo')
            self.assertNotIn('jane-demo', directory)

    def test_archive_boundaries(self):
        html = ('<h1>John Demo WITB</h1><time itemprop="datePublished" datetime="2026-01-02">'
                '<div id="mvp-content-main"><b>Driver:</b> Demo (9 degrees) Shaft: A '
                'Irons: B Wedge: C Putter: D</div><!--mvp-content-main-->Driver: Another')
        with patch.object(profiles, 'fetch_text', return_value=html):
            self.assertIsNone(profiles.read_archive('other-demo', 'unused'))
            date, rows = profiles.read_archive('john-demo', 'unused')
            self.assertEqual(date, '2026-01-02')
            self.assertEqual(len(rows), 4)
            self.assertEqual(rows[0], dict(category='一号木', club='Demo (9°)', shaft='A'))

    def test_gear_source_and_story(self):
        page = ('<p>Earlier story</p><div id="mvp-content-main"><p>Driver: Demo</p>'
                '<p>Shaft: A</p><aside><p>Ad here</p></aside><p>Driver: Demo</p>'
                '<p>Subscribe now</p></div><div id="mvp-content-bot"><p>Next article</p>')
        self.assertEqual(gear.extract_release(page), 'Driver: Demo\nShaft: A')
        widget = '<aside data-hawk-json="{&quot;modelName&quot;:&quot;Demo 7&quot;}"></aside>'
        self.assertIn('Demo 7', gear.extract_release(widget))
        with patch.object(gear, 'read', side_effect=OSError):
            self.assertEqual(gear.release_text(dict(url='unused', feedBody='feed')), 'feed')
        self.assertFalse(gear.valid_details([BODY[0]] * 3))
        self.assertFalse(gear.valid_details(BODY[:2]))
        args = ('Demo', 'Source text ' * 25, 'Demo', 'fixture')
        data = dict(titleZh='装备测试', summaryZh='新品已正式公布。', detailsZh=BODY)
        with patch.object(gear, 'generate_local', return_value=json.dumps(data)) as model:
            self.assertEqual(gear.translate_with_ollama(*args)[2], BODY)
            model.return_value = json.dumps({**data, 'titleZh': '装备测试 2027'})
            self.assertIsNone(gear.translate_with_ollama(*args))
            model.return_value = json.dumps({**data, 'titleZh': '挖起杆测试'})
            self.assertIsNone(gear.translate_with_ollama(*args))

    def test_gear_backfill(self):
        items = ''.join(f'<item><title>{name} iron</title><link>https://example.org/{name}</link></item>'
                        for name in ('First', 'Second'))
        xml = f'<rss>{items}</rss>'.encode()
        with tempfile.TemporaryDirectory() as folder, patch.object(gear, 'fetch_bytes', return_value=xml), \
             patch.object(gear, 'OUTPUT_JSON', Path(folder)/'gear.json'), \
             patch.object(sys, 'argv', ['gear', '--use-ollama', '--max-items', '1']), \
             patch.object(gear, 'translate_with_ollama', side_effect=[None, None, ('铁杆评测', '试打最新款铁杆。', BODY)]):
            self.assertEqual(gear.main(), 0)
            result = json.loads(gear.OUTPUT_JSON.read_text())['items']
            self.assertEqual(len(result), 1)
            self.assertEqual(result[0]['detailsZh'], BODY)

    def test_gear_retry_and_no_overwrite(self):
        xml = b'<rss><item><title>Iron review</title><link>https://example.org/demo</link></item></rss>'
        with tempfile.TemporaryDirectory() as folder, patch.object(gear,'fetch_bytes',return_value=xml), \
             patch.object(gear, 'OUTPUT_JSON', Path(folder)/'gear.json'), \
             patch.object(sys, 'argv', ['gear','--use-ollama','--max-items','1']):
            gear.OUTPUT_JSON.write_text('{"items":[]}')
            with patch.object(gear, 'translate_with_ollama', return_value=None) as model:
                self.assertNotEqual(gear.main(), 0)
                self.assertEqual(model.call_count, 2)
                self.assertEqual(gear.OUTPUT_JSON.read_text(),'{"items":[]}')
            with patch.object(gear,'translate_with_ollama',side_effect=[None, ('铁杆评测','试打最新款铁杆。', BODY)]):
                self.assertEqual(gear.main(), 0)
            saved = gear.OUTPUT_JSON.read_bytes()
            with patch.object(sys,'argv',['gear']):
                self.assertEqual(gear.main(), 0)
            self.assertEqual(gear.OUTPUT_JSON.read_bytes(), saved)

    def test_local_cache_integrity(self):
        row = story('Example')
        self.assertFalse(quality.local_translation(row))
        row['translation'] = quality.translation_record(row, 'fixture')
        self.assertTrue(quality.local_translation(row))
        for field in ('titleZh', 'summaryZh', 'titleEn', 'url', 'keyTakeaway', 'tags'):
            with self.subTest(field=field):
                self.assertFalse(quality.local_translation({**row, field: 'edited'}))
        row['translation'] = quality.translation_record(row, 'fixture:cloud')
        self.assertFalse(quality.local_translation(row))

    def test_local_only(self):
        with patch.object(quality.http.client, 'HTTPConnection') as connection:
            with self.assertRaises(ValueError):
                quality.generate_local({'model': 'example:cloud'}, 1)
            connection.assert_not_called()
            response = connection.return_value.getresponse.return_value
            response.status = 302
            with self.assertRaises(ValueError):
                quality.generate_local({'model': 'fixture'}, 1)
            connection.assert_called_once_with('127.0.0.1', 11434, timeout=1)
            response.status = 200
            response.read.return_value = b'{"done":true,"remote_host":"example.org","response":"test"}'
            with self.assertRaises(ValueError):
                quality.generate_local({'model': 'fixture'}, 1)
            response.read.return_value = b'{"done":true,"response":"test"}'
            self.assertEqual(quality.generate_local({'model': 'fixture'}, 1), 'test')

    def test_bag_story_needs_model_even_for_labelled_clubs(self):
        xml = (b'<rss><item><title>Demo WITB</title><link>https://example.org/story/0</link>'
               b'<description>Driver: A Shaft: B Irons: C Putter: D</description></item></rss>')
        with tempfile.TemporaryDirectory() as folder, patch.object(gear, 'fetch_bytes', return_value=xml), \
             patch.object(gear, 'OUTPUT_JSON', Path(folder)/'gear.json'), \
             patch.object(sys, 'argv', ['gear', '--use-ollama', '--max-items', '1']):
            row = {**story('Demo WITB'), 'category': 'witb'}
            row['translation'] = quality.translation_record(row, 'fixture')
            gear.OUTPUT_JSON.write_text(json.dumps({'items': [row]}))
            fixture = (row['titleZh'], row['summaryZh'], BODY)
            with patch.object(gear, 'translate_with_ollama', return_value=fixture) as call:
                self.assertEqual(gear.main(), 0)
                call.assert_called_once()
                fresh = json.loads(gear.OUTPUT_JSON.read_text())['items'][0]
                self.assertEqual(fresh['detailsZh'], BODY)
                self.assertTrue(quality.local_translation(fresh))
                self.assertFalse(quality.local_translation({**fresh, 'detailsZh': BODY[::-1]}))
                with patch.object(gear, 'read') as fetch:
                    self.assertEqual(gear.main(), 0)
                    fetch.assert_not_called()
                call.assert_called_once()

    def test_news_failure_preserves_edition(self):
        items = [dict(story(f'Event {i}',i), rawDesc='example') for i in range(3)]
        with tempfile.TemporaryDirectory() as folder, patch.object(news, 'fetch_feed', return_value=items), \
             patch.object(news, 'NEWS_JSON_PATH', Path(folder)/'news.json'), \
             patch.object(sys, 'argv', ['news', '--use-ollama']), \
             patch.object(news, 'summarize_with_ollama', return_value=None) as model:
            old = json.dumps({'items': items})
            news.NEWS_JSON_PATH.write_text(old)
            self.assertNotEqual(news.main(), 0)
            self.assertEqual(model.call_count, 2)
            self.assertEqual(news.NEWS_JSON_PATH.read_text(), old)

    def test_audit(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            data = root / 'src/data'
            data.mkdir(parents=True)
            items = [story(f'Model {i}', i) for i in range(6)]
            for row in items:
                row['detailsZh'] = BODY
                row["translation"] = quality.translation_record(row, "fixture")
            scores = [dict(player=str(i)) for i in range(100)]
            def write(name, **payload):
                (data / (name+'.json')).write_text(json.dumps(dict(updatedAt='2026-12-24 06:30 MYT',**payload)))
            write('rankings',menWorldRanking=scores,womenWorldRanking=scores)
            write('news',items=items)
            write('gearReleasesDynamic',items=items)
            self.assertFalse(audit.issues(root,dt.date(2026,12,24)))
            self.assertEqual(len(audit.issues(root,dt.date(2026,12,25))),3)
            missing = {key: value for key, value in items[0].items() if key != 'detailsZh'}
            missing['translation'] = quality.translation_record(missing, 'fixture')
            write('gearReleasesDynamic', items=[missing, *items[1:]])
            self.assertIn('装备详读', audit.issues(root, dt.date(2026,12,24))[0])
            items[5]['summaryZh']='English only'
            write('gearReleasesDynamic',items=items)
            self.assertIn('第 6 条',audit.issues(root,dt.date(2026,12,24))[0])
            with patch.object(audit.urllib.request,'urlopen') as request:
                request.return_value.__enter__.return_value.read.return_value=b'{"version":"old"}'
                with self.assertRaisesRegex(ValueError,'部署落后'):
                    audit.check_live('new')


if __name__ == '__main__':
    unittest.main()
