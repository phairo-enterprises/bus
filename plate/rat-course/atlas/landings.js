// Film contacts for the existing numbered routes. Each column names the
// recorded walking face followed by the local paths that borrow its plan.
// Keep the local spacing, turns, grades, gaps, widths and authored materials.
// A site remains in its own district. No new travel or scoring links.
import {measured} from './measured.js';
import {approaches} from './hall-plan.js';
import {fitLandings} from '../landings.js';

const routes={
 // Mountains, wheels, piers and the two basement descents.
 2:{'rock-1':'ridge','high-turn-14':'jump-cut','upper-board-2':'rear-shelf'},
 3:{'wrap-10':'center','crown-catch':'left','crown-return':'right'},
 4:{'low-turn-12':'to-ring','upper-board-2':'high','slanted-plank':'low','wrap-10':'roller-0 roller-2 roller-4 roller-6 roller-8','low-shelf-1':'roller-1 roller-3 roller-5 roller-7 roller-9'},
 5:{'board-3':'descent','turnback':'recovery'},
 6:{'rock-1':'ravine'},
 7:{'slanted-plank':'shore','amber-1':'scaffold'},
 8:{'deck':'ascent','rock-1':'castle-passage','low-shelf-1':'west-approach'},
 9:{'low-turn-12':'dive','upper-board-2':'east-rail west-rail','under':'tunnel-under'},
 10:{'slanted-plank':'gangway scaffold','crown-return':'shore','deck':'roof-deck'},
 11:{'low-turn-10':'descent','turnback':'pyramid-tunnel'},

 // Snowfields, ice, clocks and water. Keep the three sets of floating ice
 // in their own frames and leave the breaks into the caves open.
 12:{'upper-board-2':'powder','high-turn-14':'upper-line','under':'blue-cave','rock-1':'windbreak snow-fence'},
 13:{'crown-catch':'west','wrap-2':'ice','crown-turn':'east'},
 14:{'low-turn-12':'hill-loop','stone-shuffle-3':'inside-0 inside-2','under':'inside-1 inside-3'},
 15:{'wrap-10':'tower','low-shelf-1':'sexton maze','under':'loot'},
 16:{'deck':'circuit','board-3':'far-side','turnback':'pit-track'},
 17:{'rock-1':'wind','crown-turn':'gust','low-turn-10':'crack'},
 18:{'upper-board-2':'east','deck':'exchange'},
 19:{'slanted-plank':'along-coast','low-shelf-1':'esplanade'},
 20:{'rock-1':'mountain','high-turn-14':'around'},
 21:{'slanted-plank':'sprint'},
 22:{'low-turn-12':'walled-ascent','under':'cave'},

 // Jungle crown, wall, caverns and the tracks leaving the Jungle.
 23:{'crown-catch':'climb','crown-return':'crown-retry','upper-board-2':'jungle-service'},
 24:{'crown-turn':'upper-road','high-turn-14':'split-canopy','under':'down-to-garage'},
 25:{'rock-1':'chambers','deck':'hall','low-shelf-1':'spur-1 spur-3 spur-5','turnback':'spur-2 spur-4'},
 26:{'board-3':'run','wrap-10':'free-cut','upper-board-2':'north','low-shelf-1':'south sunken-bank'},
 27:{'wrap-2':'inner','high-turn-14':'outer','turnback':'close'},
 28:{'stone-shuffle-3':'targets'},
 29:{'slanted-plank':'fast','wrap-10':'medium','low-turn-12':'slow','turnback':'control transfer'},
 30:{'low-turn-10':'park','low-shelf-1':'retry'},
 31:{'low-turn-12':'tunnels','upper-board-2':'crossing','wrap-10':'inner outer','slanted-plank':'cut'},
 32:{'wrap-2':'skate','turnback':'bowl-cut'},
 33:{'board-3':'through','rock-1':'external','under':'internal','slanted-plank':'slit-secret','crown-catch':'fern-bed'},
 34:{'slanted-plank':'runways','crown-turn':'potatoes'},
 35:{'wrap-10':'board'},
 36:{'board-3':'road','upper-board-2':'upper','turnback':'low'},
 37:{'deck':'lap','crown-return':'grove','rock-1':'hill','low-turn-12':'lower-road'},
 38:{'crown-catch':'summits','crown-return':'around-the-roots','upper-board-2':'outer-option','wrap-10':'middle-option'},
 39:{'deck':'visit','crown-return':'forest','low-turn-10':'lava','turnback':'river','high-turn-14':'stars'},
 40:{'slanted-plank':'booking-hall express','low-shelf-1':'last-train'},

 // Quarry, spirals, balloons and the endurance course.
 41:{'upper-board-2':'overhead','under':'unload'},
 42:{'rock-1':'neutral','crown-turn':'visible-0 visible-2','high-turn-14':'visible-1'},
 43:{'upper-board-2':'traverse','low-turn-12':'outside'},
 44:{'high-turn-14':'summits','low-shelf-1':'basin'},
 45:{'rock-1':'stairs','wrap-10':'outside','turnback':'from-pool'},
 46:{'wrap-2':'city','upper-board-2':'vertical','high-turn-14':'ascend-0 ascend-1','low-turn-10':'descend-0 descend-1 descend-2 descend-3'},
 47:{'rock-1':'peak-walk','wrap-10':'inside','high-turn-14':'outside','under':'cache'},
 48:{'under':'tunnels','turnback':'cut','low-turn-12':'crossing','wrap-10':'inner','deck':'outer'},
 49:{'crown-turn':'glide','crown-return':'second-flight','under':'sink'},
 50:{'rock-1':'gauntlet','high-turn-14':'climb-out','upper-board-2':'narrow-road','low-shelf-1':'recovery','slanted-plank':'fishery repair-road'},
 51:{'low-turn-10':'low-tide','crown-turn':'updraft'},
 52:{'crown-catch':'direct','low-shelf-1':'recover-0 recover-1 recover-2 recover-3'},
 53:{'board-3':'climb-a','high-turn-14':'climb-b','turnback':'summit-drop'},
 54:{'deck':'show','wrap-2':'performance','upper-board-2':'maze','under':'pool-miss'},
 55:{'slanted-plank':'cross','high-turn-14':'short-wall','turnback':'catch-1 catch-2 catch-3'},
 56:{'upper-board-2':'suspended','slanted-plank':'wall-run','under':'return miss','wrap-10':'cup-east-1 cup-east-2 cup-west-1 cup-west-2'},
 57:{'board-3':'ravine','rock-1':'dry-stone','crown-catch':'hay-cut'},
 58:{'wrap-2':'climb-a','high-turn-14':'climb-b','low-shelf-1':'wade'},
 59:{'high-turn-14':'ridge','crown-turn':'jump-cut','low-turn-12':'rear-shelf from-basin'},
 60:{'slanted-plank':'ravine','crown-turn':'flight','under':'sump'},
 61:{'high-turn-14':'inner','crown-return':'outer','low-shelf-1':'close'},
 62:{'crown-turn':'traverse','crown-catch':'nest','crown-return':'fallen-leaves'},
 63:{'upper-board-2':'direct','deck':'auction','under':'recover-0 recover-1'},
 64:{'rock-1':'circuit','high-turn-14':'far-side','low-turn-10':'pit-track'},
 65:{'low-turn-12':'carmel','wrap-10':'digits','under':'floodway','slanted-plank':'north-cut'},
 66:{'deck':'procession','crown-return':'garden'},
 67:{'wrap-2':'tunnels','low-turn-10':'inner','high-turn-14':'outer','turnback':'cut','slanted-plank':'crossing'},
 68:{'upper-board-2':'summits','crown-return':'choir','slanted-plank':'hanging'},
 69:{'stone-shuffle-3':'digits','under':'negative-space','high-turn-14':'north-cut'},
 70:{'crown-turn':'direct','turnback':'return-chute','low-turn-12':'recover-0 recover-1'},
 71:{'slanted-plank':'tunnels','wrap-2':'crossing','low-turn-10':'return','upper-board-2':'inner','high-turn-14':'outer'},
 72:{'wrap-2':'dome','low-shelf-1':'echo'},
 73:{'crown-catch':'crown','slanted-plank':'bridges','low-turn-12':'inside','high-turn-14':'outside'},
 74:{'stone-shuffle-3':'traverse','under':'lower-shelf','wrap-10':'outside'},
 75:{'crown-turn':'crown','low-turn-10':'bridges','wrap-10':'inside','upper-board-2':'outside'},

 // Night tracks, the street, island cuts and the final spiral.
 76:{'board-3':'board','high-turn-14':'signal'},
 77:{'deck':'avenue','under':'lower'},
 78:{'slanted-plank':'climb-a','wrap-10':'climb-b','low-shelf-1':'lower-wire'},
 79:{'high-turn-14':'bridges','slanted-plank':'fast','crown-return':'outer-rail','low-turn-12':'waterline'},
 80:{'wrap-10':'park','upper-board-2':'coping','turnback':'retry'},
 81:{'slanted-plank':'road','high-turn-14':'upper','low-turn-10':'low'},
 82:{'low-turn-12':'descent','turnback':'recovery','upper-board-2':'lift','crown-catch':'cheese'},
 83:{'high-turn-14':'run','slanted-plank':'free-cut','deck':'lamplight','low-shelf-1':'night-exit','wrap-10':'north south'},
 84:{'wrap-2':'spiral','crown-return':'city','deck':'arcade'},
 85:{'low-turn-10':'show','under':'maze','turnback':'pool-miss'},
 86:{'crown-catch':'windward','crown-return':'lee'},
 87:{'deck':'everywhere'},
 88:{'upper-board-2':'ramparts','turnback':'courtyard-cut'},
 89:{'high-turn-14':'halo'},
 90:{'wrap-10':'left-orbit','wrap-2':'right-orbit','rock-1':'nose','under':'cavity'},
 91:{'slanted-plank':'traverse','low-shelf-1':'hanging-ice','upper-board-2':'central'},
 92:{'low-turn-12':'inside','rock-1':'outer','under':'shaft','turnback':'return','high-turn-14':'final'},
 93:{'high-turn-14':'left-orbit','low-turn-10':'right-orbit','crown-turn':'nose','turnback':'cavity'},
 94:{'low-turn-10':'coil','wrap-2':'down','slanted-plank':'balcony','upper-board-2':'rim','deck':'city'},
 95:{'high-turn-14':'suspended','stone-shuffle-3':'jump','under':'return','slanted-plank':'north south'},
 96:{'turnback':'sprint','deck':'standby'},
 97:{'crown-turn':'aim','slanted-plank':'descending-bridges','high-turn-14':'reclimb'},
 98:{'deck':'metropolis','crown-return':'fast-green','upper-board-2':'upper-arcade','slanted-plank':'rail-footbridge','low-shelf-1':'meltwater','turnback':'rear-fold'},
 // 99 also belongs to the local recovery road. Fit it in undercroft.js.
 100:{'wrap-2':'chaos','high-turn-14':'roof-climb','low-turn-10':'inside','upper-board-2':'glass-steps','under':'balcony-descent'}
};

