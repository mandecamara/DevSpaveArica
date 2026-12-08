import { socialUrl, replayUrl, replaySourceUrl } from '../social.mjs';
import { createKey, seal, unseal, validateEnvelope } from './vault.js';
import { normalize, validDate, metricNames, endOf, readSubscribers, usernamePattern, publicEvents } from './data.js';
const $ = id => document.getElementById(id), STORE = 'devspace-v3-encrypted-vault', fields = ['whatsapp', 'linkedin', 'facebook', 'youtube', 'email', 'web3formsAccessKey'];
let key = null, salt = null, state = null, imported = null, edit = null, timer = null, busy = false, stored = null, view = 'events';
function msg(id, text, error = false) {
    $(id).textContent = text;
    $(id).className = 'msg ' + (error ? 'err' : 'ok');
}
function url(s) {
    if (!s)
        return '';
    const u = new URL(s);
    if (u.protocol !== 'https:' || u.username || u.password)
        throw Error('Utilisez uniquement des liens HTTPS sans identifiants.');
    return u.href;
}
const validateState = normalize;
async function fetchJson(path) {
    const r = await fetch(path, {
        cache: 'no-cache'
    });
    if (!r.ok)
        throw Error('Fichier public indisponible.');
    return r.json();
}
function updateGate() {
    const exists = !!(imported || stored);
    $('gate-title').textContent = exists ? 'Déverrouiller le coffre' : 'Créer votre coffre';
    $('gate-help').textContent = exists ? 'Saisissez votre mot de passe pour déchiffrer les données.' : 'Choisissez un mot de passe fort (14 caractères minimum).';
    $('confirm-wrap').hidden = exists;
    $('confirm').required = !exists;
    $('password').minLength = exists ? 1 : 14;
    $('password').autocomplete = exists ? 'current-password' : 'new-password';
    $('unlock-btn').textContent = exists ? 'Déverrouiller' : 'Créer le coffre';
}
async function persist(next, newKey = key, newSalt = salt) {
    const envelope = await seal(next, newKey, newSalt);
    localStorage.setItem(STORE, JSON.stringify(envelope));
    stored = envelope;
    state = next;
    key = newKey;
    salt = newSalt;
}
function touch() {
    if (!key)
        return;
    clearTimeout(timer);
    timer = setTimeout(() => {
        if (busy) {
            touch();
            return;
        }
        lock();
    }, 5 * 60 * 1000);
}
function lock() {
    if (busy)
        return;
    clearTimeout(timer);
    key = null;
    salt = null;
    state = null;
    edit = null;
    imported = null;
    for (const f of document.querySelectorAll('form'))
        f.reset();
    $('event-list').replaceChildren();
    $('subscriber-list').replaceChildren();
    $('subscriber-count').textContent = '';
    $('subscriber-date').textContent = '';
    $('stat-subs').textContent = '—';
    $('stat-next').textContent = '—';
    $('stat-count').textContent = '0';
    $('editor-title').textContent = 'Nouvel événement';
    $('status').textContent = '';
    $('workspace').hidden = true;
    $('gate').hidden = false;
    updateGate();
    msg('gate-msg', 'Coffre verrouillé.');
    $('password').focus();
}
for (const event of ['pointerdown', 'keydown'])
    document.addEventListener(event, touch, {
        passive: true
    });
