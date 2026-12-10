// Material and canvas palettes are selected together when the scene is built.
const preference='backup-strats.arcade-look';
export const arcadeLookOptions=[
  ['tesseract','Backup Strats Tesseract · Rainbow'],
  ['red','Tesseract · Red'],['orange','Tesseract · Orange'],['yellow','Tesseract · Yellow'],
  ['green','Tesseract · Green'],['cyan','Tesseract · Cyan'],['blue','Tesseract · Blue'],['purple','Tesseract · Purple'],
  ['vanilla','Vanilla']
];
const supported=new Set(arcadeLookOptions.map(([id])=>id));

export function getArcadeLook(){
  try{
    const saved=globalThis.localStorage?.getItem(preference);
    if(supported.has(saved))return saved;
  }catch{}
  return 'tesseract';
}

export function setArcadeLook(value){
  if(!supported.has(value))return false;
  try{
    globalThis.localStorage.setItem(preference,value);
    return true;
  }catch{return false;}
}
