const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const compression = require('compression');
const AdmZip = require('adm-zip');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  pingInterval: 10000,
  pingTimeout: 20000
});

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const ASSETS_DIR = path.join(PUBLIC_DIR, 'assets');

// Ensure base directories exist
[
  PUBLIC_DIR,
  ASSETS_DIR,
  path.join(ASSETS_DIR, 'map'),
  path.join(ASSETS_DIR, 'props'),
  path.join(ASSETS_DIR, 'animations')
].forEach((dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// ------------------------------------------------------------------
// Recursive Repository Scanner & Git LFS Detector
// Finds assets regardless of subfolder nesting (Windows zip folders,
// repo root, /assets, or /public/assets)
// ------------------------------------------------------------------
const IGNORE_DIRS = new Set(['node_modules', '.git', '.github', '.render']);

function isGitLfsPointer(filePath) {
  try {
    const stat = fs.statSync(filePath);
    if (stat.size === 0 || stat.size > 512) return false;
    const head = fs.readFileSync(filePath, 'utf8');
    return head.startsWith('version https://git-lfs.github.com/spec/');
  } catch {
    return false;
  }
}

function walkAllFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const ent of entries) {
    if (IGNORE_DIRS.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      walkAllFiles(full, out);
    } else if (ent.isFile()) {
      out.push(full);
    }
  }
  return out;
}

const ZIP_MAPPINGS = [
  { zip: 'backrooms_vr.zip', target: path.join(ASSETS_DIR, 'map'), marker: 'scene.gltf' },
  { zip: 'barrel_02_2k.gltf.zip', target: path.join(ASSETS_DIR, 'props', 'barrel_02'), marker: 'barrel_02_2k.gltf' },
  { zip: 'plastic_crate_02_2k.gltf.zip', target: path.join(ASSETS_DIR, 'props', 'plastic_crate'), marker: 'plastic_crate_02_2k.gltf' },
  { zip: 'wine_barrel_01_2k.gltf.zip', target: path.join(ASSETS_DIR, 'props', 'wine_barrel'), marker: 'wine_barrel_01_2k.gltf' },
  { zip: 'wine_bottles_01_2k.gltf.zip', target: path.join(ASSETS_DIR, 'props', 'wine_bottles'), marker: 'wine_bottles_01_2k.gltf' },
  { zip: 'wooden_lantern_01_1k.gltf.zip', target: path.join(ASSETS_DIR, 'props', 'wooden_lantern'), marker: 'wooden_lantern_01_1k.gltf' }
];

function extractZipAssets() {
  const initialFiles = walkAllFiles(__dirname);
  const byLowerName = new Map();
  for (const f of initialFiles) {
    const low = path.basename(f).toLowerCase();
    if (!byLowerName.has(low)) byLowerName.set(low, f);
  }

  for (const item of ZIP_MAPPINGS) {
    // Already extracted somewhere in the repo?
    if (byLowerName.has(item.marker)) continue;

    const foundZip = byLowerName.get(item.zip);
    if (!foundZip) continue;

    if (isGitLfsPointer(foundZip)) {
      console.warn(`[Assets] SKIP ${item.zip}: file is a Git LFS pointer, not real binary data!`);
      continue;
    }

    try {
      console.log(`[Assets] Extracting ${path.relative(__dirname, foundZip)} -> ${path.relative(__dirname, item.target)}`);
      if (!fs.existsSync(item.target)) fs.mkdirSync(item.target, { recursive: true });
      const zip = new AdmZip(foundZip);
      zip.extractAllTo(item.target, true);
    } catch (err) {
      console.error(`[Assets] Failed extracting ${foundZip}:`, err.message);
    }
  }
}

extractZipAssets();

// Dynamic static mounts for any asset directory placed outside /public
const mountedDirToPrefix = new Map();
let mountCounter = 0;

function filePathToUrl(absFilePath) {
  const relToPublic = path.relative(PUBLIC_DIR, absFilePath);
  if (!relToPublic.startsWith('..') && !path.isAbsolute(relToPublic)) {
    return '/' + relToPublic.split(path.sep).map(encodeURIComponent).join('/');
  }
  const parentDir = path.dirname(absFilePath);
  let prefix = mountedDirToPrefix.get(parentDir);
  if (!prefix) {
    prefix = `/repo-assets/${mountCounter++}`;
    mountedDirToPrefix.set(parentDir, prefix);
    app.use(prefix, express.static(parentDir, { maxAge: '1d' }));
  }
  return `${prefix}/${encodeURIComponent(path.basename(absFilePath))}`;
}

