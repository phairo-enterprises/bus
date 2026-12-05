// ANSI US tenkeyless geometry. Coordinates and widths use one letter key as a unit.
window.MAXKeyboardLayout = (() => {
  function group(x, specs) {
    return specs.map(spec => {
      const [code, label, width = 1] = spec;
      const key = {code, label, x, width};
      x += width;
      return key;
    });
  }
  const letters = text => Array.from(text, letter => ['Key'+letter, letter]);
  const functions = first => Array.from({length:4}, (_, i) => ['F'+(first+i), 'F'+(first+i)]);
  const rows = [
    [...group(0, [['Escape','Esc']]), ...group(2, functions(1)), ...group(6.5, functions(5)),
      ...group(11, functions(9)), ...group(15.5, [['PrintScreen','PrtSc'],['ScrollLock','ScrLk'],['Pause','Pause']])],
    [...group(0, [['Backquote','`'], ...Array.from('1234567890', digit => ['Digit'+digit, digit]),
      ['Minus','-'],['Equal','='],['Backspace','Backspace',2]]),
      ...group(15.5, [['Insert','Ins'],['Home','Home'],['PageUp','PgUp']])],
    [...group(0, [['Tab','Tab',1.5], ...letters('QWERTYUIOP'), ['BracketLeft','['],['BracketRight',']'],['Backslash','\\',1.5]]),
      ...group(15.5, [['Delete','Del'],['End','End'],['PageDown','PgDn']])],
    group(0, [['CapsLock','Caps',1.75], ...letters('ASDFGHJKL'), ['Semicolon',';'],['Quote',"'"],['Enter','Enter',2.25]]),
    [...group(0, [['ShiftLeft','Shift',2.25], ...letters('ZXCVBNM'), ['Comma',','],['Period','.'],['Slash','/'],['ShiftRight','Shift',2.75]]),
      ...group(16.5, [['ArrowUp','↑']])],
    [...group(0, [['ControlLeft','Ctrl',1.25],['MetaLeft','Win',1.25],['AltLeft','Alt',1.25],['Space','Space',6.25],
      ['AltRight','Alt',1.25],['MetaRight','Win',1.25],['ContextMenu','Menu',1.25],['ControlRight','Ctrl',1.25]]),
      ...group(15.5, [['ArrowLeft','←'],['ArrowDown','↓'],['ArrowRight','→']])]
  ];
  function keycapFace(doc) {
    const face=doc.createElement('i');
    face.className='wire-cap';
    face.setAttribute('aria-hidden','true');
    return face;
  }
  return {rows, width:18.5, keycapFace};
})();

// The standalone entrance paints and hit-tests the same key rectangles.
function createRecoveredQwerty({THREE, document, window, camera, mount}) {
  const layout = window.MAXKeyboardLayout;
  const legacyNames = {Escape:'ESC', Backspace:'BACK', Enter:'ENTER', Space:'SPACE',
    ArrowUp:'ArrowUp', ArrowDown:'ArrowDown', ArrowLeft:'ArrowLeft', ArrowRight:'ArrowRight'};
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
    const pad = width < 420 ? 3 : 6, gap = width < 420 ? 1 : 3;
    const cellHeight = (height-2*pad-(layout.rows.length-1)*gap)/layout.rows.length;
    const unit = (width-2*pad)/layout.width;
    keys.length = 0;
    layout.rows.forEach((row, index)=>{
      const y = pad+index*(cellHeight+gap);
      row.forEach(cap=>{
        const x = pad+cap.x*unit;
        const w = cap.width*unit-gap;
        const key = legacyNames[cap.code] || cap.label;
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
        ink.fillText(cap.label,x+w/2,y+cellHeight*(hint ? .32 : .50),w-2);
        if (hint) {
          ink.font = Math.min(11,cellHeight*.29)+'px system-ui, sans-serif';
          ink.fillText(hint,x+w/2,y+cellHeight*.75,w-2);
        }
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
