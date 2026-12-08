import unittest, json
from html.parser import HTMLParser
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]

class Links(HTMLParser):

    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'a' and ('data-social' in a or a.get('id') == 'whatsapp'):
            self.links.append(a)

class SocialHTMLTests(unittest.TestCase):

    def test_direct_links(self):
        c = json.loads((ROOT / 'public/config.json').read_text())
        p = Links()
        p.feed((ROOT / 'public/index.html').read_text())
        self.assertEqual(len(p.links), 14)
        for a in p.links:
            key = a.get('data-social', 'whatsapp')
            self.assertEqual(a['href'], c[key])
            self.assertEqual(a['target'], '_blank')
            self.assertEqual(set(a['rel'].split()), {'noopener', 'noreferrer'})
            self.assertNotIn('data-form', a)
        for key in ['whatsapp', 'facebook', 'linkedin', 'youtube']:
            self.assertEqual(sum((a.get('data-social') == key for a in p.links)), 4 if key == 'youtube' else 3)
if __name__ == '__main__':
    unittest.main()
