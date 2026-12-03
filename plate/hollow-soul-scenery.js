// A scenic module occupies one shoulder of a walk. Heights are measured from
// the floor. Open arches and frames keep their crossbeams overhead.
const shale=0x384856, stone=0x76828a, iron=0x484e55, brass=0xc29860;
const timber=0x977452, copper=0xad6e54, water=0x489096, chalk=0xb4bec0;
const reed=0x6e835f, shadow=0x424752, brick=0x875f55, blue=0x477391;
export const hollowSoulFloorColors={city:0x827c76,dungeon:0x646d75,wilderness:0x718074};

function posts(width,height,color,depth=9) {
  return [[-width/2,height/2,0,6,height,depth,color],[width/2,height/2,0,6,height,depth,color]];
}
function lintel(width,height,color,depth=9) {
  return [...posts(width,height,stone,depth),[0,height,0,width+7,6,depth,color]];
}
function bench(top,height=14) {
  return [...posts(27,height,iron,11),[0,height,0,37,4,15,top]];
}
function stair() {
  return [[-15,2,0,13,4,18,stone],[-2,4,0,13,8,18,stone],[11,6,0,13,12,18,chalk]];
}
const rock=[[-17,8,-1,16,16,17,shale],[-11,20,0,10,8,13,stone],[11,6,0,18,12,16,shale]];
const rails=[...posts(36,17,iron),[0,15,0,42,4,5,brass],[0,7,0,42,3,4,iron]];
const pipes=[[-15,12,0,8,24,8,copper],[0,22,0,36,7,8,copper],[14,17,0,9,13,9,brass]];
const cistern=[[-18,5,0,6,10,23,stone],[18,5,0,6,10,23,stone],[0,2,0,33,4,19,water],[0,5,-10,32,10,4,shale]];
const valve=[...pipes,[0,26,3,3,9,3,iron],[0,30,3,14,3,6,brass]];
const sluice=[...lintel(32,31,brass),[0,21,0,24,12,4,timber],[-8,10,0,3,12,5,iron],[8,10,0,3,12,5,iron],[0,1,4,24,2,17,water]];
const door=[[-12,18,0,7,36,11,stone],[12,18,0,7,36,11,stone],[0,35,0,31,6,11,stone],[0,16,0,17,30,4,blue],[5,15,3,3,3,2,brass]];
const scenery={
  court:[[-19,7,0,7,14,8,shale],[18,7,0,7,14,8,shale],[0,2,0,35,4,7,stone]],
  forge:[[0,6,0,28,12,20,brick],[0,14,-2,24,6,17,iron],[-8,30,-4,9,30,9,shale],[3,11,9,13,5,2,brass]],
  stair:stair(), market:[...posts(31,26,timber,7),[0,26,0,42,4,22,reed],[0,11,0,33,4,12,timber]],
  ring:[[-17,3,0,4,6,24,brass],[17,3,0,4,6,24,brass],[0,3,-11,30,6,4,brass],[0,3,11,30,6,4,brass]],
  bench:bench(timber),counter:[...bench(stone,17),[-13,23,-3,7,10,6,brass]],
  rack:[[-18,4,0,5,8,22,iron],[0,4,0,5,8,22,iron],[18,4,0,5,8,22,iron],[0,6,-8,40,4,5,brass]],
  gate:lintel(34,37,iron),gantry:[...lintel(35,43,brass,7),[-5,35,0,3,14,4,iron],[-5,28,0,13,3,4,iron]],
  pulley:[...lintel(32,34,timber),[-8,18,0,3,23,3,iron],[-8,7,0,12,12,10,shale],[8,23,0,3,17,3,iron],[8,14,0,10,10,10,stone]],
  ridge:rock,salvage:[[-13,4,2,17,8,14,copper],[0,7,-4,20,14,13,iron],[11,10,3,16,20,8,shale],[14,21,3,12,4,9,brass]],
  shelter:[...posts(31,24,timber),[0,24,-2,42,5,24,blue],[0,8,-7,26,3,9,timber]],
  gauge:[[-14,13,0,6,26,6,iron],[-14,27,0,15,12,5,chalk],[-14,27,3,3,8,2,brass],[9,7,0,10,14,11,iron],[9,18,0,6,12,6,copper]],
  cistern,bridge:[...rails,[0,1,6,46,2,19,timber]],rail:rails,grate:[...cistern,...[-12,-4,4,12].map(x=>[x,8,0,3,3,23,iron])],
  channel:[[-15,4,0,6,8,25,stone],[15,4,0,6,8,25,stone],[0,1,-2,23,2,22,shale]],
  dais:[[0,3,0,37,6,25,shale],[0,8,0,27,4,18,stone],[0,12,0,18,4,12,brass]],
  cairn:[[0,4,0,30,8,21,shale],[-2,11,0,21,7,15,stone],[1,18,0,12,7,11,chalk],[0,23,0,8,4,7,shale]],
  pipe:pipes,pump:[...pipes,[-4,7,-1,16,14,14,iron],[-4,15,4,10,8,5,brass]],
  kiln:[[-9,12,-2,22,24,23,brick],[-9,29,-3,13,11,14,brick],[-9,39,-4,8,12,9,iron],[-9,7,10,12,10,2,shadow],[11,4,1,14,8,14,timber]],
  crates:[[-12,6,3,17,12,15,timber],[8,6,2,18,12,16,timber],[6,17,2,14,10,13,copper],[-14,6,11,3,13,2,iron]],
  hall:[...lintel(36,35,stone),[-17,5,0,13,10,13,shale],[17,5,0,13,10,13,shale]],
  gallery:[...rails,...pipes.map(([x,y,z,w,h,d,c])=>[x,y,z-9,w,h,d,c])],
  archive:[...posts(33,29,timber,13),...[6,16,26].map(y=>[0,y,0,36,3,14,shale]),[-9,11,0,7,8,10,chalk],[5,21,0,11,8,11,timber]],
  quay:[...rails,[-6,3,8,20,6,10,timber],[12,9,-6,8,18,8,reed]],
  cave:[...rock,[-15,31,-3,14,18,17,shale],[14,20,-4,11,18,17,stone],[1,36,-4,36,9,18,shale],[7,30,-4,5,5,8,chalk]],
  valve,sluice,terraceDoor:[...door,[19,5,-1,10,10,10,copper],[24,11,-3,6,7,8,iron]],
  intake:[...cistern,...[-11,-5,1,7,13].map(x=>[x,15,-6,3,21,4,iron])],
  feedBank:[...[-14,0,14].map(x=>[x,14,0,7,28,8,copper]),[0,4,2,38,6,12,iron]],
  receiver:[...bench(iron),[-9,18,0,12,4,8,chalk],[12,19,-5,8,6,10,copper]],
  crane:[[-9,3,0,22,6,18,stone],[-9,27,0,8,44,8,iron],[4,49,0,36,5,7,brass],[17,35,0,3,25,3,iron],[13,23,0,10,3,5,brass]],
  stacks:[[-17,13,0,9,26,10,brick],[0,20,-2,11,40,11,brick],[17,10,0,9,20,10,brick],[0,41,-2,14,4,14,iron]],
  chalk:[[-15,7,-1,16,14,18,chalk],[-9,17,-1,10,7,11,stone],[13,5,1,21,10,13,chalk]],
  reed:[...cistern,...[-14,-6,9,16].map((x,i)=>[x,12+i*2,-6,3,20+i*3,3,reed])],
  quaySteps:[...stair(),[-16,7,-8,7,13,5,timber],[14,17,-8,7,16,5,timber]],
  ledger:[...bench(timber,17),[-12,25,-5,8,13,6,chalk],[0,20,2,11,2,8,chalk],[12,20,0,4,6,4,iron]],
  weigh:[...posts(32,24,iron),[0,24,0,38,3,5,brass],[0,18,0,3,11,4,iron],[0,11,0,22,4,13,stone]],
  bed:[[-17,5,0,5,10,14,timber],[17,5,0,5,10,14,timber],[0,12,0,40,4,20,stone],[-13,16,0,8,4,15,chalk]],
  mast:[[-14,18,0,7,36,7,iron],[-14,37,0,13,7,10,brass],[9,12,-3,6,24,6,timber],[9,22,-3,16,6,4,blue]],
  flood:[...cistern,[-11,14,-8,4,20,5,timber],[11,14,-8,4,20,5,timber],[0,18,-8,26,3,8,timber],[5,22,-8,9,6,5,chalk]],
  settling:[...cistern,[-5,6,0,3,9,18,stone],[6,6,0,3,9,18,stone]],
  cage:[...[-14,-5,5,14].map(x=>[x,16,0,3,32,6,iron]),[0,31,0,34,4,9,shale],[0,3,0,36,6,12,stone]],
  fracture:[[-14,6,0,17,12,17,stone],[-15,14,-2,11,5,8,shale],[12,14,-2,15,28,16,shale],[12,29,-2,21,4,18,stone]],
  bore:[...lintel(33,32,iron,14),[-16,21,7,7,6,6,brass],[16,21,7,7,6,6,brass],[0,3,-1,36,5,12,shale]],
  roof:[...posts(32,19,timber),[0,20,0,44,6,18,brick],[0,25,-4,32,4,6,brick]],
  cisternRail:[...cistern,[0,15,-7,38,3,5,iron],[-17,10,-7,4,11,5,iron],[17,10,-7,4,11,5,iron]]
};

export function hollowSoulScenery(style) {
  return scenery[style];
}
