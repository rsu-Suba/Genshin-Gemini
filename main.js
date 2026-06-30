import * as THREE from 'three';

// --- CONFIGURATION ---
const WORLD_SIZE = 2000;
const TERRAIN_RESOLUTION = 2;
const WATER_LEVEL = 50;
const STAMINA_MAX = 100;
const PLAYER_MAX_HP = 1000;

const ELEMENTS = {
    PHYS: { name: 'PHYS', color: '#ffffff', hex: 0xffffff },
    ANEMO: { name: 'Anemo', color: '#98f5e1', hex: 0x98f5e1 },
    PYRO: { name: 'Pyro', color: '#ff4d00', hex: 0xff4d00 },
    CRYO: { name: 'Cryo', color: '#00f2ff', hex: 0x00f2ff },
    ELECTRO: { name: 'Electro', color: '#bc00ff', hex: 0xbc00ff },
    WET: { name: 'Wet', color: '#3399ff', hex: 0x3399ff }
};

const CHARACTERS = [
    { name: 'Traveler', element: ELEMENTS.ANEMO, color: 0x8ecae6, skillCD: 6, burstEnergy: 40 },
    { name: 'Amber', element: ELEMENTS.PYRO, color: 0xee6c4d, skillCD: 8, burstEnergy: 60 },
    { name: 'Xiangling', element: ELEMENTS.PYRO, color: 0xff4d00, skillCD: 10, burstEnergy: 80 },
    { name: 'Lisa', element: ELEMENTS.ELECTRO, color: 0xcdb4db, skillCD: 12, burstEnergy: 60 }
];

// --- INITIALIZATION ---
const canvas = document.querySelector('#game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true;
renderer.autoClear = false;

const scene = new THREE.Scene();
const skyColor = new THREE.Color(0x8ecae6);
scene.background = skyColor;
scene.fog = new THREE.FogExp2(0x8ecae6, 0.003);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const minimapCamera = new THREE.OrthographicCamera(-30, 30, 30, -30, 1, 1000);
minimapCamera.position.set(0, 100, 0);
minimapCamera.lookAt(0, 0, 0);

const mapCamera = new THREE.OrthographicCamera(-250, 250, 250, -250, 1, 1000);
mapCamera.position.set(0, 200, 0);
mapCamera.lookAt(0, 0, 0);

// --- LIGHTS ---
scene.add(new THREE.AmbientLight(0xffffff, 0.4));
const sunLight = new THREE.DirectionalLight(0xffffff, 1.4);
sunLight.position.set(100, 200, 100);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
scene.add(sunLight);
const hemiLight = new THREE.HemisphereLight(0x8ecae6, 0x445533, 0.7);
scene.add(hemiLight);

// --- TERRAIN ---
const terrainGeometry = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, TERRAIN_RESOLUTION, TERRAIN_RESOLUTION);
terrainGeometry.rotateX(-Math.PI / 2);
const vertices = terrainGeometry.attributes.position.array;
for (let i = 0; i < vertices.length; i += 3) {
    const x = vertices[i], z = vertices[i + 2];
    vertices[i+1] = (Math.sin(x*0.06) + Math.cos(z*0.06)) * 4 + (Math.sin(x*0.02) * Math.cos(z*0.02)) * 12;
}
terrainGeometry.computeVertexNormals();
const terrain = new THREE.Mesh(terrainGeometry, new THREE.MeshToonMaterial({ color: 0x7fb069 }));
terrain.receiveShadow = true;
scene.add(terrain);

function getTerrainHeight(x, z) {
    const gx = (x + WORLD_SIZE / 2) / (WORLD_SIZE / TERRAIN_RESOLUTION);
    const gz = (z + WORLD_SIZE / 2) / (WORLD_SIZE / TERRAIN_RESOLUTION);
    const ix = Math.floor(gx), iz = Math.floor(gz);
    if (ix < 0 || ix >= TERRAIN_RESOLUTION || iz < 0 || iz >= TERRAIN_RESOLUTION) return 0;
    const idx = (iz * (TERRAIN_RESOLUTION + 1) + ix) * 3 + 1;
    return vertices[idx] || 0;
}

// --- WATER ---
const waterPlane = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE), 
    new THREE.MeshToonMaterial({ color: 0x3399ff, transparent: true, opacity: 0.6 }));
