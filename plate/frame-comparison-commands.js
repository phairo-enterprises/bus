import {renderingResources} from './rendering-resources.js';
import {differencePreview,readComparison} from './frame-comparison.js';
import {comparisonStore,encodeComparison,decodeComparison} from './frame-comparison-record.js';
import {measureRegion,regionSelection} from './frame-comparison-region.js';

const key=(id,label,run)=>({id,label,run});
const modes={fields:'Fields',sphere:'Outer sphere',difference:'Difference'};
const label=value=>value??'Unavailable';
const errorText=error=>error.name==='SecurityError'?'Pixel readback is restricted for this frame.':error.message;

function imageFor(doc,record,mode){
  const {width,height}=record;
  const canvas=doc.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw Error('The comparison image could not be displayed.');
  const image=ctx.createImageData(width,height);
  image.data.set(record[mode]);
  ctx.putImageData(image,0,0);
  return renderingResources.comparison(canvas);
}

function pixelLine(record,x,y){
  const offset=(y*record.width+x)*4;
  const rgb=id=>Array.from(record[id].subarray(offset,offset+3)).join(', ');
  return '('+x+', '+y+') · '+Object.keys(modes).map(id=>modes[id]+' RGB ('+rgb(id)+')').join(' · ');
}

// Check the originating visit before starting work. Async results also check the job serial.
export function comparisonControls(ctx){
  function mount(open){
    let current;
    const guard=run=>run&&((...args)=>{if(current?.())return run(...args);});
    open(guard);
    current=ctx.currentVisit();
    return current;
  }
  function page(spec){
    return mount(guard=>ctx.show({...spec,back:guard(spec.back),
      items:spec.items.map(item=>({...item,run:guard(item.run)}))}));
  }
  function edit(label,value,submit,cancel){
    mount(guard=>ctx.edit(label,value,guard(submit),guard(cancel)));
  }
  return {page,edit};
}

