// Manuscript names only. A missing level remains unassigned. Line
// numbers count the 2,889-line text export, including blank separators.
const ordinary=[
 [1,805,'Monkey Ball'],[2,906,'Doughball'],[3,953,'Nuggetball'],
 [4,971,'Crunchball','attributed by the adjacent named Spicewheels draft'],
 [5,1023,'Sparkle Ball'],[6,1054,'Chainsaw Ball'],[7,1080,'Shadow Ball'],[8,1096,'Knight Ball'],
 [9,1135,'Shinobi Ball'],[10,1148,'Pirate Ball'],[11,1168,'Legendary Wooden Ball'],[12,1196,'Foxball'],
 [13,1218,'Topball'],[15,1255,'Clockball'],[16,1274,'Dustball'],[17,1290,'Storm Ball'],
 [18,1314,'Treasureball'],[19,1343,'Lightball'],[20,1362,'Spotted Ball'],[22,1387,'Crazy Ball'],
 [23,1412,'Cosmicball'],[24,1437,'Jumpball'],[25,1455,'Mystic Ball'],[26,1503,'Air Ball'],
 [27,1520,'Unicorn Ball'],[28,1543,'Hard Ball'],[29,1564,'Tech Ball'],[30,1614,'Fear Ball'],
 [31,1630,'Camera Ball'],[32,1658,'Trick Ball'],[33,1681,'Ballasaurus'],[34,1715,'Cannon Ball'],
 [35,1746,'Rainbow Ball'],[36,1762,'Corded Ball'],[41,1857,'Farmball'],[42,1870,'Grease Ball'],
 [43,1885,'Cheese Ball'],[44,1894,'Meat Ball'],[45,1903,'Football'],[49,1959,'Fly Ball'],
 [50,1985,'Slime Ball'],[52,2029,'cottonball'],[53,2050,'Riceball'],[54,2079,'Furball'],
 [55,2108,'Crystal Ball'],[60,2199,'Shredderball'],[62,2234,'Sickball'],[75,2396,'Blackoutball'],
 [76,2410,'Midnightball'],[77,2426,'Crushball'],[78,2440,'Neonball'],[80,2469,'Flameball'],
 [81,2495,'Shameball'],[82,2518,'Wedgeball'],[83,2539,'Dawnball'],[84,2563,'Swirlball'],
 [85,2582,'Antennaball'],[86,2602,'Cloudball'],[89,2664,'Skyball'],[90,2683,'Skull Ball'],
 [93,2732,'Fireball'],[99,2836,'Nukeball'],[100,2885,'Batball']
];
export const forms=Object.freeze([
 {level:12,line:1199,name:'Flame Foxball',note:'alternate'},
 {level:27,line:1523,name:'narwhal ball',note:'alternate'},
 {level:28,line:1549,name:'Beetleball',note:'additional ball in the same entry'},
 {level:86,line:2605,name:'ultra ball',note:'additional ball in the same entry'}
]);
export const homeballs=Object.freeze(Array.from({length:100},(_,i)=>{
 const entry=ordinary.find(([n])=>n===i+1);
 return Object.freeze(entry?{level:i+1,line:entry[1],name:entry[2],note:entry[3]??'named in the entry'}:
  {level:i+1,line:null,name:null,note:'no homeball assignment established'});
}));
export const names=Object.freeze([...homeballs,...forms].map(p=>p.name).filter(Boolean));
export const shadowSkins=Object.freeze(names.filter(n=>n!=='Shadow Ball').map(n=>'Shadow '+n));
export const missionBalls=Object.freeze(['Gravy','Legendary Wooden Ball','Tech Ball','Sparkle Ball','Shadow Ball','Camera Ball']);
export const trialBall=key=>({wooden:'Legendary Wooden Ball',tech:'Tech Ball',sparkle:'Sparkle Ball',
 shadow:'Shadow Ball',crazy:'Shadow Ball',camera:'Camera Ball'}[key]??'Gravy');
// The camera never adopts the target's speed or other base stats. Values are
// policies for the local practice profile. Numerical tuning stays unresolved.
export function transformation(state,ball,target){
 if(!names.includes(target))return null;
 if(ball==='Camera Ball'&&state.forms['camera/'+target])return {name:target,base:ball,
  policy:'retain-camera-stats',rebalance:['Chainsaw Ball','Fear Ball'].includes(target)};
 if(ball==='Sparkle Ball'&&state.forms['sparkle/'+target])return {name:target,base:ball,policy:'paired-skin'};
 if(ball==='Shadow Ball'&&state.forms['shadow/Shadow '+target])return {name:target,base:ball,policy:'skin'};
 if(ball==='Tech Ball'&&state.forms['tech/'+target])return {name:target,base:ball,policy:'homeball'};
 return null;
}
