// The native window owns this pipe. EOF also closes the owned world after a host crash.
import {fork} from 'node:child_process';

const child = fork(new URL('../server.mjs',import.meta.url), ['--local-title','--no-browser'], {
  stdio:['ignore','ignore','pipe','ipc'], windowsHide:true, env:{...process.env,MAX_WORLD_NATIVE_HOST:'1'}
});
child.stderr.pipe(process.stderr);
child.on('message', message => {
  if (message?.ready) process.stdout.write('READY '+message.url+'\n');
});
child.on('error', error => {process.stderr.write(error.message+'\n');process.exitCode=1;});
child.on('exit', code => {
  process.stdin.destroy();
  process.exitCode = code ?? 1;
});
process.stdin.on('end', () => {
  if (child.connected) child.send('shutdown', () => {});
});
process.stdin.resume();
