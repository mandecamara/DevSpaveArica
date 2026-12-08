import unittest, json, sys
from pathlib import Path
from html.parser import HTMLParser
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from sync_youtube import catalogue

class ReplayTests(unittest.TestCase):

    def test_provided_video_and_archive(self):
        data = json.loads((ROOT / 'public/events.json').read_text())
        video = 'https://www.youtube.com/watch?v=ZT-B7s2_dWA'
        event = next((e for e in data['passes'] if 'SuguPrix' in e['titre']))
        self.assertEqual(event['replay'], video)
        self.assertFalse(any(('SuguPrix' in e['titre'] for e in data['avenir'])))
        h = (ROOT / 'public/index.html').read_text()
        self.assertEqual(h.count('href="' + video + '"'), 3)
        self.assertIn('https://www.youtube.com/@devspaceafrica/videos', h)
        self.assertNotIn('Les vidéos seront affichées ici dès leur publication.', h)

    def test_catalogue_filters_private_and_foreign(self):
        ids = ['ZT-B7s2_dWA', 'AbCdEf123_-', 'BcDeFg234_-']

        def api(resource, key, **params):
            if resource == 'channels':
                return {'items': [{'id': 'official', 'contentDetails': {'relatedPlaylists': {'uploads': 'uploads'}}}]}
            if resource == 'playlistItems':
                return {'items': [{'contentDetails': {'videoId': i}} for i in ids]}
            return {'items': [{'id': i, 'snippet': {'title': 'Test', 'publishedAt': '2026-11-28T12:00:00Z', 'channelId': 'official' if k < 2 else 'foreign'}, 'status': {'privacyStatus': 'private' if k == 1 else 'public', 'embeddable': False}} for k, i in enumerate(ids)]}
        self.assertEqual(catalogue('@devspaceafrica', 'test', api), [{'title': 'Test', 'date': '2026-11-28', 'url': 'https://www.youtube.com/watch?v=ZT-B7s2_dWA', 'embeddable': False}])
