// Convert successful control sequences into short Gravy inputs. The game
// never imports the diagnostic tools, landing keys or location snapshots.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {controls} from './rat-atlas-walk.mjs';
const {routes,extra}=JSON.parse(readFileSync(new URL('./rat-trial-lines.json',import.meta.url)));
const standard=new Set([1,21,32,91,92,94,95,96,99,100]);
const key=n=>'rat-'+String(n).padStart(3,'0')+'/';
const compact=([time,hold,x,z,s,j,dash,delay,turn])=>{
 assert(Array.isArray(j)&&j.length<=2);
 return [time,hold,x,z,s,dash??-1,j[0]??-1,j[1]??-1,delay??0,...(turn??[])];
};
export function inputLine(n){
 const k=key(n)+(routes[n-1]||'everywhere-out');
 const values=extra[n]??controls[k]?.[1];
 if(!values)throw Error('Missing controls for '+k);
 const rows=values.map(v=>v==='portal'?'door':compact(v));
 if(n===4)rows.push([70,70,1024,0,1024,0,28,-1,0]);
 if(n===15)rows.splice(11,0,'clock');
 return rows;
}
const options={
 2:'rear-shelf',3:'left',4:'high-inner',7:'scaffold',9:'west-rail',10:'roof-deck',
 12:'upper-line',14:'inside-1',15:'maze',17:'crack',20:'around',22:'cave',
 23:'crown-retry',24:'split-canopy',26:'north',31:'outer',33:'external',34:'potatoes',
 36:'low',38:'outer-option',41:'overhead',42:'visible-1',43:'outside',44:'top-link',
 45:'outside',46:'descend-2',47:'outside',48:'outer',49:'second-flight',50:'dry-quarry',
 51:'low-tide',52:'recover-2',54:'maze',57:'hay-cut',59:'jump-cut',60:'flight',
 61:'outer',62:'nest',63:'auction',64:'pit-track',65:'digits',66:'garden',
 67:'outer',68:'hanging',69:'north-cut',70:'return-chute',71:'outer',72:'dome',
 73:'crown',74:'outside',75:'inside',76:'signal',77:'lower',79:'outer-rail',
 80:'coping',81:'low',82:'cheese',83:'north',84:'arcade',85:'maze',
 86:'lee',88:'courtyard-cut',90:'left-orbit',98:'office-walk'
};
export function alternate(n){
 const k=key(n),name=options[n];
 if(!name)return null;
 const [main]=controls[k+routes[n-1]], [sites,rows]=controls[k+name];
 const start=main.indexOf(sites[0]),end=main.lastIndexOf(sites.at(-1));
 assert(start>=0&&end>start&&sites.some(p=>!main.includes(p)));
 assert.equal(rows.length,sites.length-1);
 const stream=rows.map(compact);
 if(n===64){
  // The lower canyon lands on a faster line across the bridge. End
  // the stroke earlier to keep the turn inside the mouth of the grove.
  const [,basis]=controls[k+routes[n-1]];
  const a=compact(basis[end]),b=compact(basis[end+1]);
  for(const i of [0,1,9])b[i]-=78;
  stream.push(a,b);
  return [name,start,end+2,stream];
 }
 return [name,start,end,stream];
}
export function makeBook(){
 const rows=[],sides=[];
 for(let n=2;n<99;n++){
  if(standard.has(n))continue;
  rows.push(' '+n+':'+JSON.stringify(inputLine(n)));
  if(options[n])sides.push(' '+n+':'+JSON.stringify(alternate(n)));
 }
 const anchors=[92,96].map(n=>' '+n+':'+JSON.stringify(inputLine(n).slice(0,n===92?10:4)));
 const climbs=['final','shaft'].map(name=>' '+name+':'+JSON.stringify(controls[key(92)+name][1].map(compact)));
 return '// Input durations, steering and buttons only. Rebuild with tools/rat-opponent-lines.mjs.\n'+
  'export const paceLines={\n'+rows.join(',\n')+'\n};\n'+
  'export const forks={\n'+sides.join(',\n')+'\n};\n'+
  'export const anchors={\n'+anchors.join(',\n')+'\n};\n'+
  'export const climbs={\n'+climbs.join(',\n')+'\n};\n';
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const target=new URL('../plate/rat-course/challenges/pace-lines.js',import.meta.url);
 const source=makeBook();
 if(process.argv.includes('--check'))assert.equal(source,readFileSync(target,'utf8'));
 else writeFileSync(target,source);
 console.log(source.length+' bytes');
}
