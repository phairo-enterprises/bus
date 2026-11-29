// World coordinates are shared with the simulation. Actors and devices stand on their y coordinate.
const THEMES = {
  arcade: ['#15172e','#544062','#ba777b','#ffaf79','#fff0bc','#855c7b','#503d66','#30314e','#ffa466','#62dfd0'],
  jungle: ['#142638','#245064','#799a7a','#e5c981','#fff1ba','#688677','#355b60','#223f4c','#a7d67e','#54d4c4'],
  ember:  ['#221629','#5c3043','#b45d4b','#ed9257','#ffe195','#8c534e','#623c50','#3b2c42','#f69c55','#ffce7b'],
  frost:  ['#1d2846','#435378','#927f9f','#d6b4ae','#fff1d8','#85859e','#595e87','#343e63','#c2edee','#87dbf6'],
  night:  ['#101c39','#353562','#635a91','#ba81a7','#f8dac2','#695882','#4d4770','#29324e','#cf9adc','#72e5e1'],
  coast:  ['#19273f','#395372','#8395ad','#e2b28c','#ffedbd','#8292a5','#495f80','#2f415a','#f7cb8a','#74e4e4'],
};
const INK = '#17182a';
const STEEL = '#3c4057';
const TILE = '#68677a';
const RAIL = '#909099';
const FEEDS = [
  ['#193b50','#427d89','#99dfbd','#fcdb8e'],
  ['#29284d','#64539c','#ed8eb8','#ffc462'],
  ['#37334c','#785775','#f2a57f','#ffe18b'],
  ['#153747','#326b78','#62bbd4','#d1fdcf'],
];
const round = Math.round;
const clamp = (n,min,max) => Math.min(max,Math.max(min,n));
const mod = (n, period) => (n % period + period) % period;
function noise(n) {
  let hash = Math.imul(n ^ (n >>> 16),0x45d9f3b);
  hash = Math.imul(hash ^ (hash >>> 16),0x45d9f3b);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}
