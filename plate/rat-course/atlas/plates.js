import {start,pt,turn,ringPt} from './block.js';

export function railCity(ctx){
 const A=start(40,ctx,{title:'Rail City Express • Auction House #2',format:'rail-race',material:'steel',edge:'sun',
  known:'Dozens of rails converge into eight between open sky and subway. Passing narrows.',
  open:'Exact inlet count, merge positions and auction counter.'});
 // Eight distinct throats, with three physical inputs each. No stacked copies of common output rails.
 for(let i=0;i<8;i++){
  const z=(i-3.5)*845;
  A.pad('throat-'+i,650,291,z,658,471,'copper');
  A.pad('subway-'+i,5660,-438,z,822,364,'navy');
  const lane='rail-'+i;
  A.path(lane,['throat-'+i,'subway-'+i],{width:89,role:'outlet'});
  for(let j=0;j<3;j++){
   const tag=lane+'-'+j,entry=z+(j-1)*241;
   const a=A.path(tag,[pt(tag+'-sky',-5860,2020,entry,546,148,'sky'),
    pt(tag+'-bend',-3360,1620,entry-1416,389,141,'ice'),
    pt(tag+'-dip',-1730,676,entry-1357,387,142,'sky'),'throat-'+i],
    {width:74,role:'inlet'});
   if(i===3&&j===1){
    const r=A.routes.at(-1),o=A.routes.find(q=>q.id.endsWith('/'+lane));
    A.routes.push({id:A.id+'/express',role:'primary',sites:r.sites.concat(o.sites[1]),transitions:r.transitions.concat(o.transitions)});
    A.entry=a[0].id;A.terminal=o.sites[1];
   }
  }
  A.box('ceiling-'+i,4280,772,z,4100,828,161,'slate');
  A.box('platform-'+i,5400,-437,z+210,1020,130,80,'sun');
  A.box('pillar-'+i,3140,680,z+270,255,120,1112,'steel');
 }
 A.at('auction-door','subway-3',170,34,'auction-house');A.endpoint='subway';
 A.option('rails',['Three feeds per outlet, merge before the tunnel','Two stages of pairwise merges inside the tunnel'],'M604 calls for dozens narrowing to eight. Early merges lengthen the tight passing section.',0);
}

