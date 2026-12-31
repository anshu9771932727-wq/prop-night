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
// Auto-Extract Uploaded .zip Assets on Startup (Map + 5 Prop Packs)
// Supports placing zips in ./public/assets/ OR in repo root ./
// ------------------------------------------------------------------
const ZIP_MAPPINGS = [
  { zip: 'backrooms_vr.zip', target: path.join(ASSETS_DIR, 'map'), marker: 'scene.gltf' },
  { zip: 'Barrel_02_2k.gltf.zip', target: path.join(ASSETS_DIR, 'props', 'barrel_02'), marker: 'Barrel_02_2k.gltf' },
  { zip: 'plastic_crate_02_2k.gltf.zip', target: path.join(ASSETS_DIR, 'props', 'plastic_crate'), marker: 'plastic_crate_02_2k.gltf' },
  { zip: 'wine_barrel_01_2k.gltf.zip', target: path.join(ASSETS_DIR, 'props', 'wine_barrel'), marker: 'wine_barrel_01_2k.gltf' },
  { zip: 'wine_bottles_01_2k.gltf.zip', target: path.join(ASSETS_DIR, 'props', 'wine_bottles'), marker: 'wine_bottles_01_2k.gltf' },
  { zip: 'wooden_lantern_01_1k.gltf.zip', target: path.join(ASSETS_DIR, 'props', 'wooden_lantern'), marker: 'wooden_lantern_01_1k.gltf' }
];

function extractZipAssets() {
  for (const item of ZIP_MAPPINGS) {
    const markerPath = path.join(item.target, item.marker);
    if (fs.existsSync(markerPath)) continue;

    const candidates = [
      path.join(ASSETS_DIR, item.zip),
      path.join(ASSETS_DIR, 'props', item.zip),
      path.join(ASSETS_DIR, 'map', item.zip),
      path.join(__dirname, item.zip)
    ];

    const foundZip = candidates.find((p) => fs.existsSync(p));
    if (foundZip) {
      try {
        console.log(`[Assets] Extracting ${path.basename(foundZip)} -> ${path.relative(__dirname, item.target)}`);
        if (!fs.existsSync(item.target)) fs.mkdirSync(item.target, { recursive: true });
        const zip = new AdmZip(foundZip);
        zip.extractAllTo(item.target, true);
      } catch (err) {
        console.error(`[Assets] Failed extracting ${foundZip}:`, err.message);
      }
    }
  }
}

extractZipAssets();

// ------------------------------------------------------------------
// Smart Asset Finder (works whether files are in subfolders or flat)
// ------------------------------------------------------------------
function findFileUrl(possibleRelPaths) {
  for (const rel of possibleRelPaths) {
    const publicPath = path.join(PUBLIC_DIR, rel);
    if (fs.existsSync(publicPath)) {
      return '/' + rel.split(path.sep).join('/').replace(/^\/+/, '');
    }
    const rootPath = path.join(__dirname, rel);
    if (fs.existsSync(rootPath)) {
      return '/root-assets/' + encodeURIComponent(rel);
    }
  }
  return null;
}

function findTauntAudioUrl() {
  const dirs = [
    { dir: ASSETS_DIR, prefix: '/assets/' },
    { dir: path.join(ASSETS_DIR, 'audio'), prefix: '/assets/audio/' },
    { dir: path.join(ASSETS_DIR, 'sounds'), prefix: '/assets/sounds/' },
    { dir: __dirname, prefix: '/root-assets/' }
  ];
  const exts = ['.mp3', '.wav', '.ogg', '.m4a', '.webm'];
  for (const { dir, prefix } of dirs) {
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir);
    // Prefer files containing "taunt" or "sound", otherwise any audio file in assets
    const exact = files.find((f) => exts.includes(path.extname(f).toLowerCase()) && /taunt|sound|laugh|voice|sfx/i.test(f));
    if (exact) return prefix + encodeURIComponent(exact);
    if (dir !== __dirname) {
      const anyAudio = files.find((f) => exts.includes(path.extname(f).toLowerCase()));
      if (anyAudio) return prefix + encodeURIComponent(anyAudio);
    }
  }
  return null;
}

