import { HttpError, nonce, challenge, sign, verify, allowedUser, ensureOrigin, githubStore, validatePublication } from '../../server/publication.mjs';
const PATH = '/.netlify/functions/publication';
const SESSION = '__Host-devspace-session', OAUTH = '__Host-devspace-oauth';
const headers = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"};
function json(data,status=200) { return new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}}); }
function cookie(name,value,age,sameSite='Strict') { return `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=${sameSite}; Max-Age=${age}`; }
function getCookie(req,name) { return req.headers.get('cookie')?.split(';').map(v=>v.trim()).find(v=>v.startsWith(name+'='))?.slice(name.length+1); }
function redirect(location,cookies=[]) { const h = new Headers({...headers,Location:location}); for(const c of cookies) h.append('Set-Cookie',c); return new Response(null,{status:303,headers:h}); }
function settings() {
    const e=process.env;
    const {PUBLICATION_ORIGIN:origin,GITHUB_OAUTH_CLIENT_ID:client,GITHUB_OAUTH_CLIENT_SECRET:clientSecret,PUBLICATION_SESSION_SECRET:secret,GITHUB_PUBLISH_TOKEN:token,GITHUB_PUBLISH_REPO:repo,GITHUB_PUBLISH_BRANCH:branch,GITHUB_ADMIN_IDS:rawIds}=e;
    const ids=(rawIds||'').split(',').map(x=>x.trim()).filter(Boolean);
    if (!origin || !/^https:\/\/[a-zA-Z0-9.-]+$/.test(origin) || !client || !clientSecret || !secret || secret.length<43 || !token || !/^[\w.-]+\/[\w.-]+$/.test(repo||'') || !branch || !/^[\w./-]+$/.test(branch) || branch.includes('..') || !ids.length || ids.some(x=>!/^\d+$/.test(x))) throw new HttpError(503,'Publication automatique non configurée sur Netlify.');
    return {origin,client,clientSecret,secret,token,repo,branch,ids};
}
async function readJson(req) {
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||'')) throw new HttpError(415,'JSON requis.');
    if (Number(req.headers.get('content-length'))>500000) throw new HttpError(413,'Publication trop volumineuse.');
    if (!req.body) throw new HttpError(400,'Corps requis.');
    const reader=req.body.getReader(); let total=0; const chunks=[];
    for (;;) { const {done,value}=await reader.read(); if(done) break; total+=value.length; if(total>500000) { await reader.cancel(); throw new HttpError(413,'Publication trop volumineuse.'); } chunks.push(value); }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new HttpError(400,'JSON invalide.'); }
}
export default async function handler(req) {
    try {
        const c=settings(), u=new URL(req.url), action=u.searchParams.get('action');
        if (u.origin!==c.origin) throw new HttpError(403,'Utilisez le domaine officiel configuré.');
        const callback=c.origin+PATH+'?action=callback';
        if (req.method==='GET' && action==='login') {
            const state=nonce(), verifier=nonce();
            const url=new URL('https://github.com/login/oauth/authorize');
            url.search=new URLSearchParams({client_id:c.client,redirect_uri:callback,scope:'read:user',state,code_challenge:challenge(verifier),code_challenge_method:'S256'});
            return redirect(url.href,[cookie(OAUTH,sign({kind:'oauth',state,verifier,exp:Date.now()+600000},c.secret),600,'Lax')]);
        }
        if (req.method==='GET' && action==='callback') {
            const clear=cookie(OAUTH,'',0,'Lax');
            try {
                const flow=verify(getCookie(req,OAUTH),c.secret,'oauth');
                const code=u.searchParams.get('code');
                if (!flow || flow.state!==u.searchParams.get('state') || !code || code.length>512) throw Error();
                const response=await fetch('https://github.com/login/oauth/access_token',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:c.client,client_secret:c.clientSecret,code,redirect_uri:callback,code_verifier:flow.verifier}),redirect:'error',signal:AbortSignal.timeout(10000)});
                if (!response.ok) throw Error();
                const auth=await response.json();
                if (!auth.access_token) throw Error();
                const profile=await fetch('https://api.github.com/user',{headers:{Authorization:'Bearer '+auth.access_token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'DevSpace-Publisher'},redirect:'error',signal:AbortSignal.timeout(10000)});
                if (!profile.ok) throw Error();
                const user=await profile.json();
                if (!allowedUser(user,c.ids)) throw Error();
                const session=sign({kind:'session',id:String(user.id),exp:Date.now()+15*60000},c.secret);
                return redirect('/admin/?publication=connected',[clear,cookie(SESSION,session,900)]);
            } catch { return redirect('/admin/?publication=denied',[clear,cookie(SESSION,'',0)]); }
        }
        if (req.method==='POST') ensureOrigin(req,c.origin);
        if (req.method==='POST' && action==='logout') {
            const r=json({ok:true}); r.headers.append('Set-Cookie',cookie(SESSION,'',0)); return r;
        }
        const session=verify(getCookie(req,SESSION),c.secret,'session');
        if (!session || !c.ids.includes(session.id)) throw new HttpError(401,'Connectez-vous avec un compte GitHub administrateur autorisé et protégé par MFA.');
        if (req.method==='GET' && action==='session') return json({authenticated:true});
        const store=githubStore(c);
        if (req.method==='GET' && action==='snapshot') return json(await store.snapshot());
        if (req.method==='POST' && action==='publish') {
            const body=await readJson(req);
            if (!body || typeof body!=='object' || Object.keys(body).sort().join(',')!=='data,revision' || !/^[a-f0-9]{64}$/.test(body.revision||'')) throw new HttpError(400,'Révision requise.');
            const data=validatePublication(body.data);
            return json(await store.publish(data,body.revision,session.id));
        }
        throw new HttpError(405,'Action ou méthode non autorisée.');
    } catch(error) { return json({error:error instanceof HttpError?error.message:'Publication indisponible. Réessayez ou consultez Netlify.'},error instanceof HttpError?error.status:500); }
}