waterPlane.rotation.x = -Math.PI / 2;
waterPlane.position.y = WATER_LEVEL;
scene.add(waterPlane);

const iceBridges = [];
function spawnIce(pos) {
    const ice = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 0.5, 12), new THREE.MeshToonMaterial({ color: 0xccffff, transparent: true, opacity: 0.8 }));
    ice.position.set(pos.x, WATER_LEVEL + 0.2, pos.z);
    scene.add(ice);
    iceBridges.push({ mesh: ice, time: 8 });
}

// --- CHARACTER (HUMANOID) ---
function createHumanoid(color) {
    const group = new THREE.Group();
    const mat = new THREE.MeshToonMaterial({ color });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.3), mat); torso.position.y = 1.1; group.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 12), mat); head.position.y = 1.7; group.add(head);
    const legGeo = new THREE.CylinderGeometry(0.12, 0.1, 0.7);
    const leftLeg = new THREE.Mesh(legGeo, mat); const rightLeg = new THREE.Mesh(legGeo, mat);
    const leftLegPivot = new THREE.Group(); leftLegPivot.position.set(-0.2, 0.7, 0); leftLeg.position.y = -0.35; leftLegPivot.add(leftLeg);
    const rightLegPivot = new THREE.Group(); rightLegPivot.position.set(0.2, 0.7, 0); rightLeg.position.y = -0.35; rightLegPivot.add(rightLeg);
    group.add(leftLegPivot, rightLegPivot);
    const armGeo = new THREE.CylinderGeometry(0.1, 0.08, 0.6);
    const leftArm = new THREE.Mesh(armGeo, mat); const rightArm = new THREE.Mesh(armGeo, mat);
    const leftArmPivot = new THREE.Group(); leftArmPivot.position.set(-0.4, 1.4, 0); leftArm.position.y = -0.3; leftArmPivot.add(leftArm);
    const rightArmPivot = new THREE.Group(); rightArmPivot.position.set(0.4, 1.4, 0); rightArm.position.y = -0.3; rightArmPivot.add(rightArm);
    group.add(leftArmPivot, rightArmPivot);
    return { group, leftLeg: leftLegPivot, rightLeg: rightLegPivot, leftArm: leftArmPivot, rightArm: rightArmPivot, head, torso };
}

// --- PLAYER ---
const playerGroup = new THREE.Group();
const playerHumanoid = createHumanoid(CHARACTERS[0].color);
playerGroup.add(playerHumanoid.group);
const swordGroup = new THREE.Group();
const swordMesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, 0.04), new THREE.MeshToonMaterial({ color: 0xcccccc }));
swordMesh.position.y = 0.6; swordGroup.add(swordMesh); swordGroup.position.set(0.5, 1.0, -0.2); swordGroup.rotation.x = Math.PI/2;
playerGroup.add(swordGroup);
const glider = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.2), new THREE.MeshToonMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
glider.rotation.x = -Math.PI/2; glider.position.y = 2; glider.visible = false;
playerGroup.add(glider); playerGroup.position.set(0, 10, 0); 
scene.add(playerGroup);

const companion = new THREE.Group();
companion.add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), new THREE.MeshToonMaterial({ color: 0xffffff })));
scene.add(companion);

// --- NPCs ---
const npcs = [];
const npcData = [
    { name: "Katheryne", pos: [5, 0, 5], color: 0x3366ff, dialogue: ["Ad astra abyssosque!", "Welcome to the Adventurers' Guild."] },
    { name: "Wagner", pos: [-10, 0, 8], color: 0x666666, dialogue: ["Hmph. Need something forged?", "The world is full of rare ores."] }
];
npcData.forEach(d => {
    const hum = createHumanoid(d.color);
    const y = getTerrainHeight(d.pos[0], d.pos[2]);
    hum.group.position.set(d.pos[0], y, d.pos[2]);
    scene.add(hum.group);
    npcs.push({ mesh: hum.group, name: d.name, dialogue: d.dialogue });
});

