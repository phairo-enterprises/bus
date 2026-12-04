import {execFile} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {mkdtemp, writeFile, rm, rmdir} from 'node:fs/promises';
import path from 'node:path';
import {promisify} from 'node:util';

const execute = promisify(execFile);

// The installed Windows gateway and its caller share the registered agent workspace.
// Use a file so a large observation never becomes a command-line argument.
export function createOpenClawWorker(model) {
  const executable = process.platform === 'win32' ? 'openclaw.exe' : 'openclaw';
  let workspace;
  async function run(args, signal) {
    try {
      const {stdout} = await execute(executable,args,{windowsHide:true,signal,timeout:130000,
        maxBuffer:4*1024*1024,encoding:'utf8'});
      return JSON.parse(stdout.trim().replace(/^\uFEFF/,''));
    } catch {
      throw new Error('OpenClaw could not complete the role. Check the fgpt agent, model and gateway.');
    }
  }
  return async ({instruction,input,signal}) => {
    if (!workspace) {
      const agents = await run(['agents','list','--json'],signal);
      const folder = agents.find(agent => agent.id === 'fgpt')?.workspace;
      if (typeof folder !== 'string' || !path.isAbsolute(folder)) throw new Error('Register the fgpt OpenClaw agent with its own workspace.');
      workspace = folder;
    }
    const scratch = await mkdtemp(path.join(workspace,'.fgpt-turn-'));
    const filename = path.join(scratch,'request.txt');
    try {
      await writeFile(filename,instruction+'\nDo not use tools. Input data (JSON)\n'+JSON.stringify(input),{flag:'wx',mode:0o600});
      const args = ['agent','--agent','fgpt','--session-key','agent:fgpt:role-'+randomUUID(),
        '--thinking','off','--timeout','120','--message-file',filename,'--json'];
      if (model) args.push('--model',model);
      const reply = await run(args,signal);
      const result = reply.result, meta = result?.meta?.agentMeta;
      if (reply.status !== 'ok' || !meta || result.meta.aborted || result.payloads?.some(p => p.isError)) {
        throw new Error('OpenClaw returned an incomplete role response.');
      }
      const usage = meta.usage;
      return {text:result.payloads?.map(p => p.text || '').join('\n'),provider:'OpenClaw',
        model:[meta.provider,meta.model].filter(Boolean).join('/'),runId:reply.runId,sessionId:meta.sessionId,
        usage:usage && {...usage,total_tokens:usage.total_tokens ?? usage.totalTokens ?? usage.total}};
    } finally {
      await rm(filename, {force:true});
      await rmdir(scratch);
    }
  };
}