const lower={under:'s9-undertail-01-001',turnback:'s9-turnback-01-002'};
export function alignDistricts(ctx,geometry){
 // Retain the exact grids, shared sites, street exchanges and Hall mouths.
 // This also keeps both cabinet registrations on identical plan geometry.
 const locked=new Set(['rat-087-south-apron','rat-087-bank-39b-knee','rat-087-pier-exit']);
 // The two diagonals of the nine cross at (2440, 0), 1320 apart in
 // height. Keep both original spans from turn to turn, including the
 // north-cut rejoin. Only the outer arcs can take the stone profile.
 for(const i of [21,22,23,0,1,2,3,9,10,11,12,13,14,15])locked.add('rat-069-nine-'+i);
 const occupied=new Set();
 for(const [n,name]of approaches){
  const b=ctx.blocks.get(n);
  if(b.sites[name])locked.add(b.sites[name].support);
 }
 for(const b of ctx.blocks.values()){
  for(const id of [b.entry,b.terminal])locked.add(ctx.sites.get(id).support);
  for(const s of Object.values(b.sites)){
   if(occupied.has(s.support)||s.sharedWith||b.number===40&&s.id.endsWith('-sky'))locked.add(s.support);
   occupied.add(s.support);
  }
 }
 for(const [level,paths]of Object.entries(routes)){
  const b=ctx.blocks.get(+level);
  const sources=Object.entries(paths).map(([key,names])=>[lower[key]??measured.sites[key].support,names]);
  fitLandings(b,geometry,sources,locked);
 }
}
