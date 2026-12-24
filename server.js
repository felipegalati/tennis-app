const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

// ─── Game modes ───────────────────────────────────────────────────────────────

const GAME_MODES = {
  bo3:      { label: 'Melhor de 3 sets',              setsToWin: 2, supertiebreak: false },
  bo5:      { label: 'Melhor de 5 sets',              setsToWin: 3, supertiebreak: false },
  bo3super: { label: 'Bo3 + Supertiebreak no 3º set', setsToWin: 2, supertiebreak: true  },
  bo2super: { label: '2 sets + Supertiebreak',        setsToWin: 2, supertiebreak: true, alwaysSuper: true },
  bo1:      { label: '1 Set',                         setsToWin: 1, supertiebreak: false },
  proset:   { label: 'Pro Set (até 8 games)',         setsToWin: 1, proSet: true          },
};

// ─── State ────────────────────────────────────────────────────────────────────

function createState(mode = 'bo3') {
  return {
    players:        ['Jogador A', 'Jogador B'],
    colors:         ['#1a3a2a', '#1a2a3a'],
    points:         [0, 0],
    games:          [0, 0],
    sets:           [[0, 0]],
    serving:        0,
    tiebreak:       false,
    supertiebreak:  false,
    tiebreakPoints: [0, 0],
    matchOver:      false,
    winner:         null,
    mode,
    history:        [],
  };
}

let state = createState();

function getMode()    { return GAME_MODES[state.mode] || GAME_MODES.bo3; }
function currentSet() { return state.sets[state.sets.length - 1]; }

function setsWon(player) {
  return state.sets.slice(0, -1).filter(s =>
    player === 0 ? s[0] > s[1] : s[1] > s[0]
  ).length;
}

function snapshot() {
  const s = JSON.parse(JSON.stringify(state));
  delete s.history;
  return s;
}

function checkMatchOver() {
  const { setsToWin } = getMode();
  if (setsWon(0) >= setsToWin) { state.matchOver = true; state.winner = 0; }
  if (setsWon(1) >= setsToWin) { state.matchOver = true; state.winner = 1; }
}

function shouldBeSupertiebreak() {
  const mode = getMode();
  if (!mode.supertiebreak) return false;
  const sw0 = setsWon(0), sw1 = setsWon(1);
  if (mode.alwaysSuper && sw0 === 1 && sw1 === 1) return true;
  if (!mode.alwaysSuper && sw0 === 1 && sw1 === 1) return true;
  return false;
}

function setTarget() { return getMode().proSet ? 8 : 6; }

// ─── Core award-game ──────────────────────────────────────────────────────────

function awardGame(player) {
  state.points         = [0, 0];
  state.tiebreak       = false;
  state.supertiebreak  = false;
  state.tiebreakPoints = [0, 0];
  currentSet()[player]++;

  const T = setTarget();
  const [a, b] = currentSet();
  const setWon = (a >= T && a - b >= 2) || (b >= T && b - a >= 2) || a === T + 1 || b === T + 1;

  if (setWon) {
    state.sets.push([0, 0]);
    checkMatchOver();
  }

  if (!state.matchOver) {
    const [ca, cb] = currentSet();
    if (shouldBeSupertiebreak() && ca === 0 && cb === 0) {
      state.supertiebreak = true;
      state.tiebreak = true;
    } else if (ca === T && cb === T) {
      state.tiebreak = true;
    }
  }

  state.serving = 1 - state.serving;
}

// ─── Actions ──────────────────────────────────────────────────────────────────

function addPoint(player) {
  if (state.matchOver) return;
  state.history.push(snapshot());

  // ── Tiebreak / Supertiebreak ─────────────────────────────
  if (state.tiebreak) {
    const target = state.supertiebreak ? 10 : 7;
    state.tiebreakPoints[player]++;
    const other = 1 - player;

    if (
      state.tiebreakPoints[player] >= target &&
      state.tiebreakPoints[player] - state.tiebreakPoints[other] >= 2
    ) {
      awardGame(player);
    } else {
      // troca saque: 1 ponto (primeira troca) e depois a cada 2 pontos
      const total = state.tiebreakPoints[0] + state.tiebreakPoints[1];
      if (total % 2 === 1) state.serving = 1 - state.serving;
    }
    return;
  }

  // ── Game normal (0,15,30,40,Adv) ─────────────────────────
  const other = 1 - player;
  const p = state.points[player];
  const o = state.points[other];

  // Se alguém está em vantagem (Adv)
  if (p === 4) {
    // Adv e ganhou o ponto => fecha o game
    awardGame(player);
    return;
  }
  if (o === 4) {
    // O outro tinha Adv; este ponto volta para Deuce (40-40)
    state.points = [3, 3];
    return;
  }

  // Ambos em 40 (Deuce): quem ganha vai para Adv
  if (p === 3 && o === 3) {
    state.points[player] = 4;
    return;
  }

  // Se eu estou em 40 e o outro abaixo de 40, este ponto fecha o game
  if (p === 3 && o < 3) {
    awardGame(player);
    return;
  }

  // Caso geral: só incrementa (0->15->30->40)
  state.points[player]++;
}

function addGame(player) {
  if (state.matchOver) return;
  state.history.push(snapshot());
  state.points = [0, 0];
  state.tiebreak = false;
  state.tiebreakPoints = [0, 0];
  const T = setTarget();
  currentSet()[player]++;
  const [a, b] = currentSet();
  const setWon = (a >= T && a - b >= 2) || (b >= T && b - a >= 2) || a === T + 1 || b === T + 1;
  if (setWon) { state.sets.push([0, 0]); checkMatchOver(); }
  if (!state.matchOver && currentSet()[0] === T && currentSet()[1] === T) state.tiebreak = true;
  state.serving = 1 - state.serving;
}

