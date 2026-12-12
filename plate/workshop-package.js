import {editorId,normalizeEditorDocument} from './editor-document.js';

export const workshopFileLimit=8*1024*1024;
const format='max-workshop-plate';

function reference(id,revision){
  if(!editorId(id)||!Number.isSafeInteger(revision)||revision<0)
    throw Error('Invalid workshop source identity or revision.');
  return {id,revision};
}

// Export only editor fields. Host credentials, local history and private
// evidence are never part of the document or of an imported source reference.
export function workshopPackage(document,revision=0,origin){
  const normalized=normalizeEditorDocument(document);
  if(!normalized)throw Error('Invalid workshop plate document, placement or mesh.');
  return {format,version:1,document:normalized,source:reference(normalized.id,revision),
    ...(origin?{origin:reference(origin.id,origin.revision)}:{})};
}

// The schema is closed. Even the unmodified source file is retained locally,
// so unknown payloads must be rejected before saving original bytes.
function sameFields(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&sameFields(a[k],b[k]));
}
export function resolveWorkshopPackage(value){
  if(value?.format!==format||value.version!==1)throw Error('Choose a MAX workshop plate v1 file.');
  if(!value.source||value.source.id!==value.document?.id)
    throw Error('Workshop plate source ID does not match the document.');
  const expected=workshopPackage(value.document,value.source.revision,value.origin);
  if(!sameFields(expected,value))throw Error('Unsupported workshop plate data or missing fields.');
  return expected.document;
}
export function readWorkshopPackage(text){
  if(typeof text!=='string'||text.length>workshopFileLimit||new TextEncoder().encode(text).length>workshopFileLimit)
    throw Error('Choose a workshop plate file up to 8 MiB.');
  let value;
  try{value=JSON.parse(text);}catch{throw Error('Invalid workshop plate JSON.');}
  const document=resolveWorkshopPackage(value);
  return {...value,document};
}
