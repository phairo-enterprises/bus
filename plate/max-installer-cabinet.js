export const installerId = 'max-installers';
// A service on an existing exhibit. Only the physical cabinet belongs in
// the World, workshop, recordings and saved device selection.
export const installerService=Object.freeze({id:installerId,name:'MAX Installers',category:'Downloads'});
export function offersInstallers(device){
  return device?.id==='subgame-6' && device.slot===6 && device.kind==='cabinet' &&
    device.availability==='unavailable' && !device.targetId && !device.workshop;
}
export const maxDownloads = Object.freeze([
  Object.freeze({label:'◇ MAX Studio · Windows portable preview',file:'MAX-Studio-81f422d73e2a-Windows-Portable.zip',sha256:'5f903736c8df11072b957337aa6603f53358b6c7141be793296d9338be37255a',bytes:6984910}),
  Object.freeze({label:'▣ MAX Desktop · Windows x64 portable',file:'MAX-Desktop-Windows-x64-Portable.zip',sha256:'0b4d4e14dc002cae12a60a6e602a04e68aabfc9c5922d9d07c76070891a22c75',bytes:251530}),
  Object.freeze({label:'↓ MAX APK · Android 0.5',file:'MAX-Android-0.5.apk',sha256:'78dfbd89bb96447927f10934f422af1fb6a500e5eabe477bb55da13bbf607445',bytes:201463})
]);
export function requestMaxDownload(doc,entry) {
  if (!maxDownloads.includes(entry)) return false;
  const origin=new URL(doc.URL);
  if(!(origin.protocol==='https:'&&origin.hostname==='backupstrats.com'&&origin.port==='') &&
     !(origin.protocol==='http:'&&origin.hostname==='127.0.0.1'))return false;
  const link=doc.createElement('a');
  link.href='/downloads/'+entry.file;
  link.download=entry.file;
  link.click();
  return true;
}
