import assert from 'node:assert/strict';
import {execFile,spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdir, mkdtemp, writeFile, appendFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {promisify} from 'node:util';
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
  agents:{defaults:{skipBootstrap:true,model:{primary:'ollama/'+model}},entries:{fgpt:{workspace}}},
  tools:{deny:['*']},
  models:{providers:{ollama:{api:'ollama',apiKey:'ollama-local',baseUrl:'http://127.0.0.1:11434',
    models:[{id:model,name:model,reasoning:false,input:['text'],contextWindow:32768,maxTokens:384}]}}}
};
await writeFile(process.env.OPENCLAW_CONFIG_PATH, JSON.stringify(config),{mode:0o600});
const report={commit:process.env.GITHUB_SHA, platform:process.platform,expectedVersion:'2026.12.2',
  model,agent:'fgpt',calls:[],stages:[],status:'running'};
const snapshot=()=>writeFile(join(output,'openclaw.json'),JSON.stringify(report,null,2)+'\n');
let gateway,stage='installed version';
let gatewayLog='',startupError;
try {
  await snapshot();
  const run=promisify(execFile);
  const options={timeout:60000,maxBuffer:1024*1024};
  report.gatewayVersion=(await run('openclaw',['--version'],options)).stdout.trim();
  assert.match(report.gatewayVersion,/\b2026\.12\.2\b/);
  report.stages.push(stage);await snapshot();
  stage='configuration validation';
  await run('openclaw',['config','validate'],options);
  report.stages.push(stage);await snapshot();
  stage='registered agent discovery';
  const agents=JSON.parse((await run('openclaw',['agents','list','--json'],options)).stdout);
  report.registeredAgentIds=agents.map(agent=>agent.id);
  assert.ok(agents.some(agent=>agent.id==='fgpt' && agent.workspace===workspace),'Expected fgpt in its isolated workspace.');
  report.stages.push(stage);await snapshot();
  stage='authenticated gateway inventory';
  gateway=spawn('openclaw',['gateway','run'],{stdio:['ignore','pipe','pipe']});
  for (const stream of [gateway.stdout,gateway.stderr]) stream.on('data',chunk=>{gatewayLog=(gatewayLog+chunk.toString()).slice(-8000);});
  gateway.on('error',error=>{startupError=error;});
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
  report.stages.push(stage);await snapshot();
  const cli=createProvider({FGPT_PROVIDER:'openclaw'});
  const http=createProvider({FGPT_PROVIDER:'openclaw',FGPT_URL:origin+'/v1/chat/completions',FGPT_TOKEN:token});
  for (const [provider,transport,marker] of [[cli,'CLI','amber kite'],[cli,'CLI','silver finch'],[http,'HTTP','violet crane']]){
    stage=transport+' role '+(report.calls.length+1);
    const result=await provider.call({role:'draft',pairId:'transport-'+report.calls.length,
      instruction:'Read the label in the JSON input aloud. Reply with only those two words.',input:{label:marker}},'hosted-openclaw');
    report.calls.push({transport,marker,...result});
    await snapshot();
    assert.ok(result.text.toLowerCase().includes(marker),'The '+transport+' model reply did not contain its supplied label.');
    report.stages.push(stage);await snapshot();
  }
  stage='independent CLI sessions';
  const [a,b]=report.calls;
  assert.ok(a.sessionId && b.sessionId && a.sessionId!==b.sessionId,'The CLI must use two different role sessions.');
  assert.equal(a.model,'ollama/'+model);
  assert.equal(b.model,a.model);
  assert.ok(!b.text.toLowerCase().includes(a.marker),'The second worker repeated the first label.');
  report.stages.push(stage);
  report.status='passed';
}catch(error){
  report.status='failed';report.failedStage=stage;
  report.error=[error.message,error.stdout,error.stderr].filter(Boolean).join('\n').replaceAll(token,'[redacted]').slice(-2800);
  console.error(report.error);process.exitCode=1;
}finally{
  gateway?.kill('SIGTERM');
  await snapshot();
  await appendFile(process.env.GITHUB_STEP_SUMMARY,'## Hosted OpenClaw\n\n'+report.status+' · '+report.calls.length+
    ' model replies. The artifact identifies the transport, agent model, reply and available session IDs.\n');
}
