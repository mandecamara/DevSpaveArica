import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validatePublication, revision, sign, verify, allowedUser, ensureOrigin, githubStore } from '../server/publication.mjs';
import handler from '../netlify/functions/publication.mjs';
const read = name => JSON.parse(readFileSync(new URL('../public/'+name+'.json',import.meta.url),'utf8'));
const data = {events:read('events'),config:read('config')};
test('existing V7 content accepted and no secrets or subscriber fields allowed',()=>{
    assert.deepEqual(validatePublication(structuredClone(data)),data);
    for(const mutate of [d=>d.subscribers=[],d=>d.config.token='secret',d=>d.events.passes[0].email='private@example.org',d=>d.events.passes[0].lien='javascript:alert(1)',d=>d.events.passes[0].slug='../x',d=>d.events.passes[0].date='2026-02-30',d=>d.events.passes.push(d.events.passes[0])]){
        const copy=structuredClone(data); mutate(copy); assert.throws(()=>validatePublication(copy),{status:400});
    }
});
test('revision ignores object key order but detects content changes',()=>{
    assert.equal(revision(data),revision({config:data.config,events:data.events}));
    const copy=structuredClone(data); copy.events.chiffres.membres=42;
    assert.notEqual(revision(copy),revision(data));
});
test('sessions reject tampering, expiration, wrong purpose, unauthorized MFA accounts',()=>{
    const secret='x'.repeat(64), token=sign({kind:'session',id:'123',exp:1000},secret);
    assert.equal(verify(token,secret,'session',999).id,'123');
    assert.equal(verify(token,secret,'session',1000),null);
    assert.equal(verify(token+'x',secret,'session',1),null);
    assert.equal(verify(token,secret,'oauth',1),null);
    assert.equal(allowedUser({id:123,two_factor_authentication:true},['123']),true);
    assert.equal(allowedUser({id:123,two_factor_authentication:false},['123']),false);
    assert.equal(allowedUser({id:999,two_factor_authentication:true},['123']),false);
    assert.equal(allowedUser({id:123},['123']),false);
});
test('cross-origin and missing origin writes refused',()=>{
    const origin='https://devspaceafrica.org';
    assert.doesNotThrow(()=>ensureOrigin(new Request(origin,{headers:{origin}}),origin));
    for(const o of [undefined,'https://evil.example']) assert.throws(()=>ensureOrigin(new Request(origin,{headers:o?{origin:o}:{}}),origin),{status:403});
});
function mockStore({conflict=false}={}){
    const calls=[];
    const fetcher=async (url,opts)=>{
        const path=new URL(url).pathname, body=opts.body?JSON.parse(opts.body):null;
        calls.push({path,method:opts.method,body});
        const res=(v,status=200)=>new Response(JSON.stringify(v),{status});
        if(path.endsWith('/git/refs/heads/main')) return opts.method==='PATCH'?res({},conflict?422:200):res({object:{sha:'old'}});
        if(path.endsWith('/contents/public/events.json')) return res({encoding:'base64',content:Buffer.from(JSON.stringify(data.events)).toString('base64')});
        if(path.endsWith('/contents/public/config.json')) return res({encoding:'base64',content:Buffer.from(JSON.stringify(data.config)).toString('base64')});
        if(path.endsWith('/git/commits/old')) return res({tree:{sha:'base'}});
        if(path.endsWith('/git/trees')) return res({sha:'newtree'});
        if(path.endsWith('/git/commits')) return res({sha:'newcommit'});
        throw Error('Unexpected request '+path);
    };
    return {calls,store:githubStore({repo:'owner/site',branch:'main',token:'test',fetcher})};
}
test('atomic commit of only public JSON and non-force push',async()=>{
    const {calls,store}=mockStore(), next=structuredClone(data); next.events.chiffres.membres=42;
    const result=await store.publish(next,revision(data),'123');
    assert.equal(result.changed,true);
    assert.deepEqual(calls.find(c=>c.path.endsWith('/git/trees')).body.tree.map(x=>x.path),['public/events.json','public/config.json']);
    assert.deepEqual(calls.at(-1).body,{sha:'newcommit',force:false});
    assert.equal(result.revision,revision(next));
});
test('stale revision rejected before writes; no-op creates no commit; conflict reported',async()=>{
    const {calls,store}=mockStore();
    await assert.rejects(store.publish(data,'stale','123'),{status:409});
    assert.equal((await store.publish(data,revision(data),'123')).changed,false);
    assert(calls.every(c=>c.method==='GET'));
    const conflict=mockStore({conflict:true}), next=structuredClone(data); next.events.chiffres.membres=42;
    await assert.rejects(conflict.store.publish(next,revision(data),'123'),{status:409});
});
test('function fails closed, rejects anonymous publish, unsafe origin and invalid session',async()=>{
    const vars={PUBLICATION_ORIGIN:'https://devspaceafrica.org',GITHUB_OAUTH_CLIENT_ID:'client',GITHUB_OAUTH_CLIENT_SECRET:'secret',PUBLICATION_SESSION_SECRET:'x'.repeat(64),GITHUB_PUBLISH_TOKEN:'test',GITHUB_PUBLISH_REPO:'owner/site',GITHUB_PUBLISH_BRANCH:'main',GITHUB_ADMIN_IDS:'123'};
    const saved=Object.fromEntries(Object.keys(vars).map(k=>[k,process.env[k]]));
    const url=vars.PUBLICATION_ORIGIN+'/.netlify/functions/publication?action=';
    try{
        Object.assign(process.env,vars);
        const req=(action,options)=>new Request(url+action,options);
        assert.equal((await handler(req('snapshot'))).status,401);
        assert.equal((await handler(req('publish',{method:'POST',headers:{origin:'https://evil.example'}}))).status,403);
        assert.equal((await handler(req('publish',{method:'POST',headers:{origin:vars.PUBLICATION_ORIGIN}}))).status,401);
        const cookie='__Host-devspace-session='+sign({kind:'session',id:'123',exp:Date.now()+10000},vars.PUBLICATION_SESSION_SECRET);
        assert.equal((await handler(req('session',{headers:{cookie}}))).status,200);
        assert.equal((await handler(req('publish',{method:'POST',headers:{cookie,origin:vars.PUBLICATION_ORIGIN,'content-type':'application/json'},body:'{}'}))).status,400);
        const login=await handler(req('login'));
        assert.equal(login.status,303);
        assert.equal(new URL(login.headers.get('location')).searchParams.get('code_challenge_method'),'S256');
        assert.match(login.headers.get('set-cookie'),/Secure; HttpOnly; SameSite=Lax/);
        const callback=await handler(req('callback'));
        assert.equal(callback.headers.get('location'),'/admin/?publication=denied');
        delete process.env.GITHUB_PUBLISH_TOKEN;
        assert.equal((await handler(req('session'))).status,503);
    }finally{for(const [k,v] of Object.entries(saved)) if(v===undefined) delete process.env[k]; else process.env[k]=v;}
});
