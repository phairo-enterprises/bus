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
  const shortGlyph = {Escape:'⎋',Space:'␣',ShiftLeft:'⇧',ShiftRight:'⇧',Enter:'↵',Backspace:'⌫',Tab:'⇥',
    CapsLock:'⇪',MetaLeft:'◆',MetaRight:'◆',ContextMenu:'☰',ControlLeft:'Ctl',ControlRight:'Ctl',
    PageUp:'⇞',PageDown:'⇟',Home:'↖',End:'↘',Delete:'Del',Insert:'Ins'};
  const punctuation={Backquote:['`','~'],Minus:['-','_'],Equal:['=','+'],BracketLeft:['[','{'],BracketRight:[']','}'],Backslash:['\\','|'],Semicolon:[';',':'],Quote:["'",'"'],Comma:[',','<'],Period:['.','>'],Slash:['/','?']};
  function fieldKey(code){
    if(code.startsWith('Key'))return code.slice(3).toLowerCase();
    if(code.startsWith('Digit'))return code.slice(5);
    if(punctuation[code])return punctuation[code][0];
    if(/^(Shift|Control|Alt)(Left|Right)$/.test(code))return code.replace(/(Left|Right)$/,'');
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','Delete','Space','Backspace','Enter','Tab','CapsLock'].includes(code))return code;
  }

  const width = 18.5;
  function buildGrid(grid,only) {
    const doc=grid.ownerDocument;
    const createElement=(tag,cls)=>Object.assign(doc.createElement(tag),{className:cls});
    const crop=only && rows.flat().find(key=>key.code===only);
    if(only && !crop)throw Error('Unknown keyboard key.');
    grid.style.setProperty('--cb-units',crop?crop.width:width);
    const caps=new Map();
    for(const keys of rows) {
      if(crop && !keys.includes(crop))continue;
      const row=createElement('div','cb-row');
      for(const physicalKey of keys) {
        if(crop && physicalKey!==crop)continue;
        const {code,label,x,width}=physicalKey;
        const cap=createElement('button','cb-key');
        cap.type='button';
        cap.dataset.code=code;
        if(width>1)cap.dataset.profile='wide';
        cap.style.setProperty('--cb-x',crop?0:x);
        cap.style.setProperty('--cb-width',width);
        const legend=doc.createElement('kbd');
        legend.textContent=label;
        if(label.length>1)legend.dataset.word='';
        if(shortGlyph[code])legend.dataset.short=shortGlyph[code];
        const name=createElement('span','cb-key-name');
        cap.append(legend,name,keycapFace(doc));
        row.append(cap);
        caps.set(code,{cap,name});
      }
      grid.append(row);
    }
    return caps;
  }

  function defaultBox(w,h,old={}) {
    const scale=({small:.72,normal:1,large:1.28})[old.size]||1;
    const clearance=Math.max(h*.15,h*.1+36);
    const width=Math.min(800,w*.9)*scale, height=Math.min(250,h-clearance-12)*scale;
    return {width,height,left:(w-width)*(old.x??.5),top:(h-height-clearance)*(old.y??1)};
  }
  return {rows, width, keycapFace, buildGrid, punctuation, fieldKey, defaultBox};
})();
