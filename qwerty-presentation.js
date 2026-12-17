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
  const hardwareRows = [
    [...group(0, [['Escape','Esc']]), ...group(2, functions(1)), ...group(6.5, functions(5)),
      ...group(11, functions(9)), ...group(15.5, [['PrintScreen','PrtSc'],['ScrollLock','ScrLk'],['Pause','Pause']])],
    [...group(0, [['Backquote','~'], ...Array.from('1234567890', digit => ['Digit'+digit, digit]),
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
  // Shared by the board, child pages, the layout editor and cropped widgets.
  function keyLegend(doc,{code,label}){
    const legend=doc.createElement('kbd');
    if(code==='Space'||code==='ShiftLeft'||code==='ShiftRight'){
      legend.dataset.symbol=code==='Space'?'space':'shift';
      legend.textContent=shortGlyph[code];
      legend.setAttribute('aria-label',label);
    }else{
      legend.textContent=label;
      if(label.length>1)legend.dataset.word='';
      if(shortGlyph[code])legend.dataset.short=shortGlyph[code];
    }
    return legend;
  }
  const punctuation={Backquote:['`','~'],Minus:['-','_'],Equal:['=','+'],BracketLeft:['[','{'],BracketRight:[']','}'],Backslash:['\\','|'],Semicolon:[';',':'],Quote:["'",'"'],Comma:[',','<'],Period:['.','>'],Slash:['/','?']};
  function fieldKey(code){
    if(code==='Backspace')return 'Erase';
    if(code.startsWith('Key'))return code.slice(3).toLowerCase();
    if(code.startsWith('Digit'))return code.slice(5);
    if(punctuation[code])return punctuation[code][0];
    if(/^(Shift|Control|Alt)(Left|Right)$/.test(code))return code.replace(/(Left|Right)$/,'');
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','Delete','Space','Enter','Tab','CapsLock'].includes(code))return code;
  }

  // Preserve the source codes of hardware bindings and saved layouts. The
  // five-row keyboard ends at the main block. Every surviving cap keeps x/w.
  const width=15;
  const rows=hardwareRows.slice(1).map(row=>row.filter(key=>
    key.x<width&&!['MetaLeft','AltRight','MetaRight','ContextMenu','ControlRight'].includes(key.code)));
  const visible=new Set(rows.flat().map(key=>key.code));
  const alphabet=rows.flat().filter(key=>/^Key[A-Z]$/.test(key.code)).map(key=>key.code);
  const essentials=new Set([...alphabet,'Space','Backspace']);
  // Earlier saved layouts retain these exact menu IDs. Keep their records
  // intact, but never paint them as editable or launchable shortcuts.
  const retiredBindings=new Set(['app.demo','app.page.settings.demo','app.page.settings.take-control',
    'app.page.session.demo-mode','app.page.world.demo-mode','app.page.menu.return-to-title-demo']);
  const retiredBinding=id=>retiredBindings.has(id);
  const icons={
    'board.apps':'Menu','board.search':'⚲','board.back':'↶','board.remap':'⇄','board.tasks':'☰',
    'board.reformat':'⇅','board.layout':'▤','board.grid':'▦','board.keyboard':'⌨','board.typing':'✓',
    'board.bumper':'▬','board.menu-remap':'⇆','board.play-remap':'↔','board.menu-layouts':'▥',
    'board.play-layouts':'▧','board.movement-keys':'⇧','board.movement-stick':'⊙',
    'board.movement-both':'⊕','board.sort-name':'AZ','board.sort-type':'≡',
    'board.prev-page':'◀','board.next-page':'▶','board.extended':'⌨','board.key-layouts':'▤',
    'play.up':'↑','play.left':'←','play.down':'↓','play.right':'→','play.jump':'Jump','play.warp':'↗',
    'play.zoomIn':'+','play.zoomOut':'−','play.camera':'◉','play.mapFocus':'Map','play.mapVisibility':'◫',
    'play.use':'Use','play.recall':'↙','play.previous':'◀','play.next':'▶','play.switchMode':'⇋',
    'play.grab':'∩','play.fire':'✦','play.shoot':'◎',
    'app.camera':'◉','app.minimap':'◇','app.settings':'⚙','app.car':'▰','app.comma':'≋',
    'play.dash':'Dash','play.dive':'Dive','play.launch':'▷','play.crawl':'⇣','play.clutch':'⏸',
    'app.car.visit':'▰','app.online':'◎','app.cabinets':'▥','app.screens':'▣',
    'app.text-world':'Aa','app.spatial-chat':'…','app.world':'⊕','app.game-museum':'▥',
    'app.spiral-boards':'↻','app.portal-network':'⇌','app.plate-editor':'✎',
    'app.keyboard':'⌘','app.plate':'↰','app.immersion':'↩','app.axiom-gauge':'Δ','app.textme':'T',
    'app.housing':'⌂','app.engine-tutorial':'?','app.resume':'▶','app.status':'i','app.graphics':'◩',
    'app.look-lock':'⊙','app.scope':'⊚','app.local-play':'⌂','app.courtyard-tour':'↺',
    'app.car-store':'$','app.copy-evidence':'▣','app.snapshots':'▤','app.inspect-geometry':'◫'
  };
  // Hiding a slot must not change the shape, row or position of another cap.
  function compactGrid(grid,caps,compact){
    grid.toggleAttribute('data-compact',compact);
  }
  // A cropped instance uses real caps, with no invisible keys between commands.
  function surface(doc,only,keepSlots=false){
    const append=(parent,cls)=>{
      const node=doc.createElement('div');node.className=cls;parent.append(node);return node;
    };
    const panel=doc.createElement('section');panel.className='command-board';panel.tabIndex=-1;
    const inputs=append(panel,'cb-inputs'),grid=append(inputs,'cb-grid');
    const caps=buildGrid(grid,only,keepSlots);
    if(only)panel.dataset.trim=Array.isArray(only)?only.join(' '):only;
    return {panel,inputs,grid,caps};
  }
  function buildGrid(grid,only,keepSlots=false) {
    const doc=grid.ownerDocument;
    const createElement=(tag,cls)=>Object.assign(doc.createElement(tag),{className:cls});
    const packed=Array.isArray(only)&&!keepSlots;
    const selected=only&&new Set(Array.isArray(only)?only:[only]);
    const first=selected&&rows.flat().find(key=>selected.has(key.code));
    if(selected&&(!first||selected.has('Escape')||selected.size!==rows.flat().filter(key=>selected.has(key.code)).length))
      throw Error('Unknown keyboard key.');
    grid.style.setProperty('--cb-units',first&&!keepSlots?first.width:width);
    if(packed)grid.dataset.packed='';
    const caps=new Map();
    for(const keys of rows) {
      if(selected&&!keepSlots&&!keys.some(key=>selected.has(key.code)))continue;
      const row=createElement('div','cb-row');
      for(const physicalKey of keys) {
        if(selected&&!selected.has(physicalKey.code))continue;
        const {code,label,x,width}=physicalKey;
        const cap=createElement('button','cb-key');
        cap.type='button';
        cap.dataset.code=code;
        if(width>1)cap.dataset.profile='wide';
        cap.style.setProperty('--cb-x',first&&!keepSlots?0:x);
        cap.style.setProperty('--cb-width',width);
        const legend=keyLegend(doc,physicalKey);
        const name=createElement('span','cb-key-name');
        cap.append(legend,name,keycapFace(doc));
        row.append(cap);
        caps.set(code,{cap,name});
      }
      grid.append(row);
    }
    return caps;
  }

  // The auxiliary typing face uses the same caps as the active field.
  function controls(grid,expand){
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
    let symbols;
    return (visible,small=true)=>{
      bar.hidden=!visible;
      if(visible&&expand&&!symbols){
        symbols=action('Show large keyboard','123',expand);
        symbols.dataset.symbols='';
      }
      if(symbols){
        symbols.hidden=!visible;
        symbols.textContent=small?'123':'ABC';
        symbols.title=small?'Show large keyboard':'Use compact keyboard';
        symbols.setAttribute('aria-label',symbols.title);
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
  return {rows,hardwareRows,visible,width,keycapFace,keyLegend,buildGrid,surface,compactGrid,essentials,icons,controls,punctuation,fieldKey,phone,defaultBox,retiredBinding};
})();
