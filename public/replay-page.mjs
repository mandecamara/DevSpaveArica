import { replayUrl } from './social.mjs';
const block = document.querySelector('#legacy-replay');
if (block)
    fetch('../events.json', {
        cache: 'no-cache'
    }).then(r => {
        if (!r.ok)
            throw Error('HTTP');
        return r.json();
    }).then(data => {
        const event = data.passes.find(e => e.slug === block.dataset.slug), url = replayUrl(event?.replay);
        if (url) {
            document.querySelector('#legacy-video').href = url;
            block.hidden = false;
        }
    }).catch(() => {
    });
