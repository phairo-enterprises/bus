// Build the Local World from the same modules as the browser. A URL with
// a query denotes a separate module. Windows cannot open '?' as a filename.
import {copyFileSync,cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {dirname,extname,join,relative,resolve,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';

const root=fileURLToPath(new URL('../',import.meta.url));
const module=join(root,'spacetimedb');
const sources=new Map(), units=new Map();
function pathFor(id){
  const [file,tag]=id.split('?');
  if(!tag)return file;
  if(!/^v=[a-zA-Z0-9-]+$/.test(tag))throw Error('Unknown native module tag: '+id);
  const extension=extname(file);
  return file.slice(0,-extension.length)+'.max-'+tag.slice(2)+extension;
}
function include(id){
  if(units.has(id))return;
  const file=id.split('?')[0];
  if(!/^(plate|axiom-gauge|spacetimedb)\//.test(file)||file.split('/').includes('..'))
    throw Error('Unexpected World input: '+id);
  const src=sources.get(file)??readFileSync(join(root,file),'utf8');
  sources.set(file,src);
  units.set(id,src);
  if(file.endsWith('.json'))return;
  const imports=/(\bfrom\s*|\bimport\s*(?:\(\s*)?)(['"])(\.[^'"\r\n]+)\2/g;
  let text=src.replace(imports,(all,lead,quote,spec)=>{
    const [path,tag]=spec.split('?');
    let next=relative(root,resolve(root,dirname(file),path)).split(sep).join('/');
    if(!extname(next))next+='.ts';
    include(next+(tag?'?'+tag:''));
    return tag?lead+quote+pathFor(spec)+quote:all;
  });
  // The native JS engine has no dynamic module loader or browser clone API.
  // Bind its existing terrain import and the same plain-data copy as city-tectonics.
  if(file==='plate/world-landmarks.js'){
    const lazy="(await import('./world-terrain.js'))";
    if(!text.includes(lazy))throw Error('Check the World terrain import.');
    text="import * as localTerrain from './world-terrain.js';\n"+text.replace(lazy,'localTerrain');
  }
  if(['plate/shared-jungle-world.js','plate/native-exact-replay.js',
    'plate/native-movement-history.js','plate/world-landmarks.js'].includes(file)){
    text='const structuredClone=globalThis.structuredClone??(value=>JSON.parse(JSON.stringify(value)));\n'+text;
  }
  units.set(id,text);
}

include('spacetimedb/package.json');
include('spacetimedb/tsconfig.json');
for(const entry of readdirSync(join(module,'src'),{recursive:true,withFileTypes:true})){
  if(entry.isFile())include(relative(root,join(entry.parentPath,entry.name)).split(sep).join('/'));
}
const cli=process.argv[2];
if(cli==='--list'){
  for(const file of [...sources.keys()].sort())console.log(file);
}else{
  if(!cli||!existsSync(cli))throw Error('Expected the Local World compiler.');
  const stage=mkdtempSync(join(tmpdir(),'max-world-'));
  try{
    const output=join(stage,'spacetimedb');
    for(const [id,text] of units){
      const path=join(stage,pathFor(id));
      mkdirSync(dirname(path),{recursive:true});
      writeFileSync(path,text,{flag:'wx'});
    }
    cpSync(join(module,'node_modules'),join(output,'node_modules'),{recursive:true,verbatimSymlinks:true});
    copyFileSync(join(module,'package-lock.json'),join(output,'package-lock.json'));
    console.log('Local World: '+sources.size+' source files, '+(units.size-sources.size)+' versioned imports.');
    execFileSync(resolve(cli),['build','--module-path',output],{cwd:output,stdio:'inherit'});
    mkdirSync(join(module,'dist'),{recursive:true});
    copyFileSync(join(output,'dist','bundle.js'),join(module,'dist','bundle.js'));
  }finally{
    rmSync(stage,{recursive:true,force:true});
  }
}