export function openFrameComparison(ctx,{request,back,browser=window,retained}){
  const {page,edit}=comparisonControls(ctx);
  const doc=browser.document,store=comparisonStore(browser);
  let active=null,mode='fields',x=0,y=0,serial=0;
  function visit(){
    const current=ctx.currentVisit(),id=++serial;
    return ()=>id===serial&&current();
  }
  async function run(action,done,current=visit()){
    try{
      const result=await action();
      if(current())done(result);
    }catch(error){if(current())viewer(errorText(error));}
  }
  function capture(){
    // Search may cover this visit until after the requested draw has expired.
    page({id:'frame-comparison-pending',title:'Frame comparison',
      items:[key('retry','Retry capture',capture),key('saved','Saved comparisons',saved),key('import','Import .maxframe',pick)],
      back:active?()=>viewer():back,description:'Capturing Fields and Outer sphere at the same tick…'});
    const current=visit();
    function fail(error){if(current())viewer('Capture failed · '+errorText(error));}
    function complete(pair){
      if(!current())return;
      try{
        const record=readComparison(pair);
        install(record,'Unsaved capture',pair.fields);
      }catch(error){
        // A protected canvas may still be viewable. Keep a prior usable pair
        // in preference to a failed replacement. Never export placeholder data.
        if(!active&&error.name==='SecurityError'&&pair.fields&&pair.sphere){
          try{pair.difference=differencePreview(pair);}catch{/* The original copies remain viewable. */}
          active={pair,name:'View only',metadata:pair.metadata};
          mode='fields';
        }
        fail(error);
      }
    }
    try{request({current,complete,fail});}catch(error){fail(error);}
  }
  function install(record,name,canvas=imageFor(doc,record,'fields'),savedRow=null){
    active={record,name,canvas,savedRow,metadata:record.metadata};
    mode='fields';x=Math.floor(record.width/2);y=Math.floor(record.height/2);
    viewer();
  }
  function select(id){
    if(mode!==id&&active.record)active.canvas=imageFor(doc,active.record,id);
    mode=id;viewer();
  }
  function viewer(note=''){
    const items=[],lines=[note];
    let content;
    if(active){
      const {name,record,metadata,pair,report}=active;
      const canvas=record?active.canvas:pair[mode];
      lines.push(name+' · '+canvas.width+' × '+canvas.height+' px · Tick '+label(metadata.tick)+' · '+label(metadata.mapId));
      if(record)lines.push(pixelLine(record,x,y));
      else lines.push('Readback unavailable. Pixel inspection, saving and export require readable images.');
      content=doc.createElement('div');
      content.className='frame-comparison';
      canvas.setAttribute('aria-label',modes[mode]+' at the captured pose');
      content.append(canvas);
      if(record){
        if(report){
          const r=report.rectangle,outline=doc.createElement('div');
          outline.style.cssText='pointer-events:none;position:absolute;box-sizing:border-box;border:1px solid #fff;box-shadow:0 0 0 1px #000,inset 0 0 0 1px #000';
          outline.style.left=r.x*100/record.width+'%';
          outline.style.top=r.y*100/record.height+'%';
          outline.style.width=r.width*100/record.width+'%';
          outline.style.height=r.height*100/record.height+'%';
          content.append(outline);
          lines.push('Region '+r.width+' × '+r.height+' at '+r.x+', '+r.y+' · '+report.above+' / '+report.pixels+
            ' pixels above '+report.threshold);
        }
        const marker=doc.createElement('span');
        marker.setAttribute('aria-hidden','true');
        marker.style.left=(x+.5)*100/record.width+'%';
        marker.style.top=(y+.5)*100/record.height+'%';
        content.append(marker);
      }
      for(const [id,title] of Object.entries(modes)){
        if(record||pair[id])items.push({...key(id,title,()=>select(id)),pressed:mode===id});
      }
      if(record)items.push(key('pixel','Inspect pixel',pixel),key('next-change','Next changed pixel',nextChange),
        key('region','Compare rectangle',region));
      if(report)items.push(key('report','Region report',showReport));
      items.push(key('settings','Capture settings',settings));
      if(record)items.push(key('save','Save as',save),key('export','Export .maxframe',download));
      if(active.savedRow)items.push(key('remove','Remove saved copy',remove));
    }
    if(retained)items.push(key('exit','Return to sequence',back));
    else items.push(key('saved','Saved comparisons',saved),key('import','Import .maxframe',pick),
      key('capture','Capture new pair',capture),key('exit','Return to Camera',back));
    page({id:'frame-comparison',title:active?'Frame comparison · '+modes[mode]:'Frame comparison',
      items,content,description:lines.filter(Boolean).join('\n'),back});
  }
  function region(){
    const {record,report}=active;
    const r=report?.rectangle??{x:0,y:0,width:record.width,height:record.height};
    const initial=[r.x,r.y,r.width,r.height,report?.threshold??0].join(' ');
    edit('X Y width height threshold · '+record.width+' × '+record.height+' · 0–255',initial,text=>{
      const selection=regionSelection(record,text);
      return run(()=>measureRegion(record,selection),report=>{
        active.report=report;
        x=report.peakAt?.x??selection.x;y=report.peakAt?.y??selection.y;
        showReport();
      });
    },()=>viewer());
  }
  function showReport(){
    const {report}=active;
    const {source,rectangle:r,pixels,above,changed,peak,peakAt,threshold}=report;
    const info=doc.createElement('pre');
    info.textContent=[
      'Fields and Outer sphere · '+source.width+' × '+source.height+' px · tick '+label(source.metadata.tick),
      'Top left '+r.x+', '+r.y+' · '+r.width+' × '+r.height+' px',
      changed+' / '+pixels+' pixels changed · '+above+' / '+pixels+' with largest channel change > '+threshold,
      'Absolute peak '+peak+(peakAt?' at '+peakAt.x+', '+peakAt.y:''),
      'Mean absolute R G B · '+report.meanAbsoluteRGB.map(v=>v.toFixed(4)).join(' '),
      'RMS across all selected RGB channels · '+report.rms.toFixed(4),
      report.pixelsEncoding,'Fields SHA-256 · '+source.sha256.fields,'Outer sphere SHA-256 · '+source.sha256.sphere
    ].join('\n');
    page({id:'frame-comparison-region',title:'Region report',content:info,back:()=>viewer(),
      description:active.name+' · '+label(source.metadata.mapId)+' · '+source.metadata.capturedAt,
      items:[key('outline','Show rectangle',()=>viewer()),key('edit-region','Change rectangle or threshold',region),
        key('export-region','Export region report',()=>downloadBlob(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),
          'MAX-region-'+source.metadata.capturedAt.replace(/[:.]/g,'-')+'.json')),
        key('clear-region','Clear rectangle',()=>{delete active.report;viewer();})]});
  }
  function nextChange(){
    const {width,difference}=active.record;
    let i=(y*width+x)*4;
    for(let n=0;n<difference.length;n+=4){
      i+=4;
      if(i===difference.length)i=0;
      if(difference[i]||difference[i+1]||difference[i+2]){
        x=i/4%width;y=Math.floor(i/4/width);return viewer();
      }
    }
    viewer('No RGB differences in the captured pair.');
  }
  function pixel(){
    const {width,height}=active.record;
    edit('Pixel X Y · 0–'+(width-1)+' and 0–'+(height-1),x+' '+y,text=>{
      const match=/^(\d+)(?:\s+|\s*,\s*)(\d+)$/.exec(text.trim());
      if(!match||Number(match[1])>=width||Number(match[2])>=height)
        throw Error('Enter a pixel inside the captured image. The top left is 0 0.');
      x=Number(match[1]);y=Number(match[2]);viewer();
    },()=>viewer());
  }
  function settings(){
    const m=active.metadata;
    const info=doc.createElement('pre');
    const section=(name,values)=>[name,...(values?Object.entries(values).map(([k,v])=>
      k.replace(/[A-Z]/g,c=>' '+c.toLowerCase())+' · '+label(v)):['Unavailable'])].join('\n');
    info.textContent=[section('Scene',{capturedAt:m.capturedAt,mapId:m.mapId,tick:m.tick,environmentRevision:m.environmentRevision,
      titleBuild:m.titleBuild,plateBuild:m.plateBuild,renderer:m.renderer}),
      section('Camera',m.camera),section('Configured settings',m.configured),section('Effective settings',m.effective)].join('\n\n');
    page({id:'frame-comparison-settings',title:'Capture settings',content:info,items:[],back:()=>viewer(),
      description:'Rendered evidence from one paired draw. No separate timing or draw count was measured.'});
  }
  function save(){
    const {record}=active;
    edit('Comparison name',active.savedRow?active.name:'',name=>{
      if(!name.trim()||name.trim().length>100)throw Error('Enter a name of 1–100 characters.');
      return run(async()=>store.save(name,await encodeComparison(record)),row=>{
        active.savedRow=row;active.name=row.name;viewer('Saved on this device.');
      });
    },()=>viewer());
  }
  function saved(){
    return run(()=>store.list(),rows=>{
      const items=rows.map((row,i)=>key('record-'+i,(i+1)+'. '+row.name,
        ()=>run(()=>store.open(row.id,row),record=>install(record,row.name,undefined,row))));
      const lines=rows.map((row,i)=>(i+1)+'. '+row.name+' · '+row.width+' × '+row.height+' · '+row.capturedAt);
      page({id:'frame-comparison-saved',title:'Saved comparisons',items,back:()=>viewer(),
        description:lines.join('\n')||'No comparisons saved on this device.'});
    });
  }
  function remove(){
    const {savedRow,name}=active;
    const cancel=()=>viewer();
    page({id:'frame-comparison-remove',title:'Remove saved copy?',back:cancel,
      description:name+' · The displayed pair will remain available until exit or replacement.',
      items:[key('cancel','Keep saved copy',cancel),key('confirm','Remove from device',()=>
        run(()=>store.remove(savedRow.id,savedRow),()=>{
          active.savedRow=null;active.name='Unsaved comparison';viewer('Saved copy removed.');
        }))]});
  }
  function download(){
    const {record}=active;
    return run(()=>encodeComparison(record),blob=>downloadBlob(blob,
      'MAX-comparison-'+record.metadata.capturedAt.replace(/[:.]/g,'-')+'.maxframe'));
  }
  function downloadBlob(blob,name){
    const link=doc.createElement('a'),url=browser.URL.createObjectURL(blob);
    try{
      link.download=name;link.href=url;link.click();
    }finally{browser.setTimeout(()=>browser.URL.revokeObjectURL(url),10000);}
  }
  function pick(){
    const current=visit(),input=doc.createElement('input');
    input.type='file';input.accept='.maxframe,application/octet-stream';
    input.onchange=()=>{
      const file=input.files?.[0];
      if(file&&current())return run(()=>decodeComparison(file),record=>install(record,'Imported · Unsaved'),current);
    };
    input.click();
  }
  if(retained)install(retained.record,retained.name);
  else capture();
}
