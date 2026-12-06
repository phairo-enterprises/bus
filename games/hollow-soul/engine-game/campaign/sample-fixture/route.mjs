import {SAMPLE_FIXTURE as fixture} from './data.mjs';
import {hasEarlierSampleObservation} from './integration.mjs';

// AF07. A reading belongs to the actor who observed it, even after draining.
export function sampleStep(r){
  const s=r.sampleFixture;
  const control=(command,label)=>({objectId:fixture.objectId,anchor:fixture.control,
    destination:'the sample control',command,label});
  if(hasEarlierSampleObservation(r)) return null;
  if(!s.isolated) return control('ISOLATE_SAMPLE_LOOP','Isolate the sample loop');
  if(s.cartridge==='rack') return {...control('PICKUP_SAMPLE_CARTRIDGE','Take the cartridge'),
    anchor:fixture.rack,destination:'the cartridge rack'};
  if(s.cartridge==='carried') return s.holder===r.bodies.avatar.id
    ? control('SEAT_SAMPLE_CARTRIDGE','Seat the cartridge'):null;
  if(s.valve==='open' || s.valve==='drain'){
    const filling=s.valve==='open';
    const units=filling?Math.min(fixture.capacity-s.level,s.source):s.level;
    return {...control(null,filling?'Wait for the valve to stop':'Wait for the cartridge to drain'),
      waitUpdates:Math.ceil(units/fixture.quantum)};
  }
  if(s.level===fixture.capacity) return control('OBSERVE_SAMPLE_MARK','Observe the mark on the full cartridge');
  if(s.source<fixture.capacity) return {...control(null,'Too little supply remains for another full sample'),blocked:true};
  if(s.level>0) return control('DRAIN_SAMPLE','Drain the partial sample before starting again');
  return control('OPEN_SAMPLE_VALVE','Open the valve to fill the cartridge');
}