function removeGame(player) {
  if (state.matchOver) return;
  state.history.push(snapshot());
  state.points = [0, 0];
  state.tiebreak = false;
  state.tiebreakPoints = [0, 0];
  if (currentSet()[player] > 0) currentSet()[player]--;
}

function addSet(player) {
  if (state.matchOver) return;
  state.history.push(snapshot());
  state.points = [0, 0];
  state.tiebreak = false;
  state.tiebreakPoints = [0, 0];
  const T = setTarget();
  currentSet()[player]     = T;
  currentSet()[1 - player] = Math.min(currentSet()[1 - player], T - 2);
  state.sets.push([0, 0]);
  checkMatchOver();
}

function removeSet(player) {
  state.history.push(snapshot());
  state.points = [0, 0];
  state.tiebreak = false;
  state.tiebreakPoints = [0, 0];
  state.matchOver = false;
  state.winner = null;
  const completed = state.sets.slice(0, -1);
  for (let i = completed.length - 1; i >= 0; i--) {
    const s = completed[i];
    if ((player === 0 && s[0] > s[1]) || (player === 1 && s[1] > s[0])) {
      state.sets.splice(i, 1);
      if (state.sets.length === 0) state.sets = [[0, 0]];
      return;
    }
  }
}

function giveVictory(player) {
  state.history.push(snapshot());
  state.matchOver = true;
  state.winner    = player;
}

function undo() {
  if (state.history.length === 0) return;
  const prev = state.history.pop();
  prev.history = state.history;
  state = prev;
}

function resetMatch(mode) {
  const names  = [...state.players];
  const colors = [...state.colors];
  state = createState(mode || state.mode);
  state.players = names;
  state.colors  = colors;
}

// ─── Public state ─────────────────────────────────────────────────────────────

function getPublicState() {
  const displayPoints = (pi) => {
    if (state.tiebreak) return String(state.tiebreakPoints[pi]);
    const v = state.points[pi];
    if (v === 4) return 'Adv';
    return ['0','15','30','40'][v] || '0';
  };
  return {
    players:       state.players,
    colors:        state.colors,
    points:        [displayPoints(0), displayPoints(1)],
    games:         currentSet(),
    sets:          state.sets.slice(0, -1),
    serving:       state.serving,
    tiebreak:      state.tiebreak,
    supertiebreak: state.supertiebreak,
    matchOver:     state.matchOver,
    winner:        state.winner,
    mode:          state.mode,
    modeLabel:     getMode().label,
    gameModes:     Object.entries(GAME_MODES).map(([k, v]) => ({ id: k, label: v.label })),
  };
}

// ─── HTTP ─────────────────────────────────────────────────────────────────────

const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript' };

const server = http.createServer((req, res) => {
  const routes = { '/': 'index.html', '/control': 'control.html', '/overlay': 'overlay.html', '/display': 'display.html' };
  const file     = routes[req.url] || req.url.slice(1);
  const filePath = path.join(__dirname, 'public', file);
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'text/plain' });
    res.end(data);
  });
});

// ─── WebSocket ────────────────────────────────────────────────────────────────

const wss = new WebSocketServer({ server });
const clients = new Set();

function broadcast(data) {
  const msg = JSON.stringify(data);
  for (const c of clients) if (c.readyState === 1) c.send(msg);
}

wss.on('connection', (ws) => {
  clients.add(ws);
  ws.send(JSON.stringify({ type: 'state', data: getPublicState() }));

  ws.on('message', (raw) => {
    let msg; try { msg = JSON.parse(raw); } catch { return; }
    switch (msg.action) {
      case 'point':        addPoint(msg.player);                              break;
      case 'add_game':     addGame(msg.player);                               break;
      case 'remove_game':  removeGame(msg.player);                            break;
      case 'add_set':      addSet(msg.player);                                break;
      case 'remove_set':   removeSet(msg.player);                             break;
      case 'give_victory': giveVictory(msg.player);                           break;
      case 'undo':         undo();                                            break;
      case 'reset':        resetMatch(msg.mode);                              break;
      case 'set_name':     state.players[msg.player] = msg.name;             break;
      case 'set_color':    state.colors[msg.player]  = msg.color;            break;
      case 'set_mode':     if (GAME_MODES[msg.mode]) resetMatch(msg.mode);   break;
      case 'set_server':   state.history.push(snapshot()); state.serving = msg.player; break;
    }
    broadcast({ type: 'state', data: getPublicState() });
  });

  ws.on('close', () => clients.delete(ws));
});

// ─── Start ────────────────────────────────────────────────────────────────────

const PORT = 3000;
server.listen(PORT, '0.0.0.0', () => {
  const nets = require('os').networkInterfaces();
  let ip = 'localhost';
  for (const n of Object.values(nets).flat())
    if (n.family === 'IPv4' && !n.internal) { ip = n.address; break; }
  console.log(`\n🎾  Tennis Score Server rodando!\n`);
  console.log(`   Controle:   http://localhost:${PORT}/control`);
  console.log(`   Rede local: http://${ip}:${PORT}/control`);
  console.log(`   OBS:        http://localhost:${PORT}/overlay`);
  console.log(`   Painel TV:  http://${ip}:${PORT}/display\n`);
});
