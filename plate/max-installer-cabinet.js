export const installerId = 'max-installers';
// A service on an existing exhibit. Only the physical cabinet belongs in
// the World, workshop, recordings and saved device selection.
export const installerService=Object.freeze({id:installerId,name:'MAX Installers',category:'Downloads'});
export function offersInstallers(device){
  return device?.id==='subgame-6' && device.slot===6 && device.kind==='cabinet' &&
    device.availability==='unavailable' && !device.targetId && !device.workshop;
}
// Studio ships this module too. Its own size and digest live in the release receipt.
export const maxDownloads = Object.freeze([
  Object.freeze({label:'◇ MAX Studio · Windows portable preview',file:'MAX-Studio-20261216-Windows-Portable.zip'}),
  Object.freeze({label:'▣ MAX Desktop · Windows x64 portable',file:'MAX-Desktop-Windows-x64-Portable.zip',sha256:'4549ec05c3f16f97d62cb5d087d5c5d6b53118b4e36f7a5df349b0a64e3fb288',bytes:251581}),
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
