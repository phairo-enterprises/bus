const fs = require('node:fs');
const path = require('node:path');
const {createCanvas, loadImage, GifEncoder} = require(process.env.CANVAS_MODULE || '@napi-rs/canvas');
const [, , root, output] = process.argv;
if (!output) throw new Error('Usage: node make-figures.cjs WORKING_DIRECTORY OUTPUT_DIRECTORY');
fs.mkdirSync(output, {recursive:true});
const read = file => JSON.parse(fs.readFileSync(path.join(root,file)));
const bg='#10191d',white='#f1f5ee',muted='#bfd0c9',accent='#a6d9bc';
function panel(width,height){
  const canvas=createCanvas(width,height),ctx=canvas.getContext('2d');
  ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);return {canvas,ctx};
}
function text(ctx,content,x,y,size=18,color=white,weight=400){
  ctx.font=weight+' '+size+'px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle=color;ctx.fillText(content,x,y);
}
function save(canvas,filename){fs.writeFileSync(path.join(output,filename),canvas.toBuffer('image/png'));}
const format=v=>Math.abs(v)<1e-5?'0':String(Math.round(v*100)/100);
const xyz=a=>a.map(format).join(', ');
async function masks(){
  const result=read('results/gpu-results.json'), {canvas,ctx}=panel(1060,447);
  text(ctx,'Where the surface disappears',24,41,31,white,650);
  text(ctx,'RTX 5060 Laptop GPU  •  Native ANGLE readback  •  Pale green = visible sample, dark = hidden sample',24,73,19,muted);
  const edge=result.picturedOpenCases.seams.direction.split('/').join(' and ');
  const scenarios=[['face','Face interior','+Z facing'],['seam','Across a cube edge',edge+' facing'],['wall-gap','Two walls with a gap','Opening is centered on the +X / +Z edge']];
  const x0=155;
  for(const [i,[type,title,note]] of scenarios.entries()){
    const x=x0+298*i;
    text(ctx,title,x,114,21,white,600);
    text(ctx,note,x,138,15,muted);
    for(const [j,variant] of ['public','candidate'].entries()){
      const image=await loadImage(path.join(root,'results',variant+'-'+type+'.png'));
      const tiny=createCanvas(65,65),ct=tiny.getContext('2d');
      ct.drawImage(image,0,0);
      const pixels=ct.getImageData(0,0,65,65);
      for(let p=0;p<pixels.data.length;p+=4){
        const visible=pixels.data[p]>127;
        [pixels.data[p],pixels.data[p+1],pixels.data[p+2]]=visible?[184,222,193]:[15,25,35];
      }
      ct.putImageData(pixels,0,0);
      const y=153+j*68;
      ctx.fillStyle='#55726d';ctx.fillRect(x-1,y-1,262,54);
      ctx.imageSmoothingEnabled=false;
      ctx.drawImage(tiny,0,26,65,13,x,y,260,52);
    }
  }
  text(ctx,'Public',24,185,21,white,600);text(ctx,'Candidate',24,253,21,white,600);
  text(ctx,'The central 13 rows of each 65 × 65 readback are enlarged four times.',24,297,17,muted);
  const sum=(v,g,k)=>Object.values(result[v][g]).reduce((n,row)=>n+row[k],0);
  const f=n=>n.toLocaleString('en-US');
  text(ctx,'Full unobstructed tests',24,339,22,white,600);
  text(ctx,'6 faces     '+f(sum('public','faces','openErrors'))+' → '+sum('candidate','faces','openErrors')+' false hides in 228,150 samples',24,369,18,white);
  text(ctx,'12 edges     '+f(sum('public','seams','openErrors'))+' → '+sum('candidate','seams','openErrors')+' false hides in 456,300 samples',526,369,18,white);
  text(ctx,'The candidate retained every genuine wall occlusion and every clear gap in the 18 direction controls.',24,414,18,accent);
  save(canvas,'cubemap-gpu.png');
}
async function quarry(){
  const data=read('quarry-public/poses-and-pixels.json');
  const modes=['normal','mask','sky'];
  const rows=await Promise.all(data.frames.map(frame=>Promise.all(modes.map(mode=>loadImage(path.join(root,'quarry-public',frame.modes[mode].file))))));
  const labels=['Start','Uphill','Turnaround','Downhill','Return to start'];
  const w=1238,left=16,col=398,gap=6,picHeight=224;
  const coords=(ctx,frame,y)=>{
    text(ctx,'Eye XYZ  ('+xyz(frame.pose.eye.xyz)+')',left,y,17,muted);
    text(ctx,'Camera XYZ  ('+xyz(frame.pose.camera.xyz)+')',left+425,y,17,muted);
    const same=frame.pose.eye.forward.every((x,i)=>Math.abs(x-frame.pose.camera.forward[i])<1e-8);
    if(!same)throw new Error('The current caption needs two distinct view orientations.');
    text(ctx,'Both face  ('+xyz(frame.pose.eye.forward)+')   up  ('+xyz(frame.pose.eye.up)+')',left+808,y,17,muted);
  };
  function headers(ctx,y) {
    ['Public game colors','Cyan exterior • pink rear mask','Sky with floor clipping bypassed'].forEach((s,i)=>text(ctx,s,left+i*(col+gap),y,18,white,600));
  }
  function images(ctx,i,y){
    rows[i].forEach((im,j)=>ctx.drawImage(im,left+j*(col+gap),y,col,picHeight));
  }
  const offset=i=>Math.hypot(data.frames[i].pose.eye.xyz[0]-data.frames[0].pose.eye.xyz[0],data.frames[i].pose.eye.xyz[2]-data.frames[0].pose.eye.xyz[2])/data.unitsPerMetre;
  function label(ctx,i,y){text(ctx,labels[i]+'  •  '+offset(i).toFixed(1)+' m along route',left,y,20,accent,600);}
  const still=panel(w,1049);
  text(still.ctx,'The moving black field at the west quarry',left,39,31,white,650);
  text(still.ctx,'Public Canvas renderer  •  13.4 m climb and return  •  All three views in each row share the same eye and display-camera poses.',left,68,18,muted);
  headers(still.ctx,104);
  for(const i of [0,1,2]){
    const y=141+i*291;
    label(still.ctx,i,y);coords(still.ctx,data.frames[i],y+24);images(still.ctx,i,y+33);
  }
  const end=data.frames[2].pixels;
  text(still.ctx,end.exteriorChangedToSky.toLocaleString('en-US')+' of '+end.blackExterior.toLocaleString('en-US')+' black exterior pixels turn navy in the sky control at the turnaround.',left,1005,19,white,600);
  text(still.ctx,'Eye and camera coordinates use scene units. Both return views match the outbound pixels. The GIF shows all five positions.',left,1031,17,muted);
  save(still.canvas,'quarry-frames.png');
  const height=400, gif=new GifEncoder(w,height,{repeat:0,quality:5});
  for(const [i,frame] of data.frames.entries()){
    const {canvas,ctx}=panel(w,height);
    text(ctx,'West quarry  /  public Canvas replay',left,31,25,white,650);
    label(ctx,i,61);coords(ctx,frame,86);headers(ctx,116);images(ctx,i,127);
    text(ctx,'Follow camera. The sky control changes only floor clipping on the sky. Frame '+(i+1)+' of '+data.frames.length+'.',left,381,17,muted);
    const pixels=ctx.getImageData(0,0,w,height).data;
    gif.addFrame(new Uint8Array(pixels.buffer,pixels.byteOffset,pixels.byteLength),w,height,{delay:i===2?1350:950});
  }
  fs.writeFileSync(path.join(output,'quarry-replay.gif'),gif.finish());
}
Promise.all([masks(),quarry()]).catch(error=>{console.error(error.stack);process.exitCode=1;});
