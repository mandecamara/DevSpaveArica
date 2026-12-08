import test from 'node:test';
import assert from 'node:assert/strict';
import { socialUrl, videoId, replayUrl, embedUrl, socialAction } from '../public/social.mjs';
import { readFileSync } from 'node:fs';
const { publicEvents } = await import('data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('../public/admin/data.js', import.meta.url))).toString('base64'));
test('official social links only', () => {
    assert(socialUrl('whatsapp', 'https://chat.whatsapp.com/example'));
    assert(socialUrl('whatsapp', 'https://www.whatsapp.com/channel/example'));
    assert(socialUrl('facebook', 'https://www.facebook.com/example'));
    assert(socialUrl('linkedin', 'https://www.linkedin.com/company/example'));
    assert(socialUrl('youtube', 'https://www.youtube.com/@example'));
    for (const x of ['https://youtube.com.evil.test/@example', 'http://youtube.com/@example', 'https://me:pass@youtube.com/@example', 'javascript:alert(1)', 'https://youtube.com:444/@example'])
        assert.equal(socialUrl('youtube', x), null);
});
test('video formats normalize to official YouTube playback', () => {
    const id = 'AbCdEf123_-';
    for (const link of [`https://www.youtube.com/watch?v=${id}&t=2`, `https://youtu.be/${id}`, `https://www.youtube.com/live/${id}`, `https://www.youtube.com/shorts/${id}`, `https://www.youtube-nocookie.com/embed/${id}`]) {
        assert.equal(videoId(link), id);
        assert.equal(replayUrl(link), 'https://www.youtube.com/watch?v=' + id);
        assert.equal(embedUrl(link), 'https://www.youtube-nocookie.com/embed/' + id);
    }
});
test('reject non-video and untrusted URLs', () => {
    for (const link of ['https://www.youtube.com/@channel', 'https://youtube.com.evil.test/watch?v=AbCdEf123_-', 'https://youtu.be/short', 'https://user@youtu.be/AbCdEf123_-', 'https://youtu.be/AbCdEf123_-/extra', 'https://www.youtube.com/watch?v=%3Cscript%3E'])
        assert.equal(videoId(link), null);
});
test('replay metadata exported without private fields', () => {
    const replay = 'https://www.youtube.com/watch?v=AbCdEf123_-';
    const out = publicEvents({
        avenir: [], passes: [{
                titre: 'Test', date: '2026-01-01', replay, email: 'private@example.org'
            }], chiffres: {}
    });
    assert.equal(out.passes[0].replay, replay);
    assert(!JSON.stringify(out).includes('private@example.org'));
});
test('configured official pages are accepted and button labels are accurate', () => {
    const c = JSON.parse(readFileSync(new URL('../public/config.json', import.meta.url), 'utf8'));
    for (const k of ['whatsapp', 'facebook', 'linkedin', 'youtube'])
        assert.equal(socialUrl(k, c[k]), c[k]);
    assert.equal(socialAction('facebook', c.facebook), 'Suivre nos actualités');
    assert.equal(socialAction('linkedin', c.linkedin), 'Suivre notre page');
    assert.equal(socialAction('linkedin', 'https://www.linkedin.com/company/example/'), 'Suivre notre page');
    assert.equal(socialAction('youtube', c.youtube), 'Découvrir notre chaîne');
    assert.equal(videoId(c.youtube), null);
});
test('updated social destinations and legacy post labels', () => {
    const c = JSON.parse(readFileSync(new URL('../public/config.json', import.meta.url), 'utf8'));
    assert.deepEqual(Object.fromEntries(Object.keys({
        "facebook": "https://www.facebook.com/profile.php?id=61594235675325", "youtube": "https://youtube.com/@devspaceafrica?si=m4nUqstACVj8IWmf", "whatsapp": "https://chat.whatsapp.com/FG4qZgPcnMwIEN7pRMTr6N?s=cl&p=a&iam=2", "linkedin": "https://www.linkedin.com/company/devspace-africa/"
    }).map(k => [k, c[k]])), {
        "facebook": "https://www.facebook.com/profile.php?id=61594235675325", "youtube": "https://youtube.com/@devspaceafrica?si=m4nUqstACVj8IWmf", "whatsapp": "https://chat.whatsapp.com/FG4qZgPcnMwIEN7pRMTr6N?s=cl&p=a&iam=2", "linkedin": "https://www.linkedin.com/company/devspace-africa/"
    });
    assert.equal(socialAction('facebook', 'https://www.facebook.com/example/posts/123'), 'Voir la publication');
    assert.equal(socialAction('linkedin', 'https://www.linkedin.com/posts/example'), 'Voir la publication');
});
