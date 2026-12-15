import {locusText} from './locus-canvas.js';
// Android supplies camera frames and local geometry. The MAX keyboard owns
// actions and fields. The in-world renderer owns the image and its hit test.
const key=(id,label,run,disabled=false)=>({id,label,run,disabled});
const letters=['A','B'];
const fields=[
  ['frame','Local frame or recorder session'],
  ['east','Camera east · m'],['north','Camera north · m'],
  ['radius','Horizontal uncertainty radius · m'],
  ['bearing','Bearing clockwise from true north · °'],
  ['height','Lens height · m'],['fov','Horizontal field of view · °']
];

function imageView(image,view,onMark){
  const canvas=document.createElement('canvas');
  canvas.setAttribute('aria-label','Photo or video frame. Tap matching corners in order.');
  canvas.setAttribute('data-android-preview',view.id);
  // Texture source only. No DOM panel and no screen-space pointer handlers.
  const w=canvas.width=view.width,h=canvas.height=view.height;
  const paint=()=>{
    if(!image.naturalWidth)return;
    const g=canvas.getContext('2d');
    if(!g)return;
    g.drawImage(image,0,0,w,h);
    g.font='bold 14px monospace';
    g.strokeStyle='#000';g.lineWidth=3;g.lineJoin='round';g.fillStyle='#b8f0df';
    view.marks.forEach(([u,v],n)=>{
      const x=u*w,y=v*h;
      g.beginPath();g.arc(x,y,4,0,Math.PI*2);g.fill();g.stroke();
      const label=String(n+1),width=locusText.width(g,label);
      const tx=Math.max(2,x+width+10>w?x-8-width:x+8),ty=y<20?Math.min(y+17,h-2):y-5;
      locusText.stroke(g,label,tx,ty);locusText.fill(g,label,tx,ty);
    });
    canvas.dispatchEvent(new Event('max-preview-ready'));
  };
  image.addEventListener('load',paint);
  paint();
  canvas.androidMark=(x,y)=>{
    if(!image.naturalWidth)return;
    const u=x/w,v=y/h;
    if(u>=0&&u<=1&&v>=0&&v<=1)onMark(u,v);
  };
  return {canvas,close(){
    image.removeEventListener('load',paint);
    delete canvas.androidMark;
  }};
}

export function openAndroidAtlas(ctx,back){
  const {android}=ctx,images=[];
  const state=()=>android.state?.atlas;
  const send=(action,args={})=>android.send('atlas.'+action,args);
  // Discard repeated recorder snapshots. Corner edits and asynchronous picker
  // results update only the current atlas visit, never a later MAX page.
  function show(page,refresh){
    const revision=state()?.revision;
    const listener=()=>{
      if(ctx.isPage(page.id)&&revision!==state()?.revision){
        if(state()?.replace)home();
        else refresh();
      }
    };
    window.addEventListener('max-android-state',listener);
    ctx.show({...page,onClose(){
      window.removeEventListener('max-android-state',listener);
      page.onClose?.();
    }});
  }
  function home(){
    const s=state();
    if(s?.replace){
      const keep=()=>send('keep');
      show({id:'android-atlas-replace',title:'Suggested corners',description:s.status,
        items:[key('keep','Keep marks',keep),key('replace','Replace marks',()=>send('replace'))],back:keep},home);
      return;
    }
    const [a,b]=s?.views??[];
    const busy=!s||s.busy;
    let content;
    if(s?.geometry?.triangles?.length){
      content=document.createElement('div');
      content.androidGeometry=s.geometry;
    }
    const lines=letters.map((name,i)=>{
      const v=s?.views?.[i];
      return 'View '+name+' · '+(v?.id?(v.reviewed?'Reviewed':'Unreviewed')+' · '+v.marks.length+' corners':'Empty');
    });
    show({id:'android-atlas',title:'Photos, video and local map',content,
      description:[s?.status??'',...lines,
        'One view creates a colored panel at an assumed depth of 3 m.',
        'For measured depth, mark matching corners in order on two level views. Use groups of three.'].join('\n'),
      items:[
        ...letters.map((name,i)=>key('view-'+i,'View '+name,()=>view(i),busy)),
        key('panel','Save view A as provisional panel',()=>send('panel'),busy||!a?.id),
        key('suggest','Suggest corners from both views',()=>send('suggest'),busy||!a?.id||!b?.id),
        key('surface','Build surface from matching corners',()=>send('surface'),busy||!a?.id||!b?.id),
        key('maps','Export saved Workshop map',()=>{send('maps',{offset:0});maps();},busy)
      ],back},home);
  }
  function view(index){
    const s=state(),v=s?.views?.[index];
    if(!v){home();return;}
    const refresh=()=>view(index),id=v.id;
    const items=[
      key('pick','Select local photo or video',()=>send('pick',{index}),s.busy),
      key('photo','Take photo',()=>send('photo',{index}),s.busy),
      key('video','Record video',()=>send('video',{index}),s.busy)
    ];
    let preview;
    if(id){
      if(images[index]?.id!==id){
        const image=new Image();
        image.src='/__android/atlas/'+id+'.jpg';
        images[index]={id,image};
      }
      preview=imageView(images[index].image,v,(u,v)=>{
        if(!s.busy && state()?.views?.[index]?.id===id)send('mark',{index,id,u,v});
      });
      items.push(key('camera','Camera and local frame',()=>camera(index,id),s.busy),
        key('undo','Undo last corner',()=>send('undo',{index,id}),s.busy||!v.marks.length));
    }
    show({id:'android-atlas-view-'+index,title:'View '+letters[index],
      description:[s.status,v.details,id&&('Tap matching corners in order · '+v.marks.length+'/48')].filter(Boolean).join('\n'),
      content:preview?.canvas,onClose:preview?.close,items,back:home},refresh);
  }
  function camera(index,id){
    const s=state(),v=s?.views?.[index];
    if(!v||v.id!==id){view(index);return;}
    const refresh=()=>camera(index,id);
    const items=fields.map(([field,label])=>key(field,label,()=>{
      ctx.edit(label,v.fields[field]??'',value=>{
        if(state()?.views?.[index]?.id===id)send('field',{index,id,key:field,value});
        refresh();
      },refresh);
    },s.busy));
    items.push({...key('review',v.reviewed?'Clear camera review':'Confirm reviewed level camera',
      ()=>send('review',{index,id,reviewed:!v.reviewed}),s.busy),pressed:v.reviewed});
    show({id:'android-atlas-camera-'+index,title:'Camera '+letters[index]+' · local frame',
      description:[s.status,v.reviewed?'Reviewed · position, level camera, bearing and lens geometry':
        'Check local position, level camera, bearing and lens geometry before confirmation.',
        ...fields.map(([field,label])=>label+' · '+(v.fields[field]||'—'))].join('\n'),
      items,back:()=>view(index)},refresh);
  }
  function maps(){
    const s=state(),items=[];
    if(s&&!s.busy){
      if(s.offset>0)items.push(key('previous','Previous maps',()=>send('maps',{offset:s.offset-10})));
      for(const {id,label} of s.maps??[])items.push(key(id,label,()=>send('export',{id})));
      if(s.more)items.push(key('next','Next maps',()=>send('maps',{offset:s.offset+10})));
    }
    show({id:'android-atlas-maps',title:'Export saved Workshop map',
      description:s?.status??'',items,back:home},maps);
  }
  home();
}