function hashName(s) {
  let n = 0;
  for (const char of String(s)) n = (Math.imul(n,31) + char.charCodeAt(0)) | 0;
  return n;
}
function themeFor(map) {
  if (map.id === 'backup-strats') return 'arcade';
  const name = (map.id + ' ' + map.name + ' ' + (map.feature || '')).toLowerCase();
  if (/jungle|meadow|forest|garden|grove|swamp|moss|tree|sylvan|bloom/.test(name)) return 'jungle';
  if (/doom|fire|lava|inferno|magma|burn|blast|volcan|corrupt|hell/.test(name)) return 'ember';
  if (/snow|frost|glaci|ice|tundra|winter|crystal|frozen/.test(name)) return 'frost';
  if (/water|ocean|beach|bay|coast|lake|hydro|flood|sky/.test(name)) return 'coast';
  if (/space|cave|dungeon|night|void|moon|dark|city|tunnel|warp|robot/.test(name)) return 'night';
  return ['coast','night','arcade','jungle','frost'][mod(hashName(map.id),5)];
}
function box(g,c,x,y,w,h) {
  g.fillStyle=c;
  const left=round(x), top=round(y);
  g.fillRect(left,top,Math.max(1,round(x+w)-left),Math.max(1,round(y+h)-top));
}
function poly(g,c,points) {
  g.fillStyle=c;g.beginPath();
  g.moveTo(round(points[0][0]),round(points[0][1]));
  for (let i=1;i<points.length;i++) g.lineTo(round(points[i][0]),round(points[i][1]));
  g.closePath();g.fill();
}
function label(g,txt,x,y,size,color,maxWidth) {
  g.save();g.font='bold '+size+'px monospace';g.textAlign='center';g.textBaseline='middle';
  g.fillStyle=color;g.fillText(txt,round(x),round(y),maxWidth);g.restore();
}
function paintSky(g,w,h,t,seed) {
  const gradient=g.createLinearGradient(0,0,0,h*.77);
  gradient.addColorStop(0,t[0]);gradient.addColorStop(.43,t[1]);gradient.addColorStop(.82,t[2]);gradient.addColorStop(1,t[3]);
  g.fillStyle=gradient;g.fillRect(0,0,w,h);
  // The sundisk has a stepped raster silhouette and a pair of heat-haze breaks.
  const sunX=round(w*.74),sunY=round(h*.31),r=round(Math.min(h*.105,w*.15));
  for(let row=-r;row<=r;row++) {
    if (row===round(r*.48)||row===round(r*.78)||row===round(r*.78)+1) continue;
    const rw=Math.floor(Math.sqrt(r*r-row*row));
    box(g,row<r*.20?t[4]:t[3],sunX-rw,sunY+row,2*rw,1);
  }
  for (let i=0;i<Math.floor(w*h/1950);i++) {
    const x=noise(seed+i*149)*w,y=noise(seed+i*67+81)*h*.46;
    if ((x-sunX)**2+(y-sunY)**2<r*r*1.2) continue;
    const p=noise(seed+i*331+143);
    g.globalAlpha=.25+p*.5;box(g,t[4],x,y,1+p,1);
    if(p>.96){box(g,t[4],x-1,y+1,4,1);box(g,t[4],x+1,y-1,1,4);}
  }
  g.globalAlpha=1;
  // Long, broken cloud banks leave the foreground/title corner quiet.
  for(let i=0;i<18;i++) {
    const x=noise(seed+i*479+6)*w,y=(.14+noise(seed+i*91+74)*.38)*h;
    const len=round(w*(.02+noise(seed+i*37)*.12));
    g.globalAlpha=.15;box(g,t[3],x,y,len,1);box(g,t[3],x+len*.28,y-2,len*.64,2);
  }
  g.globalAlpha=1;
}
function ridge(g,w,h,offset,step,base,amplitude,color,seed) {
  const first=Math.floor(offset/step)-1,last=first+Math.ceil(w/step)+4;
  const pts=[[0,h]];
  for(let i=first;i<=last;i++) {
    const x=i*step-offset,top=base-noise(i*71+seed)*amplitude;
    pts.push([x,top],[x+step*.25,top],[x+step*.30,top+4]);
  }
  pts.push([w,h]);poly(g,color,pts);
}
function station(g,x,y,s,t,seed) {
  // A distant terraced city rides a cantilevered island. Local coordinates keep its outcrop and seam aligned.
  g.save();g.translate(round(x),round(y));g.scale(s,s);
  poly(g,t[6],[[-57,0],[-43,-5],[-26,-5],[-16,-9],[49,-9],[58,-6],[66,-6],[67,-2],[51,4],[47,10],[22,11],[9,23],[0,23],[-5,15],[-29,12],[-35,8]]);
  poly(g,t[7],[[-56,0],[-18,2],[7,4],[21,3],[45,1],[66,-2],[51,5],[46,10],[25,11],[10,22],[0,22],[-6,15],[-29,12]]);
  box(g,t[3],-43,-6,28,1);box(g,t[8],34,4,15,1);box(g,t[2],0,11,12,1);
  for(let i=0;i<9;i++){
    const xx=-31+i*8,ww=6+Math.floor(noise(seed+i*5)*8),hh=5+Math.floor(noise(seed+i*19+2)*24);
    box(g,t[6],xx,-9-hh,ww,hh);
    box(g,t[5],xx+ww-2,-9-hh,2,hh);
    if(hh>14){box(g,t[3],xx+2,-7-hh,1,2);box(g,t[6],xx+2,-hh-13,1,4);}
  }
  // Lift pylons and a suspended car distinguish the plate from a background mountain.
  poly(g,t[6],[[23,-7],[26,-38],[28,-43],[30,-43],[32,-7]]);
  box(g,t[5],25,-43,13,2);box(g,t[4],33,-43,3,1);
  const cable=[[35,-40],[44,-37],[56,-36],[68,-34],[80,-34],[89,-33]];
  g.beginPath();g.moveTo(...cable[0]);for(const p of cable.slice(1))g.lineTo(...p);
  g.lineWidth=1;g.strokeStyle=t[5];g.stroke();
  box(g,t[6],66,-34,1,4);box(g,t[6],64,-30,6,3);box(g,t[3],65,-30,3,1);
  box(g,t[5],11,15,2,10);box(g,t[6],8,25,6,2);
  g.restore();
}
function towers(g,w,h,offset,t) {
  const step=49;
  for(let i=Math.floor(offset/step)-1;i<(w+offset)/step+1;i++){
    const x=i*step-offset,height=(12+noise(i*67+14)*40)*h/320,base=h*.65;
    box(g,t[6],x,base-height,18,height);box(g,t[6],x-6,base-height*.60,32,height*.60);
    box(g,t[5],x+15,base-height,3,height);
    if(i%3===0) {
      box(g,t[6],x+3,base-height-9,2,10);
      box(g,t[3],x+3,base-height-10,2,2);
      for(let j=0;j<3;j++)box(g,t[3],x+4+j*4,base-height+5,1,2);
    }
  }
}
function treeline(g,w,h,offset,t) {
  for(let i=Math.floor(offset/23)-1;i<(w+offset)/23+1;i++){
    const base=h*.69,x=i*23-offset,height=(23+noise(i*93+140)*37)*h/330;
    box(g,t[6],x-2,base-height*.71,4,height*.71);
    poly(g,t[6],[[x-18,base-height*.65],[x-12,base-height*.91],[x-3,base-height*.91],[x-1,base-height],[x+7,base-height],[x+19,base-height*.72],[x+13,base-height*.58],[x-12,base-height*.58]]);
  }
}
function screenFeed(g,x,y,w,h,kind,anim,source) {
  const palette=FEEDS[mod(kind,FEEDS.length)];
  if(source && (source.readyState===undefined || source.readyState>=2) && (source.videoWidth||source.naturalWidth||source.width)) {
    try {g.drawImage(source,round(x),round(y),round(w),round(h));return;} catch {/* A just-ended capture can lose its frame during drawing. */}
  }
  g.save();g.beginPath();g.rect(round(x),round(y),round(w),round(h));g.clip();
  box(g,palette[0],x,y,w,h);
  const slide=mod(Math.floor(anim/5)+kind*23,51);
  if(mod(kind,4)===0) {
    for(let i=0;i<3;i++){
      const dx=(i*17+slide*.13)%w;
      poly(g,palette[1],[[x+dx-16,y+h],[x+dx+2,y+h*.27],[x+dx+15,y+h]]);
    }
    box(g,palette[2],x,y+h*.76,w,2);box(g,palette[3],x+mod(slide,w-3),y+h*.58,3,4);
  } else if(mod(kind,4)===1) {
    for(let i=0;i<5;i++)box(g,palette[1],x+i*9-2,y+h*.25+i%3*2,7,3);
    box(g,palette[2],x+2+mod(slide,w-7),y+h-5,6,2);
    box(g,palette[3],x+2+mod(slide*2,w-4),y+2+mod(slide,h-4),2,2);
  } else if(mod(kind,4)===2) {
    for(let i=0;i<3;i++){
      const xx=x+w*.16+i*w*.22,yy=y+h*.20+i%2*2;
      box(g,palette[1],xx,yy+1,w*.21,h*.56);box(g,palette[2],xx,yy,w*.18,h*.50);
      box(g,palette[0],xx+2,yy+2,2,3);
    }
    box(g,palette[3],x+1,y+h-2,mod(slide,w),1);
  } else {
    for(let k=1;k<=3;k++) {
      const z=k/4;g.strokeStyle=palette[k%2+1];g.lineWidth=1;
      g.strokeRect(round(x+w*.5*(1-z)),round(y+h*.5*(1-z)),round(w*z),round(h*z));
    }
    box(g,palette[3],x+w*.25+mod(slide,w*.45),y+h*.44,2,3);
  }
  g.restore();
}
function device(g,d,selected,tick,source) {
  const seed=hashName(d.id);
  const cardGame=d.id.startsWith('backup-strats');
  const kind=cardGame?2:Number.isInteger(d.slot)?d.slot:mod(seed,23);
  const accent=cardGame?'#f4aa72':FEEDS[mod(kind+2,4)][2];
  const handheld=/handheld|portable/i.test(d.kind);
  g.save();g.translate(round(d.x),round(d.y));
  box(g,'#242037',-31,-3,62,4);
  if(handheld) {
    box(g,INK,-24,-8,48,8);box(g,STEEL,-7,-28,14,21);box(g,TILE,-5,-27,3,19);
    poly(g,INK,[[-34,-66],[-30,-70],[30,-70],[34,-64],[34,-34],[29,-29],[-29,-29],[-34,-34]]);
    box(g,TILE,-30,-66,60,33);box(g,'#827993',-28,-64,56,29);
    box(g,INK,-17,-63,34,26);screenFeed(g,-15,-61,30,22,kind,tick,source);
    box(g,INK,-26,-52,9,3);box(g,INK,-23,-55,3,9);
    box(g,accent,20,-50,3,3);box(g,accent,25,-53,3,3);box(g,STEEL,-16,-32,32,2);
  } else {
    const points=[[-25,-93],[-21,-100],[23,-100],[29,-93],[28,-85],[21,-81],[18,-54],[28,-45],[28,-38],[22,-35],[21,-2],[-22,-2],[-24,-38],[-28,-42],[-28,-47],[-21,-57],[-22,-83],[-26,-86]];
    poly(g,INK,points);
    poly(g,'#4c4861',[[-22,-92],[-18,-97],[21,-97],[25,-92],[23,-87],[-22,-87]]);
    box(g,accent,-19,-96,40,8);
    const marquees=['SPACE MYSTERY','FASTEST','RAT RACE','REVIVE','ADVENTURE','JUMP MASTERS','SPACE JUMP','KIDZ','N-E-T'];
    label(g,cardGame?'BACKUP STRATS':marquees[d.slot]||d.name,1,-92,6,INK,36);
    box(g,INK,-22,-85,43,31);screenFeed(g,-16,-81,33,24,kind,tick,source);
    box(g,'#868895',-17,-82,35,1);box(g,accent,-17,-56,34,1);
    poly(g,TILE,[[-19,-53],[17,-53],[25,-47],[23,-44],[-25,-44]]);
    box(g,INK,-13,-53,2,6);box(g,'#ff9c7b',-15,-55,5,3);box(g,accent,7,-49,4,2);box(g,'#eee0bb',14,-49,3,2);
    box(g,'#353447',-20,-41,40,37);box(g,'#4c4960',-18,-39,34,30);
    poly(g,'#3d394f',[[-18,-31],[15,-37],[15,-33],[-18,-25]]);
    box(g,INK,-1,-35,13,14);box(g,accent,1,-33,8,2);box(g,'#69667c',4,-27,3,3);
    box(g,accent,-22,-40,2,31);box(g,'#625a72',19,-40,2,34);
    box(g,INK,-24,-5,49,6);box(g,'#757186',-19,-4,9,1);
  }
  if(selected) {
    const top=handheld?-78:-109;
    const bob=Math.floor(tick/20)%2;
    poly(g,'#ffe0a0',[[-4,top-4+bob],[4,top-4+bob],[0,top+bob]]);
    box(g,'#ffcd81',-26,-1,52,1);
  }
  g.restore();
}
function routeGate(g,p,t,tick) {
  const [x,y]=p;
  box(g,INK,x-20,y-57,5,58);box(g,INK,x+16,y-57,5,58);
  box(g,INK,x-20,y-61,41,6);box(g,t[9],x-19,y-58,4,41);box(g,t[9],x+17,y-58,3,41);
  for(let i=0;i<8;i++)box(g,i%2?t[4]:INK,x-15+i*4,y-59,4,3);
  g.globalAlpha=.18;box(g,t[9],x-14,y-53,29,52);g.globalAlpha=1;
  for(let i=0;i<3;i++){const yy=y-5-mod(tick/3+i*16,46);box(g,t[4],x-12+i*8,yy,2,2);}
}
function dashPickup(g,p,tick) {
  const [x,y]=p,dy=Math.floor(tick/18)%2;
  g.save();g.translate(round(x),round(y-15+dy));
  poly(g,INK,[[0,-11],[9,-5],[9,5],[0,11],[-9,5],[-9,-5]]);
  poly(g,'#ffc778',[[0,-8],[7,-4],[7,4],[0,8],[-7,4],[-7,-4]]);
  poly(g,'#9d5054',[[1,-6],[-4,1],[0,1],[-1,6],[5,-2],[1,-2]]);
  g.restore();
}
function sweeper(g,p,tick) {
  const {x,y}=p;
  g.save();g.translate(round(x),round(y-7));
  poly(g,INK,[[-17,1],[-16,-5],[-11,-5],[-9,-10],[-4,-8],[0,-12],[4,-8],[10,-10],[12,-5],[17,-5],[18,1],[12,4],[-12,4]]);
  box(g,'#de7563',-14,-4,29,7);box(g,'#f4ac72',-14,-5,29,2);
  for (let k=-12;k<=10;k+=6)box(g,'#512e42',k+Math.floor(tick/6)%2,-3,3,4);
  g.restore();
}
function raceObjects(g,race,left,right,tick) {
  for(const p of race.pickups||[]) {
    if(p.x<left-10||p.x>right+10)continue;
    const y=p.y-15+Math.floor(tick/16)%2;
    poly(g,'#6d4350',[[p.x-5,y-3],[p.x-2,y-6],[p.x+3,y-6],[p.x+6,y-2],[p.x+6,y+3],[p.x+2,y+6],[p.x-3,y+6],[p.x-5,y+3]]);
    box(g,'#ffda8c',p.x-3,y-4,6,8);box(g,'#e19057',p.x,y-2,2,5);
  }
  for(const [i,p] of (race.checkpoints||[]).entries()){
    if(p.x<left-26||p.x>right+26)continue;
    const active=i===race.gateIndex, color=active?'#fff0b8':i<race.gateIndex?'#698d8b':'#a58487';
    box(g,INK,p.x-14,p.y-46,3,46);box(g,INK,p.x+12,p.y-46,3,46);
    box(g,color,p.x-20,p.y-57,40,14);box(g,INK,p.x-18,p.y-55,36,10);
    label(g,String(p.label||p.requiredCoins||i+1),p.x,p.y-50,8,color,32);
    box(g,color,p.x-13,p.y-41,1,27);box(g,color,p.x+13,p.y-41,1,27);
  }
}
function rockLedge(g,x,y,w,t,left,right,seed,theme) {
  // Exposed faces taper below the solid top; the collision surface is the bright, uninterrupted rim.
  const depth=Math.min(66,17+w*.10),start=Math.max(x,left-36),end=Math.min(x+w,right+36);
  const rim=theme==='jungle'?'#9ed8a4':t[8];
  g.save();g.beginPath();g.rect(round(x),round(y),round(w),round(depth+16));g.clip();
  const teeth=[[x,y],[x+w,y],[x+w,y+7]];
  for(let i=Math.ceil(w/24);i>=0;i--) {
    const xx=Math.min(w,i*24),edge=Math.min(1,xx/36,(w-xx)/36);
    teeth.push([x+xx,y+8+depth*edge*(.45+.55*noise(i*59+seed))]);
  }
  teeth.push([x,y+5]);poly(g,t[7],teeth);
  for(let i=Math.floor(start/28);i<=Math.ceil(end/28);i++) {
    const xx=i*28,hh=10+noise(i*71+seed)*Math.min(26,depth*.6);
    poly(g,t[6],[[xx,y+4],[xx+28,y+4],[xx+26,y+7],[xx+13,y+hh],[xx+4,y+hh-2],[xx+8,y+9]]);
    poly(g,t[5],[[xx+10,y+5],[xx+26,y+5],[xx+20,y+8],[xx+9,y+9]]);
    if(noise(i*91+seed)>.52)box(g,t[5],xx+8,y+hh+3,6,1);
  }
  box(g,rim,start,y,end-start,3);box(g,t[5],start,y+3,end-start,2);
  for(let i=Math.floor(start/38);i<=Math.ceil(end/38);i++)box(g,t[4],i*38+6,y,3,1);
  g.restore();
  if(theme==='jungle')for(let i=Math.ceil(start/34);i*34<end-3;i++) {
    const xx=i*34,hh=3+Math.floor(noise(i+seed)*5);
    poly(g,t[8],[[xx-3,y],[xx-5,y-hh+2],[xx,y-2],[xx+3,y-hh],[xx+3,y]]);
  }
}
function pavement(g,x,y,w,hub,t,left,right,seed) {
  if(x+w<left||x>right)return;
  const industrial=hub,depth=hub?124:32+Math.floor(noise(seed)*23);
  const start=Math.max(x,left-20),end=Math.min(x+w,right+20);
  g.save();g.beginPath();g.rect(round(x),round(y),round(w),depth);g.clip();
  box(g,INK,start,y,end-start,depth);
  box(g,industrial?TILE:t[6],start,y+4,end-start,10);
  box(g,industrial?'#474357':t[7],start,y+15,end-start,depth-19);
  for(let i=Math.floor(start/24);i<=Math.ceil(end/24);i++){
    const xx=i*24;
    box(g,industrial?'#555165':t[6],xx,y+13,2,depth);
    box(g,INK,xx+2,y+14,1,depth);
    box(g,industrial?RAIL:t[5],xx+4,y+7,3,2);
    if(mod(i,3)===1) {
      box(g,INK,xx+3,y+21,15,13);box(g,industrial?'#736879':t[6],xx+3,y+21,15,1);
      for(let k=0;k<3;k++)box(g,industrial?'#655f75':t[6],xx+6,y+24+k*3,9,1);
    }
    if(industrial) {
      const drop=12+Math.floor(noise(i*31)*15);
      poly(g,'#27273c',[[xx,y+53],[xx+21,y+29],[xx+24,y+29],[xx+2,y+58]]);
      box(g,'#2c2a40',xx,y+69+drop,25,2);
    }
  }
  box(g,industrial?'#b5a78e':t[8],start,y,end-start,3);
  box(g,industrial?'#79748c':t[5],start,y+3,end-start,2);
  for(let i=Math.floor(start/38);i<=Math.ceil(end/38);i++) {
    const xx=i*38;box(g,INK,xx,y+1,2,3);
    if(industrial && mod(i,3)===0){box(g,'#ffc979',xx+9,y+8,8,2);box(g,'#d47757',xx+18,y+8,3,2);}
  }
  if(industrial){box(g,'#252738',start,y+55,end-start,9);box(g,'#706278',start,y+56,end-start,2);}
  g.restore();
  if(!industrial && w>65) {
    const xx=x+w*.54;
    poly(g,t[7],[[xx-31,y+depth-4],[xx+23,y+depth-4],[xx+12,y+depth+3],[xx+5,y+depth+3],[xx-3,y+depth+13],[xx-10,y+depth+13],[xx-15,y+depth+6]]);
  }
}
function arcadeScenery(g,map,left,right,t) {
  const p=map.platforms?.[0];if(!p)return;
  const y=p[1], end=Math.min(right+40,p[0]+p[2]),start=Math.max(left-40,p[0]);
  // The safety rail reads as background through its thin, lower-contrast edge.
  box(g,'#4c475e',start,y-17,end-start,2);box(g,'#a0858a',start,y-18,end-start,1);
  for(let x=Math.floor(start/48)*48;x<end;x+=48)box(g,'#555166',x,y-19,3,20);
  for(let n=Math.floor(start/480);n<=Math.ceil(end/480);n++){
    const x=n*480+128;
    if(x<start-60||x>end+60)continue;
    box(g,'#39384d',x-2,y-134,4,134);box(g,'#656078',x+2,y-134,1,134);
    box(g,'#39384d',x-14,y-135,31,3);box(g,'#ffd99a',x-13,y-132,8,2);
    box(g,'#f7bd84',x+8,y-132,8,2);
  }
}
function avatar(g,a,tick) {
  const moving=Math.abs(a.vx||0)>.04, air=!a.grounded;
  const walk=moving&&!air?Math.floor(tick/8)%4:0;
  const y=round(a.y),x=round(a.x),step=walk===1?3:walk===3?-3:0;
  g.save();g.translate(x,y);g.scale(a.facing===-1?-1:1,1);
  if(!air){g.globalAlpha=.46;box(g,INK,-10,-2,21,3);g.globalAlpha=1;}
  const lift=air?-1:walk%2===1?-1:0;g.translate(0,lift);
  // A provisional runner sprite; body, limbs and leading foot stay readable over every sky palette.
  box(g,INK,-6,-11,5,10);box(g,'#534a6b',-5,-10,4,7+(step<0?1:0));
  box(g,INK,-8-step,-4,8,4);box(g,'#dc8862',-7-step,-3,6,2);
  box(g,INK,1,-12,6,10);box(g,'#6c5868',2,-10,3,7);
  box(g,INK,3+step,-4,9,4);box(g,'#fbc786',4+step,-3,6,2);
  poly(g,INK,[[-7,-25],[6,-25],[9,-20],[7,-13],[4,-10],[-6,-10],[-8,-15]]);
  box(g,'#aa5269',-5,-22,10,10);box(g,'#e28079',-4,-22,8,3);box(g,'#f5b17b',2,-18,3,6);
  box(g,'#67405a',-5,-15,5,3);box(g,'#efba80',-5,-12,11,2);
  box(g,INK,-8,-22,5,9);box(g,'#825678',-7,-20,3,6);box(g,'#f3b37c',-7,-15,3,3);
  box(g,INK,5,-20,5,8);box(g,'#f6b885',6,-18,3,5);
  box(g,INK,-7,-34,12,10);box(g,INK,-4,-36,9,3);box(g,INK,5,-33,3,7);
  box(g,'#58435e',-5,-33,8,8);box(g,'#9d6880',-3,-34,7,3);
  box(g,'#efab7c',1,-30,6,5);box(g,'#fff0ba',4,-30,2,2);box(g,'#d47d72',1,-25,4,2);
  box(g,'#8fded4',-6,-30,7,2);box(g,'#72b6c3',-9,-28,4,2);
  if(moving||air){box(g,'#79c3c6',-13,-24,8,2);box(g,'#4d7d99',-17,-23,5,2);}
  g.restore();
}
export function createPlateRenderer(canvas) {
  const g=canvas.getContext('2d',{alpha:false});
  if(!g) throw Error('This browser requires Canvas 2D for the plate view.');
  let sky=null,cacheKey='',viewX=null,viewY=null,lastMap='',lastActorX=0;
  canvas.style.imageRendering='pixelated';
  function draw(snapshot,options={}) {
    const {map,actor}=snapshot;
    if(!map||!actor)return;
    const rect=canvas.getBoundingClientRect();
    if(rect.width<1||rect.height<1)return;
    // Limit backing pixels independently of devicePixelRatio; these are deliberately raster sprites.
    const density=Math.min(1,420/rect.height,1200/rect.width);
    const w=round(rect.width*density),h=round(rect.height*density);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;cacheKey='';}
    g.imageSmoothingEnabled=false;
    const hub=map.id==='backup-strats',theme=themeFor(map),t=THEMES[theme];
    const seed=hub?91:hashName(map.id);
    const newKey=[w,h,theme,seed].join('/');
    if(cacheKey!==newKey) {
      sky=canvas.ownerDocument.createElement('canvas');sky.width=w;sky.height=h;
      paintSky(sky.getContext('2d'),w,h,t,seed);cacheKey=newKey;
    }
    const narrow=w/h<.85,worldHeight=narrow?460:365,scale=h/worldHeight;
    const viewWidth=w/scale;
    const targetX=options.cameraX??(actor.x-viewWidth*(snapshot.mode==='demo'?.64:.43));
    const platformY=map.spawn?.[1]??actor.y;
    const anchorY=clamp(actor.y,platformY-260,platformY+65);
    const targetY=options.cameraY??(anchorY-worldHeight*(narrow?.68:.72));
    const snap=lastMap!==map.id || Math.abs(actor.x-lastActorX)>viewWidth*.30 || options.reducedMotion;
    // The in-bounds character stays readable across the full plate including both ends.
    if(viewX===null||snap){viewX=targetX;viewY=targetY;}
    else {viewX+=(targetX-viewX)*.15;viewY+=(targetY-viewY)*.12;}
    lastMap=map.id;lastActorX=actor.x;
    const tick=Number(snapshot.tick)||0,fx=options.reducedMotion?0:tick;
    g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.drawImage(sky,0,0);
    const sceneX=viewX*scale;
    ridge(g,w,h,sceneX*.08,46,h*.58,h*.12,t[5],seed+91);
    if(theme==='jungle')treeline(g,w,h,sceneX*.16,t);
    else if(hub||theme==='night')towers(g,w,h,sceneX*.14,t);
    if(hub||theme==='night'||theme==='coast') {
      const spacing=Math.max(190,w*.54),os=sceneX*.12;
      for(let i=Math.floor(os/spacing)-1;i<(w+os)/spacing+1;i++){
        const sx=(i+.42)*spacing-os,yy=(.39+noise(seed+i*47)*.12)*h;
        station(g,sx,yy,Math.min(1,h/450)*(.6+noise(i+481)*.45),t,i+seed);
      }
    }
    ridge(g,w,h,sceneX*.24,43,h*.72,h*.13,t[6],seed+63);
    ridge(g,w,h,sceneX*.34,35,h*.84,h*.11,t[7],seed+113);
    const left=viewX,right=viewX+viewWidth;
    g.setTransform(scale,0,0,scale,round(-viewX*scale),round(-viewY*scale));
    if(hub)arcadeScenery(g,map,left,right,t);
    for(const [px,py,pw] of map.platforms||[]) {
      if(px+pw<left||px>right)continue;
      if(hub||theme==='night')pavement(g,px,py,pw,hub,t,left,right,seed+px);
      else rockLedge(g,px,py,pw,t,left,right,seed+px,theme);
    }
    for(const d of hub?snapshot.devices||[]:[]){
      if(d.x<left-40||d.x>right+40)continue;
      device(g,d,d.id===snapshot.selectedDeviceId,fx,options.screenSource);
    }
    if(map.exit)routeGate(g,map.exit,t,fx);
    if(snapshot.race)raceObjects(g,snapshot.race,left,right,fx);
    if(snapshot.pickup?.kind==='dash')dashPickup(g,snapshot.pickup.position,fx);
    if(snapshot.sweeper)sweeper(g,snapshot.sweeper,fx);
    if(snapshot.secret&&!snapshot.unlocked) {
      const {x,y}=snapshot.secret,phase=options.reducedMotion?0:Math.floor(tick/18)%2;
      poly(g,INK,[[x,y-22+phase],[x+6,y-16+phase],[x,y-9+phase],[x-6,y-16+phase]]);
      poly(g,t[9],[[x,y-20+phase],[x+3,y-16+phase],[x,y-12+phase],[x-3,y-16+phase]]);
    }
    avatar(g,actor,tick);
    g.setTransform(1,0,0,1,0,0);
  }
  return {draw,destroy(){sky=null;cacheKey='';}};
}
