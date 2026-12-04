import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdir, mkdtemp, writeFile, appendFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createProvider} from '../local-world/fgpt/provider.mjs';

if (process.env.RUNNER_ENVIRONMENT !== 'github-hosted' || process.env.GITHUB_ACTIONS !== 'true') {
  throw new Error('Use the GitHub-hosted OpenClaw transport workflow.');
}
const dir=await mkdtemp(join(tmpdir(),'fgpt-gateway-'));
const workspace=join(dir,'workspace');
const output='fgpt-openclaw-proof';
await mkdir(workspace);
await mkdir(output,{recursive:true});
const token=randomBytes(32).toString('hex');
process.env.OPENCLAW_STATE_DIR=dir;
process.env.OPENCLAW_CONFIG_PATH=join(dir,'openclaw.json');
process.env.OPENCLAW_GATEWAY_TOKEN=token;
const model='qwen2.5:3b';
const origin='http://127.0.0.1:18789';
const config={
  gateway:{mode:'local',bind:'loopback',port:18789,auth:{mode:'token',token},
    http:{endpoints:{chatCompletions:{enabled:true}}}},
  agents:{defaults:{skipBootstrap:true,model:{primary:'ollama/'+model}},list:[{id:'fgpt',default:true,workspace}]},
  tools:{deny:['*']},
  models:{providers:{ollama:{api:'ollama',apiKey:'ollama-local',baseUrl:'http://127.0.0.1:11434',
    models:[{id:model,name:model,reasoning:false,input:['text'],contextWindow:32768,maxTokens:384}]}}}
};
await writeFile(process.env.OPENCLAW_CONFIG_PATH, JSON.stringify(config),{mode:0o600});
const report={commit:process.env.GITHUB_SHA, platform:process.platform, gatewayVersion:'2026.12.2',
  model,agent:'fgpt', calls:[], status:'failed'};
const gateway=spawn('openclaw',['gateway','run'],{stdio:['ignore','pipe','pipe']});
let gatewayLog='',startupError;
for (const stream of [gateway.stdout,gateway.stderr]) stream.on('data',chunk=>{gatewayLog=(gatewayLog+chunk.toString()).slice(-8000);});
gateway.on('error',error=>{startupError=error;});
try {
  let ready=false;
  for(let i=0;i<100;i++){
    if(startupError || gateway.exitCode!==null)break;
    try {
      const reply=await fetch(origin+'/v1/models',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(2000)});
      if(reply.ok && (await reply.json()).data.some(row=>row.id==='openclaw/fgpt')){ready=true;break;}
    }catch{}
    await delay(1000);
  }
  assert.ok(ready,'The hosted gateway did not register fgpt: '+(startupError?.message || gatewayLog).replaceAll(token,'[redacted]'));
  const cli=createProvider({FGPT_PROVIDER:'openclaw'});
  const http=createProvider({FGPT_PROVIDER:'openclaw',FGPT_URL:origin+'/v1/chat/completions',FGPT_TOKEN:token});
  for (const [provider,transport,marker] of [[cli,'CLI','amber kite'],[cli,'CLI','silver finch'],[http,'HTTP','violet crane']]){
    const result=await provider.call({role:'draft',pairId:'transport-'+report.calls.length,
      instruction:'Read the label in the JSON input aloud. Reply with only those two words.',input:{label:marker}},'hosted-openclaw');
    report.calls.push({transport,marker,...result});
    assert.ok(result.text.toLowerCase().includes(marker),'The '+transport+' model reply did not contain its supplied label.');
  }
  const [a,b]=report.calls;
  assert.ok(a.sessionId && b.sessionId && a.sessionId!==b.sessionId,'The CLI must use two different role sessions.');
  assert.equal(a.model,'ollama/'+model);
  assert.equal(b.model,a.model);
  assert.ok(!b.text.toLowerCase().includes(a.marker),'The second worker repeated the first label.');
  report.status='passed';
}catch(error){
  report.error=String(error.message).replaceAll(token,'[redacted]');
  console.error(report.error);process.exitCode=1;
}finally{
  gateway.kill('SIGTERM');
  await writeFile(join(output,'openclaw.json'),JSON.stringify(report,null,2)+'\n');
  await appendFile(process.env.GITHUB_STEP_SUMMARY,'## Hosted OpenClaw\n\n'+report.status+' · '+report.calls.length+
    ' model replies. The artifact identifies the transport, agent model, reply and available session IDs.\n');
}
