// Chơi cùng bạn bè: nối trực tiếp giữa các máy (WebRTC qua PeerJS), không cần máy chủ riêng.
// Chủ phòng là trạm trung chuyển: nhận trạng thái của từng người rồi phát lại cho cả phòng.
import { Peer } from 'peerjs';

const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PREFIX = 'duaechdamlay-v1-';
const SEND_HZ = 20;
const STATE = ['ride', 'knocked', 'respawn'];
const TONGUE = ['idle', 'windup', 'fly', 'retract'];
const SURF = ['road', 'grass', 'mud', 'pad', 'deep', 'air'];

export function makeCode() {
  let s = '';
  for (let k = 0; k < 5; k++) s += ALPHA[Math.floor(Math.random() * ALPHA.length)];
  return s;
}
export function cleanCode(s) {
  return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
}

const r2 = (v) => Math.round(v * 100) / 100;

// Gói trạng thái một tay đua thành mảng số ngắn gọn
export function pack(r, hits) {
  const t = r.tongue;
  return [
    r.idx, r2(r.x), r2(r.y), r2(r.z), r2(r.yaw), r2(r.speed), r2(r.vy),
    (r.grounded ? 1 : 0) | (r.drifting ? 2 : 0) | (r.charging ? 4 : 0) | (r.finished ? 8 : 0),
    STATE.indexOf(r.state), r.laps, r2(r.dist), r2(r.boostT), r2(r.boostAmt), r2(r.shieldT), r2(r.spinT), r2(r.stunT), r2(r.immuneT),
    r2(r.driftT), r.driftDir, TONGUE.indexOf(t.state), r2(t.tipX), r2(t.tipY), r2(t.tipZ), r2(t.t), t.target ? t.target.idx : -1,
    r2(r.finishTime), r2(r.chargeT), r2(r.staggerT), r2(r.knockT), Math.max(0, SURF.indexOf(r.surface)), hits || 0, r.falls || 0,
  ];
}

export function unpack(a, r, g) {
  const now = performance.now();
  r.snaps.push({ t: now, x: a[1], y: a[2], z: a[3], yaw: a[4] });
  if (r.snaps.length > 12) r.snaps.shift();
  r.speed = a[5]; r.vy = a[6];
  const f = a[7];
  r.grounded = !!(f & 1); r.drifting = !!(f & 2); r.charging = !!(f & 4);
  const fin = !!(f & 8);
  const st = STATE[a[8]] || 'ride';
  if (st === 'respawn' && r.state !== 'respawn') {
    r.splashX = r.x; r.splashZ = r.z;
    g.fx.splash(r.x, 0.1, r.z, 20);
    g.spawnStork(r);
  }
  r.state = st;
  r.laps = a[9]; r.dist = a[10]; r.boostT = a[11]; r.boostAmt = a[12]; r.shieldT = a[13]; r.spinT = a[14]; r.stunT = a[15]; r.immuneT = a[16];
  r.driftT = a[17]; r.driftDir = a[18];
  const t = r.tongue;
  t.state = TONGUE[a[19]] || 'idle'; t.tipX = a[20]; t.tipY = a[21]; t.tipZ = a[22]; t.t = a[23];
  const tg = a[24] >= 0 ? g.racers[a[24]] : null;
  t.target = tg;
  // lưỡi của người khác đang bay tới tay đua trên máy mình: để còn kịp cắn lại
  for (const o of g.racers) {
    if (o.remote) continue;
    const coming = o === tg && (t.state === 'windup' || t.state === 'fly');
    if (coming) o.incoming = r;
    else if (o.incoming === r) o.incoming = null;
  }
  if (!r.ftFixed) r.finishTime = a[25];
  r.chargeT = a[26]; r.staggerT = a[27]; r.knockT = a[28]; r.surface = SURF[a[29]] || 'road';
  g.stats.hits[r.idx] = a[30]; r.falls = a[31];
  if (fin && !r.finished) {
    r.finished = true;
    if (g.winnerTime === null) g.winnerTime = g.raceTime;
  }
}

