import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTokenHandler,configured} from './lib/voice.js';
import {readFileSync} from 'node:fs';
test('a packaged app includes its matching UI and scripts',()=>{
 const html=readFileSync('./public/index.html','utf8'), js=readFileSync('./public/conversation.js','utf8');
 assert.match(html,/id="voiceAccessCode"/);
 assert.match(js,/accessCode:el\('voiceAccessCode'\)/);
 for(const s of ['app.js','conversation.js','voice-bank.js','eleven-client.bundle.js']) assert.ok(readFileSync('./public/'+s).length>1000);
});
test('fails closed, checks origin and allowlisted agent, and never returns provider credentials',async()=>{
 const id='agent_mockconference1234',key='test-provider-key',access='test-only-code-with-more-than-24-characters';
 const env={ELEVENLABS_API_KEY:key,INTERVIEW_ACCESS_CODE:access,ELEVENLABS_MAYA_AGENT_ID:id,VERCEL_ENV:'production'};
 assert.deepEqual(configured({ELEVENLABS_API_KEY:key,ELEVENLABS_MAYA_AGENT_ID:id}).agents,{});
 let hits=0;
 const handler=createTokenHandler({env,transport:async (url,options)=>{
   hits++;
   assert.equal(url.searchParams.get('agent_id'),id);
   assert.equal(options.headers['xi-api-key'],key);
   return {ok:true,json:async()=>({token:'fixture-long-enough-session-token',key})};
 }});
 const run=async(body,origin='https://example.com')=>{
   let result;
   const res={setHeader:(k,v)=>assert.equal(v,'no-store'),
     status(n){return {json(x){result={n,x};}};}};
   await handler({method:'POST',headers:{host:'example.com',origin,'content-type':'application/json'},body},res);
   return result;
 };
 assert.equal((await run({interviewer:'maya'})).n,403);
 assert.equal((await run({interviewer:'maya',accessCode:access},'https://not-example.com')).n,403);
 assert.equal((await run({interviewer:'arjun',accessCode:access})).n,404);
 assert.equal(hits,0);
 assert.deepEqual(await run({interviewer:'maya',accessCode:access}),{n:200,x:{token:'fixture-long-enough-session-token'}});
 assert.equal(hits,1);
});

import {runInNewContext} from 'node:vm';
test('hosted provider status enables both interviewers and displays the private code field',()=>{
 const fields=new Map();
 const get=id=>{
  if(!fields.has(id)){
   const handlers={};
   fields.set(id,{value:id==='delivery'?'conversation':'',checked:false,hidden:true,disabled:false,
    addEventListener(type,listener){handlers[type]=listener;}, event(type){handlers[type]?.();}});
  }
  return fields.get(id);
 };
 const win={addEventListener(){}};
 runInNewContext(readFileSync('./public/conversation.js','utf8'),{window:win,document:{getElementById:get},setInterval(){}});
 win.interviewConversation.configure(['maya','arjun'],true);
 assert.equal(get('delivery').value,'natural');
 assert.equal(get('naturalOption').disabled,false);
 assert.equal(get('voiceAccessField').hidden,false);
 assert.equal(get('start').textContent,'Join interview call');
 get('coachArjun').checked=true;
 get('coachArjun').event('change');
 assert.equal(get('naturalOption').disabled,false);
 assert.equal(get('voiceAccessField').hidden,false);
});
