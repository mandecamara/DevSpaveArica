export const metricNames = {
    membres: 'Membres', pays: 'Pays représentés', participants: 'Participants cumulés', partenaires: 'Partenaires'
};
export const validDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
export const validEmail = s => typeof s === 'string' && s.length <= 254 && /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(s);
export const usernamePattern = /^[a-zA-Z0-9_-]{1,80}$/;
export const endOf = e => Date.parse(e.date + 'T' + (/^([01]\d|2[0-3]):[0-5]\d$/.test(e.fin || '') ? e.fin : '23:59') + ':00Z');
export function normalize(s) {
    if (!s || !s.events || !Array.isArray(s.events.passes) || !s.config || typeof s.config !== 'object' || Array.isArray(s.config))
        throw Error('Données du coffre invalides.');
    const events = s.events;
    if (!Array.isArray(events.avenir))
        events.avenir = events.prochain ? [events.prochain] : [];
    delete events.prochain;
    for (const e of [...events.avenir, ...events.passes])
        if (!e || typeof e.titre !== 'string' || !e.titre.trim() || !validDate(e.date))
            throw Error('Événement invalide.');
    events.chiffres = Object.fromEntries(Object.keys(metricNames).map(k => [k, Number.isSafeInteger(events.chiffres?.[k]) && events.chiffres[k] >= 0 ? events.chiffres[k] : null]));
    if (!Array.isArray(s.subscribers))
        s.subscribers = [];
    if (s.subscribers.some(x => !x || !validEmail(x.email) || typeof x.status !== 'string'))
        throw Error('Liste d’abonnés invalide.');
    s.importedAt = typeof s.importedAt === 'string' ? s.importedAt : '';
    return s;
}
// RFC 4180-style CSV, with quoted fields, escaped quotes and CRLF.
export function parseCSV(text) {
    const rows = [];
    let row = [], cell = '', quoted = false, closed = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quoted) {
            if (c === '"') {
                if (text[i + 1] === '"') {
                    cell += '"';
                    i++;
                }
                else {
                    quoted = false;
                    closed = true;
                }
            }
            else
                cell += c;
            continue;
        }
        if (c === '"' && !cell && !closed) {
            quoted = true;
            continue;
        }
        if (c === ',' || c === '\n' || c === '\r') {
            row.push(cell);
            cell = '';
            closed = false;
            if (c !== ',') {
                rows.push(row);
                row = [];
                if (c === '\r' && text[i + 1] === '\n')
                    i++;
            }
            continue;
        }
        if (closed || c === '"')
            throw Error('CSV mal formé.');
        cell += c;
    }
    if (quoted)
        throw Error('CSV incomplet.');
    if (row.length || cell || closed) {
        row.push(cell);
        rows.push(row);
    }
    return rows;
}
export function readSubscribers(text) {
    const [header, ...rows] = parseCSV(text.replace(/^\uFEFF/, ''));
    if (!header)
        throw Error('CSV vide.');
    const keys = header.map(x => x.trim().toLowerCase());
    const idx = keys.findIndex(x => ['email', 'email_address', 'email address', 'e-mail'].includes(x));
    const st = keys.findIndex(x => ['status', 'type', 'statut'].includes(x));
    if (idx < 0)
        throw Error('Colonne email manquante.');
    const result = new Map();
    for (const row of rows) {
        if (row.every(x => !x.trim()))
            continue;
        const email = (row[idx] || '').trim();
        if (!validEmail(email))
            throw Error('Une adresse e-mail du CSV est invalide.');
        result.set(email.toLowerCase(), {
            email, status: (row[st] || 'Non renseigné').trim().slice(0, 100)
        });
    }
    if (result.size > 20000)
        throw Error('Maximum 20 000 abonnés par import.');
    return [...result.values()];
}
export function publicEvents(events) {
    const clean = e => Object.fromEntries(['titre', 'date', 'description', 'debut', 'fin', 'lieu', 'lien', 'slug', 'resume', 'replay', 'replaySource', 'source'].filter(k => typeof e[k] === 'string').map(k => [k, e[k]]));
    return {
        avenir: events.avenir.map(clean), passes: events.passes.map(clean), chiffres: Object.fromEntries(Object.keys(metricNames).map(k => [k, events.chiffres[k] ?? null]))
    };
}
