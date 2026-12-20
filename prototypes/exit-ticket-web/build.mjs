import {copyFile} from 'node:fs/promises';
import {build} from 'esbuild';

await build({
  entryPoints: ['ticket.jsx'],
  jsx: 'automatic',
  bundle: true,
  minify: true,
  define: {'process.env.NODE_ENV': '"production"'},
  outdir: 'dist'
});
await copyFile('index.html', 'dist/index.html');