// --- ENEMIES ---
const enemies = [];
const enemyGeo = new THREE.CapsuleGeometry(0.5, 0.8, 4, 8);
const enemyMat = new THREE.MeshToonMaterial({ color: 0x4a3728 });
for (let i = 0; i < 30; i++) {
    const x = (Math.random()-0.5)*WORLD_SIZE*0.7, z = (Math.random()-0.5)*WORLD_SIZE*0.7;
    const mesh = new THREE.Mesh(enemyGeo, enemyMat.clone());
    mesh.position.set(x, getTerrainHeight(x,z)+0.9, z);
    mesh.castShadow = true;
    scene.add(mesh);
    const hpC = document.createElement('div'); hpC.className = 'enemy-hp-container';
    const hpB = document.createElement('div'); hpB.className = 'enemy-hp-bar'; hpC.appendChild(hpB);
    document.body.appendChild(hpC);
    enemies.push({ mesh, hp: 100, maxHp: 100, ui: hpC, uiBar: hpB, aura: null, freezeTime: 0, attackCD: 0 });
}

// --- INTERACTABLES ---
const chests = [], apples = [];
for (let i = 0; i < 15; i++) {
    const x = (Math.random()-0.5)*WORLD_SIZE*0.8, z = (Math.random()-0.5)*WORLD_SIZE*0.8, y = getTerrainHeight(x,z);
    if(y < WATER_LEVEL) continue;
    const m = new THREE.Mesh(new THREE.BoxGeometry(1,1,1), new THREE.MeshToonMaterial({color:0xaa8800}));
    m.position.set(x, y+0.5, z); scene.add(m); chests.push(m);
}
for (let i = 0; i < 30; i++) {
    const x = (Math.random()-0.5)*WORLD_SIZE*0.8, z = (Math.random()-0.5)*WORLD_SIZE*0.8, y = getTerrainHeight(x,z);
    if(y < WATER_LEVEL) continue;
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.2,8,8), new THREE.MeshToonMaterial({color:0xff0000}));
    m.position.set(x, y+0.2, z); scene.add(m); apples.push(m);
}

// --- GRASS ---
const grassInstances = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.6).translate(0, 0.3, 0), 
    new THREE.MeshToonMaterial({ color: 0x90be6d, side: THREE.DoubleSide, alphaTest: 0.5 }), 50000);
const dummy = new THREE.Object3D();
for (let i = 0; i < 50000; i++) {
    const x = (Math.random() - 0.5) * WORLD_SIZE, z = (Math.random() - 0.5) * WORLD_SIZE;
    const y = getTerrainHeight(x, z);
    dummy.position.set(x, y, z);
    dummy.scale.setScalar(y < WATER_LEVEL ? 0 : 0.6 + Math.random() * 1.2);
    dummy.updateMatrix();
    grassInstances.setMatrixAt(i, dummy.matrix);
}
scene.add(grassInstances);

// --- STATE ---
let activeIdx = 0, stamina = STAMINA_MAX, playerHp = PLAYER_MAX_HP;
let primogems = 0, appleCount = 0;
let mouseX = 0, mouseY = 0, playerVelY = 0;
let skillCDs = [0,0,0,0], energies = [0,0,0,0];
let gameTime = 0, isBagOpen = false, isMapOpen = false, isDialogueOpen = false;
let isAttacking = false, attackHold = 0, weaponTimer = 0, animTime = 0;
let currentNpc = null, dialogueLine = 0;
let dmgBuff = 1.0, staminaBuff = 1.0;
const vfxs = [], damageNumbers = [];

// --- SYSTEMS ---
function checkResonance() {
    const counts = {};
    CHARACTERS.forEach(c => counts[c.element.name] = (counts[c.element.name] || 0) + 1);
    const resUI = document.querySelector('#resonance-ui');
    resUI.innerHTML = '';
    dmgBuff = 1.0; staminaBuff = 1.0;
    if (counts['Pyro'] >= 2) { dmgBuff = 1.25; resUI.innerHTML += '<div class="resonance-tag">Fervent Flames: ATK +25%</div>'; }
    if (counts['Anemo'] >= 2) { staminaBuff = 0.85; resUI.innerHTML += '<div class="resonance-tag">Impetuous Winds: Stamina -15%</div>'; }
}