function normalizeKey(str) {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function buildAssetManifest() {
  const allFiles = walkAllFiles(__dirname);
  const lfsPointers = [];
  const missing = [];

  // Index by exact lowercase basename and normalized basename
  const exactMap = new Map();
  const normMap = new Map();
  for (const f of allFiles) {
    const base = path.basename(f);
    const low = base.toLowerCase();
    const norm = normalizeKey(base);
    // Prefer files inside public/assets if duplicates exist
    const isPreferred = f.startsWith(ASSETS_DIR);
    if (!exactMap.has(low) || isPreferred) exactMap.set(low, f);
    if (!normMap.has(norm) || isPreferred) normMap.set(norm, f);
  }

  function resolveAsset(label, candidates) {
    for (const c of candidates) {
      const hit = exactMap.get(c.toLowerCase()) || normMap.get(normalizeKey(c));
      if (hit) {
        if (isGitLfsPointer(hit)) {
          lfsPointers.push({ label, file: path.relative(__dirname, hit) });
          return null;
        }
        return filePathToUrl(hit);
      }
    }
    missing.push(label);
    return null;
  }

  const animList = {
    idle: ['Standing Idle.fbx'],
    walk: ['Walking.fbx'],
    run: ['Running.fbx'],
    jump: ['Jump.fbx'],
    standToCrouch: ['Standing To Crouched.fbx'],
    crouchWalk: ['Crouch Walk.fbx'],
    crouchedWalking: ['Crouched Walking.fbx'],
    crouchToStand: ['Crouch To Stand.fbx'],
    crouchToSprint: ['Crouched To Sprinting.fbx'],
    knifeIdle: ['Knife Idle.fbx'],
    stab: ['Stabbing.fbx'],
    die: ['Dying.fbx']
  };

  const animations = {};
  for (const [key, names] of Object.entries(animList)) {
    animations[key] = resolveAsset(`anim:${key} (${names[0]})`, names);
  }

  // Audio search
  const audioExts = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.webm']);
  const audioFiles = allFiles.filter((f) => audioExts.has(path.extname(f).toLowerCase()));
  let tauntAudio = null;
  const preferredAudio = audioFiles.find((f) => /taunt|sound|laugh|voice|sfx/i.test(path.basename(f))) || audioFiles[0];
  if (preferredAudio && !isGitLfsPointer(preferredAudio)) {
    tauntAudio = filePathToUrl(preferredAudio);
  }

  const manifest = {
    map: resolveAsset('map (scene.gltf)', ['scene.gltf', 'backrooms.glb', 'backrooms.gltf']),
    character: resolveAsset('character (character.fbx)', ['character.fbx', 'Ch01_nonPBR.fbx']),
    animations,
    props: {
      barrel_02: {
        name: 'Metal Barrel',
        url: resolveAsset('prop:barrel_02 (Barrel_02_2k.gltf)', ['Barrel_02_2k.gltf', 'Barrel_02.glb']),
        radius: 0.36,
        height: 0.90,
        scale: 1.0
      },
      plastic_crate: {
        name: 'Plastic Crate',
        url: resolveAsset('prop:plastic_crate (plastic_crate_02_2k.gltf)', ['plastic_crate_02_2k.gltf', 'plastic_crate_02.glb']),
        radius: 0.35,
        height: 0.34,
        scale: 1.15
      },
      wine_barrel: {
        name: 'Wine Barrel',
        url: resolveAsset('prop:wine_barrel (wine_barrel_01_2k.gltf)', ['wine_barrel_01_2k.gltf', 'wine_barrel_01.glb']),
        radius: 0.44,
        height: 0.90,
        scale: 1.0
      },
      wine_bottles: {
        name: 'Wine Bottles',
        url: resolveAsset('prop:wine_bottles (wine_bottles_01_2k.gltf)', ['wine_bottles_01_2k.gltf', 'wine_bottles_01.glb']),
        radius: 0.24,
        height: 0.42,
        scale: 1.35
      },
      wooden_lantern: {
        name: 'Wooden Lantern',
        url: resolveAsset('prop:wooden_lantern (wooden_lantern_01_1k.gltf)', ['wooden_lantern_01_1k.gltf', 'wooden_lantern_01.glb']),
        radius: 0.22,
        height: 0.56,
        scale: 1.15
      }
    },
    tauntAudio,
    diagnostics: {
      totalRepoFilesScanned: allFiles.length,
      missing,
      lfsPointers
    }
  };

  return manifest;
}

// Middleware
app.use(compression());
app.use(express.static(PUBLIC_DIR, { maxAge: '1d' }));

// Pre-build manifest once at startup so dynamic static mounts are registered
const cachedManifest = buildAssetManifest();

app.get('/api/assets-manifest', (req, res) => {
  res.json(buildAssetManifest());
});

// ------------------------------------------------------------------
// Verified Walkable Backrooms Coordinates (Floor Y = -0.12)
// Computed directly from backrooms_vr.zip mesh geometry (1m clearance)
// ------------------------------------------------------------------
const FLOOR_Y = -0.12;

const SEEKER_SPAWNS = [
  { x: 3.5, y: FLOOR_Y, z: 5.0 },
  { x: 0.5, y: FLOOR_Y, z: -0.5 },
  { x: -1.0, y: FLOOR_Y, z: 5.0 }
];

const HIDER_SPAWNS = [
  { x: -19.0, y: FLOOR_Y, z: 1.5 },
  { x: -24.5, y: FLOOR_Y, z: 5.5 },
  { x: -30.0, y: FLOOR_Y, z: 3.0 },
  { x: -35.0, y: FLOOR_Y, z: 1.5 },
  { x: -39.0, y: FLOOR_Y, z: 4.5 },
  { x: -45.5, y: FLOOR_Y, z: 1.5 },
  { x: -49.0, y: FLOOR_Y, z: 4.0 },
  { x: -52.5, y: FLOOR_Y, z: 7.0 },
  { x: -56.5, y: FLOOR_Y, z: 5.5 },
  { x: -60.5, y: FLOOR_Y, z: 7.0 },
  { x: -62.5, y: FLOOR_Y, z: 3.0 },
  { x: -66.5, y: FLOOR_Y, z: 1.5 },
  { x: -34.5, y: FLOOR_Y, z: 12.5 },
  { x: -25.5, y: FLOOR_Y, z: 10.0 },
  { x: -46.0, y: FLOOR_Y, z: 8.5 }
];

const PROP_SLOTS = [
  { x: -66.5, z: -3.0 }, { x: -66.5, z: 6.0 }, { x: -64.0, z: 9.5 },
  { x: -62.5, z: -1.5 }, { x: -62.5, z: 13.5 }, { x: -58.5, z: -3.0 },
  { x: -58.5, z: 1.5 },  { x: -57.5, z: 10.0 }, { x: -53.0, z: 13.5 },
  { x: -52.5, z: -3.0 }, { x: -52.5, z: 1.5 },  { x: -50.0, z: 10.5 },
  { x: -48.5, z: -1.5 }, { x: -47.0, z: 13.5 }, { x: -43.5, z: -3.0 },
  { x: -43.0, z: 11.5 }, { x: -41.0, z: 0.5 },  { x: -39.0, z: 9.0 },
  { x: -39.0, z: 13.5 }, { x: -35.0, z: -3.0 }, { x: -33.5, z: 5.5 },
  { x: -31.0, z: -1.5 }, { x: -30.0, z: 12.5 }, { x: -28.5, z: 7.0 },
  { x: -27.0, z: -3.0 }, { x: -26.0, z: 1.5 },  { x: -23.0, z: -1.5 },
  { x: -23.0, z: 13.5 }, { x: -19.0, z: -3.0 }, { x: -19.0, z: 6.0 },
  { x: -19.0, z: 10.5 }, { x: -14.5, z: 5.0 },  { x: -10.0, z: 5.0 },
  { x: -5.5, z: 5.0 }
];

const PROP_TYPES = ['barrel_02', 'plastic_crate', 'wine_barrel', 'wine_bottles', 'wooden_lantern'];

const MAX_PLAYERS = 15;
const PROP_MAX_MS = 120 * 1000;
const TAUNT_COOLDOWN_MS = 5000;
const ATTACK_COOLDOWN_MS = 850;
const HIDE_SECONDS = 30;
const SEEK_SECONDS = 240;

const rooms = new Map();

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? makeRoomCode() : code;
}