export class Net {
  constructor(game) {
    this.g = game;
    this.peer = null;
    this.isHost = false;
    this.conns = new Map(); // chủ phòng: id người chơi -> kết nối
    this.hostConn = null;
    this.myId = null;
    this.code = null;
    this.players = []; // [{ id, name, frog }]
    this.settings = { map: 0, diff: 'thuong', ai: true };
    this.sendT = 0;
    this.latest = new Map(); // chủ phòng: trạng thái mới nhất của từng người chơi
    this.readySet = new Set();
    this.onLobby = () => {};
    this.onStatus = () => {};
    this.closed = false;
  }

  peerOptions() {
    // ?peer=localhost:9000 để thử với máy chủ PeerJS chạy trên máy
    const q = new URLSearchParams(location.search).get('peer');
    const base = { debug: 0 };
    if (!q) return base;
    const [host, port] = q.split(':');
    return { ...base, host, port: +port || 9000, path: '/', secure: false };
  }

  host(name, frog) {
    this.isHost = true;
    this.myId = 'host';
    this.players = [{ id: 'host', name, frog }];
    return new Promise((resolve, reject) => {
      let tries = 0;
      const attempt = () => {
        this.code = makeCode();
        const p = new Peer(PREFIX + this.code, this.peerOptions());
        this.peer = p;
        p.on('open', () => resolve(this.code));
        p.on('connection', (c) => this.acceptConn(c));
        p.on('error', (e) => {
          if (e.type === 'unavailable-id' && tries++ < 4) { p.destroy(); attempt(); return; }
          if (!this.code || !p.open) reject(e);
          else this.onStatus(errText(e));
        });
        p.on('disconnected', () => { if (!this.closed) p.reconnect(); });
      };
      attempt();
    });
  }

  acceptConn(c) {
    c.on('open', () => {});
    c.on('data', (m) => this.hostRecv(c, m));
    c.on('close', () => this.dropPlayer(c.peer));
    c.on('error', () => this.dropPlayer(c.peer));
  }

  // tên trùng thì thêm số để còn phân biệt
  uniqueName(n) {
    const used = new Set(this.players.map((p) => p.name));
    if (!used.has(n)) return n;
    for (let k = 2; k < 20; k++) { const v = n.slice(0, 11) + ' ' + k; if (!used.has(v)) return v; }
    return n;
  }

  dropPlayer(id) {
    if (!this.conns.has(id)) return;
    this.conns.delete(id);
    const pl = this.players.find((p) => p.id === id);
    this.players = this.players.filter((p) => p.id !== id);
    this.readySet.delete(id);
    this.broadcast({ t: 'left', id });
    this.g.netLeft(id, pl);
    this.pushLobby();
  }

  hostRecv(c, m) {
    const id = c.peer;
    if (m.t === 'hello') {
      const racing = this.g.mpPhase === 'race' || this.g.mpPhase === 'loading';
      if (this.players.length >= 8 || racing) {
        c.send({ t: 'full', reason: this.players.length >= 8 ? 'Phòng đã đủ 8 người.' : 'Phòng đang đua.', racing: racing && this.players.length < 8 });
        setTimeout(() => c.close(), 400);
        return;
      }
      this.conns.set(id, c);
      this.players.push({ id, name: this.uniqueName(cleanName(m.name)), frog: clampFrog(m.frog) });
      c.send({ t: 'welcome', id });
      this.pushLobby();
      return;
    }
    if (!this.conns.has(id)) return;
    if (m.t === 'frog') { const p = this.players.find((x) => x.id === id); if (p) p.frog = clampFrog(m.frog); this.pushLobby(); }
    else if (m.t === 'name') { const p = this.players.find((x) => x.id === id); if (p) { p.name = ''; p.name = this.uniqueName(cleanName(m.name)); } this.pushLobby(); }
    else if (m.t === 'ready') { this.readySet.add(id); this.checkReady(); }
    else if (m.t === 's') { this.latest.set(id, m.d); this.g.netSnap(m.d); }
    else if (m.t === 'e') {
      this.g.netEvent(m.e);
      for (const [cid, cc] of this.conns) if (cid !== id && cc.open) cc.send(m);
    }
  }

