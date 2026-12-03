import {courtPlate} from './arcade-court.js';
import {authoredTerrainColor} from './arcade-palette.js';
import {hollowSoulRooms} from './hollow-soul-native-geometry.js';
import {hollowSoulFixtures} from './hollow-soul-native-fixtures.js';

// Two opening-to-dungeon excerpts. Keep each route in its native coordinate
// frame. Only rotate/translate the whole excerpt to dock at the north court.
const cuts = [
  {key:'crosswell',name:'Crosswell',dockX:144,turn:false,rooms:['A0','A01','A1','A13','A3']},
  {key:'tinwater',name:'Tinwater',dockX:674,turn:true,rooms:['B0','B01','B1','B13','B3']}
];
const scale = 8;

export const hollowSoulSupercuts = cuts.flatMap(cut => {
  const rooms = cut.rooms.map(code => hollowSoulRooms['starter:'+code]);
  const entrance = rooms[0].bounds;
  const centerU = (entrance.minX+entrance.maxX)/2;
  const centerV = (entrance.minY+entrance.maxY)/2;
  function project(u,v) {
    const across = cut.turn ? v-centerV : u-centerU;
    const north = cut.turn ? entrance.maxX-u : v-entrance.minY;
    return [Math.round(cut.dockX+scale*across),Math.round(courtPlate.minZ-scale*north)];
  }
  return rooms.map((room,i) => {
    const heights = room.vertices.map(vertex => vertex[1]);
    const top = Math.max(...heights);
    const corners = room.vertices.filter(vertex => vertex[1] === top).map(([u,,v]) => project(u,v));
    const xs = corners.map(([x]) => x), zs = corners.map(([,z]) => z);
    const id = 'hollow-soul-'+cut.key;
    return {
      id:id+'-'+cut.rooms[i].toLowerCase(),name:room.label,region:id,color:authoredTerrainColor(id),
      minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs),corners,
      floor:courtPlate.floor-top*scale,thickness:(top-Math.min(...heights))*scale,
      // The same content identity groups the room pieces for plate upkeep.
      supercutId:id,gameId:'hollow-soul',sourceRoom:room.id,
      entranceName:i===0?'Hollow Soul · '+cut.name:null,
      markers:room.landmarks.map(mark => ({id:mark.id,label:mark.label,point:project(mark.x,mark.y)})),
      fixtures:(hollowSoulFixtures[room.id]??[]).map(mark=>{
        const [x,z]=project(mark.x,mark.y);
        return {x,z,style:mark.style,turn:cut.turn};
      })
    };
  });
});
