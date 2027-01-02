// Complete recovered historical controls; shell owns launch/pause.
(() => {
const immersionEntry = document.body.classList.contains('immersive-entry');
const caveCanvas = document.getElementById('nexus-canvas');
// A presentation hint only. The fragment never grants a native capability.
const desktopHint = window === window.top && location.origin === 'https://backupstrats.com' &&
    location.pathname === '/' && /^#max-desktop=(0|2160|4320)$/.exec(location.hash);
const desktopHeight = desktopHint ? Number(desktopHint[1]) : window.maxDesktopIntroHeight;
const desktop = immersionEntry && [0,2160,4320].includes(desktopHeight);
let pageSuspended = false;
let phoneParked=null;
let caveBoard;
const isActive = () => (immersionEntry ? !document.body.classList.contains('paused') : document.body.classList.contains('launched')) &&
    !document.body.classList.contains('playing') && !document.body.classList.contains('loading-game') &&
    !document.hidden && !pageSuspended && !phoneParked;
// One command in the existing entry keyboard; only a native host capability
// (not a user-agent or URL fragment) permits phone access.
let phoneVisit=0;
function openPhoneControl(){
    const visit=++phoneVisit;
    const native=window.maxWindowsPhone;
    const valid=()=>visit===phoneVisit && caveBoard?.pageId==='max-phone-control' && isActive();
    const item=(id,label,run)=>({id,label,run});
    const close=()=>{++phoneVisit;caveBoard?.close();};
    let selectedPhones=[];
    const show=(description,items=[])=>{
        const field=document.createElement('input');
        field.type='text';field.readOnly=true;field.className='cb-search';field.value=description;
        field.setAttribute('aria-label','Phone connection status');
        caveBoard?.openPage({id:'max-phone-control',title:'Connect to Phone',description,field,
            items:[...items,item('return','Back',close)],back:close});
    };
    if(!native||typeof native.request!=='function'){
        show('Only available on the Windows binary.');
        return;
    }
    show('Detecting Android phones…');
    Promise.resolve().then(()=>native.request('devices')).then(result=>{
        if(!valid())return;
        if(result?.state!=='ready'){
            const descriptions={'no-device':'No Android phone detected.','authorization-required':'Android detected. Authorize USB debugging on the phone.',
                'error':result?.message||'Phone detection error.'};
            show(descriptions[result?.state]||'Phone connection unavailable.',[item('refresh','Refresh phones',openPhoneControl)]);
            return;
        }
        const devices=Array.isArray(result.devices)?result.devices.filter(d=>/^[a-f0-9]{32}$/.test(d.id)&&typeof d.label==='string'):[];
        selectedPhones=devices;
        show(devices.length?'Choose a phone.':'No Android phone detected.',[
            ...devices.map((device,index)=>item('phone-'+index,device.label,()=>choose(device))),
            item('refresh','Refresh phones',openPhoneControl),item('console','MAX Console',consoleEntry)]);
    }).catch(error=>{if(valid())show(error.message,[item('refresh','Refresh phones',openPhoneControl)]);});
    function consoleEntry(){
        const field=document.createElement('input');
        field.type='text';field.className='cb-search';field.autocomplete='off';
        field.placeholder='phone devices | phone connect 1 | phone external 1';
        field.setAttribute('aria-label','MAX Console phone command');
        const submit=()=>{
            const command=field.value.trim().toLowerCase();
            if(command==='phone devices')return openPhoneControl();
            const match=/^phone (connect|external) ([1-9][0-9]?)$/.exec(command);
            const device=match&&selectedPhones[Number(match[2])-1];
            if(device)return launch(match[1]==='connect'?'embed':'external',device);
            show('Unknown or unavailable phone command.',[item('console','MAX Console',consoleEntry),item('phones','Other phones',openPhoneControl)]);
        };
        caveBoard?.openPage({id:'max-phone-control',title:'MAX Console',field,items:[item('run','Run phone command',submit)],back:openPhoneControl});
        caveBoard?.openField(field,openPhoneControl,submit);
    }
    function choose(device){
        show(device.label,[
            item('view','View phone',()=>launch('view',device)),
            // Keep the saved key ID; connecting no longer changes window mode.
            item('full','Connect and control',()=>launch('embed',device)),
            item('external','Control with standalone screen copy',()=>launch('external',device)),
            item('phones','Other phones',openPhoneControl)]);
    }
    async function launch(mode,device){
        show('Connecting to '+device.label+'…');
        try{
            const result=await native.request(mode+':'+device.id);
            if(!valid())return;
            if(result?.state==='embedded'||result?.state==='external')show('Phone display opened.',[
                item('stop','Stop phone display',async()=>{await native.request('stop');if(valid())openPhoneControl();}),
                item('phones','Other phones',openPhoneControl)]);
            else show(result?.message||(result?.state==='cancelled'?'Connection cancelled.':'Phone connection unavailable.'),[item('phones','Other phones',openPhoneControl)]);
        }catch(error){if(valid())show(error.message,[item('phones','Other phones',openPhoneControl)]);}
    }
}
function entryActions() {
    const actions = [];
    const textWorld = immersionEntry && document.getElementById('enter-text-world');
    if (textWorld) actions.push({id:'cave.text-world',label:'Text world',run:()=>textWorld.click()});
    if (immersionEntry) {
        actions.push({id:'cave.phone-control',label:'Connect to Phone',run:openPhoneControl});
        actions.push(
            {id:'cave.mouse',code:'KeyM',label:'Mouse',run:()=>window.dispatchEvent(new Event('max:toggle-pointer'))},
            {id:'cave.bar',code:'KeyB',label:'Pin or unpin bumper',run:()=>window.dispatchEvent(new Event('max:toggle-bumper-lock'))}
        );
    }
    return actions;
}
// The early HTML title button remains the latch and animation anchor. Once
// the real keyboard is ready, only its separately cropped canonical Space
// is visible; no action is assigned to Space on the ordinary title board.
function connectEntrySpace(root) {
    const title = immersionEntry && document.getElementById('immersion-prompt');
    if (!title || !window.MAXKeyboardLayout || !window.MAXCommandBoard.spawnTrimmed) return ()=>{};
    const entry=window.MAXCommandBoard.spawnTrimmed(root,'Space');
    entry.panel.dataset.entrySpace='';
    entry.panel.setAttribute('aria-label','Initiate Immersion');
    const action={id:'cave.play',code:'Space',label:'INITIATE IMMERSION',run:()=>{if(title.enter)title.enter();else title.click();}};
    const key=entry.panel.querySelector('[data-code=Space]');
    document.body.classList.add('entry-space-managed');
    const space=window.MAXKeyboardLayout.rows.flat().find(key=>key.code==='Space');
    const mainBoard=root.querySelector('.command-board');
    function dock(){
        if(entry.panel.hidden || entry.panel.parentElement!==root)return;
        const width=window.innerWidth,height=window.innerHeight;
        const ref=window.MAXKeyboardLayout.defaultBox(width,height);
        const unit=Math.min(ref.height/window.MAXKeyboardLayout.rows.length,(width-24)/space.width);
        const w=space.width*unit,h=unit,left=(width-w)/2;
        let top=height*.68-h/2;
        for(const node of [mainBoard,root.querySelector('.cave-bumper')]){
            if(!node||node.hidden)continue;
            const b=node.getBoundingClientRect();
            if(b.width&&top+h>b.top&&top<b.bottom&&left+w>b.left&&left<b.right)
                top=b.top>=h+8?b.top-h-8:Math.min(height-h,b.bottom+8);
        }
        Object.assign(entry.panel.style,{width:w+'px',height:h+'px',left:left+'px',top:Math.max(0,top)+'px'});
    }
    function sync(){
        const show=isActive()&&!caveBoard?.blocking&&!window.MAXCommandBoard.editing;
        entry.show(show?action:null);
        const mounted=show&&entry.panel.parentElement===root&&!entry.panel.hidden;
        document.body.classList.toggle('entry-space-ready',mounted);
        if(mounted){dock();if(document.activeElement===title)key.focus({preventScroll:true});}
    }
    if(window.ResizeObserver&&mainBoard)new ResizeObserver(dock).observe(mainBoard);
    if(window.MutationObserver&&mainBoard)new MutationObserver(dock).observe(mainBoard,{attributes:true,attributeFilter:['hidden','style']});
    window.addEventListener('resize',dock);
    window.addEventListener('max:bumper-layout',dock);
    return sync;
}
function connectCaveKeyboard(rawActions) {
    if (!window.MAXCommandBoard || caveBoard) return;
    const root=document.getElementById('shell-overlay');
    let syncEntry=()=>{};
    caveBoard = window.MAXCommandBoard.create({
        root,canvas:caveCanvas,mode:'cave',
        isActive,rawActions,readContext:()=>({id:'cave',keys:[]}),
        onKeyboardChange:visible=>{
            document.body.classList.toggle('qwerty-visible',visible);
            document.body.classList.toggle('game-keyboard-visible',visible);
            syncEntry();
        }
    });
    syncEntry=connectEntrySpace(root);
    syncEntry();
    document.addEventListener('shellkeyboardtoggle',event=>{
        if (!isActive()) return;
        event.preventDefault();
        caveBoard.toggleMenu();
    });
    document.addEventListener('shellcontrollayout',()=>{if(isActive())caveBoard.openLayout();});
    document.addEventListener('max-connect-phone',()=>{if(immersionEntry&&isActive())openPhoneControl();});
    const sync = () => { if (isActive()) caveBoard.refresh(true); else caveBoard.suspend(); syncEntry(); };
    document.addEventListener('shellstatechange',sync);
    document.addEventListener('visibilitychange',sync);
    window.addEventListener('max-phone-activity',event=>{
        const detail=event.detail;
        if(!detail||!(/^[a-f0-9]{32}$/.test(detail.requestId)))return;
        if(detail.active){caveBoard.releaseInputs();phoneParked=detail.requestId;}
        else if(phoneParked===detail.requestId){phoneParked=null;}
        else return;
        sync();
        document.dispatchEvent(new Event('shellstatechange'));
        if(!phoneParked&&caveBoard.pageId==='max-phone-control')openPhoneControl();
    });
    window.addEventListener('pagehide',()=>{pageSuspended=true;sync();});
    window.addEventListener('pageshow',()=>{pageSuspended=false;sync();});
}
try {
const scene = new THREE.Scene();
        const options = {canvas:caveCanvas,antialias:true};
        if (desktop) {
            options.powerPreference = 'high-performance';
            try {
                const saved = localStorage.getItem('max.world.gpu-preference.v1');
                if (['default','low-power'].includes(saved)) options.powerPreference = saved;
            } catch {}
        }
        const renderer = new THREE.WebGLRenderer(options);
        const BASE_FOV = 75;
        let selectedFov = BASE_FOV;
        const camera = new THREE.PerspectiveCamera(BASE_FOV, window.innerWidth / window.innerHeight, 0.1, 1000);
        const clock = new THREE.Clock(false);
        let frame = null;
        let entrance = null;
        
        // The existing shell owns the one canvas.
        camera.rotation.order = 'YXZ';

        const cameraRig = new THREE.Group();
        scene.add(cameraRig);
        cameraRig.add(camera);

        const artifactGroup = new THREE.Group();
        artifactGroup.scale.setScalar(0.8);
        scene.add(artifactGroup);

        const hudGroup = new THREE.Group();
        camera.add(hudGroup);
        hudGroup.position.set(0, 0, -5);

        const bobControls = new THREE.Group();
        hudGroup.add(bobControls);

        const freecamControls = new THREE.Group();
        hudGroup.add(freecamControls);
        freecamControls.visible = false;
        
        let advancedProtocolsLoaded = false;
        let cameraMode = 'bob';
        let FREECAM_SPEED = 5.0;
        let SENSITIVITY_LOOK = 0.002;
        let artifacts = [];
        let targetArtifactIndex = 0;
        let diagnosticsVisible = !immersionEntry;
        const targetQuaternion = new THREE.Quaternion();
        let swipeHandle;

        const CAROUSEL_RADIUS = 4;
        const ANGLE_STEP = Math.PI / 5;

        const colorPalette = {
            neutral: new THREE.Color(0x555555),
            mode: new THREE.Color(0x303060),
            parameter: new THREE.Color(0x603030),
            confirm: new THREE.Color(0x306030)
        };

        const ambientLight = new THREE.AmbientLight(0x404080, 2);
        scene.add(ambientLight);
        const pointLight = new THREE.PointLight(0xFF0000, 1.5, 50);
        artifactGroup.add(pointLight);

        const caveGeometry = new THREE.BufferGeometry();
        const caveVertices = [];
        const radius = 20, depth = 50, segments = 12;
        for (let i = 0; i < segments; i++) {
            const angle = (i / segments) * Math.PI * 2;
            caveVertices.push(Math.cos(angle)*radius*(1+Math.random()*0.2), Math.sin(angle)*radius*(1+Math.random()*0.2), -depth/2 + (Math.random()-0.5)*5);
            caveVertices.push(Math.cos(angle)*radius*(1+Math.random()*0.2), Math.sin(angle)*radius*(1+Math.random()*0.2), depth/2 + (Math.random()-0.5)*5);
        }
        caveVertices.push(0, 0, depth / 2);
        const backCenterIndex = caveVertices.length / 3 - 1;
        const caveIndices = [];
        for (let i = 0; i < segments; i++) {
            const current = i * 2;
            const next = ((i + 1) % segments) * 2;
            caveIndices.push(current, current + 1, next);
            caveIndices.push(next, current + 1, next + 1);
            caveIndices.push(next + 1, current + 1, backCenterIndex);
        }
        caveGeometry.setIndex(caveIndices);
        caveGeometry.setAttribute('position', new THREE.Float32BufferAttribute(caveVertices, 3));
        caveGeometry.computeVertexNormals();
        const caveMaterial = new THREE.MeshStandardMaterial({ color: 0x223366, flatShading: true, side: THREE.FrontSide });
        const cave = new THREE.Mesh(caveGeometry, caveMaterial);
        scene.add(cave);
        
        function artifactLineMaterial() {
            const material = new THREE.LineBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.5 });
            // r128 keys the same basic shader differently for these untextured
            // lines and meshes. Match the two unused mesh defaults.
            if (THREE.REVISION === '128') {
                material.combine = THREE.MultiplyOperation;
                material.skinning = false;
            }
            material.userData.baseOpacity = 0.5;
            return material;
        }

        function createCube() {
            const group = new THREE.Group();
            const material = new THREE.MeshBasicMaterial({ color: 0xFF0000, transparent: true, opacity: 0.1, depthWrite: false });
            material.userData.baseOpacity = 0.1;
            const body = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material);
            group.add(body);
            const wireframe = new THREE.LineSegments(new THREE.EdgesGeometry(body.geometry), artifactLineMaterial());
            group.add(wireframe);
            return group;
        }

        function createSphere() {
            const group = new THREE.Group();
            const material = new THREE.MeshBasicMaterial({ color: 0x00FF00, transparent: true, opacity: 0.1, depthWrite: false });
            material.userData.baseOpacity = 0.1;
            const body = new THREE.Mesh(new THREE.SphereGeometry(1.2, 32, 16), material);
            group.add(body);
            return group;
        }

        function createPyramid() {
            const group = new THREE.Group();
            const material = new THREE.MeshBasicMaterial({ color: 0x0000FF, transparent: true, opacity: 0.1, depthWrite: false });
            material.userData.baseOpacity = 0.1;
            const body = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.5, 4), material);
            group.add(body);
            const wireframe = new THREE.LineSegments(new THREE.EdgesGeometry(body.geometry), artifactLineMaterial());
            group.add(wireframe);
            return group;
        }
        
        function createHypercube() {
            const group = new THREE.Group();
            const vertices4D = [];
            for (let i = 0; i < 16; i++) {
                vertices4D.push([(i & 1) ? 1 : -1, (i & 2) ? 1 : -1, (i & 4) ? 1 : -1, (i & 8) ? 1 : -1]);
            }
            const projectedVertices = [];
            const distance = 2;
            const scale = 1.5;
            vertices4D.forEach(v => {
                const w = v[3];
                const perspective = 1 / (distance - w);
                projectedVertices.push(new THREE.Vector3(v[0] * perspective, v[1] * perspective, v[2] * perspective).multiplyScalar(scale));
            });
            const edges = [];
            for (let i = 0; i < 16; i++) {
                for (let j = i + 1; j < 16; j++) {
                    let diffs = 0;
                    if (vertices4D[i][0] !== vertices4D[j][0]) diffs++;
                    if (vertices4D[i][1] !== vertices4D[j][1]) diffs++;
                    if (vertices4D[i][2] !== vertices4D[j][2]) diffs++;
                    if (vertices4D[i][3] !== vertices4D[j][3]) diffs++;
                    if (diffs === 1) { edges.push(i, j); }
                }
            }
            const geometry = new THREE.BufferGeometry().setFromPoints(projectedVertices);
            geometry.setIndex(edges);
            const hypercube = new THREE.LineSegments(geometry, artifactLineMaterial());
            const invisibleBodyMaterial = new THREE.MeshBasicMaterial({ visible: false });
            invisibleBodyMaterial.userData = { baseOpacity: 0.0 };
            const invisibleBody = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), invisibleBodyMaterial);
            group.add(invisibleBody);
            group.add(hypercube);
            return group;
        }
        
        const shapeCatalog = [
            { name: 'Cube', generator: createCube },
            { name: 'Sphere', generator: createSphere },
            { name: 'Pyramid', generator: createPyramid },
            { name: 'Hypercube', generator: createHypercube }
        ];
        const initialArtifact = immersionEntry ? shapeCatalog.findIndex(shape => shape.name === 'Hypercube') : 0;
        targetArtifactIndex = initialArtifact;

        function createArtifacts() {
            const totalAngle = (shapeCatalog.length - 1) * ANGLE_STEP;
            const startAngle = immersionEntry ? -initialArtifact * ANGLE_STEP : -totalAngle / 2;
            shapeCatalog.forEach((shapeDef, index) => {
                const artifact = shapeDef.generator();
                artifact.name = shapeDef.name;
                const angle = startAngle + index * ANGLE_STEP;
                artifact.position.set(CAROUSEL_RADIUS * Math.sin(angle), 0, CAROUSEL_RADIUS * Math.cos(angle) - (immersionEntry ? 0 : CAROUSEL_RADIUS));
                if (immersionEntry && index === initialArtifact) artifact.rotation.set(0.27, 0.42, 0);
                artifact.visible = true;
                artifactGroup.add(artifact);
                artifacts.push(artifact);
            });
        }
        createArtifacts();
        if (desktop) {
            // Loading the optional desktop pass never holds up a Play press.
            import('./plate/desktop-immersion.js').then(({createDesktopImmersion}) => {
                entrance = createDesktopImmersion(THREE, renderer, camera, artifacts, desktopHeight);
                caveCanvas.addEventListener('webglcontextrestored', () => {
                    if (isActive()) onWindowResize();
                    else entrance.suspend();
                });
                if (isActive()) onWindowResize();
            }).catch(error => console.warn('Desktop entrance using original rendering.',error));
        }

        function paintControl(context, text, x, y, width) {
            const painter = globalThis.MAXLocusText;
            if (painter) painter.fill(context, text, x, y, width);
            else context.fillText(text, x, y, width);
        }
        function createButton(name, labelText, position, size, targetGroup, color = colorPalette.neutral) {
            const buttonGroup = new THREE.Group();
            buttonGroup.position.copy(position);
            buttonGroup.name = name;
            targetGroup.add(buttonGroup);
            const button = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, 0.1), new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.6 }));
            buttonGroup.add(button);
            const hitbox = new THREE.Mesh(new THREE.PlaneGeometry(size.x * 1.4, size.y * 1.4), new THREE.MeshBasicMaterial({ visible: false }));
            hitbox.name = 'hitbox';
            buttonGroup.add(hitbox);
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            const font = '32px "Locus Bitmap", "Locus Text", monospace';
            context.font = font;
            canvas.width = 128;
            canvas.height = 64; 
            context.font = font;
            context.fillStyle = 'rgba(200, 200, 200, 1)';
            context.textAlign = 'center';
            context.textBaseline = 'middle';
            paintControl(context, labelText, canvas.width / 2, canvas.height / 2, canvas.width);
            const texture = new THREE.CanvasTexture(canvas);
            const labelMaterial = new THREE.MeshBasicMaterial({ map: texture, transparent: true });
            const labelGeometry = new THREE.PlaneGeometry(size.x * 0.9, size.y * 0.9);
            const labelMesh = new THREE.Mesh(labelGeometry, labelMaterial);
            labelMesh.position.z = 0.06;
            buttonGroup.add(labelMesh);
            return buttonGroup;
        }

        function createControlRow(param, labelText, yPos, targetGroup) {
            const xOffset = 0.9;
            const buttonSize = new THREE.Vector2(0.4, 0.4);
            createButton(`${param}_dec`, '-', new THREE.Vector3(xOffset, yPos, 0), buttonSize, targetGroup, colorPalette.parameter);
            createButton(`${param}_inc`, '+', new THREE.Vector3(xOffset + 0.6, yPos, 0), buttonSize, targetGroup, colorPalette.confirm);
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            const font = '32px "Locus Bitmap", "Locus Text", monospace';
            context.font = font;
            canvas.width = 200;
            canvas.height = 40; 
            context.font = font;
            context.fillStyle = 'rgba(200, 200, 200, 0.7)';
            context.textAlign = 'right';
            context.textBaseline = 'middle';
            paintControl(context, labelText, canvas.width - 5, canvas.height / 2, canvas.width - 5);
            const texture = new THREE.CanvasTexture(canvas);
            const labelMaterial = new THREE.MeshBasicMaterial({ map: texture, transparent: true });
            const labelGeometry = new THREE.PlaneGeometry(canvas.width / 100, canvas.height / 100);
            const labelMesh = new THREE.Mesh(labelGeometry, labelMaterial);
            labelMesh.position.set(-0.5, yPos, 0);
            targetGroup.add(labelMesh);
        }

        let yPos = 1.6;
        const yStep = 0.5;
        createControlRow('scale', 'SCALE', yPos, bobControls); yPos -= yStep;
        createControlRow('damping', 'DAMPING', yPos, bobControls); yPos -= yStep;
        createControlRow('intensity', 'INTENSITY', yPos, bobControls); yPos -= yStep;
        createControlRow('opacity', 'OPACITY', yPos, bobControls); yPos -= yStep;
        createControlRow('red', 'RED', yPos, bobControls); yPos -= yStep;
        createControlRow('green', 'GREEN', yPos, bobControls); yPos -= yStep;
        createControlRow('blue', 'BLUE', yPos, bobControls);
        
        const mainUiHandle = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 4), new THREE.MeshBasicMaterial({ visible: false }));
        mainUiHandle.name = 'mainUiHandle';
        mainUiHandle.position.z = -0.1;
        bobControls.add(mainUiHandle);

        const swipeBar = new THREE.Group();
        swipeBar.position.y = -2.5;
        bobControls.add(swipeBar);
        const track = new THREE.Mesh(new THREE.BoxGeometry(3, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: 0x333333 }));
        swipeBar.add(track);
        swipeHandle = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.15), new THREE.MeshBasicMaterial({ color: 0xCCCCCC }));
        swipeBar.add(swipeHandle);
        const swipeTarget = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.6), new THREE.MeshBasicMaterial({ visible: false }));
        swipeTarget.name = 'swipeTarget';
        swipeTarget.position.z = -0.05;
        swipeBar.add(swipeTarget);

        yPos = 1.3;
        createControlRow('fov', 'FOV', yPos, freecamControls); yPos -= yStep;
        createControlRow('speed', 'SPEED', yPos, freecamControls); yPos -= yStep;
        createControlRow('sensitivity', 'SENSITIVITY', yPos, freecamControls); yPos -= yStep;
        createControlRow('roll', 'ROLL', yPos, freecamControls);
        
        createButton('touch_up', 'UP', new THREE.Vector3(-0.8, -1.5, 0), new THREE.Vector2(0.8, 0.8), freecamControls, colorPalette.neutral);
        createButton('touch_down', 'DN', new THREE.Vector3(0.8, -1.5, 0), new THREE.Vector2(0.8, 0.8), freecamControls, colorPalette.neutral);

        const switchButton = createButton('mode_switch', 'MODE', new THREE.Vector3(0, 2.2, 0), new THREE.Vector2(1, 0.4), hudGroup, colorPalette.mode);
        const tutorialButton = createButton('tutorial', 'TUTORIAL', new THREE.Vector3(0, 2.2, 0), new THREE.Vector2(1.5, 0.4), hudGroup, colorPalette.mode);
        hudGroup.visible = false;
        const tutorial = new RecoveredTutorial();
        function tutorialSnapshot() { return {artifact:targetArtifactIndex,spin:spinOperations,rotation:[artifacts[targetArtifactIndex].rotation.x,artifacts[targetArtifactIndex].rotation.y],rgb:[pointLight.color.r,pointLight.color.g,pointLight.color.b],mode:cameraMode,fov:selectedFov,speed:FREECAM_SPEED,sensitivity:SENSITIVITY_LOOK,roll:camera.rotation.z,movement:movementDistance.slice(),position:[cameraRig.position.x,cameraRig.position.y,cameraRig.position.z]}; }
        function displayTutorial() {
            const el=document.getElementById('tutorialStatus');
            el.style.display='block'; el.textContent=tutorial.message();
            logToConsole(tutorial.message());
        }
        function setCameraMode(mode) {
            resetInput();
            cameraMode=mode;
            const consoleBox=document.getElementById('consoleContainer');
            consoleBox.style.left=mode==='free'?'10px':'auto';
            consoleBox.style.right=mode==='free'?'auto':'10px';
            freecamState.forward=freecamState.right=freecamState.up=0;
            if(mode==='free') {cameraRig.position.set(0,0,5);cameraRig.rotation.set(0,0,0);camera.rotation.set(0,0,0);}
            else if(document.pointerLockElement) document.exitPointerLock();
            logToConsole('// CAMERA MODE: '+mode.toUpperCase()+' //');
            caveBoard?.refresh(true);
        }
        function handleSharedHudAction(intersects) {
            const hit=intersects.find(i=>i.object.name==='hitbox' && ['tutorial','mode_switch'].includes(i.object.parent.name));
            if(!hit)return false;
            if(hit.object.parent.name==='tutorial') {
                if(cameraMode!=='bob')setCameraMode('bob');
                tutorial.start(tutorialSnapshot()); displayTutorial();
            } else setCameraMode(cameraMode==='bob'?'free':'bob');
            return true;
        }
        
        const consoleMessageQueue = [];
        let isConsoleLogging = false;

        function processConsoleQueue() {
            if (consoleMessageQueue.length === 0) { isConsoleLogging = false; return; }
            isConsoleLogging = true;
            const message = consoleMessageQueue.shift();
            const consoleDiv = document.getElementById('consoleOutput');
            const line = document.createElement('div');
            line.textContent = `> ${message}`;
            consoleDiv.appendChild(line);
            consoleDiv.scrollTop = consoleDiv.scrollHeight;
            const delay = message.length > 30 ? 350 : 150;
            setTimeout(processConsoleQueue, delay);
        }

        function logToConsole(message) {
            consoleMessageQueue.push(message);
            if (!isConsoleLogging) { processConsoleQueue(); }
            console.log(message);
        }

        function engageDiagnostic() {
            if (advancedProtocolsLoaded) return;
            logToConsole('// CONSOLE BOOT SEQUENCE INITIATED //');
            logToConsole('// DRAG SWIPE BAR TO SELECT ARTIFACT //');
            advancedProtocolsLoaded = true;
            setTimeout(() => logToConsole('PERFORMANCE MONITOR: ACTIVE'), 250);
            setTimeout(() => logToConsole('SYSTEM MODE: DIAGNOSTIC'), 500);
            setTimeout(() => {
                logToConsole('UI PROTOCOLS: ENGAGED');
            }, 750);
        }
        function showDiagnostics(visible) {
            const changed = diagnosticsVisible !== visible;
            diagnosticsVisible = visible;
            hudGroup.visible = visible;
            document.getElementById('consoleContainer').classList.toggle('visible', visible);
            if (immersionEntry) document.body.classList.toggle('cave-debug', visible);
            if (changed) caveBoard?.refresh(true);
            if (visible) engageDiagnostic();
        }

        const raycaster = new THREE.Raycaster();
        function resolveControlHit(hit) {
            const control = hit.object.parent;
            const target = control && control.children.find(child => child.name === 'hitbox' || child.name === 'swipeTarget');
            return target ? { ...hit, object: target } : hit;
        }
        const pointer = new THREE.Vector2();
        const gestures = new Map();
        const freecamState = { forward: 0, right: 0, up: 0 };
        const heldDirections = new Set();
        const keyOwners = new Map();
        function movementKey(key, source, down) {
            let owners=keyOwners.get(key);
            if(down){if(!owners){owners=new Set();keyOwners.set(key,owners)}owners.add(source)}
            else if(owners){owners.delete(source);if(!owners.size)keyOwners.delete(key)}
            if(keyOwners.has(key))heldDirections.add(key);else heldDirections.delete(key);
            syncTouchMovement();
        }
        window.addEventListener('pagehide',()=>{pageSuspended=true;syncLaunch();});
        window.addEventListener('pageshow',event=>{if(event.persisted){pageSuspended=false;syncLaunch();}});
        document.addEventListener('focusin', event => {if(event.target?.isContentEditable || ['INPUT','TEXTAREA','SELECT'].includes(event.target?.tagName))resetInput();});
        const movementDistance = [0,0,0];
        const SWIPE_THRESHOLD = 0.15;
        let spinOperations = 0;
        const artifactRotationVelocity = { x: 0, y: 0 };
        const SENSITIVITY_DRAG = 0.004;
        let params = { damping: 0.95 };
        const frameTimes = [];
        const FPS_CHECK_INTERVAL = 120;
        const FPS_TARGET = 30;
        let frameCounter = 0;
        let isAdapting = false;
        let adaptationTimer;
        let adaptationLevel = 0;
        const ADAPTATION_STEPS = [1, 0.75, 0.5];
        const warningOverlay = document.getElementById('warningOverlay');

        function checkPerformanceAndAdapt() {
            if (isAdapting || (!entrance?.enhanced && adaptationLevel >= ADAPTATION_STEPS.length - 1)) return;
            const averageDelta = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
            const currentFps = 1000 / averageDelta;
            if (currentFps < FPS_TARGET) {
                isAdapting = true;
                if (document.body.classList.contains('cave-debug')) warningOverlay.style.display = 'block';
                logToConsole(`// PROTOCOL UNSTABLE // FPS: ${currentFps.toFixed(1)} // ADAPTING...`);
                const enhanced = entrance?.enhanced;
                adaptationTimer = setTimeout(() => {
                    if (enhanced) entrance.fallback('load');
                    else adaptationLevel++;
                    if (desktop) { frameCounter = 0; frameTimes.length = 0; }
                    onWindowResize();
                    warningOverlay.style.display = 'none';
                    isAdapting = false;
                    logToConsole(`// ADAPTATION COMPLETE // NEW RENDER SCALE: ${ADAPTATION_STEPS[adaptationLevel]}`);
                }, 2500);
            }
        }
        
        function applyAccentColor(color) {
            artifactGroup.traverse(object => {
                if (object.isLineSegments && object.material.color) object.material.color.copy(color);
            });
            hudGroup.traverse(object => {
                // Tint existing text labels; keep action button fills and warning colors semantic.
                if (object.isMesh && object.material.map && object.material.color) object.material.color.copy(color);
            });
        }

        function updateAndLogParameter(param, action) {
            const step = action === 'inc' ? 1 : -1;
            const label = param.toUpperCase();
            let logMessage = "";
            switch(param) {
                case 'scale':
                    const s = artifactGroup.scale.x + step * 0.1;
                    artifactGroup.scale.setScalar(Math.max(0.1, s));
                    logMessage = `// ${label} SET TO ${artifactGroup.scale.x.toFixed(2)} //`;
                    break;
                case 'damping':
                    params.damping = Math.max(0.8, Math.min(0.995, params.damping + step * 0.01));
                    logMessage = `// ${label} SET TO ${params.damping.toFixed(3)} //`;
                    break;
                case 'intensity':
                    pointLight.intensity = Math.max(0, pointLight.intensity + step * 0.2);
                    logMessage = `// ${label} SET TO ${pointLight.intensity.toFixed(2)} //`;
                    break;
                case 'opacity':
                    const currentArtifactO = artifacts[targetArtifactIndex];
                    currentArtifactO.children.forEach(child => {
                        if (child.material?.userData) {
                            const currentBase = child.material.userData.baseOpacity ?? 0.1;
                            child.material.userData.baseOpacity = Math.max(0, Math.min(1, currentBase + step * 0.05));
                        }
                    });
                    logMessage = `// BASE OPACITY SET //`;
                    break;
                case 'red':
                    pointLight.color.r = Math.max(0, Math.min(1, pointLight.color.r + step * 0.1));
                    artifacts[targetArtifactIndex].children.forEach(child => {
                        if (child.isMesh && child.material.color) { child.material.color.r = pointLight.color.r; }
                    });
                    logMessage = `// ${label} SET TO ${pointLight.color.r.toFixed(2)} //`;
                    break;
                case 'green':
                    pointLight.color.g = Math.max(0, Math.min(1, pointLight.color.g + step * 0.1));
                     artifacts[targetArtifactIndex].children.forEach(child => {
                        if (child.isMesh && child.material.color) { child.material.color.g = pointLight.color.g; }
                    });
                    logMessage = `// ${label} SET TO ${pointLight.color.g.toFixed(2)} //`;
                    break;
                case 'blue':
                    pointLight.color.b = Math.max(0, Math.min(1, pointLight.color.b + step * 0.1));
                     artifacts[targetArtifactIndex].children.forEach(child => {
                        if (child.isMesh && child.material.color) { child.material.color.b = pointLight.color.b; }
                    });
                    logMessage = `// ${label} SET TO ${pointLight.color.b.toFixed(2)} //`;
                    break;
                case 'fov':
                    selectedFov = Math.max(30, Math.min(120, selectedFov + step * 5));
                    onWindowResize();
                    logMessage = `// ${label} SET TO ${selectedFov.toFixed(1)} //`;
                    break;
                case 'speed':
                    FREECAM_SPEED = Math.max(1, Math.min(20, FREECAM_SPEED + step * 1));
                    logMessage = `// ${label} SET TO ${FREECAM_SPEED.toFixed(2)} //`;
                    break;
                case 'sensitivity':
                    SENSITIVITY_LOOK = Math.max(0.0005, Math.min(0.005, SENSITIVITY_LOOK + step * 0.0002));
                    logMessage = `// ${label} SET TO ${SENSITIVITY_LOOK.toFixed(4)} //`;
                    break;
                case 'roll':
                    camera.rotation.z = Math.max(-Math.PI / 4, Math.min(Math.PI / 4, camera.rotation.z + step * 0.1));
                    logMessage = `// ${label} SET TO ${(camera.rotation.z / (Math.PI / 4) * 100).toFixed(0)}% //`;
                    break;
            }
            if (['red', 'green', 'blue'].includes(param)) applyAccentColor(pointLight.color);
            if (logMessage) logToConsole(logMessage);
        }

        function startGesture(event) {
            if (!isActive() || caveBoard?.visible || event.button !== 0) return;
            const {pointerId, clientX, clientY} = event;
            pointer.set(clientX / innerWidth * 2 - 1, 1 - clientY / innerHeight * 2);
            raycaster.setFromCamera(pointer, camera);
            let type, button, direction;
            if (diagnosticsVisible) {
                if (handleSharedHudAction(raycaster.intersectObjects([switchButton,tutorialButton],true).map(resolveControlHit))) return;
                const group = cameraMode === 'bob' ? bobControls : freecamControls;
                const hits = raycaster.intersectObjects(group.children,true).map(resolveControlHit);
                const hit = hits.find(item => item.object.name === 'hitbox') || hits.find(item => item.object.name === 'swipeTarget') || hits[0];
                if (hit?.object.name === 'hitbox') {
                    button = hit.object.parent;
                    if (button.name === 'touch_up' || button.name === 'touch_down') {
                        type = 'vertical';
                        direction = button.name === 'touch_up' ? 1 : -1;
                    } else {
                        const [parameter, action] = button.name.split('_');
                        updateAndLogParameter(parameter,action);
                        type = 'button';
                    }
                    button.children[0].scale.setScalar(.9);
                } else if (hit?.object.name === 'swipeTarget') type = 'swipe';
                else if (hit?.object.name === 'mainUiHandle') type = 'spin';
                else if (cameraMode === 'free') type = 'look';
            } else if (raycaster.intersectObject(artifacts[targetArtifactIndex], true).length) type = 'spin';
            if (!type) return;
            event.preventDefault();
            gestures.set(pointerId,{type,button,direction,x:clientX,y:clientY});
            try {renderer.domElement.setPointerCapture(pointerId);} catch {}
            if (type === 'spin') renderer.domElement.classList.add('grabbing');
            syncTouchMovement();
        }

        function moveGesture(event) {
            const gesture = gestures.get(event.pointerId);
            if (!gesture || !isActive()) return;
            const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
            if (gesture.type === 'swipe') {
                if (Math.abs(dx) * 2 / innerWidth <= SWIPE_THRESHOLD) return;
                targetArtifactIndex = THREE.MathUtils.clamp(targetArtifactIndex - Math.sign(dx),0,artifacts.length - 1);
                logToConsole('// ARTIFACT SELECTED: ' + shapeCatalog[targetArtifactIndex].name + ' //');
            } else if (gesture.type === 'spin') {
                if (dx || dy) spinOperations++;
                artifactRotationVelocity.y += dx * SENSITIVITY_DRAG;
                artifactRotationVelocity.x += dy * SENSITIVITY_DRAG;
            } else if (gesture.type === 'look') {
                camera.rotation.y -= dx * SENSITIVITY_LOOK;
                camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x - dy * SENSITIVITY_LOOK,-Math.PI / 2,Math.PI / 2);
            }
            gesture.x = event.clientX;
            gesture.y = event.clientY;
        }

        function endGesture(id) {
            const gesture = gestures.get(id);
            if (!gesture) return;
            gestures.delete(id);
            const remaining = [...gestures.values()];
            if (gesture.button && !remaining.some(other => other.button === gesture.button)) gesture.button.children[0].scale.setScalar(1);
            if (!remaining.some(other => other.type === 'spin')) renderer.domElement.classList.remove('grabbing');
            if (renderer.domElement.hasPointerCapture(id)) renderer.domElement.releasePointerCapture(id);
            syncTouchMovement();
        }

        function clearGestures() {
            for (const id of gestures.keys()) endGesture(id);
        }

        function syncTouchMovement() {
            freecamState.forward = Number(heldDirections.has('w')) - Number(heldDirections.has('s'));
            freecamState.right = Number(heldDirections.has('d')) - Number(heldDirections.has('a'));
            let vertical = Number(heldDirections.has('e')) - Number(heldDirections.has('q'));
            for (const gesture of gestures.values()) if (gesture.type === 'vertical') vertical += gesture.direction;
            freecamState.up = Math.sign(vertical);
        }

        function onKey(event, isDown, source = 'physical') {
            if (!isActive() && isDown) return;
            if (source === 'physical' && isDown && (event.target?.isContentEditable || ['INPUT','TEXTAREA','SELECT'].includes(event.target?.tagName))) return;
            const key = event.key.toLowerCase();
            if (immersionEntry && (key === 'm' || key === 'b')) {
                if (isDown && !event.repeat) {
                    event.preventDefault?.();
                    window.dispatchEvent(new Event(key === 'm' ? 'max:toggle-pointer' : 'max:toggle-bumper-lock'));
                }
                return;
            }
            if (immersionEntry && (key === '/' || key === 'f2')) {
                if (isDown && !event.repeat) {
                    event.preventDefault?.();
                    if (caveBoard?.visible) caveBoard.toggleFull();
                    if (cameraMode === 'free') setCameraMode('bob');
                    resetInput();
                    showDiagnostics(!diagnosticsVisible);
                }
                return;
            }
            if (immersionEntry && source !== 'physical' && isDown && key === 'enter') {
                document.getElementById('immersion-prompt')?.click();
                return;
            }
            if (!diagnosticsVisible) return;
            if (cameraMode === 'free' && ['w','s','a','d','q','e'].includes(key)) {
                movementKey(key,source,isDown); return;
            }
            if (isDown) {
                if (cameraMode === 'bob') {
                     switch (event.key) {
                        case 'ArrowLeft':
                            targetArtifactIndex = Math.max(0, targetArtifactIndex - 1);
                            logToConsole(`// ARTIFACT SELECTED: ${shapeCatalog[targetArtifactIndex].name} //`);
                            break;
                        case 'ArrowRight':
                            targetArtifactIndex = Math.min(artifacts.length - 1, targetArtifactIndex + 1);
                            logToConsole(`// ARTIFACT SELECTED: ${shapeCatalog[targetArtifactIndex].name} //`);
                            break;
                        case 'c':
                            setCameraMode('free');
                            break;
                    }
                } else {
                    switch(event.key.toLowerCase()) {
                        case 'w': freecamState.forward = 1; break;
                        case 's': freecamState.forward = -1; break;
                        case 'a': freecamState.right = -1; break;
                        case 'd': freecamState.right = 1; break;
                        case 'q': freecamState.up = -1; break;
                        case 'e': freecamState.up = 1; break;
                        case '=': updateAndLogParameter('speed', 'inc'); break;
                        case '-': updateAndLogParameter('speed', 'dec'); break;
                        case ']': updateAndLogParameter('fov', 'inc'); break;
                        case '[': updateAndLogParameter('fov', 'dec'); break;
                    }
                }
            } else {
                 if (cameraMode === 'free') {
                    switch(event.key.toLowerCase()) {
                        case 'w': case 's': freecamState.forward = 0; break;
                        case 'a': case 'd': freecamState.right = 0; break;
                        case 'q': case 'e': freecamState.up = 0; break;
                    }
                }
            }
        }

        function onWindowResize() {
            const width = window.innerWidth;
            const height = window.innerHeight;
            if (entrance && !isActive()) return;
            if (!entrance?.resize(width,height,window.devicePixelRatio)) {
                renderer.setSize(width, height);
                renderer.setPixelRatio(window.devicePixelRatio * ADAPTATION_STEPS[adaptationLevel]);
            }
            camera.aspect = width / height;
            if (camera.aspect < 1) {
                const horizontalFovInRadians = selectedFov * Math.PI / 180;
                camera.fov = 2 * Math.atan(Math.tan(horizontalFovInRadians / 2) / camera.aspect) * 180 / Math.PI;
            } else {
                camera.fov = selectedFov;
            }
            camera.updateProjectionMatrix();
            const zPos = -5;
            const h = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.abs(zPos);
            const w = h * camera.aspect;
            hudGroup.position.set(0, 0, zPos);
            const portrait = width < height;
            const unitPerPixel = 2 * h / height;
            const scale = portrait ? Math.min((width - 24) / 3.8, (height * 0.64 - 50) / 4.8) * unitPerPixel : h / Math.tan(THREE.MathUtils.degToRad(BASE_FOV / 2)) / 5;
            bobControls.scale.setScalar(scale);
            freecamControls.scale.setScalar(scale);
            const panelY = portrait ? h - 70 * unitPerPixel - 1.9 * scale : 0;
            bobControls.position.set(portrait ? 0 : -w + 2.5 * scale, panelY, 0);
            freecamControls.position.set(portrait ? 0 : w - 2.5 * scale, panelY, 0);
            const buttonScale = portrait ? Math.min(75, width / 4) * unitPerPixel : scale;
            switchButton.scale.setScalar(buttonScale);
            tutorialButton.scale.setScalar(buttonScale);
            switchButton.position.set(portrait ? -w + 55 * unitPerPixel : -w + 1.2 * scale, portrait ? h - 35 * unitPerPixel : 2.2 * scale, 0);
            tutorialButton.position.set(portrait ? w - 90 * unitPerPixel : w - 1.4 * scale, portrait ? h - 35 * unitPerPixel : 2.2 * scale, 0);
        }
        
        function animate() {
            frame = null;
            if (!isActive()) return;
            frame = requestAnimationFrame(animate);
            const delta = clock.getDelta();
            const elapsedTime = clock.getElapsedTime();
            frameTimes.push(delta * 1000);
            if (frameTimes.length > 60) frameTimes.shift();
            if ((advancedProtocolsLoaded || entrance?.enhanced) && ++frameCounter >= FPS_CHECK_INTERVAL) checkPerformanceAndAdapt();

            bobControls.visible = (cameraMode === 'bob' && !caveBoard?.visible);
            freecamControls.visible = (cameraMode === 'free' && !caveBoard?.visible);
            
            if (cameraMode === 'bob') {
                cameraRig.position.x = Math.sin(elapsedTime * 0.2) * 1.5;
                cameraRig.position.y = Math.cos(elapsedTime * 0.3) * 1.0;
                cameraRig.position.z = 5;
                camera.lookAt(0,0,0);
                if (immersionEntry) artifactGroup.position.z = -CAROUSEL_RADIUS * artifactGroup.scale.z;
                const targetAngle = (initialArtifact - targetArtifactIndex) * ANGLE_STEP;
                targetQuaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), targetAngle);
                artifactGroup.quaternion.slerp(targetQuaternion, 0.05);
                artifacts.forEach((artifact, index) => {
                    const isSelected = (index === targetArtifactIndex);
                    const targetScale = isSelected ? 1.1 : 0.8;
                    artifact.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.1);
                    artifact.children.forEach(child => {
                        if (child.material?.userData) {
                            const baseOpacity = child.material.userData.baseOpacity ?? 0.1;
                            const targetOpacity = isSelected ? baseOpacity : baseOpacity * 0.5;
                            if (Math.abs(child.material.opacity - targetOpacity) > 0.01) {
                                child.material.opacity = THREE.MathUtils.lerp(child.material.opacity, targetOpacity, 0.1);
                            }
                        }
                    });
                });
                const currentArtifact = artifacts[targetArtifactIndex];
                if (currentArtifact) {
                    currentArtifact.rotation.x += artifactRotationVelocity.x;
                    currentArtifact.rotation.y += artifactRotationVelocity.y;
                    artifactRotationVelocity.x *= params.damping;
                    artifactRotationVelocity.y *= params.damping;
                }
                if (swipeHandle) {
                    const trackWidth = 3.0;
                    const handleRange = trackWidth * 0.9;
                    const normalizedPosition = targetArtifactIndex / (artifacts.length - 1);
                    const targetX = (normalizedPosition - 0.5) * handleRange;
                    swipeHandle.position.x = THREE.MathUtils.lerp(swipeHandle.position.x, targetX, 0.1);
                }
            } else if (cameraMode === 'free') {
                const totalForward = freecamState.forward;
                const totalRight = freecamState.right;
                const totalUp = freecamState.up;
                const moveDirection = new THREE.Vector3(totalRight, 0, -totalForward);
                moveDirection.normalize().applyQuaternion(camera.quaternion);
                cameraRig.position.addScaledVector(moveDirection, FREECAM_SPEED * delta);
                cameraRig.position.y += totalUp * FREECAM_SPEED * delta;
                const actualDistance=FREECAM_SPEED*delta;
                if(totalForward)movementDistance[0]+=Math.abs(actualDistance*totalForward);
                if(totalRight)movementDistance[1]+=Math.abs(actualDistance*totalRight);
                if(totalUp)movementDistance[2]+=Math.abs(actualDistance*totalUp);
            }
            if(tutorial.observe(tutorialSnapshot()))displayTutorial();
            const wasEnhanced = entrance?.enhanced;
            if (!entrance?.draw(scene,hudGroup,delta)) {
                if (wasEnhanced && !entrance.enhanced) onWindowResize();
                renderer.render(scene, camera);
            }
        }

        onWindowResize();
        renderer.domElement.addEventListener('pointerdown',startGesture);
        renderer.domElement.addEventListener('pointermove',moveGesture);
        for (const type of ['pointerup','pointercancel','lostpointercapture']) {
            renderer.domElement.addEventListener(type,event => endGesture(event.pointerId));
        }
        window.addEventListener('resize', onWindowResize);
        function rawActions() {
            const actions = entryActions();
            function action(id,code,key,label) {
                actions.push({id:'cave.'+id,code,label,
                    down:source=>onKey({key},true,source),up:source=>onKey({key},false,source)});
            }
            if (immersionEntry) action('diagnostics','Slash','/','Diagnostics');
            if (!diagnosticsVisible) return actions;
            if (cameraMode === 'bob') {
                action('previous','ArrowLeft','ArrowLeft','Previous artifact');
                action('next','ArrowRight','ArrowRight','Next artifact');
                action('camera','KeyC','c','Free camera');
            } else {
                action('forward','KeyW','w','Forward'); action('back','KeyS','s','Back');
                action('left','KeyA','a','Left'); action('right','KeyD','d','Right');
                action('down','KeyQ','q','Descend'); action('up','KeyE','e','Ascend');
                action('faster','Equal','=','Speed up'); action('slower','Minus','-','Slow down');
                action('wider','BracketRight',']','Widen view'); action('narrower','BracketLeft','[','Narrow view');
            }
            return actions;
        }
        connectCaveKeyboard(rawActions);
        function physicalKey(event,down) {
            if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
            if (caveBoard?.blocking || caveBoard?.ownsCode?.(event.code)) return;
            onKey(event,down);
        }
        window.addEventListener('keydown',e=>physicalKey(e,true));
        window.addEventListener('keyup',e=>physicalKey(e,false));
        function resetInput() {
            clearGestures(); heldDirections.clear(); keyOwners.clear();
            freecamState.forward = freecamState.right = freecamState.up = 0;
            artifactRotationVelocity.x = artifactRotationVelocity.y = 0;
        }
        function syncLaunch() {
            if (!isActive()) {
                if (frame !== null) cancelAnimationFrame(frame);
                frame = null; clock.stop(); resetInput();
                if (desktop) {
                    clearTimeout(adaptationTimer);
                    isAdapting = false;
                    warningOverlay.style.display = 'none';
                    frameCounter = 0; frameTimes.length = 0;
                    entrance?.suspend();
                }
                if (document.pointerLockElement === renderer.domElement && document.exitPointerLock) document.exitPointerLock();
                return;
            }
            if (!immersionEntry) showDiagnostics(true);
            if (frame !== null) return;
            if (entrance) onWindowResize();
            clock.start(); animate();
        }
        window.addEventListener('blur', resetInput);
        document.addEventListener('visibilitychange', syncLaunch);
        document.addEventListener('shellstatechange', syncLaunch);
        syncLaunch();
    
} catch (error) {
    reportSceneFailure(error);
    connectCaveKeyboard(entryActions);
}
})();
