// Split each index into two byte planes so repeated short runs and large
// ramps can be compressed together. All motion channels stay signed ints.
import {gzipSync} from 'node:zlib';

export function packField({vectors,runs,...meta}){
 const count=vectors.length;
 if(!count||count>65536)throw Error('Unexpected practice vector count');
 const total=runs.reduce((v,a)=>v+a[3].length,0);
 const bytes=Buffer.alloc(count*20+total*2);
 let offset=0;
 for(let column=0;column<5;column++)for(const v of vectors){
  bytes.writeInt32LE(v[column],offset);offset+=4;
 }
 let cursor=0;
 const entries=runs.map(([n,start,frames,keys])=>{
  const from=cursor;
  for(const i of keys){
   bytes[offset+cursor]=i&255;
   bytes[offset+total+cursor++]=i>>8;
  }
  return [n,start,frames,from,keys.length];
 });
 const data=gzipSync(bytes,{level:9}).toString('base64');
 return '// Native Gravy movement vectors. Rebuild with tools/build-jungle-practice.mjs.\n'+
  'export const registration='+JSON.stringify({...meta,count,total,entries})+';\n'+
  'export const data='+JSON.stringify(data)+';\n';
}
