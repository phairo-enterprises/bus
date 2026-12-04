import { decodeLocalBody } from '../../../experiments/object-local-motion/fp32-wire.mjs';
import { SAMPLE_FIXTURE } from './data.mjs';

const valveText = {
  closed: 'Valve closed.',
  open: 'Valve open. The cartridge is filling.',
  'limit-stop': 'Valve stopped at the limit.',
  drain: 'Drain open. The cartridge is emptying.'
};

const actionText = {
  ISOLATE_SAMPLE_LOOP: 'Isolate the sample loop',
  SEAT_SAMPLE_CARTRIDGE: 'Seat the cartridge',
  OPEN_SAMPLE_VALVE: 'Open the sample valve',
  CLOSE_SAMPLE_VALVE: 'Close the sample valve',
  OBSERVE_SAMPLE_MARK: 'Observe the sample mark',
  DRAIN_SAMPLE: 'Drain the cartridge'
};

export function readSampleGauge(rules) {
  if (!rules.sampleFixture || rules.mode !== 'on-foot' ||
      rules.travel.avatar.objectId !== SAMPLE_FIXTURE.objectId) return null;
  const position = decodeLocalBody(rules.bodies.avatar).position;
  if (position.u !== SAMPLE_FIXTURE.control.u || position.v !== SAMPLE_FIXTURE.control.v) return null;
  const { cartridge, level, source, valve } = rules.sampleFixture;
  const capacity = SAMPLE_FIXTURE.capacity;
  const cartridgeText = cartridge === 'seated' ? 'Cartridge ' + level + '/' + capacity + '.' :
    cartridge === 'carried' ? 'Cartridge unseated.' : 'Cartridge on the rack.';
  const valveDescription = valve === 'limit-stop' && source === 0 && level < capacity
    ? 'Valve stopped. The supply is empty.' : valveText[valve];
  return { level, capacity, source, valve, cartridge,
    text: cartridgeText + ' ' + valveDescription + ' Supply remaining ' + source + '.' };
}

export function labelGaugeActions(options, gauge) {
  if (!gauge) return options;
  return options.map(option => Object.hasOwn(actionText, option.type)
    ? { ...option, label: actionText[option.type] + ' — ' + gauge.text }
    : option);
}
