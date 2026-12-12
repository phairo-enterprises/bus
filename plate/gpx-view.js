// One stored segment per drawing. Preserve original point numbers through filtering.
// Dots show track observations. A planned route can join adjacent waypoints, never gaps.
export function projectSegment(segment,limit=null){
  const points=segment.route.points,origin=points[0],rad=Math.PI/180;
  const north=6371008.8*rad,east=north*Math.cos(origin.lat*rad);
  let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity,longitude=0;
  const selected=[];
  for(let i=0;i<points.length;i++){
    const point=points[i];
    if(i)longitude+=((point.lon-points[i-1].lon+540)%360)-180;
    const x=longitude*east,y=(point.lat-origin.lat)*north;
    // Keep projection and scale fixed across filters.
    left=Math.min(left,x);right=Math.max(right,x);top=Math.max(top,y);bottom=Math.min(bottom,y);
    if(limit===null || (point.accuracyMetres!=null && point.accuracyMetres<=limit))
      selected.push({i,x,y});
  }
  const scale=Math.min(552/Math.max(1,right-left),190/Math.max(1,top-bottom));
  for(const sample of selected){
    sample.u=290+(sample.x-(right+left)/2)*scale;
    sample.v=110-(sample.y-(top+bottom)/2)*scale;
  }
  return {selected,scale,origin};
}
function map(segment,{selected,scale},pointIndex){
  const canvas=document.createElement('canvas');
  canvas.width=580;canvas.height=220;
  canvas.style.cssText='display:block;width:min(100%,60vh);height:auto;margin:auto';
  canvas.setAttribute('aria-label','GPX segment · east right, north up · amber selection');
  const g=canvas.getContext('2d');
  g.fillStyle='#09192d';g.fillRect(0,0,580,220);
  g.strokeStyle='#264765';g.lineWidth=1;
  g.beginPath();
  for(let x=15;x<580;x+=25){g.moveTo(x,0);g.lineTo(x,220);}
  for(let y=10;y<220;y+=25){g.moveTo(0,y);g.lineTo(580,y);}
  g.stroke();
  const pick=selected.find(p=>p.i===pointIndex);
  g.strokeStyle='#8ed4f5';g.fillStyle='#67e8dc';
  if(segment.kind==='Planned route'){
    g.beginPath();
    selected.forEach(({i,u,v},n)=>{
      if(selected[n-1]?.i===i-1)g.lineTo(u,v);
      else g.moveTo(u,v);
    });
    g.stroke();
  }
  for(const {u,v} of selected)g.fillRect(u-2,v-2,4,4);
  if(pick){
    const radius=segment.route.points[pick.i].accuracyMetres*scale;
    if(Number.isFinite(radius)&&radius>0&&radius<630){
      g.beginPath();g.arc(pick.u,pick.v,radius,0,Math.PI*2);
      g.fillStyle='rgba(255,194,72,.18)';g.fill();g.strokeStyle='#ffc248';g.stroke();
    }
    g.beginPath();g.arc(pick.u,pick.v,5,0,Math.PI*2);g.fillStyle='#ffc248';g.fill();
    g.strokeStyle='#ffffff';g.stroke();
  }
  return canvas;
}

export function inspectGpx(ctx,row,parsed,home){
  let index=0,pointIndex=0,limit=null;
  const item=(id,label,run)=>({id,label,run});
  function view(){
    const segment=parsed.segments[index],points=segment.route.points;
    const projection=projectSegment(segment,limit),{selected,scale,origin}=projection;
    const n=Math.max(0,selected.findIndex(p=>p.i===pointIndex));
    const hit=selected[n],point=hit && points[hit.i];
    if(hit)pointIndex=hit.i;
    const items=[];
    function changeSegment(i){index=i;pointIndex=0;view();}
    function select(i){pointIndex=i;view();}
    if(index>0)items.push(item('prev-segment','Previous segment',()=>changeSegment(index-1)));
    if(index+1<parsed.segments.length)items.push(item('next-segment','Next segment',()=>changeSegment(index+1)));
    if(n>0)items.push(item('prev','Previous point',()=>select(selected[n-1].i)));
    if(n+1<selected.length)items.push(item('next','Next point',()=>select(selected[n+1].i)));
    if(hit)items.push(item('point','Go to original point',()=>ctx.edit('Original point number',String(pointIndex+1),s=>{
      const i=Number(s)-1;
      if(!/^\d+$/.test(s.trim())||!selected.some(p=>p.i===i))throw Error('Choose a visible point in the segment.');
      select(i);
    },view)));
    items.push(item('accuracy','Filter by horizontal accuracy',()=>ctx.edit('Maximum reported accuracy in metres',String(limit??''),s=>{
      if(!s.trim()||!Number.isFinite(Number(s))||Number(s)<0)throw Error('Enter a nonnegative number of metres.');
      limit=Number(s);view();
    },view)));
    if(limit!==null)items.push(item('clear','Show all original points',()=>{limit=null;view();}));
    items.push(item('source','View GPX evidence',()=>{
      const content=document.createElement('pre');content.textContent=parsed.source;
      ctx.show({id:'traversal-source',title:'Source GPX',content,items:[],back:view});
    }));
    if(row.bytes)items.push(item('export','Export original GPX bytes',()=>{
      const url=URL.createObjectURL(new Blob([row.bytes],{type:'application/gpx+xml'}));
      const link=document.createElement('a');
      try{link.href=url;link.download=row.filename;link.click();}
      finally{document.defaultView.setTimeout(()=>URL.revokeObjectURL(url),10000);}
    }));
    const content=document.createElement('div'),legend=document.createElement('p');
    legend.textContent=['Equirectangular · east right, north up · origin '+origin.lat+'°, '+origin.lon+'°',
      'Grid '+Number((25/scale).toPrecision(4))+' m · R 6,371,008.8 m',
      segment.kind==='Track'?'Observed points only · travel between samples unknown':'Planned waypoint links',
      'Original segment '+Math.round(segment.length)+' m',row.filename,
      row.bytes?'Original file · SHA-256 '+row.digest:'Legacy text only · original bytes unavailable'].join(' · ');
    content.append(map(segment,projection,pointIndex),legend);
    const description=[row.mover+' · '+row.mode,segment.kind+' · '+segment.label+' ('+(index+1)+'/'+parsed.segments.length+')',
      limit===null?'Original observations':selected.length+' of '+points.length+' · accuracy ≤ '+limit+' m · unknown excluded',
      point?'Point '+(pointIndex+1)+' of '+points.length+' · '+point.lat+'°, '+point.lon+'° · '+(point.sourceTime||'Time unavailable'):'No matching points'];
    if(point)description.push((point.elevation==null?'Altitude unknown':'Elevation '+point.elevation+' m')+
      ' · '+(point.accuracyMetres==null?'Accuracy unknown':'MAX horizontal accuracy '+point.accuracyMetres+' m'));
    ctx.show({id:'traversal-record',title:'Saved traversal',description:description.join('\n'),content,items,back:home});
  }
  view();
}
