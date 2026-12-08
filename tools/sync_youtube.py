"""Optional build-time public catalogue. No key is written to the site or logs."""
import json, os, re, sys
from pathlib import Path
from urllib.parse import urlencode, urlparse
from urllib.request import urlopen
ROOT = Path(__file__).resolve().parents[1]

def request(resource, key, **params):
    with urlopen('https://www.googleapis.com/youtube/v3/' + resource + '?' + urlencode({**params, 'key': key}), timeout=12) as response:
        return json.load(response)

def catalogue(handle, key, api=request):
    channel = api('channels', key, part='id,contentDetails', forHandle=handle)['items'][0]
    playlist = channel['contentDetails']['relatedPlaylists']['uploads']
    items = api('playlistItems', key, part='contentDetails', playlistId=playlist, maxResults=50).get('items', [])
    ids = list(dict.fromkeys((i['contentDetails']['videoId'] for i in items if re.fullmatch('[A-Za-z0-9_-]{11}', i['contentDetails']['videoId']))))
    if not ids:
        return []
    videos = api('videos', key, part='snippet,status', id=','.join(ids)).get('items', [])
    out = []
    for v in videos:
        snippet = v['snippet']
        status = v['status']
        vid = v['id']
        if vid not in ids or snippet.get('channelId') != channel['id'] or status.get('privacyStatus') != 'public':
            continue
        out.append({'title': snippet['title'], 'date': snippet['publishedAt'][:10], 'url': 'https://www.youtube.com/watch?v=' + vid, 'embeddable': status.get('embeddable') is True})
    return sorted(out, key=lambda x: x['date'], reverse=True)

def main():
    key = os.getenv('YOUTUBE_API_KEY')
    if not key:
        print('YouTube: synchronisation facultative non configurée. Replays manuels conservés.')
        return
    try:
        from datetime import datetime, timezone
        cfg = json.loads((ROOT / 'public/config.json').read_text())
        url = urlparse(cfg['youtube'])
        handle = url.path.strip('/').removesuffix('/videos')
        if url.scheme != 'https' or url.hostname not in ('youtube.com', 'www.youtube.com', 'm.youtube.com') or (not re.fullmatch('@[A-Za-z0-9_.-]+', handle)):
            raise ValueError('handle')
        videos = catalogue(handle, key)
        dest = ROOT / 'public/videos.json'
        tmp = dest.with_suffix('.tmp')
        tmp.write_text(json.dumps({'channel': handle, 'videos': videos, 'updatedAt': datetime.now(timezone.utc).isoformat()}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        tmp.replace(dest)
        print(f'YouTube : {len(videos)} vidéo(s) publique(s).')
    except Exception:
        print('YouTube : synchronisation impossible. Catalogue livré et replays manuels conservés.', file=sys.stderr)
if __name__ == '__main__':
    main()