function switchChar(idx) {
    if (idx === activeIdx || isDialogueOpen) return;
    activeIdx = idx;
    const char = CHARACTERS[idx];
    const newColor = char.color;
    [playerHumanoid.torso, playerHumanoid.head, playerHumanoid.leftArm.children[0], playerHumanoid.rightArm.children[0], playerHumanoid.leftLeg.children[0], playerHumanoid.rightLeg.children[0]]
        .forEach(m => m.material.color.setHex(newColor));
    
    // Update UI Name
    document.querySelector('#player-name').innerText = `Lv. 90 ${char.name}`;
    
    document.querySelectorAll('.party-slot').forEach((s, i) => s.classList.toggle('active', i === idx));
    spawnVFX(playerGroup.position, 2, newColor, 0.3);
}

function spawnVFX(pos, size, color, duration = 0.25) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(size, 16, 16), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6 }));
    mesh.position.copy(pos); scene.add(mesh); vfxs.push({ mesh, time: duration, maxTime: duration });
}

function showDamage(val, pos, element, reaction = '') {
    const div = document.createElement('div'); div.className = 'damage-number'; div.style.color = element.color;
    div.innerText = Math.floor(val); document.body.appendChild(div);
    if (reaction) {
        const rDiv = document.createElement('div'); rDiv.className = 'reaction-text'; rDiv.innerText = reaction;
        document.body.appendChild(rDiv); damageNumbers.push({ div: rDiv, pos: pos.clone().add(new THREE.Vector3(0, 1.5, 0)), time: 1.2 });
    }
    damageNumbers.push({ div, pos: pos.clone(), time: 1.0 });
}

function calculateReaction(aura, newElem) {
    if (!aura || aura === newElem.name) return { mult: 1, name: '' };
    if ((aura === 'Wet' && newElem.name === 'Cryo') || (aura === 'Cryo' && newElem.name === 'Wet')) return { mult: 1.2, name: 'FREEZE' };
    if ((aura === 'Wet' && newElem.name === 'Electro')) return { mult: 1.5, name: 'ELECTRO-CHARGE' };
    if ((aura === 'Pyro' && newElem.name === 'Cryo')) return { mult: 2, name: 'MELT' };
    return { mult: 1, name: '' };
}

function hitEnemy(en, damage, element) {
    const react = calculateReaction(en.aura, element);
    const finalDmg = damage * react.mult * dmgBuff;
    en.hp -= finalDmg;
    showDamage(finalDmg, en.mesh.position, element, react.name);
    if (react.name === 'FREEZE') en.freezeTime = 4;
    if (react.name === 'ELECTRO-CHARGE') spawnVFX(en.mesh.position, 3, 0xbc00ff, 0.4);
    en.aura = element.name === 'PHYS' ? en.aura : element.name;
    if (en.aura && ELEMENTS[en.aura.toUpperCase()]) {
        en.mesh.material.emissive.setHex(ELEMENTS[en.aura.toUpperCase()].hex).multiplyScalar(0.5);
    }
}

function performAttack(type) {
    weaponTimer = 0.3;
    const char = CHARACTERS[activeIdx];
    const range = type === 'normal' ? 3.5 : 5.5;
    const fwd = new THREE.Vector3(0,0,-1).applyQuaternion(playerGroup.quaternion).normalize();
    spawnVFX(playerGroup.position.clone().add(fwd.multiplyScalar(2)), range*0.4, 0xffffff);
    enemies.forEach(en => {
        if (en.mesh.position.distanceTo(playerGroup.position) < range) {
            hitEnemy(en, type === 'normal' ? 30 : 70, ELEMENTS.PHYS);
            energies[activeIdx] = Math.min(char.burstEnergy, energies[activeIdx] + 5);
        }
    });
}

function useSkill() {
    if (skillCDs[activeIdx] > 0 || isDialogueOpen || isBagOpen || isMapOpen) return;
    const char = CHARACTERS[activeIdx]; skillCDs[activeIdx] = char.skillCD;
    spawnVFX(playerGroup.position, 7, char.element.hex, 0.4);
    if (char.element.name === 'Cryo' && playerGroup.position.y < WATER_LEVEL + 0.5) spawnIce(playerGroup.position);
    enemies.forEach(en => {
        if (en.mesh.position.distanceTo(playerGroup.position) < 8) {
            hitEnemy(en, 50, char.element);
            energies[activeIdx] = Math.min(char.burstEnergy, energies[activeIdx] + 15);
        }
    });
}

