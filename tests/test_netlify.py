import unittest, tomllib
from pathlib import Path
from html.parser import HTMLParser
ROOT = Path(__file__).resolve().parents[1]

class Forms(HTMLParser):

    def __init__(self):
        super().__init__()
        self.forms = {}
        self.current = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'form':
            self.current = a.get('name')
            if self.current:
                self.forms[self.current] = [a, set()]
        elif self.current and tag in ('input', 'textarea', 'select') and ('name' in a):
            self.forms[self.current][1].add(a['name'])

    def handle_endtag(self, tag):
        if tag == 'form':
            self.current = None

class NetlifyTests(unittest.TestCase):

    def test_publish_scope(self):
        self.assertEqual(tomllib.loads((ROOT / 'netlify.toml').read_text())['build']['publish'], 'public')
        for name in ('tools', 'tests', 'README.md', 'netlify.toml'):
            self.assertFalse((ROOT / 'public' / name).exists())

    def test_forms(self):
        p = Forms()
        p.feed((ROOT / 'public/index.html').read_text())
        self.assertEqual(set(p.forms), {'contact', 'partenaire', 'speaker', 'newsletter'})
        for name, (attrs, fields) in p.forms.items():
            self.assertEqual(attrs['data-netlify'], 'true')
            self.assertEqual(attrs['netlify-honeypot'], 'botcheck')
            self.assertEqual(attrs['method'], 'post')
            self.assertEqual(attrs.get('data-kind', 'newsletter'), name)
            self.assertTrue({'email', 'botcheck', 'consentement'} <= fields)
            self.assertTrue((ROOT / 'public' / attrs['action'].lstrip('/')).is_file())

    def test_headers(self):
        h = (ROOT / 'public/_headers').read_text()
        self.assertIn('frame-src https://www.youtube-nocookie.com', h)
        self.assertIn("form-action 'self' https://buttondown.com", h)
        self.assertIn('/admin/*\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-store', h)
        self.assertIn('/events.json\n  Cache-Control: no-cache', h)
if __name__ == '__main__':
    unittest.main()
