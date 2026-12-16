import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { socialUrl, replayUrl, replaySourceUrl } from '../public/social.mjs';
import { canonical, configFields } from '../public/admin/publication-data.mjs';

export class HttpError extends Error {
    constructor(status, message) { super(message); this.status = status; }
}
const bad = message => { throw new HttpError(400, message); };
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const only = (v, keys) => object(v) && Object.keys(v).every(k => keys.includes(k));
const date = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
const clock = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const https = v => { try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password; } catch { return false; } };
const sizes = { titre:180, date:10, description:3000, debut:5, fin:5, lieu:180, lien:2000, slug:160, resume:20000, replay:2000, replaySource:2000, source:2000 };
const metrics = ['membres','pays','participants','partenaires'];
export function validatePublication(body) {
    if (!only(body,['events','config']) || !only(body.events,['avenir','passes','chiffres']) || !only(body.config,configFields)) bad('Structure publique invalide.');
    const { events, config } = body;
    if (!Array.isArray(events.avenir) || !Array.isArray(events.passes) || events.avenir.length + events.passes.length > 1000 || !only(events.chiffres,metrics)) bad('Liste ou chiffres invalides.');
    const seen = new Set();
    for (const [kind,list] of [['avenir',events.avenir],['passes',events.passes]]) for (const e of list) {
        if (!only(e,Object.keys(sizes))) bad('Champ d’événement non autorisé.');
        for (const [k,v] of Object.entries(e)) if (typeof v !== 'string' || v.length > sizes[k]) bad('Champ invalide : ' + k);
        if (!e.titre?.trim() || !date(e.date) || !e.description?.trim()) bad('Titre, date et description requis.');
        if ((e.debut || e.fin) && (!clock(e.debut) || !clock(e.fin) || e.debut >= e.fin)) bad('Horaires invalides.');
        for (const k of ['lien','source']) if (e[k] && !https(e[k])) bad('Lien HTTPS invalide.');
        if (e.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(e.slug)) bad('Slug invalide.');
        if (e.replay && !replayUrl(e.replay)) bad('Replay YouTube invalide.');
        if (e.replaySource && !replaySourceUrl(e.replaySource)) bad('Source du replay invalide.');
        if (kind === 'passes' && !e.resume?.trim() && !e.slug) bad('Résumé ou page historique requis.');
        const id = e.date + '|' + e.titre.trim().toLocaleLowerCase('fr');
        if (seen.has(id)) bad('Publication en double.');
        seen.add(id);
    }
    for (const k of metrics) { const v = events.chiffres[k]; if (v !== null && (!Number.isSafeInteger(v) || v < 0 || v > 999999999)) bad('Chiffre invalide : ' + k); }
    for (const k of configFields) {
        const v = config[k];
        if (typeof v !== 'string' || v.length > 2000) bad('Configuration invalide : ' + k);
        if (!v) continue;
        if (['whatsapp','linkedin','facebook','youtube'].includes(k) && !socialUrl(k,v)) bad('Lien social invalide : ' + k);
        if (k === 'email' && (v.length > 254 || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(v))) bad('Email invalide.');
        if (k === 'newsletterUsername' && !/^[a-zA-Z0-9_-]{1,80}$/.test(v)) bad('Newsletter invalide.');
        if (k === 'web3formsAccessKey' && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)) bad('Clé publique Web3Forms invalide.');
    }
    return {events,config};
}
export const revision = value => createHash('sha256').update(canonical(value)).digest('hex');
export const nonce = () => randomBytes(32).toString('base64url');
export const challenge = value => createHash('sha256').update(value).digest('base64url');
export function sign(value, secret) {
    const body = Buffer.from(JSON.stringify(value)).toString('base64url');
    return body + '.' + createHmac('sha256',secret).update(body).digest('base64url');
}
export function verify(token, secret, kind, now = Date.now()) {
    try {
        if (!token || token.length > 4096) return null;
        const [body,mac,...rest] = token.split('.');
        if (rest.length || !body || !mac) return null;
        const expected = createHmac('sha256',secret).update(body).digest();
        const actual = Buffer.from(mac,'base64url');
        if (actual.length !== expected.length || !timingSafeEqual(actual,expected)) return null;
        const value = JSON.parse(Buffer.from(body,'base64url'));
        return value.kind === kind && Number.isSafeInteger(value.exp) && value.exp > now ? value : null;
    } catch { return null; }
}
export function allowedUser(user, ids) { return user?.two_factor_authentication === true && Number.isSafeInteger(user.id) && ids.includes(String(user.id)); }
export function ensureOrigin(request, origin) {
    if (request.headers.get('origin') !== origin) throw new HttpError(403,'Origine non autorisée.');
}
export function githubStore({repo,branch,token,fetcher=fetch}) {
    const root = 'https://api.github.com/repos/' + repo;
    const ref = '/git/refs/heads/' + branch.split('/').map(encodeURIComponent).join('/');
    async function api(path, method='GET', body) {
        const response = await fetcher(root + path, {method, headers:{Authorization:'Bearer '+token, Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'DevSpace-Publisher','Content-Type':'application/json'}, ...(body ? {body:JSON.stringify(body)} : {}), redirect:'error', signal:AbortSignal.timeout(12000)});
        if (!response.ok) {
            if (method === 'PATCH' && [409,422].includes(response.status)) throw new HttpError(409,'Branche modifiée ou protégée. Vérifiez GitHub puis recommencez.');
            throw new HttpError(502,'GitHub indisponible ou autorisation insuffisante (HTTP '+response.status+').');
        }
        return response.json();
    }
    async function snapshot() {
        const head = (await api(ref)).object.sha;
        const read = async name => {
            const file = await api('/contents/public/'+name+'?ref='+encodeURIComponent(head));
            if (file.encoding !== 'base64' || typeof file.content !== 'string') throw new HttpError(502,'Fichier GitHub non lisible.');
            return JSON.parse(Buffer.from(file.content,'base64').toString('utf8'));
        };
        const [events,config] = await Promise.all([read('events.json'),read('config.json')]);
        const data = {events,config};
        return {head,data,revision:revision(data)};
    }
    async function publish(data, expected, actor) {
        const current = await snapshot();
        if (current.revision !== expected) throw new HttpError(409,'Les données du dépôt ont changé. Relancez la comparaison avant de publier.');
        const nextRevision = revision(data);
        if (nextRevision === current.revision) return {commit:current.head,revision:nextRevision,changed:false};
        const parent = await api('/git/commits/'+current.head);
        // Both files are updated in one commit, never with force push.
        const tree = await api('/git/trees','POST',{base_tree:parent.tree.sha,tree:Object.entries(data).map(([name,value])=>({path:'public/'+name+'.json',mode:'100644',type:'blob',content:JSON.stringify(value,null,2)+'\n'}))});
        const commit = await api('/git/commits','POST',{message:'Publication DevSpace Africa — administrateur GitHub '+actor,tree:tree.sha,parents:[current.head]});
        await api(ref,'PATCH',{sha:commit.sha,force:false});
        return {commit:commit.sha,revision:nextRevision,changed:true};
    }
    return {snapshot,publish};
}