function generateWorldProps() {
  return PROP_SLOTS.map((slot, idx) => ({
    id: `prop_${idx}`,
    type: PROP_TYPES[idx % PROP_TYPES.length],
    x: slot.x,
    y: FLOOR_Y,
    z: slot.z,
    rotY: ((idx * 1.37) % (Math.PI * 2))
  }));
}

function serializeRoom(room) {
  return {
    code: room.code,
    isPublic: room.isPublic,
    hostId: room.hostId,
    phase: room.phase,
    phaseEndAt: room.phaseEndAt,
    settings: room.settings,
    winner: room.winner,
    worldProps: room.worldProps,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      alive: p.alive,
      hp: p.hp,
      x: p.x,
      y: p.y,
      z: p.z,
      rotY: p.rotY,
      anim: p.anim,
      crouched: p.crouched,
      propType: p.propType,
      propExpiresAt: p.propExpiresAt,
      blockedPropType: p.blockedPropType,
      lockedRot: p.lockedRot,
      score: p.score
    }))
  };
}

function broadcastRoomList() {
  const list = [];
  for (const room of rooms.values()) {
    if (room.isPublic && room.players.size < MAX_PLAYERS) {
      list.push({
        code: room.code,
        count: room.players.size,
        max: MAX_PLAYERS,
        phase: room.phase,
        dynamicLighting: room.settings.dynamicLighting
      });
    }
  }
  io.emit('publicRooms', list);
}

