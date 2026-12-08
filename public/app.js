import { socialAction, socialUrl, replayUrl, embedUrl, channelVideosUrl, replaySourceUrl } from './social.mjs';
'use strict';
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const node = (tag, className, text) => {
    const e = document.createElement(tag);
    if (className)
        e.className = className;
    if (text != null)
        e.textContent = text;
    return e;
};
const safeUrl = value => {
    try {
        const u = new URL(value);
        return u.protocol === 'https:' && !u.username && !u.password ? u.href : null;
    }
    catch {
        return null;
    }
};
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const dateLabel = value => new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'long', timeZone: 'UTC'
}).format(new Date(value + 'T12:00:00Z'));
const getJson = async (path) => {
    const r = await fetch(path, {
        cache: 'no-cache'
    });
    if (!r.ok)
        throw Error('HTTP ' + r.status);
    return r.json();
};
const menu = $('.menu'), nav = $('#navigation');
function closeMenu() {
    nav?.classList.remove('open');
    menu?.setAttribute('aria-expanded', 'false');
}
menu?.addEventListener('click', () => {
    const opened = nav.classList.toggle('open');
    menu.setAttribute('aria-expanded', String(opened));
});
nav?.addEventListener('click', e => {
    if (e.target.closest('a'))
        closeMenu();
});
document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && nav?.classList.contains('open')) {
        closeMenu();
        menu.focus();
    }
});
const kinds = ['partenaire', 'speaker', 'contact'];
function showForm(kind) {
    if (!kinds.includes(kind))
        return;
    $$('[data-tab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === kind)));
    $$('.form-panel').forEach(p => p.hidden = p.id !== 'panel-' + kind);
}
$$('[data-tab]').forEach(b => b.addEventListener('click', () => showForm(b.dataset.tab)));
$$('[data-form]').forEach(a => a.addEventListener('click', () => showForm(a.dataset.form)));
if (kinds.includes(location.hash.slice(1))) {
    showForm(location.hash.slice(1));
    $('#agir')?.scrollIntoView();
}
let config = {};
const configReady = getJson('config.json').then(value => {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        return;
    config = value;
    const videos = channelVideosUrl(config.youtube);
    if (videos)
        for (const a of $$('[data-channel-videos]'))
            a.href = videos;
    for (const a of $$('[data-social], #whatsapp')) {
        const k = a.id === 'whatsapp' ? 'whatsapp' : a.dataset.social;
        if (!Object.hasOwn(config, k))
            continue;
        const url = socialUrl(k, config[k]), compact = a.classList.contains('footer-social-link') || a.classList.contains('social-compact-link');
        if (url) {
            a.href = url;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.removeAttribute('data-form');
            if (!compact)
                a.textContent = (a.id === 'whatsapp' ? 'Rejoindre sur WhatsApp' : socialAction(k, url)) + ' ↗';
        }
        else {
            a.href = compact ? '#suivre' : '#agir';
            a.removeAttribute('target');
            a.removeAttribute('rel');
            if (!compact) {
                a.dataset.form = 'contact';
                a.textContent = 'Demander le lien officiel ↗';
            }
        }
        const fresh = a.cloneNode(true);
        a.replaceWith(fresh);
        if (fresh.dataset.form)
            fresh.addEventListener('click', () => showForm(fresh.dataset.form));
    }
    $('#join-note').textContent = socialUrl('whatsapp', config.whatsapp) ? 'Accès gratuit au groupe de la communauté.' : 'Le lien WhatsApp sera disponible dès sa configuration.';
    if (typeof config.email === 'string' && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(config.email)) {
        const a = node('a', '', 'Contact par e-mail');
        a.href = 'mailto:' + config.email;
        $('#socials')?.append(a);
    }
}).catch(() => {
});
// Netlify injecte form-name au déploiement lorsque la détection des formulaires est activée.
// Le repli Web3Forms conserve la compatibilité avec les anciens déploiements.
$$('form[data-kind]').forEach(form => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.reportValidity() || form.elements.botcheck.value)
        return;
    const status = $('.msg', form), button = $('button[type=submit]', form), original = button.textContent;
    status.className = 'msg';
    status.textContent = '';
    button.disabled = true;
    button.textContent = 'Envoi en cours…';
    try {
        const data = new FormData(form), controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 15000);
        try {
            if (form.elements.namedItem('form-name')?.value === form.dataset.kind) {
                data.set('form-name', form.dataset.kind);
                const r = await fetch('/', {
                    method: 'POST', headers: {
                        'Content-Type': 'application/x-www-form-urlencoded'
                    }, body: new URLSearchParams(data).toString(), signal: controller.signal
                });
                if (!r.ok)
                    throw Error('Netlify submission failed');
            }
            else {
                await configReady;
                if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(config.web3formsAccessKey || '')) {
                    status.className = 'msg err';
                    status.textContent = 'Le service de messagerie n’est pas encore activé. Réessayez après sa configuration.';
                    return;
                }
                data.set('access_key', config.web3formsAccessKey);
                data.set('from_name', 'DevSpace Africa');
                const r = await fetch('https://api.web3forms.com/submit', {
                    method: 'POST', body: data, signal: controller.signal
                });
                const j = await r.json();
                if (!r.ok || j.success !== true)
                    throw Error('Submission failed');
            }
            form.reset();
            status.className = 'msg ok';
            status.textContent = 'Merci ! Votre demande a été envoyée.';
        }
        finally {
            clearTimeout(timeout);
        }
    }
    catch {
        status.className = 'msg err';
        status.textContent = 'Impossible d’envoyer votre demande. Vos informations sont conservées dans le formulaire ; réessayez.';
    }
    finally {
        button.disabled = false;
        button.textContent = original;
    }
}));
const isEvent = e => e && typeof e.titre === 'string' && e.titre.trim() && validDate(e.date);
let archived = [], eventsLoaded = false;
function drawArchive() {
    const box = $('#past');
    if (!box)
        return;
    const q = ($('#search').value || '').trim().toLocaleLowerCase('fr').normalize('NFD').replace(/\p{Diacritic}/gu, '');
    const matches = archived.filter(e => (e.titre + ' ' + (e.description || '')).toLocaleLowerCase('fr').normalize('NFD').replace(/\p{Diacritic}/gu, '').includes(q));
    box.replaceChildren();
    for (const e of matches) {
        const article = node('article', 'event-card'), cover = node('div', 'event-cover'), body = node('div', 'card-body');
        cover.append(node('span', '', 'DEVSPACE / LIVE'), node('strong', '', e.titre));
        body.append(node('p', 'meta', dateLabel(e.date)), node('h3', '', e.titre), node('p', '', e.description || ''));
        if (!e.resume && typeof e.slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(e.slug)) {
            const a = node('a', 'text-link', 'Lire le résumé →');
            a.href = 'live/' + e.slug + '.html';
            body.append(a);
        }
        else if (!e.resume)
            body.append(node('p', 'muted', 'Résumé non disponible'));
        if (typeof e.resume === 'string' && e.resume.trim()) {
            const details = node('details', 'archive-summary');
            details.append(node('summary', 'text-link', 'Lire le résumé'), node('p', 'summary-text', e.resume));
            body.append(details);
        }
        const replay = replayUrl(e.replay) || replaySourceUrl(e.replaySource);
        if (replay) {
            const a = node('a', 'replay-link', replayUrl(e.replay) ? '▶ Voir le replay' : '▶ Ouvrir le replay annoncé');
            a.href = replay;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            body.append(a);
        }
        article.append(cover, body);
        box.append(article);
    }
    $('#event-status').textContent = matches.length ? `${matches.length} session${matches.length > 1 ? 's' : ''}` : 'Aucune session trouvée.';
}
$('#search')?.addEventListener('input', drawArchive);
const endOf = e => Date.parse(e.date + 'T' + (/^([01]\d|2[0-3]):[0-5]\d$/.test(e.fin || '') ? e.fin : '23:59') + ':00Z');
function drawMetrics(data, upcoming) {
    const box = $('#key-metrics');
    const entries = [['Événements à venir', upcoming.length], ['Webinaires archivés', data.passes.filter(isEvent).length], ...Object.entries({
            membres: 'Membres', pays: 'Pays représentés', participants: 'Participants cumulés', partenaires: 'Partenaires'
        }).filter(([k]) => Number.isSafeInteger(data.chiffres?.[k]) && data.chiffres[k] >= 0).map(([k, label]) => [label, data.chiffres[k]])];
    box.replaceChildren();
    for (const [label, value] of entries) {
        const card = node('div');
        card.append(node('strong', '', new Intl.NumberFormat('fr-FR').format(value)), node('span', '', label));
        box.append(card);
    }
}
getJson('events.json').then(data => {
    if (!data || !Array.isArray(data.passes))
        throw Error('Invalid events');
    const current = Date.now();
    const planned = (Array.isArray(data.avenir) ? data.avenir : [data.prochain]).filter(isEvent);
    const upcoming = planned.filter(e => endOf(e) >= current).sort((a, b) => (a.date + (a.debut || '')).localeCompare(b.date + (b.debut || '')));
    archived = data.passes.filter(isEvent).sort((a, b) => b.date.localeCompare(a.date));
    eventsLoaded = true;
    drawArchive();
    drawReplays();
    drawMetrics(data, upcoming);
    if (upcoming.length) {
        const box = $('#upcoming');
        box.replaceChildren();
        for (const n of upcoming) {
            const card = node('article', 'event-feature'), info = node('div');
            info.append(node('span', 'pill', 'À VENIR'), node('h3', '', n.titre), node('p', '', n.description || ''), node('p', '', dateLabel(n.date) + (n.debut ? ' · ' + n.debut + ' – ' + n.fin + ' GMT' : '') + ' · ' + (n.lieu || 'En ligne')));
            const link = safeUrl(n.lien), a = node('a', 'button', link ? 'S’inscrire gratuitement →' : 'Rester informé →');
            a.href = link || '#rejoindre';
            if (link) {
                a.target = '_blank';
                a.rel = 'noopener noreferrer';
            }
            card.append(info, a);
            box.append(card);
        }
    }
}).catch(() => {
    $('#event-status').textContent = 'Programme actualisé indisponible. Dernier résumé conservé.';
});
const newsletter = $('#newsletter-form'), usernamePattern = /^[a-zA-Z0-9_-]{1,80}$/;
let newsletterMode = '';
configReady.then(() => {
    if (!newsletter)
        return;
    if (usernamePattern.test(config.newsletterUsername || '')) {
        newsletterMode = 'buttondown';
        newsletter.action = 'https://buttondown.com/api/emails/embed-subscribe/' + config.newsletterUsername;
        for (const key of ['form-name', 'botcheck']) {
            const field = newsletter.elements.namedItem(key);
            if (field)
                field.disabled = true;
        }
    }
    else if (newsletter.elements.namedItem('form-name')?.value === 'newsletter') {
        newsletterMode = 'netlify';
    }
    if (!newsletterMode) {
        $('#newsletter-status').textContent = 'Inscription par e-mail momentanément indisponible. Suivez nos annonces sur WhatsApp.';
        return;
    }
    for (const id of ['#newsletter-email', '#newsletter-consent', '#newsletter-submit'])
        $(id).disabled = false;
    $('#newsletter-status').textContent = newsletterMode === 'buttondown' ? 'Une confirmation pourra vous être envoyée par e-mail.' : 'Votre demande sera enregistrée. Les prochains envois seront gérés par notre équipe.';
});
newsletter?.addEventListener('submit', async (e) => {
    if (!newsletterMode || !newsletter.reportValidity()) {
        e.preventDefault();
        return;
    }
    if (newsletterMode === 'buttondown') {
        $('#newsletter-status').textContent = 'Transmission au service de newsletter…';
        return;
    }
    e.preventDefault();
    if (newsletter.elements.botcheck.value)
        return;
    const button = $('#newsletter-submit'), status = $('#newsletter-status');
    button.disabled = true;
    status.textContent = 'Enregistrement…';
    status.className = 'msg';
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 15000);
    try {
        const r = await fetch('/', {
            method: 'POST', headers: {
                'Content-Type': 'application/x-www-form-urlencoded'
            }, body: new URLSearchParams(new FormData(newsletter)).toString(), signal: controller.signal
        });
        if (!r.ok)
            throw Error('HTTP');
        newsletter.reset();
        status.textContent = 'Merci ! Votre demande d’inscription a été enregistrée.';
        status.className = 'msg ok';
    }
    catch {
        status.textContent = 'Enregistrement impossible. Réessayez ou rejoignez-nous sur WhatsApp.';
        status.className = 'msg err';
    }
    finally {
        clearTimeout(timer);
        button.disabled = false;
    }
});
let channelCatalog = [];
function external(href, label, cls = 'text-link') {
    const a = node('a', cls, label);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
}
function drawReplays() {
    const box = $('#replay-list');
    if (!box)
        return;
    const channel = channelVideosUrl(config.youtube) || 'https://www.youtube.com/@devspaceafrica/videos';
    const entries = [], seen = new Set();
    for (const e of archived) {
        const url = replayUrl(e.replay), source = replaySourceUrl(e.replaySource);
        if (url || source) {
            const k = url || source;
            if (!seen.has(k)) {
                seen.add(k);
                entries.push({
                    title: e.titre, date: e.date, url: k, embed: url && channelCatalog.find(v => replayUrl(v.url) === url)?.embeddable !== false ? embedUrl(url) : null, source: replaySourceUrl(e.source), announced: !url
                });
            }
        }
    }
    for (const v of channelCatalog) {
        const url = replayUrl(v.url);
        if (!url || seen.has(url) || typeof v.title !== 'string' || !v.title.trim())
            continue;
        seen.add(url);
        entries.push({
            title: v.title, date: v.date, url, embed: v.embeddable === true ? embedUrl(url) : null
        });
    }
    entries.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    box.replaceChildren();
    for (const v of entries) {
        const card = node('article', 'replay-card'), media = node('div', 'replay-media');
        media.append(node('span', 'replay-kicker', 'DEVSPACE LIVE • REPLAY'));
        if (v.embed) {
            const play = node('button', 'play-button', '▶');
            play.type = 'button';
            play.setAttribute('aria-label', 'Charger le lecteur YouTube : ' + v.title);
            media.append(play, node('span', 'replay-media-label', 'Regarder la vidéo'));
            play.addEventListener('click', () => {
                const frame = node('iframe');
                frame.src = v.embed + '?autoplay=1';
                frame.title = 'Replay : ' + v.title;
                frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
                frame.allowFullscreen = true;
                frame.referrerPolicy = 'strict-origin-when-cross-origin';
                media.replaceChildren(frame);
                frame.focus();
            });
        }
        else {
            const a = external(v.url, '▶', 'play-button');
            a.setAttribute('aria-label', 'Ouvrir : ' + v.title);
            media.append(a, node('span', 'replay-media-label', v.announced ? 'Replay annoncé par DevSpace Africa' : 'Regarder sur YouTube'));
        }
        const body = node('div', 'replay-body');
        if (validDate(v.date))
            body.append(node('p', 'meta', dateLabel(v.date)));
        body.append(node('h4', '', v.title), external(v.url, v.announced ? 'Ouvrir le replay ↗' : 'Ouvrir sur YouTube ↗'));
        if (v.source)
            body.append(external(v.source, 'Voir l’annonce officielle ↗'));
        card.append(media, body);
        box.append(card);
    }
    const card = node('article', 'replay-card'), media = node('div', 'replay-media'), body = node('div', 'replay-body');
    const play = external(channel, '▶', 'play-button');
    play.setAttribute('aria-label', 'Voir toutes les vidéos YouTube');
    media.append(node('span', 'replay-kicker', 'DEVSPACE AFRICA • YOUTUBE'), play, node('span', 'replay-media-label', 'Accéder à la chaîne officielle'));
    body.append(node('h4', '', 'Toutes nos vidéos'), node('p', '', 'Retrouvez les dernières publications, les lives et les replays sur notre chaîne.'), external(channel, 'Voir toutes les vidéos ↗'));
    card.append(media, body);
    box.append(card);
}
// A failed catalogue request must not replace the static replay fallback or the archives.
Promise.all([configReady, getJson('videos.json')]).then(([, data]) => {
    const expected = channelVideosUrl(config.youtube);
    if (expected && data?.channel && expected === 'https://www.youtube.com/' + data.channel + '/videos' && Array.isArray(data.videos)) {
        channelCatalog = data.videos.filter(v => v && typeof v === 'object').slice(0, 50);
        if (eventsLoaded)
            drawReplays();
    }
}).catch(() => {
});