function buildAssetManifest() {
  const animList = {
    idle: 'Standing Idle.fbx',
    walk: 'Walking.fbx',
    run: 'Running.fbx',
    jump: 'Jump.fbx',
    standToCrouch: 'Standing To Crouched.fbx',
    crouchWalk: 'Crouch Walk.fbx',
    crouchedWalking: 'Crouched Walking.fbx',
    crouchToStand: 'Crouch To Stand.fbx',
    crouchToSprint: 'Crouched To Sprinting.fbx',
    knifeIdle: 'Knife Idle.fbx',
    stab: 'Stabbing.fbx',
    die: 'Dying.fbx'
  };

  const animations = {};
  for (const [key, fname] of Object.entries(animList)) {
    animations[key] = findFileUrl([
      path.join('assets', 'animations', fname),
      path.join('assets', fname),
      fname
    ]);
  }

  return {
    map: findFileUrl([
      path.join('assets', 'map', 'scene.gltf'),
      path.join('assets', 'scene.gltf'),
      'scene.gltf'
    ]),
    character: findFileUrl([
      path.join('assets', 'character.fbx'),
      path.join('assets', 'animations', 'character.fbx'),
      'character.fbx'
    ]),
    animations,
    props: {
      barrel_02: {
        name: 'Metal Barrel',
        url: findFileUrl([
          path.join('assets', 'props', 'barrel_02', 'Barrel_02_2k.gltf'),
          path.join('assets', 'Barrel_02_2k.gltf')
        ]),
        radius: 0.36,
        height: 0.90,
        scale: 1.0
      },
      plastic_crate: {
        name: 'Plastic Crate',
        url: findFileUrl([
          path.join('assets', 'props', 'plastic_crate', 'plastic_crate_02_2k.gltf'),
          path.join('assets', 'plastic_crate_02_2k.gltf')
        ]),
        radius: 0.35,
        height: 0.34,
        scale: 1.15
      },
      wine_barrel: {
        name: 'Wine Barrel',
        url: findFileUrl([
          path.join('assets', 'props', 'wine_barrel', 'wine_barrel_01_2k.gltf'),
          path.join('assets', 'wine_barrel_01_2k.gltf')
        ]),
        radius: 0.44,
        height: 0.90,
        scale: 1.0
      },
      wine_bottles: {
        name: 'Wine Bottles',
        url: findFileUrl([
          path.join('assets', 'props', 'wine_bottles', 'wine_bottles_01_2k.gltf'),
          path.join('assets', 'wine_bottles_01_2k.gltf')
        ]),
        radius: 0.24,
        height: 0.42,
        scale: 1.35
      },
      wooden_lantern: {
        name: 'Wooden Lantern',
        url: findFileUrl([
          path.join('assets', 'props', 'wooden_lantern', 'wooden_lantern_01_1k.gltf'),
          path.join('assets', 'wooden_lantern_01_1k.gltf')
        ]),
        radius: 0.22,
        height: 0.56,
        scale: 1.15
      }
    },
    tauntAudio: findTauntAudioUrl()
  };
}

// Middleware
app.use(compression());
app.use(express.static(PUBLIC_DIR, { maxAge: '1d' }));