function startRound(room) {
  const players = Array.from(room.players.values());
  if (players.length === 0) return;

  room.worldProps = generateWorldProps();
  room.winner = null;

  if (players.length === 1) {
    const p = players[0];
    p.role = room.settings.soloRole || 'hider';
    p.alive = true;
    p.hp = 100;
    p.propType = null;
    p.propExpiresAt = null;
    p.blockedPropType = null;
    p.lockedRot = false;
    p.anim = p.role === 'seeker' ? 'knifeIdle' : 'idle';
    const sp = p.role === 'seeker' ? SEEKER_SPAWNS[0] : HIDER_SPAWNS[0];
    p.x = sp.x; p.y = sp.y; p.z = sp.z; p.rotY = 0;

    room.phase = 'SEEKING';
    room.phaseEndAt = Date.now() + SEEK_SECONDS * 1000;
  } else {
    const shuffled = [...players].sort(() => Math.random() - 0.5);
    const seekerCount = players.length >= 7 ? 2 : 1;
    let hIdx = 0;
    let sIdx = 0;

    shuffled.forEach((p, i) => {
      p.alive = true;
      p.hp = 100;
      p.propType = null;
      p.propExpiresAt = null;
      p.blockedPropType = null;
      p.lockedRot = false;
      p.lastTauntAt = 0;
      p.lastAttackAt = 0;

      if (i < seekerCount) {
        p.role = 'seeker';
        p.anim = 'knifeIdle';
        const sp = SEEKER_SPAWNS[sIdx++ % SEEKER_SPAWNS.length];
        p.x = sp.x; p.y = sp.y; p.z = sp.z; p.rotY = Math.PI / 2;
      } else {
        p.role = 'hider';
        p.anim = 'idle';
        const sp = HIDER_SPAWNS[hIdx++ % HIDER_SPAWNS.length];
        p.x = sp.x; p.y = sp.y; p.z = sp.z; p.rotY = 0;
      }
    });

    room.phase = 'HIDING';
    room.phaseEndAt = Date.now() + HIDE_SECONDS * 1000;
  }

  io.to(room.code).emit('roomState', serializeRoom(room));
  io.to(room.code).emit('chatMessage', {
    system: true,
    text: room.phase === 'HIDING'
      ? `Round started! Hiders have ${HIDE_SECONDS}s to hide and morph into props.`
      : 'Solo Practice Mode started! Explore the Backrooms, morph into props, and test animations.'
  });
  broadcastRoomList();
}

