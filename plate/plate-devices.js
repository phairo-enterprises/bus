import {placeDevice} from './arcade-court.js?v=void-20261202-1';
import {extraStations} from './arcade-district.js';

const slots = [
  ['Space Mystery Dungeon Spectacular','cabinet','playable'],
  ['World’s Fastest','cabinet','locked'],
  ['Rat Race','cabinet','playable'],
  ['MAX! Level Revive','cabinet','playable'],
  ['Super Jump Adventure','handheld','unavailable'],
  ['Super Jump Masters','cabinet','unavailable'],
  ['Max Jump Space Masters','cabinet','unavailable'],
  ['Super Jump Challenge for Kidz','handheld','unavailable'],
  ['Never Ending Tournament Battle','handheld','unavailable']
];
export const PLATE_DEVICES = Object.freeze([
  ...slots.map(([name,kind,availability],slot) => ({
    id:'subgame-'+slot,slot,name,title:name,kind,availability
  })),
  {id:'backup-strats-card',slot:null,name:'Backup Strats',title:'Backup Strats',
    kind:'cabinet',availability:'server'},
  {id:'backup-strats-pocket',slot:null,name:'Backup Strats',title:'Backup Strats',
    kind:'handheld',availability:'server'},
  {id:'hollow-soul',slot:null,name:'Hollow Soul',title:'Hollow Soul',
    kind:'cabinet',availability:'server',category:'Guest game',badge:'HS'}
].map(placeDevice).concat(extraStations));
