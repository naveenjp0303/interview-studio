import { createHash, timingSafeEqual } from 'node:crypto';

export function configured(env = process.env) {
  const key = (env.ELEVENLABS_API_KEY || '').trim();
  const access = env.INTERVIEW_ACCESS_CODE || '';
  const agents = {};
  if (key && access.length >= 24 && access.length <= 256) {
    for (const who of ['maya', 'arjun']) {
      const id = env['ELEVENLABS_' + who.toUpperCase() + '_AGENT_ID'];
      if (/^agent_[A-Za-z0-9_]{8,100}$/.test(id || '')) agents[who] = id;
    }
  }
  return { key, access, agents };
}

const digest = value => createHash('sha256').update(value).digest();
const send = (res,status,body) => {
  res.setHeader('Cache-Control','no-store');
  return res.status(status).json(body);
};

export function status(req,res) {
  if (req.method !== 'GET') return send(res,405,{code:'method'});
  const conversation = Object.keys(configured().agents);
  return send(res,200,{ai:false,elevenLabs:false,conversation,accessCodeRequired:conversation.length>0});
}

export function createTokenHandler({ env = process.env, transport = globalThis.fetch } = {}) {
  return async (req,res) => {
    if (req.method !== 'POST') return send(res,405,{code:'method'});
    const host=req.headers.host;
    if (!host || (req.headers.origin !== 'https://' + host &&
        !(env.VERCEL_ENV!=='production' && /^(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(host) && req.headers.origin==='http://'+host)))
      return send(res,403,{code:'voice_local'});
    if (String(req.headers['content-type']||'').split(';')[0].trim().toLowerCase()!=='application/json')
      return send(res,415,{code:'voice_local'});
    const {key,access,agents}=configured(env);
    const input=req.body;
    if(!Object.keys(agents).length) return send(res,503,{code:'voice_setup'});
    if(!input || typeof input!=='object' || Array.isArray(input) ||
       typeof input.accessCode!=='string' || input.accessCode.length>256 ||
       !timingSafeEqual(digest(input.accessCode),digest(access)))
      return send(res,403,{code:'voice_access'});
    const who=input.interviewer;
    if (!['maya','arjun'].includes(who) || !Object.hasOwn(agents,who))
      return send(res,404,{code:'voice_agent'});
    try {
      const url = new URL('https://api.elevenlabs.io/v1/convai/conversation/token');
      url.searchParams.set('agent_id',agents[who]);
      const upstream = await transport(url,{headers:{'xi-api-key':key,Accept:'application/json'},signal:AbortSignal.timeout(11000),redirect:'error'});
      if(!upstream.ok) {
        const code={401:'voice_auth',403:'voice_auth',404:'voice_agent',402:'voice_quota',429:'voice_quota'}[upstream.status]||'voice_provider';
        return send(res,503,{code});
      }
      const {token}=await upstream.json();
      if(typeof token!=='string' || token.length<20 || token.length>20000)
        return send(res,503,{code:'voice_provider'});
      return send(res,200,{token});
    } catch {
      return send(res,503,{code:'voice_provider'});
    }
  };
}
