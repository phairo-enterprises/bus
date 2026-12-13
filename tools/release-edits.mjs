// Reuse is only an optional download hint. The ordinary entry points and the
// full assets remain directly usable without any earlier release.
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {gzipSync} from 'node:zlib';

const budget=8192, maxSource=2*1024*1024;
const tag=bytes=>'sha256-'+createHash('sha256').update(bytes).digest('base64');
const eligible=(url,file)=>file && !file.chunk && file.bytes>=3072 && file.bytes<=maxSource &&
  /^\/(?:[\w-]+\/)*[\w.-]+\.(?:m?js|css)$/.test(url);

export function editsFor(before,after){
  if(!before.length || !after.length || Math.max(before.length,after.length)>maxSource ||
    after.length-before.length>budget)return;
  // Keep shorter unchanged runs between nearby edits in small scripts and
  // styles. Large bodies and reversible manifests retain the original search.
  const windowBytes=after.length>=3072 && after.length<12288?20:48;
  let left=0,right=0,stop=before.length,end=after.length,bytes=0;
  const edits=[];
  // Keep nonoverlapping prefix and suffix in the old file. For the middle,
  // search forward for unchanged byte runs and emit only the replacements.
  while(left<stop && right<end && before[left]===after[right]){left++;right++;}
  if(left===stop && right===end)return;
  while(stop>left && end>right && before[stop-1]===after[end-1]){stop--;end--;}
  while(left<stop || right<end){
    const a=left,b=right;
    let old=stop,next=end;
    if(stop-left>=windowBytes){
      // Repeated source text can match far ahead. Prefer the nearest run
      // on both sides so an insertion cannot skip a large unchanged section.
      let distance=Infinity;
      for(let j=right;j+windowBytes<=end && j-right+bytes<=budget && j-right<distance;j+=16){
        const found=before.subarray(0,stop).indexOf(after.subarray(j,j+windowBytes),left);
        const skip=found-left+j-right;
        if(found<0 || skip>=distance)continue;
        distance=skip;old=found;next=j;
      }
      while(old>left && next>right && before[old-1]===after[next-1]){old--;next--;}
    }
    bytes+=next-b;
    if(bytes>budget || edits.length>=96)return;
    edits.push([a,old-a,after.subarray(b,next).toString('base64')]);
    left=old;right=next;
    while(left<stop && right<end && before[left]===after[right]){left++;right++;}
  }
  return {from:tag(before),bytes:before.length,edits};
}

// A clean archive contains its own copy offsets. Regenerate literals solely
// from current published bytes, including when a source file is no longer
// available. Stale targets cannot carry instructions into another release.
export function currentEdits(hint,target){
  if(!hint || !/^sha256-[a-zA-Z0-9+/]{43}=$/.test(hint.from) ||
    !Number.isSafeInteger(hint.bytes) || hint.bytes<1 || hint.bytes>maxSource ||
    !Array.isArray(hint.edits) || !hint.edits.length || hint.edits.length>96)return;
  const edits=[];
  const pieces=[];
  let previous=0,cursor=0;
  for(const row of hint.edits){
    if(!Array.isArray(row) || row.length!==3)return;
    const [start,drop,text]=row;
    if(!Number.isSafeInteger(start) || start<previous || !Number.isSafeInteger(drop) ||
      drop<0 || start+drop>hint.bytes || typeof text!=='string' || text.length>budget)return;
    pieces.push(target.subarray(cursor,cursor+start-previous));
    cursor+=start-previous;
    const size=Buffer.byteLength(text,'base64');
    if(cursor+size>target.length || (!drop && !size))return;
    const actual=target.subarray(cursor,cursor+size).toString('base64');
    if(text!==actual)return;
    edits.push([start,drop,actual]);
    previous=start+drop;cursor+=size;
  }
  if(cursor+hint.bytes-previous!==target.length)return;
  if(edits.every(([,drop])=>!drop) &&
    tag(Buffer.concat([...pieces,target.subarray(cursor)]))!==hint.from)return;
  return {from:hint.from,bytes:hint.bytes,edits};
}