function endRound(room, winner, reason) {
  if (room.phase === 'ROUND_END' || room.phase === 'LOBBY') return;
  room.phase = 'ROUND_END';
  room.winner = winner;
  room.phaseEndAt = Date.now() + 8000;

  for (const p of room.players.values()) {
    if ((winner === 'HIDERS' && p.role === 'hider' && p.alive) ||
        (winner === 'SEEKERS' && p.role === 'seeker')) {
      p.score += 100;
    }
  }

  io.to(room.code).emit('roundEnded', { winner, reason });
  io.to(room.code).emit('roomState', serializeRoom(room));
  broadcastRoomList();
}

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.phase === 'LOBBY') continue;

    for (const p of room.players.values()) {
      if (p.role === 'hider' && p.alive && p.propType && p.propExpiresAt && now >= p.propExpiresAt) {
        const expiredType = p.propType;
        p.propType = null;
        p.propExpiresAt = null;
        p.blockedPropType = expiredType;
        p.lockedRot = false;
        p.anim = 'idle';

        io.to(p.id).emit('propExpired', {
          expiredType,
          message: '2:00 prop limit reached! You reverted to human — switch to a DIFFERENT prop!'
        });
        io.to(room.code).emit('playerMorphed', {
          id: p.id,
          propType: null,
          propExpiresAt: null,
          blockedPropType: expiredType
        });
      }
    }

    if (room.phase === 'HIDING' && now >= room.phaseEndAt) {
      room.phase = 'SEEKING';
      room.phaseEndAt = now + SEEK_SECONDS * 1000;
      io.to(room.code).emit('roomState', serializeRoom(room));
      io.to(room.code).emit('chatMessage', {
        system: true,
        text: 'Seekers have been released! Hunt the props!'
      });
    } else if (room.phase === 'SEEKING' && now >= room.phaseEndAt) {
      endRound(room, 'HIDERS', 'Time ran out! Surviving Hiders win!');
    } else if (room.phase === 'ROUND_END' && now >= room.phaseEndAt) {
      room.phase = 'LOBBY';
      room.phaseEndAt = null;
      room.winner = null;
      for (const p of room.players.values()) {
        p.role = 'hider';
        p.alive = true;
        p.hp = 100;
        p.propType = null;
        p.propExpiresAt = null;
        p.blockedPropType = null;
        p.lockedRot = false;
        p.anim = 'idle';
      }
      io.to(room.code).emit('roomState', serializeRoom(room));
      broadcastRoomList();
    }
  }
}, 250);

