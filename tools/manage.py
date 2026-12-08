"""Local administration; never deploy this directory."""
import argparse, datetime as dt, html, json, re, shutil, unicodedata, os, tempfile
from pathlib import Path
from urllib.parse import urlparse
from xml.etree.ElementTree import Element, SubElement, ElementTree
ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'public'
DATA = PUBLIC / 'events.json'
ORIGIN = 'https://devspaceafrica.org'

def date(value):
    if dt.date.fromisoformat(value).isoformat() != value:
        raise ValueError('Date attendue : AAAA-MM-JJ')
    return value

def clock(value):
    if not re.fullmatch('(?:[01]\\d|2[0-3]):[0-5]\\d', value):
        raise ValueError('Heure attendue : HH:MM')
    return value

def https(value):
    if not value:
        return ''
    u = urlparse(value)
    if u.scheme != 'https' or not u.hostname or u.username or u.password:
        raise ValueError('URL HTTPS requise')
    return value

def slugify(value):
    s = unicodedata.normalize('NFKD', value).encode('ascii', 'ignore').decode().lower()
    return re.sub('[^a-z0-9]+', '-', s).strip('-')[:70].strip('-') or 'session'

def load():
    d = json.loads(DATA.read_text(encoding='utf-8'))
    if not isinstance(d, dict) or not isinstance(d.get('passes'), list):
        raise ValueError('Données invalides : aucune écriture effectuée')
    if 'avenir' not in d:
        d['avenir'] = [d['prochain']] if d.get('prochain') else []
    d.pop('prochain', None)
    return d

def atomic(path, content):
    with tempfile.NamedTemporaryFile('w', encoding='utf-8', dir=path.parent, delete=False) as f:
        temp = f.name
        f.write(content)
    os.replace(temp, path)

def backup():
    target = ROOT / 'backups' / dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%S%f')
    target.mkdir(parents=True)
    for path in [DATA, PUBLIC / 'sitemap.xml']:
        if path.exists():
            shutil.copy2(path, target / path.name)
    shutil.copytree(PUBLIC / 'live', target / 'live')

def save(data):
    data['passes'].sort(key=lambda x: x['date'], reverse=True)
    atomic(DATA, json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    root = Element('urlset', {'xmlns': 'http://www.sitemaps.org/schemas/sitemap/0.9'})
    urls = ['/', '/confidentialite.html'] + [f"/live/{p['slug']}.html" for p in data['passes'] if re.fullmatch('[a-z0-9]+(?:-[a-z0-9]+)*', p.get('slug', '')) and (PUBLIC / 'live' / f"{p['slug']}.html").is_file()]
    for u in dict.fromkeys(urls):
        SubElement(SubElement(root, 'url'), 'loc').text = ORIGIN + u
    import io
    output = io.StringIO()
    ElementTree(root).write(output, encoding='unicode', xml_declaration=True)
    atomic(PUBLIC / 'sitemap.xml', output.getvalue())

def render(title, day, speaker, summary, slug):
    e = html.escape
    paras = ''.join(('<p>' + e(p).replace('\n', '<br>') + '</p>' for p in re.split('\\n\\s*\\n', summary) if p.strip()))
    return f'<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{e(title)} | DevSpace Live</title><meta name="description" content="{e(summary[:155])}"><link rel="canonical" href="{ORIGIN}/live/{slug}.html"><link rel="stylesheet" href="../style.css"><link rel="icon" href="../logo.png"></head><body><header class="header"><div class="container nav"><a class="brand" href="../"><img src="../logo.png" width="46" height="46" alt="">DevSpace Africa</a><nav class="simple"><a href="../#live">← Événements</a></nav></div></header><main class="section"><article class="container art"><div class="eyebrow">DEVSPACE LIVE / RÉSUMÉ</div><h1>{e(title)}</h1><p class="meta">{e(day)} · {e(speaker)}</p>{paras}<a class="button" href="../#rejoindre">Rejoindre la communauté →</a></article></main></body></html>'

def main():
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest='cmd', required=True)
    sub.add_parser('list')
    n = sub.add_parser('next')
    n.add_argument('--title', required=True)
    n.add_argument('--date', required=True)
    n.add_argument('--description', required=True)
    n.add_argument('--start', default='20:30')
    n.add_argument('--end', default='21:30')
    n.add_argument('--location', default='En ligne, Google Meet')
    n.add_argument('--url', default='')
    n.add_argument('--replace-future', action='store_true')
    a = sub.add_parser('archive')
    a.add_argument('--title', required=True)
    a.add_argument('--date', required=True)
    a.add_argument('--speaker', required=True)
    a.add_argument('--summary', type=Path, required=True)
    args = p.parse_args()
    d = load()
    if args.cmd == 'list':
        print(json.dumps(d, ensure_ascii=False, indent=2))
        return
    day = date(args.date)
    title = args.title.strip()
    if not title:
        raise ValueError('Titre vide')
    today = dt.datetime.now(dt.timezone.utc).date().isoformat()
    if args.cmd == 'next':
        if day < today or clock(args.start) >= clock(args.end):
            raise ValueError('Date future et heure de fin après le début requises')
        url = https(args.url)
        existing = next((x for x in d['avenir'] if (x['titre'], x['date']) == (title, day)), None)
        if existing and (not args.replace_future):
            raise ValueError('Cet événement existe déjà. Utilisez --replace-future pour le modifier.')
        if existing:
            d['avenir'].remove(existing)
        d['avenir'].append({'titre': title, 'date': day, 'description': args.description, 'debut': args.start, 'fin': args.end, 'lieu': args.location, 'lien': url})
        backup()
        save(d)
    else:
        if day > today:
            raise ValueError('Un résumé ne peut pas être daté dans le futur')
        summary = args.summary.read_text(encoding='utf-8').strip()
        if not summary:
            raise ValueError('Résumé vide')
        slug = slugify(title) + '-' + day
        existing = next((x for x in d['passes'] if (x['titre'], x['date']) == (title, day)), None)
        if existing and existing.get('slug'):
            raise ValueError('Ce résumé existe déjà. Modifiez son fichier explicitement.')
        dest = PUBLIC / 'live' / f'{slug}.html'
        i = 2
        while dest.exists():
            slug = slugify(title) + '-' + day + '-' + str(i)
            dest = PUBLIC / 'live' / f'{slug}.html'
            i += 1
        entry = {'titre': title, 'date': day, 'description': ' '.join(summary.split())[:200], 'slug': slug}
        if existing:
            d['passes'].remove(existing)
        d['passes'].append(entry)
        d['avenir'] = [x for x in d['avenir'] if (x['titre'], x['date']) != (title, day)]
        backup()
        atomic(dest, render(title, day, args.speaker, summary, slug))
        save(d)
    print('Enregistré. Sauvegarde dans backups/. Republiez uniquement public/.')
if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, KeyError) as e:
        raise SystemExit(f'Erreur : {e}')
