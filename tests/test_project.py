import unittest, json, sys, tempfile, shutil, subprocess
from pathlib import Path
from html.parser import HTMLParser
from xml.etree import ElementTree
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import manage

class Parser(HTMLParser):

    def __init__(self):
        super().__init__()
        self.ids = []
        self.labels = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if 'id' in a:
            self.ids.append(a['id'])
        if tag == 'label' and 'for' in a:
            self.labels.append(a['for'])

class Tests(unittest.TestCase):

    def test_html(self):
        for path in (ROOT / 'public').rglob('*.html'):
            p = Parser()
            p.feed(path.read_text())
            self.assertEqual(len(p.ids), len(set(p.ids)), str(path))
            self.assertTrue(set(p.labels) <= set(p.ids))

    def test_json_xml(self):
        d = json.loads((ROOT / 'public/events.json').read_text())
        self.assertIsInstance(d['passes'], list)
        ElementTree.parse(ROOT / 'public/sitemap.xml')
        json.loads((ROOT / 'vercel.json').read_text())

    def test_archives(self):
        d = json.loads((ROOT / 'public/events.json').read_text())
        self.assertTrue(all(((ROOT / 'public/live' / f"{p['slug']}.html").exists() for p in d['passes'] if p.get('slug'))))

    def test_injection(self):
        raw = '</script><img src=x onerror=alert(1)>'
        out = manage.render(raw, '2026-01-01', raw, raw, 'test')
        self.assertNotIn(raw, out)
        self.assertIn('&lt;/script&gt;', out)

    def test_validation(self):
        for bad in ['javascript:alert(1)', 'http://example.com', 'https://user:pw@example.com']:
            with self.assertRaises(ValueError):
                manage.https(bad)
        with self.assertRaises(ValueError):
            manage.date('2026-02-30')
        with self.assertRaises(ValueError):
            manage.clock('25:00')

    def test_admin_not_public(self):
        self.assertFalse((ROOT / 'public/tools').exists())
        self.assertFalse((ROOT / 'public/devspace-admin.html').exists())

    def test_cli_archive(self):
        with tempfile.TemporaryDirectory() as folder:
            r = Path(folder)
            shutil.copytree(ROOT / 'public', r / 'public')
            shutil.copytree(ROOT / 'tools', r / 'tools')
            s = r / 'summary.txt'
            s.write_text('Résumé de test <script>')
            cmd = [sys.executable, str(r / 'tools/manage.py'), 'archive', '--title', 'Test', '--date', '2026-01-01', '--speaker', 'Intervenant', '--summary', str(s)]
            subprocess.run(cmd, check=True, capture_output=True)
            self.assertTrue((r / 'public/live/test-2026-01-01.html').exists())
            self.assertTrue(list((r / 'backups').iterdir()))
            self.assertNotEqual(subprocess.run(cmd, capture_output=True).returncode, 0)
if __name__ == '__main__':
    unittest.main()