async function manifestAt(dir){
  const raw=await readFile(path.join(dir,'map-stream-manifest.json'));
  const seal=await readFile(path.join(dir,'map-stream-version.js'),'utf8');
  if(!seal.includes('export const integrity='+JSON.stringify(tag(raw))+';'))throw Error('Previous manifest mismatch');
  return {...JSON.parse(raw),raw};
}

export async function releaseInputs(root,files,startup,reference){
  const explicit=reference!==undefined;
  const source=explicit?path.resolve(reference):root;
  const prior=explicit?await manifestAt(source):await manifestAt(root).catch(()=>null);
  if(!prior?.files)return {};
  const candidates=[],installed=new Set(prior.startup || []);
  for(const url of startup){
    const file=files[url],stored=prior.files[url];
    if(!eligible(url,file) || !stored || stored.bytes>maxSource)continue;
    const small=file.bytes<12288;
    if(small && (!installed.has(url) || stored.chunk))continue;
    const changed=stored.integrity!==file.integrity;
    if(changed ? !explicit : !prior.updates?.[url])continue;
    const target=await readFile(path.join(root,url));
    if(tag(target)!==file.integrity)throw Error('Moved update target '+url);
    let row;
    if(changed){
      const data=await readFile(path.join(source,url));
      if(data.length!==stored.bytes || tag(data)!==stored.integrity)throw Error('Previous file mismatch '+url);
      row=editsFor(data,target);
    }else row=currentEdits(prior.updates[url],target);
    if(!row)continue;
    const cost=Buffer.byteLength(JSON.stringify({[url]:row}));
    if(cost*12<=file.bytes && cost<budget)candidates.push({url,row,cost,density:file.bytes/cost,
      small,body:changed?target:null});
  }
  const updates={};
  // Keep every previously eligible row in the same order. Only the space
  // left over can pay for smaller scripts and styles.
  let size=16,extra,defer;
  const compare=(a,b)=>a.small-b.small || b.density-a.density || (a.url<b.url?-1:1);
  for(const {url,row,cost,small,body} of candidates.sort(compare)){
    if(size+cost>budget)continue;
    if(explicit && small){
      extra??={standard:size>16?{...updates}:undefined,bytes:0,gzip:0,changed:[]};
      if(body){
        const bytes=body.length,gzip=gzipSync(body).length;
        extra.bytes+=bytes;extra.gzip+=gzip;
        extra.changed.push({url,bytes,gzip});
      }
    }
    if(!small && body)defer={url,body};
    size+=cost;updates[url]=row;
  }
  return {updates:Object.keys(updates).length?updates:undefined,priorBytes:explicit?prior.raw:undefined,extra,defer};
}

// Compare the final stamped bytes before committing either release. Never
// trade an available manifest edit for an additional full request.
const cost=({worker,marker,manifest,change},size)=>size(worker)+size(marker)+(change?0:size(manifest));
const gzip=data=>gzipSync(data).length;

export function selectRelease(inputs,render){
  const selected=shortEdits(inputs,render);
  const {defer,updates,extra}=inputs;
  if(selected.change || !defer || extra?.changed?.length)return selected;
  // When both choices require the full list, try one full script instead.
  // Omit only the lowest-density new large row. Retain the old short rows
  // to avoid paying for their removal in the reversible manifest.
  const subset={...updates};
  delete subset[defer.url];
  const trial=render(Object.keys(subset).length?subset:undefined);
  return trial.change && [Buffer.byteLength,gzip].every(size=>
    cost(trial,size)+size(defer.body)<cost(selected,size))?trial:selected;
}