function useBurst() {
    if (energies[activeIdx] < CHARACTERS[activeIdx].burstEnergy || isDialogueOpen || isBagOpen || isMapOpen) return;
    const char = CHARACTERS[activeIdx]; energies[activeIdx] = 0;
    spawnVFX(playerGroup.position, 15, char.element.hex, 0.8);
    enemies.forEach(en => {
        if (en.mesh.position.distanceTo(playerGroup.position) < 16) hitEnemy(en, 150, char.element);
    });
}

function startDialogue(npc) {
    isDialogueOpen = true; currentNpc = npc; dialogueLine = 0;
    document.querySelector('#dialogue-ui').style.display = 'flex';
    document.querySelector('#dialogue-name').innerText = npc.name;
    document.querySelector('#dialogue-text').innerText = npc.dialogue[0];
    document.exitPointerLock();
}

// --- LOOP ---
function animate() {
    requestAnimationFrame(animate);
    const dt = 1/60; 
    if (!isBagOpen && !isMapOpen && !isDialogueOpen) gameTime += dt * 0.1;

    // Camera Update
    const camOffset = new THREE.Vector3(Math.sin(mouseX)*12*Math.cos(mouseY), Math.sin(mouseY)*12+5, Math.cos(mouseX)*12*Math.cos(mouseY));
    const targetCamPos = playerGroup.position.clone().add(camOffset);
    camera.position.lerp(targetCamPos, 0.1);
    camera.lookAt(playerGroup.position.x, playerGroup.position.y + 1.5, playerGroup.position.z);

    // Movement & Animation
    const keys = window.keys || {};
    const isSprint = keys['ShiftLeft'] && stamina > 0;
    const fwd = new THREE.Vector3(Math.sin(mouseX), 0, Math.cos(mouseX)).negate();
    const side = new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0), fwd);
    const m = new THREE.Vector3();
    if (!isBagOpen && !isMapOpen && !isDialogueOpen) {
        if (keys['KeyW']) m.add(fwd); if (keys['KeyS']) m.sub(fwd);
        if (keys['KeyA']) m.add(side); if (keys['KeyD']) m.sub(side);
    }
    if (m.length() > 0) {
        m.normalize(); const speed = isSprint ? 0.32 : 0.16;
        playerGroup.position.addScaledVector(m, speed);
        playerHumanoid.group.lookAt(playerGroup.position.clone().add(m));
        if (isSprint) stamina -= 0.5 * staminaBuff;
        animTime += dt * speed * 60;
        playerHumanoid.leftLeg.rotation.x = Math.sin(animTime * 0.5) * 0.8;
        playerHumanoid.rightLeg.rotation.x = -Math.sin(animTime * 0.5) * 0.8;
        playerHumanoid.leftArm.rotation.x = -Math.sin(animTime * 0.5) * 0.8;
        playerHumanoid.rightArm.rotation.x = Math.sin(animTime * 0.5) * 0.8;
        playerHumanoid.torso.position.y = 1.1 + Math.sin(animTime) * 0.05;
    } else {
        [playerHumanoid.leftLeg, playerHumanoid.rightLeg, playerHumanoid.leftArm, playerHumanoid.rightArm].forEach(l => l.rotation.x *= 0.8);
    }

    // Physics
    const tY = getTerrainHeight(playerGroup.position.x, playerGroup.position.z);
    let onIce = false; iceBridges.forEach(ice => { if (playerGroup.position.distanceTo(ice.mesh.position) < 4) onIce = true; });
    const gY = onIce ? WATER_LEVEL + 0.2 : Math.max(tY, WATER_LEVEL);
    if (playerGroup.position.y <= gY + 0.1) {
        playerGroup.position.y = gY; playerVelY = 0;
        if (keys['Space'] && !isBagOpen && !isMapOpen && !isDialogueOpen) playerVelY = 0.22;
        stamina = Math.min(STAMINA_MAX, stamina + 0.4);
    } else {
        const gliding = keys['Space'] && playerVelY < 0 && stamina > 0;
        glider.visible = gliding; playerVelY -= gliding ? 0.0015 : 0.009;
        if (gliding) stamina -= 0.3 * staminaBuff;
    }
    playerGroup.position.y += playerVelY;

    // Weapons & Combat
    if (weaponTimer > 0) {
        weaponTimer -= dt;
        swordGroup.rotation.z = Math.sin((0.3-weaponTimer)*15)*3;
    } else { swordGroup.rotation.z = 0; }
    if (isAttacking) attackHold += dt;

    // Enemies Update
    const halfX = window.innerWidth/2, halfY = window.innerHeight/2;
    enemies.forEach((en, i) => {
        if (en.hp <= 0) { spawnVFX(en.mesh.position, 3, 0xffffff, 0.5); scene.remove(en.mesh); document.body.removeChild(en.ui); enemies.splice(i, 1); return; }
        if (en.freezeTime > 0) { en.freezeTime -= dt; en.mesh.material.color.setHex(0xccffff); return; }
        en.mesh.material.color.setHex(0x4a3728);
        const dist = en.mesh.position.distanceTo(playerGroup.position);
        if (dist < 15 && dist > 2 && !isBagOpen && !isMapOpen && !isDialogueOpen) {
            en.mesh.position.addScaledVector(new THREE.Vector3().subVectors(playerGroup.position, en.mesh.position).normalize(), 0.05);
            en.mesh.lookAt(playerGroup.position.x, en.mesh.position.y, playerGroup.position.z);
        } else if (dist <= 2 && en.attackCD <= 0) {
            playerHp = Math.max(0, playerHp - 50); en.attackCD = 2.0; spawnVFX(playerGroup.position, 2, 0xff0000, 0.2);
        }
        en.attackCD -= dt;
        const v = en.mesh.position.clone(); v.y += 1.2; v.project(camera);
        if (v.z < 1) { en.ui.style.display='block'; en.ui.style.left=`${(v.x*halfX)+halfX-30}px`; en.ui.style.top=`${-(v.y*halfY)+halfY-20}px`; en.uiBar.style.width=`${en.hp}%`; } else en.ui.style.display='none';
    });

    // Interactables
    let nearest = null, minDist = 3;
    [...chests, ...apples, ...npcs].forEach(obj => {
        const pos = obj.mesh ? obj.mesh.position : obj.position;
        const d = pos.distanceTo(playerGroup.position);
        if (d < minDist) { nearest = obj; minDist = d; }
    });
    const prompt = document.querySelector('#interact-prompt');
    if (nearest && !isBagOpen && !isMapOpen && !isDialogueOpen) {
        prompt.style.display = 'block';
        prompt.innerText = nearest.dialogue ? "F to Talk" : "F to Pick";
        if (keys['KeyF']) {
            if (nearest.dialogue) startDialogue(nearest);
            else if (chests.includes(nearest)) { primogems += 50; chests.splice(chests.indexOf(nearest), 1); scene.remove(nearest); }
            else if (apples.includes(nearest)) { appleCount++; apples.splice(apples.indexOf(nearest), 1); scene.remove(nearest); }
        }
    } else prompt.style.display = 'none';

    // Day Cycle & FX
    const sunAngle = gameTime; sunLight.position.set(Math.cos(sunAngle)*100, Math.sin(sunAngle)*100, 50);
    const skyC = new THREE.Color().setHSL(0.6, 0.5, Math.max(0.1, Math.sin(sunAngle)*0.5+0.5));
    scene.background = skyC; scene.fog.color = skyC;
    
    companion.position.lerp(playerGroup.position.clone().add(new THREE.Vector3(-1.5, 2.5 + Math.sin(gameTime*2)*0.2, 1.5).applyQuaternion(playerGroup.quaternion)), 0.1);
    companion.lookAt(playerGroup.position);

    damageNumbers.forEach((d, i) => { d.time -= dt; d.pos.y += 0.02; const v = d.pos.clone().project(camera); d.div.style.left=`${(v.x*halfX)+halfX}px`; d.div.style.top=`${-(v.y*halfY)+halfY}px`; d.div.style.opacity=d.time; if (d.time <= 0) { if(d.div.parentNode) document.body.removeChild(d.div); damageNumbers.splice(i, 1); } });
    vfxs.forEach((v, i) => { v.time -= dt; v.mesh.scale.setScalar(1 + (1 - v.time/v.maxTime)*3); v.mesh.material.opacity = v.time/v.maxTime; if (v.time <= 0) { scene.remove(v.mesh); vfxs.splice(i, 1); } });
    for(let i=iceBridges.length-1; i>=0; i--) { iceBridges[i].time -= dt; if(iceBridges[i].time <= 0) { scene.remove(iceBridges[i].mesh); iceBridges.splice(i,1); } }

    // UI Updates
    document.querySelector('#primogems').innerText = primogems;
    document.querySelector('#apple-count').innerText = appleCount;
    document.querySelector('#stamina-bar').style.width = `${stamina}%`;
    document.querySelector('#player-hp-bar').style.width = `${(playerHp/1000)*100}%`;
    skillCDs = skillCDs.map(cd => Math.max(0, cd - dt));
    document.querySelector('#skill-cooldown').style.height = `${(skillCDs[activeIdx]/CHARACTERS[activeIdx].skillCD)*100}%`;
    document.querySelector('#burst-energy').style.height = `${(energies[activeIdx]/CHARACTERS[activeIdx].burstEnergy)*100}%`;

    // Final Render
    renderer.clear();
    if (!isMapOpen) {
        renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
        renderer.render(scene, camera);

        renderer.setScissorTest(true);
        renderer.setScissor(24, window.innerHeight - 174, 150, 150);
        renderer.setViewport(24, window.innerHeight - 174, 150, 150);
        minimapCamera.position.set(playerGroup.position.x, 100, playerGroup.position.z);
        renderer.render(scene, minimapCamera);
        renderer.setScissorTest(false);
    } else {
        // Map Render Logic - DISABLE FOG
        const prevFog = scene.fog;
        scene.fog = null;

        const mSize = Math.min(window.innerWidth, window.innerHeight) * 0.8;
        renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
        renderer.setScissorTest(true);
        renderer.setScissor((window.innerWidth - mSize)/2, (window.innerHeight - mSize)/2, mSize, mSize);
        renderer.setViewport((window.innerWidth - mSize)/2, (window.innerHeight - mSize)/2, mSize, mSize);

        mapCamera.position.set(playerGroup.position.x, 200, playerGroup.position.z);
        renderer.render(scene, mapCamera);

        renderer.setScissorTest(false);
        scene.fog = prevFog; // RESTORE FOG
    }
    }

    // Set initial name
    document.querySelector('#player-name').innerText = `Lv. 90 ${CHARACTERS[0].name}`;

    // Global Event Listeners