window.addEventListener('storage', e => {
    if (e.key === STORE) {
        location.reload();
    }
});
try {
    if (!globalThis.crypto?.subtle)
        throw Error('HTTPS ou localhost est obligatoire.');
    const raw = localStorage.getItem(STORE);
    if (raw)
        stored = validateEnvelope(JSON.parse(raw));
    updateGate();
}
catch (e) {
    msg('gate-msg', e.message, true);
    $('unlock-btn').disabled = true;
}
$('restore').addEventListener('change', async () => {
    try {
        if (busy)
            return;
        const f = $('restore').files[0];
        if (!f)
            return;
        if (f.size > 8500000)
            throw Error('Fichier trop volumineux.');
        imported = validateEnvelope(JSON.parse(await f.text()));
        if (globalThis.crypto?.subtle)
            $('unlock-btn').disabled = false;
        updateGate();
        msg('gate-msg', 'Sauvegarde sélectionnée. Saisissez son mot de passe.');
    }
    catch (e) {
        imported = null;
        updateGate();
        msg('gate-msg', 'Sauvegarde invalide.', true);
    }
    finally {
        $('restore').value = '';
    }
});
$('unlock').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy)
        return;
    busy = true;
    $('unlock-btn').disabled = true;
    const password = $('password').value;
    try {
        if (imported || stored) {
            const result = await unseal(imported || stored, password);
            validateState(result.data);
            if (imported) {
                if (stored && !confirm('Remplacer le coffre actuel par cette sauvegarde ?'))
                    return;
                localStorage.setItem(STORE, JSON.stringify(imported));
                stored = imported;
                imported = null;
            }
            key = result.key;
            salt = result.salt;
            state = result.data;
        }
        else {
            if (password !== $('confirm').value)
                throw Error('Les mots de passe ne correspondent pas.');
            const created = await createKey(password);
            const [events, config] = await Promise.all([fetchJson('../events.json'), fetchJson('../config.json')]);
            await persist(validateState({
                events, config
            }), created.key, created.salt);
        }
        $('gate').hidden = true;
        $('workspace').hidden = false;
        $('unlock').reset();
        msg('status', 'Coffre ouvert.');
        switchPanel('events');
        touch();
    }
    catch (e) {
        msg('gate-msg', e.name === 'OperationError' ? 'Mot de passe incorrect ou coffre altéré.' : e.message, true);
    }
    finally {
        $('password').value = '';
        $('confirm').value = '';
        busy = false;
        $('unlock-btn').disabled = false;
    }
});
$('lock').addEventListener('click', lock);
function button(text, fn, del = false) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    if (del)
        b.dataset.delete = '1';
    b.addEventListener('click', fn);
    return b;
}
function render() {
    if (!state)
        return;
    $('stat-next').textContent = String(state.events.avenir.filter(e => endOf(e) >= Date.now()).length);
    $('stat-count').textContent = String(state.events.passes.length);
    $('stat-subs').textContent = state.importedAt ? String(state.subscribers.length) : '—';
    const list = $('event-list');
    list.replaceChildren();
    const archive = view === 'archives';
    $('list-title').textContent = archive ? 'Résumés des webinaires' : 'Événements programmés';
    const all = (archive ? state.events.passes : state.events.avenir).map((e, i) => [archive ? 'archive' : 'next', i, e]).sort((a, b) => archive ? b[2].date.localeCompare(a[2].date) : a[2].date.localeCompare(b[2].date));
    if (!all.length)
        list.textContent = archive ? 'Aucun résumé.' : 'Aucun événement.';
    for (const [kind, i, event] of all) {
        const row = document.createElement('div');
        row.className = 'event-row';
        const info = document.createElement('div'), title = document.createElement('strong'), sub = document.createElement('small');
        title.textContent = event.titre;
        sub.textContent = (kind === 'next' ? (endOf(event) < Date.now() ? 'Date passée · à confirmer' : 'Programmé') : (event.resume || event.slug ? 'Résumé disponible' : 'Résumé à rédiger')) + ' · ' + event.date;
        info.append(title, sub);
        const actions = document.createElement('div');
        actions.className = 'row-actions';
        actions.append(button('Modifier', () => loadEvent(kind, i, event)), button('Supprimer', () => removeEvent(kind, i, event), true));
        if (kind === 'next' && endOf(event) < Date.now())
            actions.prepend(button('Rédiger le résumé', () => {
                loadEvent(kind, i, event);
                $('kind').value = 'archive';
                $('summary').focus();
            }));
        row.append(info, actions);
        list.append(row);
    }
    for (const f of fields)
        $(f).value = state.config[f] || '';
    $('newsletterUsername').value = state.config.newsletterUsername || '';
    for (const k of Object.keys(metricNames))
        $('metric-' + k).value = state.events.chiffres[k] ?? '';
    renderSubscribers();
}
function renderSubscribers() {
    if (!state)
        return;
    const q = $('subscriber-search').value.toLowerCase().trim(), matches = state.subscribers.filter(x => x.email.toLowerCase().includes(q));
    $('subscriber-list').replaceChildren();
    for (const x of matches.slice(0, 200)) {
        const row = document.createElement('div');
        row.className = 'subscriber-row';
        const email = document.createElement('strong'), status = document.createElement('small');
        email.textContent = x.email;
        status.textContent = x.status;
        row.append(email, status);
        $('subscriber-list').append(row);
    }
    $('subscriber-count').textContent = state.importedAt ? `${matches.length} résultat(s)${matches.length > 200 ? ' · 200 affichés' : ''} sur ${state.subscribers.length}` : 'Aucun import effectué.';
    $('subscriber-date').textContent = state.importedAt ? 'Dernier import : ' + new Date(state.importedAt).toLocaleString('fr-FR') : '';
}
function newEvent() {
    edit = null;
    $('event-form').reset();
    $('kind').value = view === 'archives' ? 'archive' : 'next';
    $('editor-title').textContent = view === 'archives' ? 'Nouveau résumé' : 'Nouvel événement';
}
$('new-event').addEventListener('click', newEvent);
function loadEvent(kind, i, e) {
    edit = {
        kind, i
    };
    $('editor-title').textContent = 'Modifier la publication';
    for (const [id, v] of Object.entries({
        kind, title: e.titre, date: e.date, start: e.debut, end: e.fin, place: e.lieu, url: e.lien, desc: e.description, summary: e.resume, replay: e.replay, replaySource: e.replaySource
    }))
        $(id).value = v || '';
    $('title').focus();
}
function removeFrom(s, kind, i) {
    (kind === 'next' ? s.events.avenir : s.events.passes).splice(i, 1);
}
async function save(next, success) {
    if (busy || !key)
        return false;
    busy = true;
    try {
        await persist(next);
        render();
        msg('status', success);
        touch();
        return true;
    }
    catch (e) {
        msg('status', 'Enregistrement impossible : ' + e.message, true);
        return false;
    }
    finally {
        busy = false;
    }
}
async function removeEvent(kind, i, e) {
    if (busy || !confirm('Supprimer « ' + e.titre + ' » du programme ?'))
        return;
    const next = structuredClone(state);
    removeFrom(next, kind, i);
    if (await save(next, 'Événement supprimé du coffre.'))
        newEvent();
}
$('event-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy || !key)
        return;
    try {
        const v = id => $(id).value.trim(), kind = v('kind'), date = v('date'), start = v('start'), end = v('end');
        if (!validDate(date) || !v('title') || !v('desc'))
            throw Error('Titre, date et description obligatoires.');
        if ((start || end) && (!start || !end || start >= end))
            throw Error('Les deux horaires sont requis et la fin doit suivre le début.');
        if (kind === 'next' && endOf({
            date, fin: end
        }) < Date.now())
            throw Error('Choisissez une date à venir ou archivez cette session.');
        if (kind === 'archive' && date > new Date().toISOString().slice(0, 10))
            throw Error('Un résumé ne peut pas être daté dans le futur.');
        const next = structuredClone(state), old = edit ? (edit.kind === 'next' ? state.events.avenir : state.events.passes)[edit.i] : null;
        const record = {
            titre: v('title'), date, description: v('desc'), debut: start, fin: end, lieu: v('place'), lien: url(v('url'))
        };
        if (kind === 'archive') {
            if (v('replay')) {
                record.replay = replayUrl(v('replay'));
                if (!record.replay)
                    throw Error('Utilisez un lien vidéo YouTube valide.');
            }
            if (v('replaySource')) {
                record.replaySource = replaySourceUrl(v('replaySource'));
                if (!record.replaySource)
                    throw Error('Lien de replay annoncé invalide.');
            }
            if (old?.source)
                record.source = old.source;
            if (old?.slug)
                record.slug = old.slug;
            if (v('summary'))
                record.resume = v('summary');
            if (!record.resume && !record.slug)
                throw Error('Rédigez le résumé avant de confirmer l’archive.');
        }
        if (edit)
            removeFrom(next, edit.kind, edit.i);
        if ([...next.events.avenir, ...next.events.passes].some(x => x.titre.toLocaleLowerCase('fr') === record.titre.toLocaleLowerCase('fr') && x.date === date))
            throw Error('Cette publication existe déjà.');
        (kind === 'next' ? next.events.avenir : next.events.passes).push(record);
        if (await save(next, 'Publication enregistrée dans le coffre.'))
            switchPanel(kind === 'next' ? 'events' : 'archives');
    }
    catch (e) {
        msg('status', e.message, true);
    }
});
$('sync-social').addEventListener('click', async () => {
    if (!key || busy)
        return;
    busy = true;
    try {
        const published = await fetchJson('../config.json');
        const next = {
            ...state.config
        };
        for (const k of ['whatsapp', 'facebook', 'linkedin', 'youtube']) {
            const u = socialUrl(k, published[k]);
            if (!u)
                throw Error('Lien publié invalide : ' + k);
            next[k] = u;
        }
        await persist({
            ...state, config: next
        });
        for (const k of ['whatsapp', 'facebook', 'linkedin', 'youtube'])
            $(k).value = next[k];
        msg('status', 'Les quatre liens du site publié ont été enregistrés dans le coffre.');
    }
    catch (e) {
        msg('status', e.message, true);
    }
    finally {
        busy = false;
        touch();
    }
});
$('sync-archives').addEventListener('click', async () => {
    if (!key || busy)
        return;
    if (!confirm('Importer les archives publiées manquantes et compléter les liens vidéo vides ? Les brouillons existants ne seront pas écrasés.'))
        return;
    busy = true;
    try {
        const published = await fetchJson('../events.json');
        const next = structuredClone(state);
        let added = 0;
        const match = (a, b) => a.date === b.date && a.titre.toLocaleLowerCase('fr').trim() === b.titre.toLocaleLowerCase('fr').trim();
        for (const e of published.passes || []) {
            if (!e || !validDate(e.date) || typeof e.titre !== 'string' || !e.titre.trim())
                continue;
            const old = next.events.passes.find(x => match(x, e));
            if (old) {
                if (!old.replay && replayUrl(e.replay)) {
                    old.replay = replayUrl(e.replay);
                    added++;
                }
                continue;
            }
            const pending = next.events.avenir.find(x => x.date === e.date && (match(x, e) || x.titre.toLowerCase().includes('suguprix') && e.titre.toLowerCase().includes('suguprix')));
            if (pending) {
                if (!confirm('La session « ' + pending.titre + ' » est encore programmée dans votre coffre. La conserver comme brouillon à traiter et importer le résumé publié ?'))
                    continue;
            }
            next.events.passes.push(e);
            added++;
        }
        await persist(validateState(next));
        render();
        msg('status', added + ' archive(s) ou replay(s) importé(s). Vérifiez les anciens événements avant export.');
    }
    catch (e) {
        msg('status', e.message, true);
    }
    finally {
        busy = false;
        touch();
    }
});
$('config-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!key || busy)
        return;
    try {
        const c = {
            ...state.config
        };
        for (const f of fields)
            c[f] = $(f).value.trim();
        for (const f of ['whatsapp', 'linkedin', 'facebook', 'youtube']) {
            if (c[f]) {
                c[f] = socialUrl(f, c[f]);
                if (!c[f])
                    throw Error('Lien officiel ' + f + ' invalide.');
            }
        }
        if (c.web3formsAccessKey && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(c.web3formsAccessKey))
            throw Error('Format de clé Web3Forms incorrect.');
        await save({
            ...state, config: c
        }, 'Configuration enregistrée.');
    }
    catch (e) {
        msg('status', e.message, true);
    }
});
function switchPanel(panel) {
    view = panel;
    for (const x of document.querySelectorAll('[data-panel]'))
        x.setAttribute('aria-pressed', String(x.dataset.panel === panel));
    for (const p of document.querySelectorAll('.admin-panel'))
        p.hidden = p.id !== (panel === 'archives' ? 'events' : panel);
    render();
    newEvent();
}
for (const b of document.querySelectorAll('[data-panel]'))
    b.addEventListener('click', () => {
        if (key && !busy)
            switchPanel(b.dataset.panel);
    });
