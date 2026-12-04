import { createHash } from 'node:crypto';
import { formatOpenClawRole } from './openclaw-prompt.mjs';

function endpoint(value) {
  if (!value) return null;
  const url = new URL(value);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.username || url.password || url.hash || (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:'))) {
    throw new Error('Use an HTTPS provider or a loopback HTTP service.');
  }
  return url;
}

async function limitedBody(response, limit) {
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.length;
    if (length > limit) throw new Error('Provider response exceeded its size limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

const exactObject = properties => ({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const explanation = {type:'string'};

function roleSchema(role,input) {
  switch (role) {
    case 'selector': {
      const card = {type:'string',enum:Object.keys(input.cards)};
      return exactObject({reason:explanation,promptId:card,challengerId:card});
    }
    case 'ballot':
      return exactObject({reason:explanation,choice:{type:['string','null'],enum:['lead','alternative',null]}});
    case 'pen':
      return exactObject({finding:explanation,approved:{type:'boolean'}});
    case 'draft':
      if (input.observation?.investigation) {
        const eligible = input.publicBriefing?.eligibleHumans;
        const human = Array.isArray(eligible) && eligible.length ? {type:'integer',enum:eligible} :
          {type:'integer',minimum:0,maximum:99};
        const offer = exactObject({kind:{type:'string',enum:['identify-owner']},
          bot:{type:'integer',enum:[input.observation.investigation.bot]},human});
        const textField = input.publicBriefing?.presentation === 'action-receipt-v1' ? 'rationale' : 'answer';
        return exactObject({[textField]:{type:'string'},proposal:{anyOf:[offer,{type:'null'}]}});
      }
  }
  return null;
}

export function createProvider(env = process.env) {
  const openclaw = env.FGPT_PROVIDER === 'openclaw';
  const cli = openclaw && !env.FGPT_URL;
  const url = endpoint(env.FGPT_URL);
  const model = env.FGPT_MODEL || (openclaw ? 'openclaw/fgpt' : '');
  const voiceUrl = endpoint(env.FGPT_SPEECH_URL);
  let worker;
  async function post(target, token, body, signal, extra = {}) {
    const headers = {'Content-Type':'application/json', ...extra};
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(target, {
      method:'POST', redirect:'error', headers, signal, body:JSON.stringify(body)
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error('Provider returned HTTP ' + response.status + '.');
    }
    return response;
  }
  return {
    name:openclaw ? 'OpenClaw' : 'Model API',
    configured:cli || Boolean(url && model),
    speech:Boolean(voiceUrl && env.FGPT_SPEECH_MODEL),
    async call({role, instruction, input, pairId, signal}, scope) {
      if (cli) {
        worker ??= (await import('./openclaw.mjs')).createOpenClawWorker(env.FGPT_MODEL);
        return worker({instruction,input,signal});
      }
      const messages = openclaw
        ? [{role:'user', content:formatOpenClawRole(instruction,input)}]
        : [{role:'system', content:instruction+'\nDo not use tools.'}, {role:'user', content:JSON.stringify(input)}];
      const body = {model, messages, stream:false};
      if (!openclaw) {
        body.temperature = 0;
        body.max_tokens = 384;
        const schema = roleSchema(role,input);
        if (schema) {
          body.response_format = env.FGPT_JSON_MODE === 'object' ? {type:'json_object'} :
            {type:'json_schema',json_schema:{name:'fgpt_'+role,strict:true,schema}};
        }
      }
      const timeout = AbortSignal.timeout(120000);
      const key = createHash('sha256').update(JSON.stringify([scope,pairId])).digest('hex');
      const response = await post(url, env.FGPT_TOKEN, body, signal ? AbortSignal.any([signal, timeout]) : timeout,
        {'Idempotency-Key':key});
      const result = JSON.parse((await limitedBody(response, 256 * 1024)).toString('utf8'));
      const choice = result.choices?.[0];
      if (!choice?.message || choice.message.tool_calls?.length || choice.finish_reason === 'length' ||
          typeof choice.message.content !== 'string') throw new Error('Incomplete text from the model API.');
      return {text:choice.message.content, model:result.model || model, provider:this.name, usage:result.usage, runId:result.id};
    },
    async speak(text) {
      const response = await post(voiceUrl, env.FGPT_SPEECH_TOKEN, {
        model:env.FGPT_SPEECH_MODEL, voice:env.FGPT_SPEECH_VOICE || 'alloy', input:text,
        response_format:env.FGPT_SPEECH_FORMAT || 'mp3'
      }, AbortSignal.timeout(60000));
      const mime = response.headers.get('content-type')?.split(';')[0];
      if (!['audio/mpeg','audio/mp3','audio/wav','audio/ogg','audio/x-wav','audio/flac'].includes(mime)) {
        await response.body?.cancel();
        throw new Error('Speech provider returned an unsupported audio type.');
      }
      const bytes = await limitedBody(response, 8 * 1024 * 1024);
      if (!bytes.length) throw new Error('Speech provider returned empty audio.');
      return {bytes, mime};
    }
  };
}
