/** Narrow exact frozen-producer compatibility, not a general migration policy. */
import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
export const PREDECESSOR_REPLAY_PRODUCER='sha256:9dbdc8ee1ef59a98ba13762833575fa6c6c98eaadb9140cd52bf795a7b703a99';
export const REPLAY_COMPATIBLE_DEPENDENCIES=Object.freeze({
  "public/platformer-observer.mjs": "7291039e2e0ac79a707c4e9c27893165505189ef99ee06918af9070848d3d883",
  "platformer/cabinet-bindings.mjs": "9a28212aca2f18888f583226455cb931072ac4885eaded76ba16838e5538384f",
  "public/platformer-strawman.mjs": "02c8db00f7c49312fcb4366a1cab92a4b2bd85a7a325fb0bf9bab96045667ea1",
  "public/platformer-max-impulse.mjs": "7d5ebe3e282db76f1f495b0ebb083612cd228297907be4309d1fcd4279927008",
  "public/platformer-limit-break.mjs": "ea0b4e2aa5425b6f25376ba0452096eaa9637214423adb07403c7baebb1ed451",
  "public/platformer-perception.mjs": "79a6386545e8d32dc20bcdc56f5fa4a088e514531dbd4fcfb795f23fc9741167",
  "public/integer-geometry.mjs": "43c58d41d99fdfccf57c9abccaf31ce8a920525eb230164fc7fd4bc175067123",
  "public/platformer-smb-motion.mjs": "f296f8a9a9a6b03d8b49ae4c35d168514bfc78e7e999a12c0b27da478b0e1a31",
  "public/platformer-reference-profile.mjs": "f3513979f780e4e106041f20e2fe6ffad54c1b866953e60ba55afe063d3330a9",
  "public/platformer-world1-1.mjs": "cfb009995a49ae97f826026223d16836e75d9bd305937fa47a6bdc77a74678c1",
  "public/platformer-profile.mjs": "be79f156ca8559a2a3f73ff7917cfcf49ad880a2990d7d5a2cd89fe3607c329c",
  "public/platformer-simulation.mjs": "85d1e4268000122c5b09375b7c3d6ded7afb5633caa5b64e72024164c20521c4"
});
export function validateReplayProducerCodeId(codeId,currentId){
 if(typeof currentId!=='string'||! /^sha256:[a-f0-9]{64}$/.test(currentId)||typeof codeId!=='string'||(codeId!==currentId&&codeId!==PREDECESSOR_REPLAY_PRODUCER))throw new TypeError('REPLAY_PRODUCER_UNSUPPORTED');
 // Enforce the same closure for both old and current producer claims. No cache:
 // a changed operand must fail even after an earlier successful verification.
 for(const [relative,expected] of Object.entries(REPLAY_COMPATIBLE_DEPENDENCIES)){
  const filename=fileURLToPath(new URL('../'+relative,import.meta.url));
  if(!lstatSync(filename).isFile()||realpathSync(filename)!==filename||createHash('sha256').update(readFileSync(filename)).digest('hex')!==expected)throw new TypeError('REPLAY_COMPATIBILITY_OPERAND:'+relative);
 }
 return codeId;
}
