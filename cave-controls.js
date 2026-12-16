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
let caveBoard;
const isActive = () => (immersionEntry ? !document.body.classList.contains('paused') : document.body.classList.contains('launched')) &&
    !document.body.classList.contains('playing') && !document.body.classList.contains('loading-game') &&
    !document.hidden && !pageSuspended;
function entryActions() {
    const actions = [];
    const entry = immersionEntry && document.getElementById('immersion-prompt');
    if (entry) actions.push({id:'cave.play',code:'Enter',label:'Enter World’s Fastest',run:()=>entry.click()});
    const textWorld = immersionEntry && document.getElementById('enter-text-world');
    if (textWorld) actions.push({id:'cave.text-world',label:'Text view',run:()=>textWorld.click()});
    if (immersionEntry) {
        actions.push(
            {id:'cave.mouse',code:'KeyM',label:'Mouse',run:()=>window.dispatchEvent(new Event('max:toggle-pointer'))},
            {id:'cave.bar',code:'KeyB',label:'Pin or unpin bumper',run:()=>window.dispatchEvent(new Event('max:toggle-bumper-lock'))}
        );
    }
    return actions;
}
function connectCaveKeyboard(rawActions) {
    if (!window.MAXCommandBoard || caveBoard) return;
    caveBoard = window.MAXCommandBoard.create({
        root:document.getElementById('shell-overlay'),canvas:caveCanvas,mode:'cave',
        isActive,rawActions,readContext:()=>({id:'cave',keys:[]}),
        onKeyboardChange:visible=>{
            document.body.classList.toggle('qwerty-visible',visible);
            document.body.classList.toggle('game-keyboard-visible',visible);
        }
    });
    document.addEventListener('shellkeyboardtoggle',event=>{
        if (!isActive()) return;
        event.preventDefault();
        caveBoard.toggleMenu();
    });
    document.addEventListener('shellcontrollayout',()=>{if(isActive())caveBoard.openLayout();});
    const sync = () => { if (isActive()) caveBoard.refresh(true); else caveBoard.suspend(); };
    document.addEventListener('shellstatechange',sync);
    document.addEventListener('visibilitychange',sync);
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

        // On the title the four objects surround one axis. The cube and
        // pyramid flank the selection instead of stacking on the same ray.
        const CAROUSEL_RADIUS = immersionEntry ? 9 : 4;
        const ANGLE_STEP = immersionEntry ? 2 * Math.PI / 4 : Math.PI / 5;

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

        // Keep the original twelve-sided cave and light. Carry the wall
        // behind the title, so the open end recedes past the four objects.
        function caveWall(title) {
            const segments = 12, vertices = [], faces = [], light = [];
            const rings = title
                ? [[25,20,1], [-7,21,1.25], [-16,20,1], [-24,16,.62], [-35,13,.29], [-50,9,.06]]
                : [[25,20,1], [-25,20,1]];
            // Stable facets on a return to the title. A moving camera sees
            // the same wall from a different angle.
            let state = 7083;
            const sample = () => title ? ((state = (Math.imul(state,1664525)+1013904223)>>>0)/4294967296) : Math.random();
            for (const [j,[depth,radius,level]] of rings.entries()) {
                for (let i = 0; i < segments; i++) {
                    const angle = (i + (title && j%2 ? .37 : 0)) * Math.PI * 2 / segments;
                    const x = Math.cos(angle)*radius*(1+.2*sample());
                    const y = Math.sin(angle)*radius*(1+.2*sample());
                    vertices.push(x,y,depth+(sample()-.5)*5);
                    const shade = title ? level*(.64+.72*sample()) : 1;
                    light.push(shade,shade,shade);
                    if (!j) continue;
                    const a = j*segments+i, b = j*segments+(i+1)%segments;
                    faces.push(a,a-segments,b, b,a-segments,b-segments);
                }
            }
            const center=vertices.length/3;
            vertices.push(0,0,25);light.push(1,1,1);
            for(let i=0;i<segments;i++)faces.push((i+1)%segments,i,center);
            const wall = new THREE.BufferGeometry();
            wall.setIndex(faces);
            wall.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
            if(title)wall.setAttribute('color', new THREE.Float32BufferAttribute(light,3));
            wall.computeVertexNormals();
            if (!title) return wall;
            const flat=wall.toNonIndexed();
            wall.dispose();
            const shade=flat.getAttribute('color');
            for(let i=0;i<shade.count;i+=3){
                const value=(shade.getX(i)+shade.getX(i+1)+shade.getX(i+2))/3*(.68+.64*sample());
                for(let j=i;j<i+3;j++)shade.setXYZ(j,value,value,value);
            }
            return flat;
        }
        const caveGeometry = caveWall(immersionEntry);
        const caveMaterial = new THREE.MeshStandardMaterial({color:0x223366,flatShading:true,side:THREE.FrontSide,vertexColors:immersionEntry});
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

        // A one-device-pixel WebGL line nearly disappears on a dense
        // display. Keep all 32 projected edges in one indexed draw.
        function titleEdges(lines) {
            const points = lines.geometry.getAttribute('position');
            const edges = lines.geometry.getIndex().array;
            const vertices = [], faces = [];
            const up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3(1, 0, 0);
            for (let i = 0; i < edges.length; i += 2) {
                const a = new THREE.Vector3().fromBufferAttribute(points, edges[i]);
                const b = new THREE.Vector3().fromBufferAttribute(points, edges[i+1]);
                const axis = b.clone().sub(a).normalize();
                const u = axis.clone().cross(Math.abs(axis.y) > .9 ? right : up).normalize();
                const v = axis.clone().cross(u);
                const first = vertices.length / 3;
                for (let j = 0; j < 6; j++) {
                    const t = j * Math.PI / 3;
                    const r = u.clone().multiplyScalar(.010 * Math.cos(t)).addScaledVector(v, .010 * Math.sin(t));
                    const p = a.clone().add(r), q = b.clone().add(r);
                    vertices.push(p.x, p.y, p.z, q.x, q.y, q.z);
                    const s = first + j * 2, n = first + (j + 1) % 6 * 2;
                    faces.push(s, n, s+1, s+1, n, n+1);
                }
            }
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
            geometry.setIndex(faces);
            const material = new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: .92});
            material.userData.baseOpacity = .92;
            return new THREE.Mesh(geometry, material);
        }
        function createArtifacts() {
            const totalAngle = (shapeCatalog.length - 1) * ANGLE_STEP;
            const startAngle = immersionEntry ? -initialArtifact * ANGLE_STEP : -totalAngle / 2;
            shapeCatalog.forEach((shapeDef, index) => {
                const artifact = shapeDef.generator();
                artifact.name = shapeDef.name;
                const angle = startAngle + index * ANGLE_STEP;
                artifact.position.set(CAROUSEL_RADIUS * Math.sin(angle), 0, CAROUSEL_RADIUS * Math.cos(angle) - (immersionEntry ? 0 : CAROUSEL_RADIUS));
                if (immersionEntry) {
                    artifact.rotation.set(0.27, 0.42, 0);
                    for (const part of artifact.children) {
                        if (part.isLineSegments) part.material.opacity = part.material.userData.baseOpacity = .92;
                        else if (part.isMesh && part.material.visible) part.material.opacity = part.material.userData.baseOpacity = .65;
                    }
                    if (index === initialArtifact) {
                        const lines = artifact.children.find(child => child.isLineSegments);
                        artifact.add(titleEdges(lines));
                        artifact.remove(lines);
                        lines.geometry.dispose();
                        lines.material.dispose();
                    }
                }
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
            if (immersionEntry) frameTitle();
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
            if (changed && immersionEntry) frameTitle();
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

        function frameTitle() {
            const w=window.innerWidth,h=window.innerHeight;
            // Move the projection, not the canvas. The touch ray still
            // passes through the visible wire and diagnostics keep full HUD space.
            if (immersionEntry && !diagnosticsVisible && cameraMode==='bob' && w && h) {
                // Allow the two outer shapes to clear the screen edge
                // on a narrow phone, including the camera's lateral sway.
                const fit = Math.min(1, .84 * Math.max(1, w/h));
                camera.setViewOffset(w*fit,h*fit,w*(fit-1)/2,
                    h*(fit-1)/2 + Math.round(Math.min(w,h)*.085),w,h);
            } else camera.clearViewOffset();
        }
        function onWindowResize() {
            const width = window.innerWidth;
            const height = window.innerHeight;
            if (!width || !height) return;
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
            frameTitle();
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
                const title = immersionEntry && !diagnosticsVisible;
                cameraRig.position.x = Math.sin(elapsedTime * 0.2) * (title ? .28 : 1.5);
                cameraRig.position.y = Math.cos(elapsedTime * 0.3) * (title ? .18 : 1.0);
                cameraRig.position.z = 5;
                camera.lookAt(0,0,0);
                if (immersionEntry) artifactGroup.position.z = -CAROUSEL_RADIUS * artifactGroup.scale.z;
                const targetAngle = (initialArtifact - targetArtifactIndex) * ANGLE_STEP;
                targetQuaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), targetAngle);
                artifactGroup.quaternion.slerp(targetQuaternion, 0.05);
                artifacts.forEach((artifact, index) => {
                    const isSelected = (index === targetArtifactIndex);
                    const targetScale = isSelected ? 1.1 : title ? 1.22 : 0.8;
                    artifact.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.1);
                    artifact.children.forEach(child => {
                        if (child.material?.userData) {
                            const baseOpacity = child.material.userData.baseOpacity ?? 0.1;
                            const targetOpacity = isSelected ? baseOpacity : baseOpacity * (title ? 0.78 : 0.5);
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