io.on('connection', (socket) => {
  let currentRoomCode = null;
  broadcastRoomList();

  socket.on('pingCheck', (cb) => {
    if (typeof cb === 'function') cb();
  });

  function joinRoomInternal(room, rawName) {
    const cleanName = String(rawName || '').trim().slice(0, 18) || `Player_${socket.id.slice(0, 4)}`;
    if (room.players.size >= MAX_PLAYERS) {
      socket.emit('errorMsg', 'Room is full (max 15 players).');
      return;
    }
    const duplicate = Array.from(room.players.values()).some(
      (p) => p.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      socket.emit('errorMsg', `The name "${cleanName}" is already taken in this room.`);
      return;
    }

    const sp = HIDER_SPAWNS[room.players.size % HIDER_SPAWNS.length];
    const player = {
      id: socket.id,
      name: cleanName,
      role: room.phase === 'LOBBY' ? 'hider' : 'spectator',
      alive: room.phase === 'LOBBY',
      hp: 100,
      x: sp.x,
      y: sp.y,
      z: sp.z,
      rotY: 0,
      anim: 'idle',
      crouched: false,
      propType: null,
      propExpiresAt: null,
      blockedPropType: null,
      lockedRot: false,
      lastTauntAt: 0,
      lastAttackAt: 0,
      score: 0
    };

    room.players.set(socket.id, player);
    currentRoomCode = room.code;
    socket.join(room.code);

    socket.emit('joinedRoom', { selfId: socket.id, room: serializeRoom(room) });
    socket.to(room.code).emit('roomState', serializeRoom(room));
    io.to(room.code).emit('chatMessage', { system: true, text: `${cleanName} joined the room.` });
    broadcastRoomList();
  }

  socket.on('createRoom', ({ name, isPublic }) => {
    const code = makeRoomCode();
    const room = {
      code,
      isPublic: Boolean(isPublic),
      hostId: socket.id,
      phase: 'LOBBY',
      phaseEndAt: null,
      winner: null,
      settings: { dynamicLighting: true, soloRole: 'hider' },
      worldProps: generateWorldProps(),
      players: new Map()
    };
    rooms.set(code, room);
    joinRoomInternal(room, name);
  });

  socket.on('joinRoom', ({ name, code }) => {
    const upper = String(code || '').trim().toUpperCase();
    const room = rooms.get(upper);
    if (!room) {
      socket.emit('errorMsg', `Room "${upper}" not found.`);
      return;
    }
    joinRoomInternal(room, name);
  });

  socket.on('quickJoin', ({ name }) => {
    let target = null;
    for (const room of rooms.values()) {
      if (room.isPublic && room.phase === 'LOBBY' && room.players.size < MAX_PLAYERS) {
        target = room;
        break;
      }
    }
    if (!target) {
      const code = makeRoomCode();
      target = {
        code,
        isPublic: true,
        hostId: socket.id,
        phase: 'LOBBY',
        phaseEndAt: null,
        winner: null,
        settings: { dynamicLighting: true, soloRole: 'hider' },
        worldProps: generateWorldProps(),
        players: new Map()
      };
      rooms.set(code, target);
    }
    joinRoomInternal(target, name);
  });

  socket.on('updateSettings', (patch) => {
    const room = rooms.get(currentRoomCode);
    if (!room || room.hostId !== socket.id) return;
    if (typeof patch.dynamicLighting === 'boolean') room.settings.dynamicLighting = patch.dynamicLighting;
    if (patch.soloRole === 'hider' || patch.soloRole === 'seeker') room.settings.soloRole = patch.soloRole;
    io.to(room.code).emit('settingsUpdated', room.settings);
    broadcastRoomList();
  });

  socket.on('startGame', () => {
    const room = rooms.get(currentRoomCode);
    if (!room || room.hostId !== socket.id) return;
    if (room.phase !== 'LOBBY') return;
    startRound(room);
  });

  socket.on('playerMove', (data) => {
    const room = rooms.get(currentRoomCode);
    if (!room) return;
    const p = room.players.get(socket.id);
    if (!p) return;

    p.x = Number(data.x) || p.x;
    p.y = Number(data.y) ?? p.y;
    p.z = Number(data.z) || p.z;
    p.rotY = Number(data.rotY) || 0;
    p.anim = String(data.anim || 'idle');
    p.crouched = Boolean(data.crouched);
    p.lockedRot = Boolean(data.lockedRot);

    socket.to(room.code).emit('remoteMove', {
      id: p.id, x: p.x, y: p.y, z: p.z, rotY: p.rotY, anim: p.anim, crouched: p.crouched, lockedRot: p.lockedRot
    });
  });

  socket.on('morphProp', ({ propType }) => {
    const room = rooms.get(currentRoomCode);
    if (!room) return;
    const p = room.players.get(socket.id);
    if (!p || !p.alive || p.role !== 'hider') return;
    if (room.phase !== 'HIDING' && room.phase !== 'SEEKING') return;

    if (propType === null) {
      if (p.propType && p.propExpiresAt && (p.propExpiresAt - Date.now()) < 15000) {
        p.blockedPropType = p.propType;
      }
      p.propType = null;
      p.propExpiresAt = null;
      p.lockedRot = false;
      io.to(room.code).emit('playerMorphed', {
        id: p.id, propType: null, propExpiresAt: null, blockedPropType: p.blockedPropType
      });
      return;
    }

    if (!PROP_TYPES.includes(propType)) return;
    if (p.blockedPropType && p.blockedPropType === propType) {
      socket.emit('toastMsg', 'You must change to a DIFFERENT prop after the 2:00 limit!');
      return;
    }
    if (p.propType === propType) {
      socket.emit('toastMsg', 'Already this prop! Pick a DIFFERENT prop to reset your 2:00 timer.');
      return;
    }

    p.propType = propType;
    p.propExpiresAt = Date.now() + PROP_MAX_MS;
    p.blockedPropType = null;
    p.lockedRot = false;

    io.to(room.code).emit('playerMorphed', {
      id: p.id, propType: p.propType, propExpiresAt: p.propExpiresAt, blockedPropType: null
    });
  });

  socket.on('taunt', () => {
    const room = rooms.get(currentRoomCode);
    if (!room) return;
    const p = room.players.get(socket.id);
    if (!p || !p.alive || p.role !== 'hider') return;
    const now = Date.now();
    if (now - p.lastTauntAt < TAUNT_COOLDOWN_MS) return;
    p.lastTauntAt = now;

    io.to(room.code).emit('playerTaunt', {
      id: p.id, name: p.name, x: p.x, y: p.y + 0.6, z: p.z
    });
  });

  socket.on('seekerAttack', ({ hitPlayerId, hitWorldProp }) => {
    const room = rooms.get(currentRoomCode);
    if (!room || room.phase !== 'SEEKING') return;
    const seeker = room.players.get(socket.id);
    if (!seeker || !seeker.alive || seeker.role !== 'seeker') return;
    const now = Date.now();
    if (now - seeker.lastAttackAt < ATTACK_COOLDOWN_MS) return;
    seeker.lastAttackAt = now;

    io.to(room.code).emit('playerStabbed', { id: seeker.id });

    if (hitPlayerId) {
      const target = room.players.get(hitPlayerId);
      if (target && target.alive && target.role === 'hider') {
        const dist = Math.hypot(seeker.x - target.x, seeker.z - target.z);
        if (dist <= 3.6) {
          target.hp = Math.max(0, target.hp - 50);
          io.to(room.code).emit('playerDamaged', { id: target.id, hp: target.hp, by: seeker.name });

          if (target.hp <= 0) {
            target.alive = false;
            target.propType = null;
            target.propExpiresAt = null;
            target.anim = 'die';
            seeker.score += 50;

            io.to(room.code).emit('playerEliminated', { id: target.id, name: target.name, by: seeker.name });
            io.to(room.code).emit('chatMessage', { system: true, text: `${seeker.name} eliminated ${target.name}!` });

            if (room.players.size > 1) {
              const aliveHiders = Array.from(room.players.values()).filter((pl) => pl.role === 'hider' && pl.alive);
              if (aliveHiders.length === 0) endRound(room, 'SEEKERS', 'All Hiders have been found!');
            }
          }
          return;
        }
      }
    }

    if (hitWorldProp) {
      seeker.hp = Math.max(0, seeker.hp - 15);
      io.to(room.code).emit('playerDamaged', { id: seeker.id, hp: seeker.hp, wrongProp: true });
      if (seeker.hp <= 0 && room.players.size > 1) {
        seeker.alive = false;
        seeker.anim = 'die';
        const aliveSeekers = Array.from(room.players.values()).filter((pl) => pl.role === 'seeker' && pl.alive);
        if (aliveSeekers.length === 0) endRound(room, 'HIDERS', 'All Seekers ran out of HP attacking fake props!');
      }
    }
  });

  socket.on('chatMessage', (text) => {
    const room = rooms.get(currentRoomCode);
    if (!room) return;
    const p = room.players.get(socket.id);
    if (!p) return;
    const clean = String(text || '').trim().slice(0, 140);
    if (!clean) return;
    io.to(room.code).emit('chatMessage', { name: p.name, text: clean, role: p.role });
  });

  function leaveCurrentRoom() {
    if (!currentRoomCode) return;
    const room = rooms.get(currentRoomCode);
    socket.leave(currentRoomCode);
    currentRoomCode = null;
    if (!room) return;

    const leaving = room.players.get(socket.id);
    room.players.delete(socket.id);

    if (room.players.size === 0) {
      rooms.delete(room.code);
    } else {
      if (room.hostId === socket.id) room.hostId = room.players.keys().next().value;
      if (leaving) io.to(room.code).emit('chatMessage', { system: true, text: `${leaving.name} left the room.` });
      if (room.phase === 'HIDING' || room.phase === 'SEEKING') {
        const aliveHiders = Array.from(room.players.values()).filter((p) => p.role === 'hider' && p.alive);
        const aliveSeekers = Array.from(room.players.values()).filter((p) => p.role === 'seeker' && p.alive);
        if (room.players.size >= 1 && aliveHiders.length === 0 && aliveSeekers.length > 0) {
          endRound(room, 'SEEKERS', 'No Hiders remaining!');
        } else if (room.players.size >= 1 && aliveSeekers.length === 0 && aliveHiders.length > 0) {
          endRound(room, 'HIDERS', 'No Seekers remaining!');
        }
      }
      io.to(room.code).emit('roomState', serializeRoom(room));
    }
    broadcastRoomList();
  }

  socket.on('leaveRoom', leaveCurrentRoom);
  socket.on('disconnect', leaveCurrentRoom);
});

server.listen(PORT, () => {
  console.log(`==============================================`);
  console.log(` Anshu's Game - 3D Prop Hunt running on :${PORT}`);
  console.log(` Manifest:`, JSON.stringify(cachedManifest, null, 2));
  console.log(`==============================================`);
});
