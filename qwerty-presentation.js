// A single camera-facing surface keeps the entrance keys square to the player.
// Hit tests use the same pixel rectangles that paint the keycaps.
function createRecoveredQwerty({THREE, document, window, camera, mount}) {
  const rows = [
    ['ESC', ...'1234567890', 'BACK'],
    [...'QWERTYUIOP'],
    [...'ASDFGHJKL','ENTER'],
    [...'ZXCVBNM','.', '/'],
    ['ArrowLeft','ArrowRight','[',']','-','=','SPACE']
  ];
  const caption = {ESC:'Esc', BACK:'Bksp', ENTER:'Enter', SPACE:'Space', ArrowLeft:'\u2190', ArrowRight:'\u2192'};
  const sheet = document.createElement('canvas');
  const ink = sheet.getContext('2d');
  if (!ink) throw new Error('Keyboard drawing surface unavailable');
  const texture = new THREE.CanvasTexture(sheet);
  texture.encoding = THREE.sRGBEncoding;
  texture.generateMipmaps = false;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  const geometry = new THREE.PlaneGeometry(1,1);
  const material = new THREE.MeshBasicMaterial({map:texture, depthTest:false, depthWrite:false, transparent:true, toneMapped:false});
  const board = new THREE.Mesh(geometry,material);
  board.renderOrder = 999;
  board.frustumCulled = false;
  board.visible = false;
  camera.add(board);
  let bounds = null, disposed = false;
  const keys = [];
  function fit() {
    if (disposed) return;
    const r = mount.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const width = Math.min(800, r.width);
    const height = Math.min(r.height, Math.max(155,width*.29), window.innerHeight*.53);
    const left = r.left + (r.width-width)/2, top = r.top + (r.height-height)/2;
    bounds = {left, top, right:left+width, bottom:top+height};
    const depth = 3;
    const units = 2 * depth * Math.tan(camera.fov * Math.PI/360) / (window.innerHeight * camera.zoom);
    board.scale.set(width*units,height*units,1);
    board.position.set((left+width/2-window.innerWidth/2)*units, (window.innerHeight/2-top-height/2)*units, -depth);
    const density = Math.min(3,Math.max(1,window.devicePixelRatio || 1));
    sheet.width = Math.ceil(width*density);
    sheet.height = Math.ceil(height*density);
    ink.setTransform(density,0,0,density,0,0);
    ink.fillStyle = '#0a161d';
    ink.fillRect(0,0,width,height);
    ink.strokeStyle = '#518080';
    ink.strokeRect(.5,.5,width-1,height-1);
    const pad = width < 420 ? 3 : 6, gap = width < 420 ? 2 : 4;
    const cellHeight = (height-2*pad-(rows.length-1)*gap)/rows.length;
    keys.length = 0;
    rows.forEach((row, index)=>{
      const widths = row.map(key=>key==='SPACE' ? 5 : ['BACK','ENTER'].includes(key) ? 1.55 : 1);
      const total = widths.reduce((a,b)=>a+b,0);
      const unit = Math.min((width-pad*2-gap*(row.length-1))/total,(width-pad*2-gap*9)/10);
      const y = pad+index*(cellHeight+gap);
      let x = (width-unit*total-gap*(row.length-1))/2;
      row.forEach((key,i)=>{
        const w = widths[i]*unit;
        keys.push({key,x,y,w,h:cellHeight});
        const accent = ['W','A','S','D','/'].includes(key);
        ink.fillStyle = accent ? '#19383b' : '#11242b';
        ink.fillRect(x,y,w,cellHeight);
        ink.strokeStyle = accent ? '#689b97' : '#36535a';
        ink.strokeRect(x+.5,y+.5,w-1,cellHeight-1);
        ink.fillStyle = accent ? '#c3fff0' : '#e1eeeb';
        ink.font = '600 '+Math.round(Math.min(19,cellHeight*.46,w*.48))+'px ui-monospace, monospace';
        ink.textAlign = 'center';
        ink.textBaseline = 'middle';
        const hint = document.body.classList.contains('immersive-entry') && ({'/':'Debug',M:'Mouse',B:'Move bar'})[key];
        ink.fillText(caption[key] || key,x+w/2,y+cellHeight*(hint ? .32 : .50),w-2);
        if (hint) {
          ink.font = Math.min(11,cellHeight*.29)+'px system-ui, sans-serif';
          ink.fillText(hint,x+w/2,y+cellHeight*.75,w-2);
        }
        x += w+gap;
      });
    });
    texture.needsUpdate = true;
  }
  document.body.classList.add('has-billboard');
  return {
    group:board, keys, fit,
    projectedBounds:()=>bounds,
    hit(x,y) {
      if (!board.visible || !bounds) return null;
      const px=x-bounds.left, py=y-bounds.top;
      return keys.find(k=>px>=k.x && px<k.x+k.w && py>=k.y && py<k.y+k.h)?.key || null;
    },
    dispose() {
      if (disposed) return;
      disposed=true; document.body.classList.remove('has-billboard'); board.visible=false; camera.remove(board);
      geometry.dispose(); material.dispose(); texture.dispose();
    },
    get visible(){return board.visible;},
    setVisible(value){if(!disposed){board.visible=Boolean(value);if(board.visible)fit();}}
  };
}