window.keys = {};
window.addEventListener('keydown', (e) => {
    window.keys[e.code] = true;
    if (isDialogueOpen && e.code === 'KeyF') { dialogueLine++; if(dialogueLine >= currentNpc.dialogue.length) { isDialogueOpen=false; document.querySelector('#dialogue-ui').style.display='none'; } else { document.querySelector('#dialogue-text').innerText=currentNpc.dialogue[dialogueLine]; } return; }
    if (e.code === 'KeyB') { isBagOpen = !isBagOpen; isMapOpen = false; document.querySelector('#inventory-ui').style.display = isBagOpen ? 'flex' : 'none'; document.querySelector('#map-ui').style.display = 'none'; if (isBagOpen) document.exitPointerLock(); }
    if (e.code === 'KeyM') { isMapOpen = !isMapOpen; isBagOpen = false; document.querySelector('#map-ui').style.display = isMapOpen ? 'flex' : 'none'; document.querySelector('#inventory-ui').style.display = 'none'; if (isMapOpen) document.exitPointerLock(); }
    if (e.key >= '1' && e.key <= '4') switchChar(parseInt(e.key)-1);
    if (e.code === 'KeyE') useSkill();
    if (e.code === 'KeyQ') useBurst();
});
window.addEventListener('keyup', (e) => window.keys[e.code] = false);
window.addEventListener('mousedown', () => { if (!isBagOpen && !isMapOpen && !isDialogueOpen) { if (document.pointerLockElement === canvas) isAttacking = true; else canvas.requestPointerLock(); } });
window.addEventListener('mouseup', () => { if (isAttacking) { performAttack(attackHold > 0.5 ? 'charged' : 'normal'); isAttacking = false; attackHold = 0; } });
window.addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) { mouseX -= e.movementX * 0.002; mouseY = Math.max(-1.2, Math.min(0.4, mouseY + e.movementY * 0.002)); } });
window.addEventListener('resize', () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });
document.querySelector('#apple-item').addEventListener('click', () => { if (appleCount > 0) { appleCount--; playerHp = Math.min(1000, playerHp + 200); } });

checkResonance();
animate();
