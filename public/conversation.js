'use strict';
(function(root){
const COACH={maya:'Maya',arjun:'Arjun'};
const CALL_ERRORS=Object.freeze({
 voice_auth:'ElevenLabs rejected the API key or its permissions. Check that the key is active and has ElevenAgents access. Guided practice still works.',
 voice_agent:'ElevenLabs could not find this interviewer. Try the other interviewer or check your workspace.',
 voice_quota:'ElevenLabs reported a usage or rate limit. Check your workspace usage or try again later.',
 voice_provider:'ElevenLabs did not complete the connection. Check your internet connection and try again.',
 voice_local:'The website could not reach its call service. Refresh and try again.',
 voice_setup:'Live voice has not been configured for this site.',
 voice_access:'That live voice access code was not accepted. Check the code and try again.',
 voice_sdk:'The call did not start. Try Chrome or Edge and check that your microphone is available.'
});
const text=(value,max)=>String(value??'').trim().slice(0,max);
function variables(cfg){
 return {role:text(cfg.role,100),
  criterion:'Interview style: '+text(cfg.kind,24)+'; seniority: '+text(cfg.level,24)+'; aim for '+(cfg.count===5?5:3)+' main topics before wrapping up.',
  description:JSON.stringify({job_description:text(cfg.jd,3000),optional_questions:text(cfg.custom,4000)})};
}
function createVoiceCall({loadSDK,getToken,emit}){
 let generation=0, current=null, running=false, muted=false;
 const notify=(type,data)=>emit(type,data);
 async function end(){
   const previous=current;
   if(!running&&!previous)return;
   generation++;current=null;running=false;muted=false;
   notify('ended',{reason:'user'});
   if(previous)try{await previous.endSession();}catch{}
 }
 async function start(cfg){
   if(running||current)return false;
   if(!COACH[cfg.interviewer]||!text(cfg.role,100))throw Error('Missing role or interviewer');
   const run=++generation;running=true;muted=false;
   const alive=()=>run===generation&&running;
   notify('connecting',{});
   try {
     const sdk=await loadSDK();
     if(!alive())return false;
     const signed=await getToken(cfg.interviewer);
     if(!alive())return false;
     if(typeof signed!=='string'||!signed)throw Error('Missing session token');
     const session=await sdk.startSession({
       connectionType:'webrtc',conversationToken:signed,dynamicVariables:variables(cfg),
       onConnect:()=>{if(alive())notify('connected',{});},
       onDisconnect:(info)=>{if(alive()){current=null;running=false;muted=false;notify('ended',{reason:info?.reason||'remote'});}},
       onModeChange:({mode})=>{if(alive())notify('mode',{mode});},
       onInterruption:()=>{if(alive())notify('mode',{mode:'interrupted'});},
       onMessage:(m)=>{if(alive()&&typeof m?.message==='string'&&m.message.trim()){const role=m.role||(m.source==='user'?'user':'agent'); if(role==='user'||role==='agent')notify('message',{role,message:text(m.message,4000),id:m.event_id});}},
       onMCPToolApprovalRequest:async()=>false,
       onError:()=>{if(alive())notify('warning',{});}
     });
     if(!alive()){try{await session.endSession();}catch{}return false;}
     current=session;notify('ready',{});return true;
   } catch(err) {
     if(!alive())return false;
     generation++;current=null;running=false;
     notify('failed',{mic:err?.name==='NotAllowedError'||err?.name==='PermissionDeniedError',code:Object.hasOwn(CALL_ERRORS,err?.code)?err.code:'voice_sdk'});
     return false;
   }
 }
 async function toggleMute(){
   if(!current)return false;
   const previous=muted, next=!muted;
   try{await current.setMicMuted(next);if(!current)return false;muted=next;notify('mute',{muted});return true;}
   catch{muted=previous;notify('warning',{});return false;}
 }
 function requestDebrief(){
   if(!current)return false;
   try{current.sendUserMessage('Please wrap up the interview with two specific observations about my answers and one concrete thing to practise next.');return true;}
   catch{notify('warning',{});return false;}
 }
 return {start,end,toggleMute,requestDebrief};
}
if(typeof module!=='undefined'&&module.exports)module.exports={createVoiceCall,variables};
if(typeof document==='undefined')return;
const el=id=>document.getElementById(id);
const put=(id,v)=>{el(id).textContent=v;};
const show=(id,v)=>{el(id).hidden=!v;};
let transcript=[],names=new Set(),coach='maya',started=0,muted=false,role='',touched=false,ready=false,refs=[],accessCodeRequired=false;
const textDecoder=e=>text(e,4000);
function stage(state,caption){el('callStage').dataset.mode=state;put('callStatus',caption);}
function addLine({role:who,message,id}){
 const key=id===undefined?'':who+':'+id;
 if(key&&names.has(key))return;
 if(key)names.add(key);
 transcript.push({who,message:textDecoder(message)});
 const line=document.createElement('li');
 line.dataset.role=who;
 const label=document.createElement('small');label.textContent=who==='user'?'You':COACH[coach];
 const body=document.createElement('p');body.textContent=message;
 line.append(label,body);el('callLog').append(line);el('callLog').scrollTop=el('callLog').scrollHeight;
}
function finish(reason){
 ready=false;started=0;muted=false;show('naturalRoom',false);show('naturalReview',true);document.body.dataset.room='call-review';
 put('callReviewTitle',role+' · call notes');
 const n=transcript.filter(t=>t.who==='user').length;
 put('callReviewSummary',(reason==='error'?'The connection ended early. ':'')+(transcript.length?n+' candidate turns captured. You can save the transcript below.':'No transcript was captured. Check that transcript and agent response events are enabled on your agent.'));
 el('callReviewLog').replaceChildren(...Array.from(el('callLog').children).map(n=>n.cloneNode(true)));
 el('callDownload').disabled=!transcript.length;el('callReviewTitle').focus();
}
const ctrl=createVoiceCall({
 loadSDK:async()=>{const mod=await import('/eleven-client.bundle.js');return mod.Conversation;},
 getToken:async(interviewer)=>{
  const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),15000);
  try{
    const r=await fetch('/api/conversation-token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({interviewer,accessCode:el('voiceAccessCode').value}),signal:ctl.signal});
    const result=await r.json();
    if(!r.ok)throw Object.assign(Error('Token request failed'),{code:result.code||'voice_provider'});
    return result.token;
  }catch(err){
    if(err?.code)throw err;
    throw Object.assign(Error('Token endpoint could not be reached'),{code:'voice_local'});
  }finally{clearTimeout(tm);}
 },
 emit:(kind,value)=>{
  if(kind==='connecting')stage('connecting','Connecting to your interviewer…');
  if(kind==='connected'){started=Date.now();stage('listening','Connected · go ahead when ready');}
  if(kind==='ready'){ready=true;el('callMute').disabled=false;el('callDebrief').disabled=false;}
  if(kind==='mode'){
    const m=value.mode;
    if(m==='speaking')stage('speaking',COACH[coach]+' is speaking');
    if(m==='listening'||m==='interrupted')stage('listening',muted?'Microphone muted':'Listening · your turn');
  }
  if(kind==='message')addLine(value);
  if(kind==='warning')put('callError','There was a connection or audio issue. You can end this call and try again.');
  if(kind==='mute'){
    muted=value.muted;el('callMute').setAttribute('aria-pressed',String(muted));
    put('callMute',muted?'Unmute mic':'Mute mic');if(muted)stage('listening','Microphone muted');
    else stage('listening','Microphone on');
  }
  if(kind==='ended')finish(value.reason);
  if(kind==='failed'){
    started=0;ready=false;document.body.dataset.room='setup';show('naturalRoom',false);show('setup',true);
    put('setupStatus',value.mic?'Microphone permission was denied. Enable it in your browser and try again.':CALL_ERRORS[value.code]);
    el('start').focus();
  }
 }
});
function currentCoach(){return el('coachArjun').checked?'arjun':'maya';}
function refresh(){
 const supported=refs.includes(currentCoach());
 el('naturalOption').disabled=!supported;
 el('naturalOption').textContent=supported?'Natural conversation · real-time call':'Natural conversation · connect this interviewer first';
 if(el('delivery').value==='natural'&&!supported)el('delivery').value='conversation';
 const selected=el('delivery').value==='natural';
 show('callConsent',selected);show('voiceAccessField',selected&&accessCodeRequired);
 if(selected){
   put('modeHelp','Have a real conversation. The interviewer reacts to your answers, follows up, and can be interrupted.');
   put('start','Join interview call');
 }
 if(supported)put('connectHint','Natural Conversation is ready for this interviewer. Guided drills work without a cloud voice call.');
 else put('connectHint','Private live voice is not connected for this interviewer. Guided or typed practice is available.');
}
el('delivery').addEventListener('change',()=>{touched=true;refresh();});
for(const id of ['coachArjun','coachMaya'])el(id).addEventListener('change',()=>{refresh();if(el('delivery').value!=='natural')el('delivery').dispatchEvent(new Event('studio-delivery'));});
el('callMute').addEventListener('click',()=>{if(ready)ctrl.toggleMute();});
el('callDebrief').addEventListener('click',()=>{if(ready&&ctrl.requestDebrief()){put('callError','Debrief requested. Leave the call open so your interviewer can answer.');el('callDebrief').disabled=true;}});
el('callEnd').addEventListener('click',()=>ctrl.end());
el('callBack').addEventListener('click',()=>{
 transcript=[];names.clear();show('naturalReview',false);show('setup',true);document.body.dataset.room='setup';el('role').focus();
});
el('callDownload').addEventListener('click',()=>{
 if(!transcript.length)return;
 const data=[role+' · Interview transcript',...transcript.flatMap(t=>['',(t.who==='user'?'You':COACH[coach])+': '+t.message])].join('\n');
 const url=URL.createObjectURL(new Blob([data],{type:'text/plain;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='interview-transcript.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
root.addEventListener('pagehide',()=>ctrl.end());
setInterval(()=>{if(started){const n=Math.floor((Date.now()-started)/1000);put('callClock',Math.floor(n/60)+':'+String(n%60).padStart(2,'0'));}},500);
root.interviewConversation={
 configure(list,needsCode){
  accessCodeRequired=needsCode===true;
  refs=(Array.isArray(list)?list:[]).filter(i=>Boolean(COACH[i]));
  if(!touched&&refs.includes(currentCoach()))el('delivery').value='natural';
  refresh();
 },
 async start(cfg){
  const who=currentCoach();
  if(!refs.includes(who)){put('setupStatus','That interviewer does not have a connected private agent yet.');return;}
  if(accessCodeRequired&&!el('voiceAccessCode').value){put('setupStatus','Enter your private live voice access code.');el('voiceAccessCode').focus();return;}
  if(!el('authorizeCall').checked){put('setupStatus','Check the microphone and provider permission before joining.');el('authorizeCall').focus();return;}
  if(!navigator.mediaDevices?.getUserMedia){put('setupStatus','This browser does not support microphone access in this context.');return;}
  coach=who;role=cfg.role;transcript=[];names.clear();started=0;muted=false;ready=false;
  el('callLog').replaceChildren();put('callError','');put('setupStatus','');put('callName',COACH[coach]);put('callInitial',COACH[coach][0]);put('callTitle',role);
  put('callClock','0:00');put('callMute','Mute mic');el('callMute').setAttribute('aria-pressed','false');el('callMute').disabled=true;el('callDebrief').disabled=true;
  show('setup',false);show('naturalReview',false);show('naturalRoom',true);document.body.dataset.room='call';el('callTitle').focus();
  return ctrl.start({...cfg,interviewer:who});
 }
};
})(typeof window==='undefined'?globalThis:window);
