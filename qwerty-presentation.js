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
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','Delete','Space','Enter','Tab','CapsLock'].includes(code))return code;
  }

  const width = 18.5;
  const alphabet=rows.flat().filter(key=>/^Key[A-Z]$/.test(key.code)).map(key=>key.code);
  const essentials=new Set([...alphabet,'Space','Backspace']);
  const icons={
    'board.apps':'▦','board.search':'⚲','board.back':'↶','board.remap':'⇄','board.tasks':'☰',
    'board.reformat':'⇅','board.layout':'▤','board.keyboard':'⌨','board.typing':'✓',
    'board.bumper':'▬','board.menu-remap':'⇆','board.play-remap':'↔','board.menu-layouts':'▥',
    'board.play-layouts':'▧','board.movement-keys':'⇧','board.movement-stick':'⊙',
    'board.movement-both':'⊕','board.sort-name':'AZ','board.sort-type':'≡',
    'board.prev-page':'◀','board.next-page':'▶','board.extended':'⌨','board.key-layouts':'▤',
    'play.up':'↑','play.left':'←','play.down':'↓','play.right':'→','play.jump':'⇧','play.warp':'↗',
    'play.zoomIn':'+','play.zoomOut':'−','play.camera':'◉','play.mapFocus':'Map','play.mapVisibility':'◫',
    'play.use':'Use','play.recall':'↙','play.previous':'◀','play.next':'▶','play.switchMode':'⇋',
    'play.grab':'∩','play.fire':'✦','play.shoot':'◎',
    'app.camera':'◉','app.minimap':'◇','app.settings':'⚙','app.car':'▰','app.comma':'≋',
    'play.dash':'»','play.dive':'⇩','play.launch':'▷','play.crawl':'⇣','play.clutch':'⏸',
    'app.car.visit':'▰','app.online':'◎','app.cabinets':'▥','app.screens':'▣',
    'app.text-world':'Aa','app.spatial-chat':'…','app.world':'⊕','app.game-museum':'▥',
    'app.spiral-boards':'↻','app.portal-network':'⇌','app.plate-editor':'✎','app.demo':'▷',
    'app.keyboard':'⌘','app.plate':'↰','app.immersion':'↩','app.axiom-gauge':'Δ','app.textme':'T',
    'app.housing':'⌂','app.engine-tutorial':'?','app.resume':'▶','app.status':'i','app.graphics':'◩',
    'app.look-lock':'⊙','app.scope':'⊚','app.local-play':'⌂','app.courtyard-tour':'↺',
    'app.car-store':'$','app.copy-evidence':'▣','app.snapshots':'▤','app.inspect-geometry':'◫'
  };
  // Keep the physical slot as the source of truth. Only the cap used for
  // presentation changes. Existing bindings always get their own letter first.
  function project(sources,blocked=new Set(),hardware=new Map()) {
    const slots=new Map(),spare=[];
    for(const code of sources){
      if(code==='Escape')continue;
      if(essentials.has(code))slots.set(code,code);
      else spare.push(code);
    }
    const free=alphabet.filter(code=>!slots.has(code)&&!blocked.has(code));
    if(!slots.has('Space')&&!blocked.has('Space'))free.push('Space');
    free.sort((a,b)=>Number(hardware.has(a))-Number(hardware.has(b)));
    for(const code of spare){
      if(!free.length)break;
      const preferred={Equal:'KeyI',Minus:'KeyO',ShiftLeft:'KeyH',Enter:'Space',PageDown:'Space'}[code];
      const index=hardware.has(preferred)?-1:free.indexOf(preferred);
      slots.set(free.splice(index<0?0:index,1)[0],code);
    }
    return slots;
  }
  // Switch geometry in place so a visibility change cannot orphan the
  // captured key, active editor or field selection. Both use the ANSI rows.
  function compactGrid(grid,caps,compact){
    if(grid.hasAttribute('data-compact')===compact)return;
    grid.toggleAttribute('data-compact',compact);
    grid.style.setProperty('--cb-units',compact?10:width);
    const rowOf=code=>caps.get(code).cap.parentElement;
    rowOf(compact?'Space':'Digit1').append(caps.get('Backspace').cap);
    for(const key of rows.flat()){
      const {code}=key;if(!essentials.has(code))continue;
      const x=code==='Space'?1.75:code==='Backspace'?8:key.x-1.5;
      const cap=caps.get(code).cap;
      cap.style.setProperty('--cb-face-x',compact?x:key.x);
      cap.style.setProperty('--cb-face-width',compact&&code==='Space'?6:key.width);
    }
  }
  // A cropped instance uses real caps, with no invisible keys between commands.
  function surface(doc,only){
    const append=(parent,cls)=>{
      const node=doc.createElement('div');node.className=cls;parent.append(node);return node;
    };
    const panel=doc.createElement('section');panel.className='command-board';panel.tabIndex=-1;
    const inputs=append(panel,'cb-inputs'),grid=append(inputs,'cb-grid');
    const caps=buildGrid(grid,only);
    if(only)panel.dataset.trim=Array.isArray(only)?only.join(' '):only;
    return {panel,inputs,grid,caps};
  }
  function buildGrid(grid,only) {
    const doc=grid.ownerDocument;
    const createElement=(tag,cls)=>Object.assign(doc.createElement(tag),{className:cls});
    const packed=Array.isArray(only);
    const selected=only&&new Set(packed?only:[only]);
    const first=selected&&rows.flat().find(key=>selected.has(key.code));
    if(selected&&(!first||selected.has('Escape')||selected.size!==rows.flat().filter(key=>selected.has(key.code)).length))
      throw Error('Unknown keyboard key.');
    grid.style.setProperty('--cb-units',first?first.width:width);
    if(packed)grid.dataset.packed='';
    const caps=new Map();
    for(const keys of rows) {
      if(selected&&!keys.some(key=>selected.has(key.code)))continue;
      const row=createElement('div','cb-row');
      for(const physicalKey of keys) {
        if(selected&&!selected.has(physicalKey.code))continue;
        const {code,label,x,width}=physicalKey;
        const cap=createElement('button','cb-key');
        cap.type='button';
        cap.dataset.code=code;
        if(code==='Escape'){cap.disabled=true;cap.hidden=true;}
        if(width>1)cap.dataset.profile='wide';
        cap.style.setProperty('--cb-x',first?0:x);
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

  // Controls in the spacebar gutter act on the keyboard and active field.
  // They have no key code and never synthesize a game key.
  function controls(grid,adjust,expand){
    const doc=grid.ownerDocument,bar=doc.createElement('div');
    bar.className='cb-inline';grid.append(bar);
    function action(label,icon,run){
      const button=doc.createElement('button');
      button.type='button';button.title=label;button.textContent=icon;
      button.setAttribute('aria-label',label);
      button.addEventListener('pointerdown',e=>e.preventDefault());
      button.addEventListener('click',e=>{
        if(button.dataset.qkey||button.hidden||bar.hidden)return;
        e.stopPropagation?.();run();
      });
      bar.append(button);return button;
    }
    const place=adjust&&action('Move or resize keyboard','▦',adjust);
    let erase,accept,symbols,removeText,submit;
    if(place)place.dataset.adjust='';
    return (visible,remove,done,field=false,small=true,canExpand=false)=>{
      bar.hidden=!visible;removeText=remove;submit=done;
      bar.toggleAttribute('data-entry',!!remove);
      if(place)place.hidden=!visible;
      if(canExpand&&expand&&!symbols){
        symbols=action('Show large keyboard','123',expand);
        symbols.dataset.symbols='';
      }
      if(symbols){
        symbols.hidden=!visible||!remove||!canExpand;
        symbols.textContent=small?'123':'ABC';
        symbols.title=small?'Show large keyboard':'Use compact keyboard';
        symbols.setAttribute('aria-label',symbols.title);
      }
      if(remove&&!erase){
        erase=action('Erase previous character','×',()=>removeText?.());
        accept=action('Confirm entry','✓',()=>submit?.());
      }
      if(erase){
        erase.hidden=accept.hidden=!visible||!remove;
        erase.dataset.edit='Erase';accept.dataset.edit='Enter';
        if(field){erase.dataset.qkey='Erase';accept.dataset.qkey='Enter';}
        else {delete erase.dataset.qkey;delete accept.dataset.qkey;}
      }
    };
  }

  // The hosted app may mount before its native port arrives. A connected
  // physical keyboard does not decide which caps fit on the phone screen.
  function phone(win=window){
    const agent=win.navigator;
    return !!win.maxAndroid || agent?.userAgentData?.mobile===true ||
      /\b(?:Android|iPhone|iPod)\b/.test(agent?.userAgent??'');
  }
  function defaultBox(w,h,old={}) {
    const scale=({small:.72,normal:1,large:1.28})[old.size]||1;
    const clearance=Math.max(h*.15,h*.1+36);
    const available=phone()&&!old.size?Math.max(w*.9,w-12):w*.9;
    const width=Math.min(800,available)*scale, height=Math.min(250,h-clearance-12)*scale;
    return {width,height,left:(w-width)*(old.x??.5),top:(h-height-clearance)*(old.y??1)};
  }
  return {rows,width,keycapFace,buildGrid,surface,compactGrid,project,essentials,icons,controls,punctuation,fieldKey,phone,defaultBox};
})();