$('metrics-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!key || busy)
        return;
    const next = structuredClone(state);
    for (const k of Object.keys(metricNames)) {
        const value = $('metric-' + k).value;
        const n = Number(value);
        if (value !== '' && (!Number.isSafeInteger(n) || n < 0 || n > 999999999)) {
            msg('status', 'Chiffre invalide.', true);
            return;
        }
        next.events.chiffres[k] = value === '' ? null : n;
    }
    await save(next, 'Chiffres enregistrés.');
});
$('newsletter-settings').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!key || busy)
        return;
    const value = $('newsletterUsername').value.trim();
    if (value && !usernamePattern.test(value)) {
        msg('status', 'Nom d’utilisateur invalide.', true);
        return;
    }
    await save({
        ...state, config: {
            ...state.config, newsletterUsername: value
        }
    }, 'Newsletter configurée dans le coffre. Exportez config.json.');
});
$('subscriber-search').addEventListener('input', renderSubscribers);
$('subscriber-file').addEventListener('change', async () => {
    const f = $('subscriber-file').files[0];
    if (!f || !key || busy)
        return;
    const currentKey = key;
    try {
        if (f.size > 5000000)
            throw Error('CSV trop volumineux (5 Mo maximum).');
        const subscribers = readSubscribers(await f.text());
        if (key !== currentKey || busy)
            return;
        if (!confirm('Remplacer la copie locale par ' + subscribers.length + ' adresse(s) ?'))
            return;
        await save({
            ...state, subscribers, importedAt: new Date().toISOString()
        }, 'Copie des abonnés chiffrée.');
    }
    catch (e) {
        msg('status', e.message, true);
    }
    finally {
        $('subscriber-file').value = '';
    }
});
$('clear-subs').addEventListener('click', async () => {
    if (key && !busy && confirm('Effacer uniquement la copie locale des abonnés ?'))
        await save({
            ...state, subscribers: [], importedAt: ''
        }, 'Copie locale effacée. Les abonnements actifs ne changent pas.');
});
function download(name, value) {
    const u = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2) + '\n'], {
        type: 'application/json'
    }));
    const a = document.createElement('a');
    a.href = u;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 2000);
}
$('export-events').addEventListener('click', () => {
    if (key)
        download('events.json', publicEvents(state.events));
});
$('export-config').addEventListener('click', () => {
    if (key)
        download('config.json', Object.fromEntries([...fields, 'newsletterUsername'].map(k => [k, state.config[k] || ''])));
});
$('backup').addEventListener('click', () => {
    if (key)
        download('devspace-vault.json', stored);
});
$('change-password').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!key || busy)
        return;
    busy = true;
    try {
        const p = $('new-password').value;
        if (p !== $('repeat-password').value)
            throw Error('Les mots de passe ne correspondent pas.');
        const created = await createKey(p);
        await persist(state, created.key, created.salt);
        msg('status', 'Mot de passe changé. Téléchargez une nouvelle sauvegarde.');
    }
    catch (e) {
        msg('status', e.message, true);
    }
    finally {
        busy = false;
        $('change-password').reset();
        touch();
    }
});