// Safe fallback route if user placed .fbx/.mp3 in repo root
app.get('/root-assets/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  const ext = path.extname(safeName).toLowerCase();
  const allowed = ['.fbx', '.gltf', '.glb', '.bin', '.png', '.jpg', '.jpeg', '.mp3', '.wav', '.ogg', '.m4a', '.webm'];
  if (!allowed.includes(ext)) return res.status(403).end();
  const fullPath = path.join(__dirname, safeName);
  if (!fs.existsSync(fullPath)) return res.status(404).end();
  res.sendFile(fullPath);
});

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
const PROP_MAX_MS = 120 * 1000; // Strict 2 minutes max per prop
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

  // Assign Seeker(s) & Hiders
  if (players.length === 1) {
    // Solo test mode: let the player test as Hider (and allow role switching in solo test)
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

// ------------------------------------------------------------------
// Authoritative Server Tick (250ms): Timers + Strict 2-Min Prop Limit
// ------------------------------------------------------------------
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.phase === 'LOBBY') continue;

    // 1. Enforce strict 2-minute prop timer for every morphed hider
    for (const p of room.players.values()) {
      if (p.role === 'hider' && p.alive && p.propType && p.propExpiresAt && now >= p.propExpiresAt) {
        const expiredType = p.propType;
        p.propType = null;
        p.propExpiresAt = null;
        p.blockedPropType = expiredType; // Cannot re-pick the exact same prop!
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

    // 2. Phase transitions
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

// ------------------------------------------------------------------
// Socket.IO Event Handlers
// ------------------------------------------------------------------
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
      settings: {
        dynamicLighting: true,
        soloRole: 'hider'
      },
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

  // Host-only Dynamic Lighting Toggle & Solo Role selector
  socket.on('updateSettings', (patch) => {
    const room = rooms.get(currentRoomCode);
    if (!room || room.hostId !== socket.id) return;
    if (typeof patch.dynamicLighting === 'boolean') {
      room.settings.dynamicLighting = patch.dynamicLighting;
    }
    if (patch.soloRole === 'hider' || patch.soloRole === 'seeker') {
      room.settings.soloRole = patch.soloRole;
    }
    io.to(room.code).emit('settingsUpdated', room.settings);
    broadcastRoomList();
  });

  socket.on('startGame', () => {
    const room = rooms.get(currentRoomCode);
    if (!room || room.hostId !== socket.id) return;
    if (room.phase !== 'LOBBY') return;
    startRound(room);
  });

  // Real-time player movement & animation sync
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
      id: p.id,
      x: p.x,
      y: p.y,
      z: p.z,
      rotY: p.rotY,
      anim: p.anim,
      crouched: p.crouched,
      lockedRot: p.lockedRot
    });
  });

  // Morph into a prop (with strict 2-minute limit enforcement)
  socket.on('morphProp', ({ propType }) => {
    const room = rooms.get(currentRoomCode);
    if (!room) return;
    const p = room.players.get(socket.id);
    if (!p || !p.alive || p.role !== 'hider') return;
    if (room.phase !== 'HIDING' && room.phase !== 'SEEKING') return;

    if (propType === null) {
      // Un-morph back to human
      // Remember the last prop if timer was nearly expired so player can't reset timer by unmorphing!
      if (p.propType && p.propExpiresAt && (p.propExpiresAt - Date.now()) < 15000) {
        p.blockedPropType = p.propType;
      }
      p.propType = null;
      p.propExpiresAt = null;
      p.lockedRot = false;
      io.to(room.code).emit('playerMorphed', {
        id: p.id,
        propType: null,
        propExpiresAt: null,
        blockedPropType: p.blockedPropType
      });
      return;
    }

    if (!PROP_TYPES.includes(propType)) return;

    // Enforce: cannot re-morph into the same prop that just hit the 2:00 limit
    if (p.blockedPropType && p.blockedPropType === propType) {
      socket.emit('toastMsg', 'You must change to a DIFFERENT prop after the 2:00 limit!');
      return;
    }

    // Enforce: if already this exact prop, do NOT reset the 2-minute timer
    if (p.propType === propType) {
      socket.emit('toastMsg', 'Already this prop! Pick a DIFFERENT prop to reset your 2:00 timer.');
      return;
    }

    p.propType = propType;
    p.propExpiresAt = Date.now() + PROP_MAX_MS;
    p.blockedPropType = null; // Switched successfully to a different prop!
    p.lockedRot = false;

    io.to(room.code).emit('playerMorphed', {
      id: p.id,
      propType: p.propType,
      propExpiresAt: p.propExpiresAt,
      blockedPropType: null
    });
  });

  // Taunt Sound Trigger
  socket.on('taunt', () => {
    const room = rooms.get(currentRoomCode);
    if (!room) return;
    const p = room.players.get(socket.id);
    if (!p || !p.alive || p.role !== 'hider') return;

    const now = Date.now();
    if (now - p.lastTauntAt < TAUNT_COOLDOWN_MS) return;
    p.lastTauntAt = now;

    io.to(room.code).emit('playerTaunt', {
      id: p.id,
      name: p.name,
      x: p.x,
      y: p.y + 0.6,
      z: p.z
    });
  });

  // Seeker Knife Attack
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
        const dx = seeker.x - target.x;
        const dz = seeker.z - target.z;
        const dist = Math.hypot(dx, dz);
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
            io.to(room.code).emit('chatMessage', {
              system: true,
              text: `${seeker.name} eliminated ${target.name}!`
            });

            // Check win condition (only in multiplayer)
            if (room.players.size > 1) {
              const aliveHiders = Array.from(room.players.values()).filter(
                (pl) => pl.role === 'hider' && pl.alive
              );
              if (aliveHiders.length === 0) {
                endRound(room, 'SEEKERS', 'All Hiders have been found!');
              }
            }
          }
          return;
        }
      }
    }

    // Wrong hit penalty when attacking a decoy world prop
    if (hitWorldProp) {
      seeker.hp = Math.max(0, seeker.hp - 15);
      io.to(room.code).emit('playerDamaged', { id: seeker.id, hp: seeker.hp, wrongProp: true });
      if (seeker.hp <= 0 && room.players.size > 1) {
        seeker.alive = false;
        seeker.anim = 'die';
        const aliveSeekers = Array.from(room.players.values()).filter(
          (pl) => pl.role === 'seeker' && pl.alive
        );
        if (aliveSeekers.length === 0) {
          endRound(room, 'HIDERS', 'All Seekers ran out of HP attacking fake props!');
        }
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
      if (room.hostId === socket.id) {
        room.hostId = room.players.keys().next().value;
      }
      if (leaving) {
        io.to(room.code).emit('chatMessage', { system: true, text: `${leaving.name} left the room.` });
      }
      // Check if game should end because team emptied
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
  console.log(` Manifest:`, JSON.stringify(buildAssetManifest(), null, 2));
  console.log(`==============================================`);
});