export function cliffs(ctx,n=42){
 const data={
  42:['Pizza Hills',null,'Long sequel without hidden rooms. Visible demanding shortcuts and a long neutral route.'],
  43:['Cheese Pizza Hills',1,'Jungle Cliffside remix. Practice source describes broad terraces.'],
  62:['Monkey’s Revenge',1,'Jungle Cliffside remix. Practice source favors a higher canopy.'],
  74:['Void',1,'Jungle Cliffside remix. Practice source supplies three suspended sections.']
 }[n],long=n===42;
 const C=start(n,ctx,{title:data[0],material:n===74?'navy':n===62?'moss':'clay',edge:'amber',parent:data[1],
  known:data[2],open:'True neutral distance, risk transfer and distinct change to the inherited terrain.',
  source:long?'manuscript + measured reference length':'parent + practice candidate'});
 if(long){
  // Four reaches are folded across three visible ridges. Reference length is the retained
  // R21 direct polyline (about 52,128 units). The target is deliberately under twice the length.
  const seq=[];
  for(let j=0;j<4;j++){
   const side=j%2?-1:1,high=[0,552,291,980,1035,410,158,751,451][j];
   for(let i=0;i<8;i++){
    const x=side*(-10200+i*2910),h=high+Math.round(494+440*Math.sin(i*1.682+j)),
     z=-j*5150+Math.round(770*Math.sin(i*1.18+j));
    seq.push(pt('fold-'+j+'-'+i,x,h,z,808,683,i===7?'amber':j%2?'copper':'clay',315));
   }
  }
  C.path('neutral',seq,{width:495});
  for(let j=0;j<3;j++){
   const sign=j%2?-1:1;
   const enter=C.axis('fold-'+j+'-5'),exit=C.axis('fold-'+(j+1)+'-2');
   const dx=exit.x-enter.x,dz=exit.z-enter.z,count=Math.ceil(Math.hypot(dx,dz)/863);
   const path=[enter];
   for(let i=1;i<count;i++){
    const k=i/count;
    path.push(pt('crux-'+j+'-'+i,enter.x-C.origin[0]+k*dx+sign*158*Math.sin(k*Math.PI),
     C.origin[1]-enter.y+(enter.y-exit.y)*k+234*Math.sin(k*Math.PI),enter.z-C.origin[2]+k*dz,156,152,'sun'));
   }
   path.push(exit);C.path('visible-'+j,path,{role:'skill',step:'jump'});
   C.void('void-'+j,enter.x-C.origin[0]+sign*389,678,enter.z-C.origin[2]+dz*.5,153,219,'Open shortcut. No concealed recovery chamber.');
  }
  C.link('sequel',1,null,null,'authored','No automatic gate or secret inheritance.');
  C.option('length',['Four folded reaches near 96,000 native units','Two long ridges with a single central turn'],'M611 asks for nearly twice the original and visible cuts. Four folds expose three risky traversals.',0);
 }else if(n===62){
  C.design='Canopy fork and the lower leaf bed';
  C.source='Jungle remix • branch layout proposed';
  C.path('traverse',[pt('terrace-0',-2180,48,3490,1118,764,'olive'),
   pt('trunk',-2380,215,2010,574,506,'oak'),pt('branch',-3160,388,627,542,348,'pine'),
   pt('crook',-2630,599,-734,643,686,'moss'),pt('launch',-2170,780,-1640,315,469,'oak'),
   pt('leaf',-1782,935,-2533,472,391,'leaf'),pt('bough',-789,1149,-2750,379,418,'oak'),
   pt('orchid',233,1260,-2490,376,373,'rose'),pt('plume',1122,1380,-2170,338,299,'jade'),
   pt('terrace-5',1085,1435,-1308,465,490,'moss',355),pt('terrace-6',2270,1500,-980,378,297,'pine'),
   pt('swing',2850,1324,617,447,359,'oak'),pt('perch',2290,1111,2248,549,448,'moss'),
   pt('terrace-8',3900,914,3239,702,616,'leaf')],{width:198,steps:{5:'jump',6:'jump',7:'jump',8:'jump',9:'jump'}});
  C.path('nest',['branch',pt('nest',-1420,706,1109,452,405,'oak'),pt('outer',-428,879,1302,196,245,'moss'),
   pt('blade',462,1063,1451,228,185,'leaf'),pt('blade-tip',1461,1190,1950,267,246,'olive'),'perch'],
   {role:'skill',step:'jump',steps:{1:'walk'}});
  C.path('fallen-leaves',[pt('wet-leaves',-793,118,-2400,4030,1678,'moss',211),
   pt('low-bough',1875,290,-2620,557,589,'pine'),pt('claw',2750,602,-2510,318,390,'oak'),
   pt('fungus',3270,744,-1710,466,525,'cream'),pt('hook',3330,1100,-730,315,372,'leaf'),
   pt('tendril',2605,1300,-454,434,452,'moss'),'terrace-6'],{role:'recovery',width:178,steps:{2:'jump',3:'jump',4:'jump',5:'jump',6:'jump'}});
  for(const [i,x,z,w,h]of [[1,-817,11,599,2010],[2,1622,247,351,1738],[3,3450,2280,375,1480]]){
   C.box('trunk-'+i,x,h,z,w,w,2840,'oak');
   C.prism('crown-'+i,[[x-w,z-w],[x+w,z-w],[x+w*2,z+w],[x-w*2,z+w]],h+187,288,'leaf');
  }
  C.endpoint='crown-outlook';return;
 }else if(n===74){
  C.design='Void • three disconnected shelves and a sunken ledge';
  C.source='Jungle remix • islands and recovery proposed';
  C.path('traverse',[pt('terrace-0',-4590,177,2300,1340,967,'navy'),
   pt('course-west',-3190,337,2680,701,579,'lilac'),pt('launch',-2420,508,2260,466,399,'navy'),
   pt('near-edge',-1940,675,1360,388,366,'sky'),pt('bridge',-1180,816,448,698,508,'slate'),
   pt('rock',-1535,908,-1900,951,1080,'navy'),pt('frost',-336,1138,-2790,432,571,'sky'),
   pt('far-edge',681,1104,-2760,353,440,'sky'),pt('flat',1885,1123,-2470,1054,878,'navy'),
   pt('chin',2650,846,-1300,409,332,'violet'),pt('fold',2250,873,265,526,454,'navy'),
   pt('terrace-6',2260,895,1115,465,490,'sand',58),pt('terrace-8',2130,835,3000,1004,962,'plum')],
   {width:i=>i<3?375:i<8?226:173,steps:{3:'jump',7:'jump'}});
  C.path('outside',['bridge',pt('hinge',-420,1013,158,274,199,'lilac'),
   pt('fingertip',612,1052,45,161,164,'violet'),pt('slip',1323,921,-285,204,222,'glass'),'fold'],
   {role:'skill',step:'jump'});
  C.path('lower-shelf',[pt('groove',-2033,-468,1530,924,1256,'shadow'),pt('scrape',-2855,-217,997,388,406,'slate'),
   pt('broken',-3410,127,1520,398,324,'navy'),'course-west'],{role:'recovery',width:198,steps:{2:'jump'}});
  C.void('far-drop',205,300,-2790,491,611,'Second jump is over void. Only the first gap has a recovery ledge.');
  C.endpoint='third-island';return;
 }else{
  const steps=[1,2,2,3,3,4,4,3,2];
  const seq=steps.map((v,i)=>pt('terrace-'+i,-4790+1175*i,v*179,Math.round(1360*Math.sin(i*.887)),
    776,773,i%3===0?'sand':C.material,355));
  C.path('traverse',seq,{width:420});
  C.path('outside',['terrace-2',pt('rise',-1420,545,2370,384,426),pt('shelf',1240,615,2510,434,423),'terrace-6'],
   {role:'alternative',width:180});
  C.option('family',['Retain the practice terrace ordering in three dimensions','Reverse the turn at the outer shelf'],'Only a parent and a title survive in the original entry. Trial tiers leave new race rules and secret placement open.',0);
 }
 C.endpoint='ridge-terminal';
}