  join(code, name, frog) {
    this.isHost = false;
    this.code = cleanCode(code);
    return new Promise((resolve, reject) => {
      const p = new Peer(undefined, this.peerOptions());
      this.peer = p;
      let done = false;
      const fail = (txt) => { if (!done) { done = true; reject(new Error(txt)); } else this.onStatus(txt); };
      p.on('open', () => {
        const c = p.connect(PREFIX + this.code, { reliable: true, serialization: 'json' });
        this.hostConn = c;
        c.on('open', () => c.send({ t: 'hello', name, frog }));
        c.on('data', (m) => {
          if (m.t === 'welcome') { this.myId = m.id; done = true; clearTimeout(this.joinTimer); resolve(); return; }
          if (m.t === 'full') { clearTimeout(this.joinTimer); this.rejectedRacing = !!m.racing; fail(m.reason); return; }
          this.clientRecv(m);
        });
        c.on('close', () => { if (!this.closed) { this.g.netHostGone(); } });
        c.on('error', () => fail('Mất kết nối với chủ phòng.'));
      });
      p.on('error', (e) => fail(errText(e)));
      // chỉ báo hết giờ khi chưa vào được phòng
      clearTimeout(this.joinTimer);
      this.joinTimer = setTimeout(() => { if (!done) fail('Không vào được phòng. Kiểm tra lại mã phòng và mạng.'); }, 15000);
    });
  }

  clientRecv(m) {
    if (m.t === 'lobby') { this.players = m.players; this.settings = m.settings; this.onLobby(); }
    else if (m.t === 'start') this.g.netStart(m);
    else if (m.t === 'go') this.g.netGo();
    else if (m.t === 'S') { if (m.rt !== undefined) this.g.netClock(m.rt); for (const a of m.d) this.g.netSnap(a); }
    else if (m.t === 'fin') this.g.netFin(m.idx, m.ft);
    else if (m.t === 'rd') this.g.netReadyList(m.n, m.of);
    else if (m.t === 'e') this.g.netEvent(m.e);
    else if (m.t === 'left') { this.players = this.players.filter((p) => p.id !== m.id); this.g.netLeft(m.id); this.onLobby(); }
    else if (m.t === 'lobbyback') this.g.netBackToLobby();
  }

  send(m) {
    if (this.isHost) return;
    if (this.hostConn && this.hostConn.open) this.hostConn.send(m);
  }
  broadcast(m) {
    for (const c of this.conns.values()) if (c.open) c.send(m);
  }

  pushLobby() {
    if (!this.isHost) return;
    this.broadcast({ t: 'lobby', players: this.players, settings: this.settings });
    this.onLobby();
  }

  setFrog(frog) {
    const me = this.players.find((p) => p.id === this.myId);
    if (me) me.frog = frog;
    if (this.isHost) this.pushLobby();
    else this.send({ t: 'frog', frog });
  }