function shortEdits({updates,priorBytes,extra},render){
  const expanded=render(updates);
  if(!extra || priorBytes.equals(Buffer.from(expanded.manifest)))return expanded;
  const standard=render(extra.standard);
  if(priorBytes.equals(Buffer.from(standard.manifest)))return standard;
  let {bytes,gzip:compressed,changed=[]}=extra;
  const saves=trial=>cost(trial,Buffer.byteLength)<cost(standard,Buffer.byteLength)+bytes &&
    cost(trial,gzip)<cost(standard,gzip)+compressed;
  if(!standard.change || expanded.change)return saves(expanded)?expanded:standard;
  // A reversible manifest can overflow even when the script edits fit.
  // Trim only newly changed short rows, lowest density first. Keep the
  // large rows, archived hints and original order through every trial.
  const subset={...updates};
  for(const row of changed.slice(-4).reverse()){
    bytes-=row.bytes;compressed-=row.gzip;
    if(!bytes)break;
    delete subset[row.url];
    const trial=render(subset);
    if(trial.change && saves(trial))return trial;
  }
  return standard;
}

// The worker carries only the changed spans of the public file list. Keeping
// their previous bytes lets a pinned tab recover its own missing manifest.
// A clean archive can prove the source digest without access to the old site.
export function manifestEdit(prior,target,saved,printable=false){
  if(target.length<12288 || target.length>maxSource)return null;
  const fresh=prior && !prior.equals(target);
  const archived=!fresh && saved?.ascii!==undefined;
  const fits=text=>text.length<=budget && 12*text.length<=target.length && !/\b(?:import|export)\b/.test(text);
  const recorded=archived && JSON.stringify(saved);
  if(archived){
    if(!printable || saved.ascii!==1 || !fits(recorded) ||
      !Array.isArray(saved.edits) || saved.edits.length>96)return null;
    const encode=s=>typeof s==='string' && !/[^ -~]/.test(s)?btoa(s):null;
    if(saved.edits.some(row=>!Array.isArray(row) || row.length!==3))return null;
    saved={...saved,edits:saved.edits.map(([a,n,s])=>[a,n,encode(s)]),undo:encode(saved.undo)};
  }
  const row=fresh?editsFor(prior,target):currentEdits(saved,target);
  if(!row || row.bytes<12288 || row.from===tag(target))return null;
  let undo;
  if(fresh){
    undo=Buffer.concat(row.edits.map(([at,n])=>prior.subarray(at,at+n))).toString('base64');
  }else{
    if(typeof saved.undo!=='string' || saved.undo.length>budget || saved.target!==target.length)return null;
    undo=saved.undo;
    const deleted=Buffer.from(undo,'base64');
    if(deleted.toString('base64')!==undo)return null;
    let previous=0,cursor=0,offset=0;
    const parts=[];
    for(const [at,n,encoded] of row.edits){
      const keep=at-previous;
      parts.push(target.subarray(cursor,cursor+keep),deleted.subarray(offset,offset+n));
      previous=at+n;offset+=n;cursor+=keep+Buffer.byteLength(encoded,'base64');
    }
    if(offset!==deleted.length || tag(Buffer.concat([...parts,target.subarray(cursor)]))!==row.from)return null;
  }
  const item={...row,target:target.length,undo};
  // Keep the original representation whenever possible. For an oversized
  // list, try printable JSON spans instead of a second layer of base64.
  if(fits(JSON.stringify(item)))return archived?null:item;
  if(!printable || (!fresh && !archived))return null;
  const decode=s=>Buffer.from(s,'base64').toString('latin1');
  const edits=row.edits.map(([a,n,s])=>[a,n,decode(s)]);
  const compact={...item,edits,undo:decode(undo),ascii:1};
  if([compact.undo,...edits.map(r=>r[2])].some(s=>s.length>6144 || /[^ -~]/.test(s)))return null;
  const text=JSON.stringify(compact);
  return fits(text) && (!archived || recorded===text)?compact:null;
}
