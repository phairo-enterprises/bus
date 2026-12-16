// Local proposals for physical play. Read balls.js for the source catalog.
// Rates are percentages of the stock Gravy component. Every rate, inferred
// placement, control binding and unsourced behavior is practice tuning.
import {homeballs,forms} from './balls.js';

const edits=[
 [1,100,100,'monkey','Hold Jump at the trunk. Release a cling for five seconds of speed.'],
 [2,93,96,'dough','Absorb a shunt. You cannot steal coins with a shunt.'],
 [3,104,103,'lope','At speed the ball trots. Dive cancels a small bounce.'],
 [4,100,100,'crunch','A head-on hit takes more, unless the other racer is Crunchball.'],
 [5,101,101,'sparkle','Pair a skin earned in a mission with your own markings.'],
 [6,92,78,'chainsaw','Hold Jump into a wall to cling. Jump on contact to rebound.'],
 [7,106,105,'shadow','Collect each skin. Shadow Shadow Ball comes last.'],
 [8,108,106,'knight','Carry team colors on the castle run.'],
 [9,91,94,'shinobi','Use marked short passages. Unspecified warps stay closed.'],
 [10,94,96,'pirate','A slower harbor run with shorter jumps.'],
 [11,91,90,'wood','Unlock the local homeball by completing its trial.'],
 [12,100,100,'fox','Three tails. Switch the coloring in the alternate list.'],
 [13,100,100,'shield','A hit briefly reveals the outline of the shield.'],
 [14,98,102,'bank','Hold Clutch through a descent to build a short release boost.','Iceball'],
 [15,100,100,'clock','The viewer sees one of four rotating faces.'],
 [16,100,100,'dust','A bone pattern marks the sphere.'],
 [17,94,94,'storm','Travel to store surge. Switch balls to spend it.'],
 [18,100,100,'treasure','Track unbanked treasure on the hunt.'],
 [19,92,95,'light','Store item charges. Change balls to apply the stored charges.'],
 [20,100,100,'spots','A pattern of spots rolls with the body.'],
 [21,108,89,'straight','Maintain one heading to build speed. Turns spend it.','Striped Ball'],
 [22,109,107,'crazy','A rotating star with twenty points.'],
 [23,100,100,'cosmic','The star marks high-speed landings.'],
 [24,106,109,'jump','Jump a little higher. Use a stocked super after the cooldown.'],
 [25,100,100,'mystic','An inner ring turns within the shell.'],
 [26,94,96,'air','A light shell with less speed than Gravy.'],
 [27,105,104,'horn','A single point indicates the forward axis.'],
 [28,93,96,'hard','A hard shell with shorter jumps.'],
 [29,106,104,'tech','Read tick, steering, velocity, terrain and contact.'],
 [30,92,92,'fear','Borrow a fraction of each nearby rival’s strength.'],
 [31,100,100,'camera','Spend film to record a crossing. Keep Camera stats in another form.'],
 [32,98,103,'trick','Turn in the air and land cleanly. A crash costs the bonus.'],
 [33,92,88,'giant','A larger shell needs extra clearance. Heavy on the descent.'],
 [34,106,104,'cannon','Use the long run-up to launch.'],
 [35,94,95,'rainbow','Colored bands roll around the shell.'],
 [36,88,89,'cord','Speed and lift while connected. Stand at a plug to rewind.'],
 [37,100,98,'rest','Settle on the ground to charge a short start.','Sleepy Ball'],
 [38,97,105,'crest','Leave a rising surface to gain extra lift.','Hillball'],
 [39,101,100,'turn','A right-angle bend gives a brief push.','Keyball'],
 [40,104,93,'straight','Build speed while staying in line.','Railball'],
 [41,100,100,'farm','Earth and leaf panels on a rolling shell.'],
 [42,100,100,'grease','A narrow stripe shows the angle of the roll.'],
 [43,100,100,'cheese','A pale shell with dark spots.'],
 [44,100,100,'meat','A seam crosses the red shell.'],
 [45,93,95,'hurdle','Short steps ahead trigger a hurdle while rolling.'],
 [46,101,99,'turn','A tight change of heading gives a brief boost.','Spiral Ball'],
 [47,96,102,'crest','Launch from a rising surface for extra lift.','Lavaball'],
 [48,99,99,'rest','Settle after a wrong turn to charge a fresh start.','Echo Ball'],
 [49,89,91,'fly','Hold Jump on the descent for the longest glide.'],
 [50,104,100,'slime','Catch the pack. Share strength with nearby opponents below fifth.'],
 [51,96,106,'crest','Launch from an incline to reach the raised coin line.','Springball'],
 [52,100,99,'cotton','Wind has less effect. Rivals can still shunt you.'],
 [53,100,100,'rice','A plain white shell on the tower.'],
 [54,100,100,'fur','Leave a short strip along your recent path.'],
 [55,100,100,'crystal','A faceted translucent outer shell.'],
 [56,106,94,'straight','Hold the run-up in line before takeoff.','Bowling Ball'],
 [57,96,103,'bank','Release Clutch after rolling downhill.','Grassball'],
 [58,98,104,'hurdle','Hurdle low lips on the mountain.','Grinning Ball'],
 [59,96,100,'sail','Hold Jump on the descent for a shallow glide.','Capeball'],
 [60,100,100,'shred','A band of teeth circles the shell.'],
 [61,92,102,'sail','Trade rolling pace for a slower descent.','Balloon Ball'],
 [62,100,100,'sick','A green segmented shell.'],
 [63,96,100,'crest','Rise farther from an uphill market ramp.','Kiteball'],
 [64,103,95,'bank','Keep a little speed after releasing a descent.','Rubble Ball'],
 [65,96,102,'turn','Turning across the two loops builds a brief boost.','Caramel Ball'],
 [66,99,101,'rest','Wait on a safe landing for a charged start.','Cupcake Ball'],
 [67,98,101,'turn','Carry a turn through the crossing.','Knotball'],
 [68,97,103,'crest','Take off uphill for extra lift.','Bellball'],
 [69,103,96,'turn','Turn tightly to carry momentum around the figures.','Inkball'],
 [70,95,99,'sail','Hold Jump while descending.','Hold Ball'],
 [71,99,99,'turn','Tight turns add a short push.','Dialball'],
 [72,101,97,'straight','Keep your heading across the narrow neck.','Toneball'],
 [73,101,98,'hurdle','Roll over a short step without a separate jump.','Stumpball'],
 [74,98,101,'bank','Release Clutch on the way down.','Voidball'],
 [75,100,100,'blackout','Dark panels with a contrasting rim.'],
 [76,100,100,'midnight','Pale marks on a dark shell.'],
 [77,100,100,'crush','A steel-colored band turns over the crown.'],
 [78,100,100,'neon','A bright band marks the equator.'],
 [79,102,95,'straight','Keep the run straight to carry speed around the stump.','Beacon Ball'],
 [80,100,100,'flame','Warm fins follow the rolling shell.'],
 [81,120,120,'shame','Choose another shape. Hold still for ten seconds or cancel.'],
 [82,118.8,118.8,'wedge','One percent below Shameball. Draft bonus reduced by one fifth.'],
 [83,100,100,'dawn','Only at server dawn. The course chooses one of five forms.'],
 [84,100,100,'swirl','Colored bands curl around the sphere.'],
 [85,100,100,'antenna','A point rises above the head.'],
 [86,99,99,'cloud','Immune to hits. Wind has a stronger effect.'],
 [87,108,94,'straight','Hold a steady line on the long passages between races.','Express Ball'],
 [88,96,101,'bank','Release a rolling descent on the wall.','Rampart Ball'],
 [89,100,100,'sky','Pale and dark panels mark the horizon.'],
 [90,100,100,'skull','Two dark sockets on the pale surface.'],
 [91,99,101,'rest','Settle on an island to charge a start.','Frostball'],
 [92,95,103,'crest','Use the rising edges around the lava.','Ember Ball'],
 [93,100,100,'fire','A warm ring marks the equator.'],
 [94,101,96,'turn','A tight bend builds a brief burst.','Vortex Ball'],
 [95,98,100,'rest','Wait on a bowl rim to charge a start.','Lemonball'],
 [96,105,91,'straight','Stay on one heading through the exchange.','Eyeball'],
 [97,100,98,'bank','Release a downhill roll on the next jump.','Diving Ball'],
 [98,101,99,'turn','Tight turns give a short push through intersections.','Taxi Ball'],
 [99,99,97,'nuke','Silence ball effects in your immediate vicinity.'],
 [100,109,107,'bat','Hold Jump for a glide on the descent.'],
 [101,100,100,'flamefox','Three warm tails and light accents.'],
 [102,105,104,'narwhal','A long point indicates the forward axis.'],
 [103,97,101,'beetle','Hold Jump in the air for two seconds of level flight. Recharge for ten seconds.'],
 [104,112,110,'ultra','Higher stats than Batball, with less glide.']
];
const build=(e,i)=>{
 const [id,pace,leap,kind,hint,draft]=e;
 const source=id<=100?homeballs[id-1]:forms[id-101];
 if(i+1!==id||!!draft===!!source?.name)throw Error('Unresolved local ball '+id);
 return Object.freeze({id,level:source.level,name:source.name??draft,source:source.line,kind,pace,leap,hint,
   draft:!!draft,note:draft?'Draft homeball':source.note,variant:id>100});
};
export const specimens=Object.freeze(edits.map(build));
export const plain=Object.freeze({id:0,name:'Gravy',kind:'stock',pace:100,leap:100,hint:'Original movement',level:null});
const byName=new Map([plain,...specimens].map(e=>[e.name,e]));
export const profile=k=>typeof k==='number'?k===0?plain:specimens[k-1]:byName.get(k);
export const attribution=d=>d.draft?'Draft':d.id===4?'Adjacent text':d.variant?'Variant':d.id?'Manuscript':'Native';
export function dawnChoice(n,service){
 if(service?.dawn!==true||!Number.isSafeInteger(service.tick)||service.tick<0)return null;
 // Draft lookup supplied by the host. An explicit zero preserves Dawnball.
 const key=service.levels?.[n];
 return [0,3,8,24,49,100].includes(key)?profile(key||83):null;
}