  // chủ phòng chia chỗ trên vạch xuất phát rồi báo cả phòng
  startRace() {
    const { map, diff, ai } = this.settings;
    // mỗi người giữ màu như trong phòng chờ (theo thứ tự vào phòng), ếch máy lấy các màu còn lại
    const humans = this.players.map((p, k) => ({ owner: p.id, frog: p.frog, name: p.name, rider: k % 8 }));
    const freeRider = [0, 1, 2, 3, 4, 5, 6, 7].filter((c) => !humans.some((h) => h.rider === c));
    const n = ai ? 8 : humans.length;
    const taken = new Set(humans.map((h) => h.frog));
    const free = [0, 1, 2, 3, 4, 5, 6, 7].filter((k) => !taken.has(k));
    const bots = [];
    for (let k = humans.length; k < n; k++) bots.push({ owner: 'ai', rider: freeRider.shift() ?? 1 + (k % 7), frog: free.length ? free.splice(Math.floor(Math.random() * free.length), 1)[0] : Math.floor(Math.random() * 8) });
    const roster = [...bots, ...humans];
    // người chơi xếp chỗ ngẫu nhiên ở các hàng sau, ếch máy đứng trước
    const hs = roster.slice(bots.length);
    for (let k = hs.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [hs[k], hs[j]] = [hs[j], hs[k]]; }
    const final = [...bots, ...hs];
    this.readySet = new Set(['host']);
    this.latest.clear();
    const msg = { t: 'start', map, diff, roster: final };
    this.broadcast(msg);
    this.g.netStart(msg);
    clearTimeout(this.readyTimer);
    this.readyTimer = setTimeout(() => this.go(), 9000);
  }

  markReady() {
    if (this.isHost) { this.readySet.add('host'); this.checkReady(); }
    else this.send({ t: 'ready' });
  }

  checkReady() {
    if (!this.isHost || this.g.mpPhase !== 'loading') return;
    const n = this.players.filter((p) => this.readySet.has(p.id)).length;
    this.broadcast({ t: 'rd', n, of: this.players.length });
    this.g.netReadyList(n, this.players.length);
    if (this.players.every((p) => this.readySet.has(p.id))) this.go();
  }

  go() {
    clearTimeout(this.readyTimer);
    if (this.g.mpPhase !== 'loading') return;
    this.broadcast({ t: 'go' });
    this.g.netGo();
  }

  backToLobby() {
    if (!this.isHost) return;
    this.broadcast({ t: 'lobbyback' });
    this.g.netBackToLobby();
  }

  emit(e) {
    if (this.isHost) this.broadcast({ t: 'e', e });
    else this.send({ t: 'e', e });
  }

  // gửi trạng thái khoảng 20 lần mỗi giây
  tick(dt) {
    this.sendT += dt;
    if (this.sendT < 1 / SEND_HZ) return;
    this.sendT = 0;
    const g = this.g;
    const mine = g.racers.filter((r) => !r.remote).map((r) => pack(r, g.stats.hits[r.idx]));
    if (this.isHost) {
      const all = [...mine];
      for (const d of this.latest.values()) all.push(d);
      this.latest.clear();
      if (all.length) this.broadcast({ t: 'S', d: all, rt: Math.round(g.raceTime * 100) / 100 });
      // chủ phòng cũng cần thấy người chơi khác
    } else if (mine.length) this.send({ t: 's', d: mine[0] });
  }

  close() {
    this.closed = true;
    clearTimeout(this.readyTimer);
    clearTimeout(this.joinTimer);
    try { if (this.hostConn) this.hostConn.close(); } catch (e) {}
    for (const c of this.conns.values()) { try { c.close(); } catch (e) {} }
    try { if (this.peer) this.peer.destroy(); } catch (e) {}
    this.conns.clear();
  }
}

function cleanName(s) {
  return String(s || 'Ếch').replace(/[<>&"]/g, '').trim().slice(0, 14) || 'Ếch';
}
function clampFrog(f) {
  f = Math.floor(+f);
  return f >= 0 && f < 8 ? f : 0;
}
function errText(e) {
  const t = e && e.type;
  if (t === 'peer-unavailable') return 'Không tìm thấy phòng này. Kiểm tra lại mã phòng nhé.';
  if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') return 'Không kết nối được máy chủ ghép phòng. Kiểm tra mạng rồi thử lại.';
  if (t === 'browser-incompatible') return 'Trình duyệt này không hỗ trợ chơi chung.';
  if (t === 'unavailable-id') return 'Mã phòng bị trùng, thử tạo lại.';
  return 'Có lỗi kết nối, thử lại sau nhé.';
}
