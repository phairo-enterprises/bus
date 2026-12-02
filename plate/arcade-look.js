// Material and canvas palettes are selected together when the scene is built.
const preference='backup-strats.arcade-look';

export function getArcadeLook(){
  try{return globalThis.localStorage?.getItem(preference)==='vanilla'?'vanilla':'tesseract';}
  catch{return 'tesseract';}
}

export function setArcadeLook(value){
  if(value!=='vanilla' && value!=='tesseract')return false;
  try{
    globalThis.localStorage.setItem(preference,value);
    return true;
  }catch{return false;}
}
