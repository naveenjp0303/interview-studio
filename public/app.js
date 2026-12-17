'use strict';
const BEH=[
 ['Tell me about a time you had to learn something unfamiliar on a deadline.','Learning'],
 ['Describe a disagreement in a team. What did you do, and what happened next?','Teamwork'],
 ['Tell me about a mistake you made. How did you notice it and prevent a repeat?','Reflection'],
 ['Give an example of managing conflicting priorities. What did you choose to do first?','Prioritisation'],
 ['Describe feedback you received that changed how you work.','Growth']
];
const PACKS=[
 [/machine learning|ai\/ml|data scien|data analy|\bml engineer\b|\bai engineer\b/i, [
  ['A model performs well in development but poorly on new data. How would you investigate it?','Generalisation'],
  ['How would you choose a metric for a rare event classifier, and what trade-offs matter?','Evaluation'],
  ['How would you structure a first baseline and test for leakage?','Experiment design'],
  ['How would you explain a feature drift alert to a teammate and decide what to do next?','Monitoring'],
  ['Walk through a small data project, from inspecting the data to validating the result.','Pipeline']
 ]],
 [/embedded|firmware|electrical|iot|robotic/i, [
  ['A sensor reading jumps intermittently. How would you isolate hardware, transport, and firmware causes?','Debugging'],
  ['When would you choose polling instead of an interrupt? Give an example.','Design trade-offs'],
  ['How would you verify a microcontroller firmware change before handing it to someone else?','Testing'],
  ['How would you handle disconnected sensors and stale readings in a monitor?','Reliability'],
  ['What would you log to understand an intermittent device restart?','Instrumentation']
 ]],
 [/business analy|product analy|finance|operation/i, [
  ['A dashboard metric changed suddenly. How would you decide whether it is real or a data issue?','Analysis'],
  ['Two stakeholders request competing changes. What evidence would guide your recommendation?','Prioritisation'],
  ['How would you define and validate success for a process improvement?','Measurement'],
  ['Explain a trade-off you would present differently to a technical and a nontechnical audience.','Communication'],
  ['What would you document before handing an analysis to another team?','Handoff']
 ]]
];
const general=role=>[
 [`What is an important skill in ${role}, and how would you demonstrate it with a small project or work sample?`,'Role fit'],
 [`You inherit an unfamiliar task in ${role}. How do you clarify the goal and check the quality of your output?`,'Problem solving'],
 [`Describe a common mistake someone starting in ${role} might make. How would you catch it before it causes problems?`,'Quality'],
 [`Which two constraints would you check before recommending a new approach in ${role}?`,'Trade-offs'],
 [`What would you measure to know you were improving in ${role} during your first month?`,'Measurement']
];
const item=([text,topic])=>({text,topic});
function buildQuestions({role,kind='mixed',level='starter',count=3,custom=''}) {
 const provided=custom.split(/\r?\n/).map(s=>s.trim()).filter(Boolean).slice(0,10);
 if(provided.length)return provided.map(text=>({text,topic:'Custom question'}));
 const skill=(PACKS.find(([p])=>p.test(role))||[null,general(role)])[1];
 let list=kind==='skills'?skill:kind==='behavioral'?BEH:[skill[0],BEH[0],skill[1],BEH[1],skill[2]];
 if(level==='stretch')list=list.map(([q,topic])=>[q+' Name a trade-off and explain how you’d test your choice.',topic]);
 return list.slice(0,count).map(item);
}
function feedbackFor(text) {
 const words=text.trim().split(/\s+/).filter(Boolean).length;
 const evidence=/\b(measured|tested|verified|compared|logs?|metric|checked|result|reduced|improved|validated|observed|before and after)\b|\d/.test(text.toLowerCase());
 const action=/\b(i\s+(built|made|checked|tested|used|did|would|implemented|chose|wrote|compare[ds]?|logged|found|asked|started|measured|fixed)|my role|my contribution)\b/i.test(text);
 if(words<18)return {observation:'Your answer is short. Add one specific example or a step you would take.',next:'Can you walk me through the first thing you did or would do, and why?',mode:'Practice'};
 if(!action)return {observation:'Make your own decision or contribution easier to find. Say what you did, not only what the team did.',next:'What was your specific contribution or decision?',mode:'Practice'};
 if(!evidence)return {observation:'Your action is visible. Add how you checked whether it worked; use a concrete observation or metric if you have one.',next:'What would convince you that your approach worked?',mode:'Practice'};
 return {observation:'You included an action and a signal of how you checked it. Practise explaining the trade-off or a limitation next.',next:'What alternative did you consider, and when would it be better?',mode:'Practice'};
}
const COACHES={maya:{name:'Maya',role:'Female interviewer'},arjun:{name:'Arjun',role:'Male interviewer'}};
function suggestedVoice(voices, coach){
 const english=voices.filter(v=>/^en(?:-|$)/i.test(v.lang||''));
 const label=coach==='arjun'
  ? /(?:^|[^a-z])(?:male|david|mark|guy|george|daniel|alex|rishi|ravi|matthew|oliver|aaron)(?:$|[^a-z])/i
  : /(?:^|[^a-z])(?:female|zira|jenny|aria|samantha|karen|moira|tessa|veena|sonia|susan|ava|emma)(?:$|[^a-z])/i;
 return english.find(v=>v.localService&&label.test(v.name))||english.find(v=>label.test(v.name))||null;
}
function voicePrompts(){
 const qs=[...BEH,...PACKS.flatMap(p=>p[1]),...general('this role')].map(q=>q[0]);
 return [...new Set([...qs,...qs.map(q=>q+' Name a trade-off and explain how you’d test your choice.'),
 'Can you walk me through the first thing you did or would do, and why?',
 'What was your specific contribution or decision?',
 'What would convince you that your approach worked?',
 'What alternative did you consider, and when would it be better?'])];
}
if(typeof module!=='undefined'&&module.exports)module.exports={buildQuestions,feedbackFor,suggestedVoice,voicePrompts};
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id);
 const state={q:[],i:0,stage:'base',log:[],role:'',jd:'',level:'',kind:'',ai:false,start:0,follow:'',mainAnswer:'',live:false,conversation:false};
 const text=(id,v)=>{$(id).textContent=v;};
 const show=(id,on)=>{$(id).hidden=!on;};
 let token=0, busy=false, activeCoach='maya', speaking=null, recognition=null, eleven=false, pendingVoice=null, voiceGeneration=0;
 const remoteAudio=new Map();
 const synth=typeof speechSynthesis!=='undefined'&&typeof SpeechSynthesisUtterance!=='undefined'?speechSynthesis:null;
 const voiceBank=typeof INTERVIEW_VOICE_BANK!=='undefined'?INTERVIEW_VOICE_BANK:null;
 const canPlay=Boolean(synth||(voiceBank&&typeof Audio!=='undefined'));
 const speechIn=typeof globalThis!=='undefined'&&(globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition);
 let liveMic=null,turnId=0,micKick=null;
 function turn(label,kind='idle'){text('turnStatus',label);$('turnStatus').dataset.state=kind;}
 function cancelLiveMic(){
   if(micKick){clearTimeout(micKick);micKick=null;}
   if(!liveMic)return;
   const m=liveMic;liveMic=null;
   clearTimeout(m.quiet);clearTimeout(m.max);
   try{m.engine.abort();}catch{}
   show('micDone',false);
 }
 function startLiveSoon(stamp=turnId){
   if(!state.conversation||!state.live||busy)return;
   if(micKick)clearTimeout(micKick);
   micKick=setTimeout(()=>{micKick=null;if(stamp===turnId)startLiveMic();},280);
 }
 function startLiveMic(){
   if(!state.conversation||!state.live||busy||liveMic||!speechIn)return;
   stopSpeech();stopMic(true);show('micRetry',false);show('micDone',true);
   show('interimText',false);turn('Turning on the microphone…','waiting');
   const engine=new speechIn();
   const m={engine,stamp:turnId,final:'',error:'',quiet:0,max:0,finish:false};
   liveMic=m;
   engine.lang='en-IN';engine.continuous=true;engine.interimResults=true;
   function finishAnswer(){if(liveMic!==m||m.finish)return;m.finish=true;try{engine.stop();}catch{engine.onend();}}
   engine.onstart=()=>{if(liveMic===m)turn('Your turn · listening','listening');};
   engine.onresult=e=>{
     if(liveMic!==m||m.stamp!==turnId)return;
     const all=Array.from(e.results);
     const nextFinal=all.filter(z=>z.isFinal).map(z=>z[0].transcript.trim()).filter(Boolean).join(' ');
     const partial=all.filter(z=>!z.isFinal).map(z=>z[0].transcript.trim()).filter(Boolean).join(' ');
     if(nextFinal){m.final=nextFinal.slice(0,2500);$('answer').value=m.final;}
     text('interimText',partial||m.final);show('interimText',Boolean(partial||m.final));
     clearTimeout(m.quiet);
     if(m.final&&!partial)m.quiet=setTimeout(finishAnswer,2600);
   };
   engine.onspeechstart=()=>{if(liveMic===m){clearTimeout(m.quiet);turn('Your turn · listening','listening');}};
   engine.onspeechend=()=>{if(liveMic===m&&m.final){clearTimeout(m.quiet);m.quiet=setTimeout(finishAnswer,2600);}};
   engine.onerror=e=>{if(liveMic===m){m.error=e.error||'unavailable';}};
   engine.onend=()=>{
     if(liveMic!==m||m.stamp!==turnId)return;
     liveMic=null;clearTimeout(m.quiet);clearTimeout(m.max);show('micDone',false);
     if(m.final&&!m.error&&state.conversation){$('answer').value=m.final;submitAnswer(null);return;}
     show('micRetry',true);show('respond',true);
     turn(m.error==='not-allowed'?'Microphone blocked · allow access or type':'No answer captured · retry the microphone or type');
   };
   $('micDone').onclick=finishAnswer;
   m.max=setTimeout(finishAnswer,65000);
   try{engine.start();}catch{m.error='unavailable';engine.onend();}
 }
 $('micRetry').addEventListener('click',startLiveMic);
 $('useTyping').addEventListener('click',()=>{
   if(busy)return;
   state.conversation=false;document.body.dataset.room='typed';cancelLiveMic();stopSpeech();voiceMsg('');
   show('liveStrip',false);show('respond',true);show('skip',true);show('dictate',Boolean(speechIn));$('answer').focus();
 });
 function explainDelivery(){
   if($('delivery').value==='natural')return;
   const talk=$('delivery').value==='conversation';
   text('start',talk?'Start guided voice drill':'Start typed interview');
   text('modeHelp',talk?'After the interviewer speaks, the microphone listens. A short pause ends your turn. Your browser may process your audio.':'Type your answer, get feedback after each question, and move on when you’re ready.');
 }
 $('delivery').addEventListener('change',explainDelivery);
 $('delivery').addEventListener('studio-delivery',explainDelivery);
 if(!speechIn){
   $('delivery').value='typed';
   const opt=$('delivery').querySelector?.('option[value=conversation]');if(opt)opt.disabled=true;
   explainDelivery();text('modeHelp','A supported browser with microphone access is needed for live voice. Typed practice works here.');
 }

 function updateCoach(){
   activeCoach=$('coachArjun').checked?'arjun':'maya';
   document.body.dataset.coach=activeCoach;
   text('coachName',COACHES[activeCoach].name);
   text('coachCaption',COACHES[activeCoach].role);
   show('avatarMaya',activeCoach==='maya');show('avatarArjun',activeCoach==='arjun');
 }
 function voiceMsg(t){text('voiceStatus',t);show('voiceStatus',Boolean(t));}
 function voices(){
   const selected=$('voice').value;
   const initial=document.createElement('option');
   initial.value='';initial.textContent='Interviewer voice (automatic)';
   $('voice').replaceChildren(initial);
   const list=synth.getVoices();
   for(const v of list){const o=document.createElement('option');o.value=v.voiceURI;o.textContent=v.name+' · '+v.lang;$('voice').append(o);}
   $('voice').value=list.some(v=>v.voiceURI===selected)?selected:'';
   text('voiceNote',list.length?'Built-in questions have bundled voices. Pick a device voice to use it instead.':'Built-in questions have bundled voices. Custom and AI questions need a device voice.');
 }
 function stopSpeech(){
   voiceGeneration++;if(pendingVoice){pendingVoice.abort();pendingVoice=null;}
   if(speaking){
     speaking.onend=null;speaking.onended=null;speaking.onerror=null;
     if(typeof speaking.pause==='function'){speaking.pause();speaking.currentTime=0;}
     if(speaking.localObjectUrl)URL.revokeObjectURL(speaking.localObjectUrl);
     speaking=null;
   }
   synth?.cancel();text('speak','Read question');
 }
 function finishVoice(item,message){
   if(speaking===item){if(item.localObjectUrl)URL.revokeObjectURL(item.localObjectUrl);speaking=null;text('speak','Read question');voiceMsg(message||'');startLiveSoon();}
 }
 function playBundled(encoded){
   if(!encoded||typeof Audio==='undefined')return false;
   const track=new Audio('data:audio/mpeg;base64,'+encoded);
   speaking=track;text('speak',state.conversation?'Answer now':'Stop reading');if(state.conversation)turn(COACHES[activeCoach].name+' is speaking','speaking');voiceMsg('Playing '+COACHES[activeCoach].name+'’s bundled voice.');
   track.onended=()=>finishVoice(track);
   track.onerror=()=>finishVoice(track,'Could not play the audio. You can read the question above.');
   track.play().catch(()=>track.onerror?.());return true;
 }
 async function fetchEleven(q,stamp){
    const cacheKey=activeCoach+'\u0000'+q;
    if(remoteAudio.has(cacheKey))return remoteAudio.get(cacheKey);
    const ctl=new AbortController();pendingVoice=ctl;
    const timer=setTimeout(()=>ctl.abort(),15000);
    try{
      const r=await fetch('/api/voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({interviewer:activeCoach,question:q}),signal:ctl.signal});
      if(!r.ok||!r.headers.get('content-type')?.startsWith('audio/'))throw Error('Audio service unavailable');
      const blob=await r.blob();if(!blob.size)throw Error('Empty audio');
      if(stamp===voiceGeneration){if(remoteAudio.size>=32)remoteAudio.delete(remoteAudio.keys().next().value);remoteAudio.set(cacheKey,blob);}
      return blob;
    }finally{clearTimeout(timer);if(pendingVoice===ctl)pendingVoice=null;}
 }
 function playEleven(blob,fallback){
    const url=URL.createObjectURL(blob), track=new Audio(url);
    track.localObjectUrl=url;speaking=track;
    text('speak',state.conversation?'Answer now':'Stop reading');if(state.conversation)turn(COACHES[activeCoach].name+' is speaking','speaking');voiceMsg('Playing '+COACHES[activeCoach].name+' with ElevenLabs.');
    track.onended=()=>finishVoice(track);
    track.onerror=()=>{if(speaking===track){finishVoice(track);if(micKick){clearTimeout(micKick);micKick=null;}fallback();}};
    track.play().catch(()=>track.onerror?.());
 }
 async function readQuestion(){
   if(!canPlay||!state.live)return;
   if(speaking||pendingVoice){stopSpeech();voiceMsg('');startLiveSoon();return;}
   if(liveMic)cancelLiveMic();
   stopMic(true);
   const q=activeQ();
   const standardKey=state.stage==='base'&&state.q[state.i].topic!=='Custom question' ? q.split(state.role).join('this role') : q;
   const recorded=voiceBank?.[activeCoach]?.[q]||voiceBank?.[activeCoach]?.[standardKey];
   if(eleven&&$('useEleven').checked){
     const stamp=++voiceGeneration;
     text('speak','Cancel audio');voiceMsg('Preparing ElevenLabs audio…');
     try{
       const blob=await fetchEleven(q,stamp);
       if(stamp===voiceGeneration&&state.live)playEleven(blob,()=>localSpeech(q,recorded));
       return;
     }catch{if(stamp!==voiceGeneration||!state.live)return;}
   }
   localSpeech(q,recorded);
 }
 function localSpeech(q,recorded){
   const list=synth?.getVoices()||[];
   const chosen=list.find(v=>v.voiceURI===$('voice').value);
   if(!chosen&&playBundled(recorded))return;
   const selected=chosen||suggestedVoice(list,activeCoach)||list.find(v=>/^en/i.test(v.lang));
   if(!synth||!selected){
     if(!playBundled(recorded)){text('speak','Read question');voiceMsg('No voice available for this question. Read it above.');startLiveSoon();}
     return;
   }
   const u=new SpeechSynthesisUtterance(q);
   u.lang=selected.lang||'en';u.voice=selected;u.rate=.92;
   u.onend=()=>finishVoice(u);
   u.onerror=()=>{ if(speaking!==u)return; finishVoice(u);if(micKick){clearTimeout(micKick);micKick=null;} if(!playBundled(recorded)){voiceMsg('Could not play audio. You can read the question above.');startLiveSoon();}};
   speaking=u;text('speak',state.conversation?'Answer now':'Stop reading');if(state.conversation)turn(COACHES[activeCoach].name+' is speaking','speaking');voiceMsg('Playing '+selected.name+'.');
   try{synth.speak(u);}catch{u.onerror();}
 }
 function stopMic(discard){
   if(!recognition)return;
   try{if(discard){const mic=recognition;recognition=null;mic.abort();text('dictate','Dictate answer');text('micStatus','');}else recognition.stop();}
   catch{recognition=null;text('dictate','Dictate answer');}
 }
 $('coachMaya').addEventListener('change',updateCoach);$('coachArjun').addEventListener('change',updateCoach);
 if(canPlay){show('speechPrefs',true);show('noSpeech',false);show('speak',true);if(synth){voices();synth.addEventListener?.('voiceschanged',voices);}else{show('voice',false);show('voiceLabel',false);text('voiceNote','Built-in questions have bundled voices. Custom and AI questions need a device voice.');}$('speak').addEventListener('click',readQuestion);}
 if(speechIn){
   show('dictate',true);
   $('dictate').addEventListener('click',()=>{
      if(!state.live||busy||$('answer').disabled)return;
      if(recognition){stopMic(false);return;}
      stopSpeech();voiceMsg('');
      const mic=new speechIn();recognition=mic;
      mic.lang='en-IN';mic.continuous=false;mic.interimResults=false;
      mic.onstart=()=>{if(recognition===mic){text('dictate','Stop dictation');text('micStatus','Listening…');}};
      mic.onresult=e=>{
         if(recognition!==mic||!state.live||$('answer').disabled)return;
         const out=Array.from(e.results).filter(r=>r.isFinal).map(r=>r[0].transcript.trim()).filter(Boolean).join(' ');
         if(out){const a=$('answer');a.value=(a.value.trimEnd()+(a.value.trim()?' ':'')+out).slice(0,2500);text('micStatus','Added. Review your transcript before submitting.');}
      };
      mic.onerror=()=>{if(recognition===mic)text('micStatus','Dictation unavailable. You can still type your answer.');};
      mic.onend=()=>{if(recognition===mic){recognition=null;text('dictate','Dictate answer');if($('micStatus').textContent==='Listening…')text('micStatus','Dictation stopped.');}};
      try{mic.start();}catch{mic.onerror();mic.onend();}
   });
 }

 function flag(msg){text('setupStatus',msg);}
 async function api(path,body,ms=16000){
   const ctl=new AbortController(), t=setTimeout(()=>ctl.abort(),ms);
   try{const r=await fetch(path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:ctl.signal});if(!r.ok)throw Error('Request failed');return await r.json();}finally{clearTimeout(t);}
 }
 async function loadHostedModes(){
   for(let attempt=0;attempt<2;attempt++){
     try {
       const d=await api('/api/status',undefined,10000);
       if(d.ai)show('aiOpt',true);
       if(d.elevenLabs&&typeof Audio!=='undefined'){eleven=true;show('elevenOpt',true);}
       globalThis.interviewConversation?.configure(d.conversation,d.accessCodeRequired);
       return;
     } catch {}
   }
 }
 if(location.protocol!=='file:')loadHostedModes();
 $('presets').addEventListener('click',e=>{if(e.target.matches('button')){$('role').value=e.target.textContent.trim();$('role').focus();}});
 function activeQ(){return state.stage==='follow'?state.follow:state.q[state.i].text;}
 function screen(){
   turnId++;cancelLiveMic();stopSpeech();stopMic(true);voiceMsg('');text('micStatus','');show('dictate',Boolean(speechIn)&&!state.conversation);
   const target=state.q[state.i];text('sessionLabel',`Question ${state.i+1} of ${state.q.length} · ${state.stage==='follow'?'Follow-up':target.topic}`);
   $('meter').style.width=(100*(state.i+1)/state.q.length)+'%';text('question',activeQ());
   text('hint',state.stage==='follow'?'Keep your follow-up focused on this one point.':'Use a concrete example. For skills questions, explain your reasoning and test.');
   $('answer').value='';$('answer').disabled=false;show('feedback',false);show('respond',!state.conversation);show('skip',!state.conversation);show('next',false);show('liveStrip',state.conversation);show('micRetry',false);show('micDone',false);show('interimText',false);$('question').focus();if(state.conversation){turn('Preparing '+COACHES[activeCoach].name+'…','waiting');if(canPlay)readQuestion();else startLiveSoon();}else if(canPlay&&$('autoSpeak').checked)readQuestion();
 }
 function append(answer,coach){state.log.push({number:state.i+1,stage:state.stage,question:activeQ(),answer,observation:coach.observation,mode:coach.mode});}
 $('config').addEventListener('submit',async e=>{
   e.preventDefault();if(busy)return;
   const role=$('role').value.trim();if(!role){flag('Enter a role or field.');return;}
   updateCoach();
   const opt={role,kind:$('kind').value,level:$('level').value,count:Number($('count').value),custom:$('custom').value};
   if($('delivery').value==='natural'){
      await globalThis.interviewConversation?.start({...opt,jd:$('jd').value.trim()});
      return;
   }
   let q=buildQuestions(opt), ai=!$('aiOpt').hidden&&$('useAI').checked, failed=false;
   busy=true;$('start').disabled=true;
   if(ai&&!opt.custom.trim()){
     flag('Preparing questions…');
     try{const d=await api('/api/questions',{...opt,jd:$('jd').value.trim()},18000);if(d.questions.length!==opt.count||!d.questions.every(o=>typeof o.text==='string'&&o.text.trim()))throw Error('Incomplete questions');q=d.questions.map(x=>({text:x.text,topic:'AI question'}));}
     catch{failed=true;}
   }
   Object.assign(state,{q,i:0,stage:'base',log:[],role,jd:$('jd').value.trim(),kind:opt.kind,level:opt.level,ai,start:Date.now(),follow:'',mainAnswer:'',live:true,conversation:$('delivery').value==='conversation'&&Boolean(speechIn)});token++;
   document.body.dataset.room=state.conversation?'live':'typed';
   text('modeBadge',ai?(failed?'AI mode · starter questions':'AI mode'):'Practice mode');
   busy=false;$('start').disabled=false;flag('');show('setup',false);show('report',false);show('session',true);screen();
 });
 setInterval(()=>{if(state.live){const n=Math.floor((Date.now()-state.start)/1000);text('clock',Math.floor(n/60)+':'+String(n%60).padStart(2,'0'));}},500);
 function after(coach){
   show('feedback',true);text('feedback',coach.mode+': '+coach.observation);
   $('answer').disabled=true;show('dictate',false);show('respond',false);show('skip',false);show('next',true);
   if(state.stage==='base'&&coach.next){state.follow=coach.next;text('next','Try follow-up');}
   else if(state.i===state.q.length-1)text('next','See review');
   else text('next','Next question');
 }
 async function submitAnswer(e){
   e?.preventDefault();const a=$('answer').value.trim();if(!a||busy||!state.live)return;
   cancelLiveMic();stopSpeech();stopMic(true);voiceMsg('');
   if(state.conversation)turn(COACHES[activeCoach].name+' is considering your answer…','waiting');
   busy=true;const current=token;$('respond').disabled=true;$('skip').disabled=true;
   let coach=feedbackFor(a);
   if(state.ai){
     if(!state.conversation){show('feedback',true);text('feedback','Checking your answer…');}
     try{const d=await api('/api/coach',{role:state.role,jd:state.jd,question:activeQ(),answer:a,previous:state.stage==='follow'?state.mainAnswer:'',followUp:state.stage==='base'});if(!d.observation)throw Error('Missing feedback');coach={...d,mode:'AI feedback'};}
     catch{coach.mode='Offline fallback';}
   }
   if(token!==current)return;
   if(state.stage==='base')state.mainAnswer=a;
   append(a,coach);busy=false;$('respond').disabled=false;$('skip').disabled=false;
   if(state.conversation){
     if(state.stage==='base'&&coach.next){state.follow=coach.next;state.stage='follow';screen();}
     else advance();
   }else after(coach);
 }
 $('answerForm').addEventListener('submit',submitAnswer);
 function advance(){
    state.i+=1;state.stage='base';state.follow='';state.mainAnswer='';
    if(state.i>=state.q.length)return finish();
    screen();
 }
 $('next').addEventListener('click',()=>{if(state.stage==='base'&&state.follow){state.stage='follow';screen();}else advance();});
 $('skip').addEventListener('click',()=>{if(busy)return;append('',{observation:'Skipped',mode:'Not reviewed'});advance();});
 function finish(){
    token++;turnId++;cancelLiveMic();stopSpeech();stopMic(true);busy=false;state.live=false;document.body.dataset.room='review';show('session',false);show('report',true);text('reportTitle',state.role+' · practice review');
    const answered=state.log.filter(x=>x.answer).length;text('reportMeta',`${state.q.length} main questions · ${answered} responses reviewed (including follow-ups)`);
    $('reportList').replaceChildren();
    for(const x of state.log){const d=document.createElement('details');const s=document.createElement('summary'); s.textContent=(x.stage==='follow'?'Follow-up':'Question '+x.number)+': '+x.question;const div=document.createElement('div');const p=document.createElement('p');p.textContent=x.answer||'Skipped';const fb=document.createElement('p');fb.textContent=x.mode+': '+x.observation;fb.className='sub';div.append(p,fb);d.append(s,div);$('reportList').append(d);}
    $('reportTitle').focus();
 }
 $('download').addEventListener('click',()=>{
    const lines=[state.role+' – interview notes',...state.log.flatMap(x=>['',x.question,x.answer||'Skipped',x.mode+': '+x.observation])];
    const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='interview-notes.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 $('endRound').addEventListener('click',finish);
 $('again').addEventListener('click',()=>{document.body.dataset.room='setup';token++;stopSpeech();stopMic(true);state.live=false;state.log=[];$('answer').value='';$('reportList').replaceChildren();text('modeBadge','Practice mode');show('report',false);show('setup',true);$('role').focus();});
}
