import * as THREE from 'three';
import { CFG, ITEMS } from './config.js';

const fmtTime = (t) => {
  if (!isFinite(t)) return '--:--,--';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2).replace('.', ',')}`;
};
export { fmtTime };
const comma = (v, d = 1) => v.toFixed(d).replace('.', ',');

export const ICONS = {
  mushroom: `<svg viewBox="0 0 64 64"><path d="M8 34c0-14 11-24 24-24s24 10 24 24z" fill="#e8692f"/><circle cx="22" cy="24" r="5" fill="#fff6e0"/><circle cx="38" cy="19" r="4" fill="#fff6e0"/><circle cx="45" cy="29" r="3.5" fill="#fff6e0"/><rect x="23" y="34" width="18" height="18" rx="7" fill="#f4e9cf"/><circle cx="28" cy="42" r="2" fill="#333"/><circle cx="36" cy="42" r="2" fill="#333"/></svg>`,
  seed: `<svg viewBox="0 0 64 64"><ellipse cx="32" cy="34" rx="15" ry="18" fill="#6b4a2a"/><ellipse cx="27" cy="27" rx="5" ry="7" fill="#9c7448"/><path d="M32 16c-2-6 2-10 6-10" stroke="#3f8f4a" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M48 34h10M52 28l6 6-6 6" stroke="#F5C451" stroke-width="4" fill="none" stroke-linecap="round"/></svg>`,
  bubble: `<svg viewBox="0 0 64 64"><circle cx="32" cy="34" r="20" fill="#b8f0a0" fill-opacity=".55" stroke="#7cc860" stroke-width="3"/><ellipse cx="25" cy="26" rx="6" ry="4" fill="#fff" fill-opacity=".8" transform="rotate(-30 25 26)"/><circle cx="46" cy="15" r="5" fill="#b8f0a0" fill-opacity=".6" stroke="#7cc860" stroke-width="2"/></svg>`,
  shield: `<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="24" fill="#4f9b3a"/><path d="M32 32L32 8M32 32L54 22M32 32L52 46M32 32L32 56M32 32L12 46M32 32L10 22" stroke="#8cc463" stroke-width="2.5"/><path d="M32 32L41 8A24 24 0 0 0 23 8z" fill="#5b3a5e"/></svg>`,
  magic: `<svg viewBox="0 0 64 64"><path d="M10 40c10-2 16-12 26-12s14 6 14 12-6 10-10 6" stroke="#F28FB0" stroke-width="8" fill="none" stroke-linecap="round"/><circle cx="40" cy="46" r="6" fill="#F28FB0"/><path d="M48 10l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#F5C451"/><path d="M16 14l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" fill="#F5C451"/></svg>`,
};
ICONS.triple = ICONS.mushroom;

export class HUD {
  constructor(game) {
    this.g = game;
    const root = (this.root = document.getElementById('hud'));
    root.innerHTML = `
      <div class="tl">
        <div class="rank"><span id="h-rank">8</span><small>/8</small></div>
        <div class="chips"><div class="chip" id="h-lap">Vòng 1/3</div><div class="chip" id="h-time">0:00,00</div></div>
        <div class="stand" id="h-stand"></div>
      </div>
      <div class="tr">
        <div class="itembox" id="h-item"><div class="icon" id="h-icon"></div><div class="cnt" id="h-cnt"></div></div>
        <div class="itemname" id="h-iname">Chưa có vật phẩm</div>
        <div class="keyhint">Phím E hoặc chuột phải: dùng vật phẩm<br>Giữ S khi dùng: bắn ra sau</div>
      </div>
      <svg class="cone" id="h-cone" viewBox="-200 -170 400 180"><path id="h-conepath" d="" fill="rgba(242,143,176,.08)" stroke="#F28FB0" stroke-width="2.5" stroke-dasharray="8 7"/><circle id="h-aim" cx="0" cy="-130" r="5" fill="#F28FB0"/></svg>
      <div class="target" id="h-target"><div class="ring"></div><div class="tlabel" id="h-tlabel"></div></div>
      <div class="warn" id="h-warn">LƯỠI ĐANG TỚI! Nhảy để né, hoặc bấm chuột trái đúng lúc để cắn</div>
      <div class="vignette" id="h-vig"></div>
      <div class="big" id="h-big"></div>
      <div class="flash" id="h-flash"></div>
      <div class="hint" id="h-hint"></div>
      <div class="bl">
        <div class="buff" id="h-buff"><div class="bt" id="h-bt"></div><div class="bar"><i id="h-bbar"></i></div><div class="bs" id="h-bs"></div></div>
        <div class="buff mos" id="h-mos"><div class="bt">Nhảy đôi sẵn sàng</div><div class="bar"><i id="h-mbar"></i></div><div class="bs" id="h-ms"></div></div>
        <canvas id="h-map" width="400" height="340"></canvas>
      </div>
      <div class="charge" id="h-charge"><div class="bar"><i id="h-cbar"></i></div><div class="cl" id="h-cl">Giữ Space: nhảy tích lực</div></div>
      <div class="br">
        <div class="tongue" id="h-tongue">
          <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" stroke="#f8cfe0" stroke-width="9" fill="rgba(255,250,246,.88)"/><circle id="h-tring" cx="50" cy="50" r="42" stroke="#F28FB0" stroke-width="9" fill="none" stroke-linecap="round" transform="rotate(-90 50 50)" stroke-dasharray="264" stroke-dashoffset="0"/></svg>
          <div class="tv" id="h-tv">SẴN</div><div class="tk">Lưỡi · chuột trái</div>
        </div>
        <div class="speed"><span id="h-spd">0</span><small id="h-sub">m/s</small></div>
      </div>
      <div class="knock" id="h-knock">Bấm Space để leo lên yên nhanh hơn!</div>
    `;
    const $ = (id) => document.getElementById(id);
    this.el = {};
    for (const id of ['rank', 'lap', 'time', 'stand', 'item', 'icon', 'cnt', 'iname', 'cone', 'conepath', 'aim', 'target', 'tlabel', 'warn', 'vig', 'big', 'flash', 'hint', 'buff', 'bt', 'bbar', 'bs', 'mos', 'mbar', 'ms', 'map', 'charge', 'cbar', 'cl', 'tongue', 'tring', 'tv', 'spd', 'sub', 'knock'])
      this.el[id] = $('h-' + id);
    this.mapCtx = this.el.map.getContext('2d');
    this.bigT = 0;
    this.flashT = 0;
    this.prepMap();
    this.lastIcon = '';
    this.v = new THREE.Vector3();
    this.standRows = [];
    for (let k = 0; k < 8; k++) {
      const row = document.createElement('div');
      row.className = 'srow';
      row.innerHTML = `<b></b><i></i><span></span><em></em>`;
      this.el.stand.appendChild(row);
      this.standRows.push(row);
    }
  }

  prepMap() {
    const tr = this.g.track;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < tr.N; i++) {
      x0 = Math.min(x0, tr.px[i]); x1 = Math.max(x1, tr.px[i]);
      z0 = Math.min(z0, tr.pz[i]); z1 = Math.max(z1, tr.pz[i]);
    }
    const W = 400, H = 340, pad = 30;
    const sc = Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2) / (z1 - z0));
    // nhìn từ trên xuống, x sang phải, z lên trên (đảo để khớp hướng nhìn khi xuất phát)
    this.mp = (x, z) => [W / 2 + (x - (x0 + x1) / 2) * sc, H / 2 + (z - (z0 + z1) / 2) * sc * -1];
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.lineJoin = g.lineCap = 'round';
    g.beginPath();
    for (let i = 0; i <= tr.N; i += 3) {
      const [x, y] = this.mp(tr.px[i % tr.N], tr.pz[i % tr.N]);
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.closePath();
    g.strokeStyle = '#f8cfe0';
    g.lineWidth = 16;
    g.stroke();
    g.strokeStyle = '#ffdf96';
    g.lineWidth = 8;
    g.stroke();
    g.fillStyle = '#6fd65a';
    for (const p of tr.pads) {
      const [x, y] = this.mp(p.x, p.z);
      g.beginPath();
      g.arc(x, y, 4, 0, 7);
      g.fill();
    }
    const [sx, sy] = this.mp(tr.px[0], tr.pz[0]);
    g.fillStyle = '#ffffff';
    g.fillRect(sx - 3, sy - 10, 6, 20);
    this.mapBg = c;
  }

  big(text, color = 'yellow', dur = 1.0) {
    const e = this.el.big;
    e.textContent = text;
    e.className = 'big show c-' + color;
    void e.offsetWidth;
    e.classList.add('pop');
    this.bigT = dur;
  }
  flash(text, color = 'cream') {
    const e = this.el.flash;
    e.textContent = text;
    e.className = 'flash show c-' + color;
    this.flashT = 2.2;
  }

  update(dt) {
    const g = this.g, P = g.player, el = this.el;
    if (!P) return;
    // hạng, vòng, giờ
    el.rank.textContent = P.rank;
    el.lap.textContent = `Vòng ${Math.max(1, Math.min(CFG.laps, P.laps + 1))}/${CFG.laps}`;
    el.time.textContent = fmtTime(P.finished ? P.finishTime : g.raceTime);
    // bảng xếp hạng
    const order = g.order;
    order.forEach((r, k) => {
      const row = this.standRows[k];
      row.className = 'srow' + (r === P ? ' me' : '');
      row.children[0].textContent = k + 1;
      row.children[1].style.background = r.rider.dot;
      row.children[2].textContent = r.name;
      let gap = '';
      if (r !== P) {
        if (r.finished && P.finished) gap = (r.finishTime < P.finishTime ? '−' : '+') + comma(Math.abs(r.finishTime - P.finishTime)) + 's';
        else {
          const dd = (P.dist - r.dist) / 25;
          gap = (dd < 0 ? '−' : '+') + comma(Math.abs(dd)) + 's';
        }
        if (r.finished && !P.finished) gap = 'về đích';
      }
      row.children[3].textContent = gap;
      const me = order.indexOf(P);
      row.style.display = k === 0 || Math.abs(k - me) <= 2 ? '' : 'none';
    });
    if (this.nShown !== order.length) {
      this.nShown = order.length;
      this.standRows.forEach((row, k) => { if (k >= order.length) row.style.display = 'none'; });
      el.rank.parentNode.querySelector('small').textContent = '/' + order.length;
    }
    // vật phẩm
    let icon = '', name = 'Chưa có vật phẩm';
    if (P.rollT > 0) {
      const keys = Object.keys(ICONS).filter((k) => k !== 'triple');
      icon = keys[Math.floor(g.time * 14) % keys.length];
      name = 'Đang quay…';
      if (this.lastIcon !== icon) g.audio.play('tick');
    } else if (P.item) {
      icon = P.item;
      name = ITEMS[P.item].name;
    }
    if (icon !== this.lastIcon) {
      el.icon.innerHTML = icon ? ICONS[icon] : '';
      this.lastIcon = icon;
    }
    el.item.classList.toggle('rolling', P.rollT > 0);
    el.item.classList.toggle('has', !!P.item && P.rollT <= 0);
    el.cnt.textContent = P.item === 'triple' && P.rollT <= 0 ? '×' + P.itemCount : '';
    el.iname.textContent = name;
    el.iname.classList.toggle('empty', !icon);
    // tốc độ
    el.spd.textContent = Math.max(0, Math.round(P.speed));
    let sub = 'm/s';
    if (P.drifting) sub += P.driftT >= CFG.drift2 ? ' · drift cấp 2' : P.driftT >= CFG.drift1 ? ' · drift cấp 1' : ' · drift';
    else if (P.boostT > 0) sub += ' · tăng tốc';
    else if (P.surface === 'mud') sub += ' · bùn';
    else if (P.surface === 'grass') sub += ' · cỏ';
    el.sub.textContent = sub;
    // lưỡi
    const t = P.tongue;
    const ready = t.cd <= 0 && t.state === 'idle';
    const frac = t.cd > 0 ? t.cd / (t.cdMax || 1) : 0;
    el.tring.setAttribute('stroke-dashoffset', String(264 * frac));
    el.tring.setAttribute('stroke', P.magicReady ? '#F5C451' : '#F28FB0');
    el.tv.textContent = t.cd > 0 ? comma(t.cd) : t.state !== 'idle' ? '…' : P.magicReady ? '30 m' : 'SẴN';
    el.tongue.classList.toggle('ready', ready);
    // nón ngắm + mục tiêu
    const half = CFG.tongue.coneHalf * (P.magicReady ? 1.6 : 1);
    const R = 150;
    const a = (half * Math.PI) / 180;
    el.conepath.setAttribute('d', `M0 0 L${-Math.sin(a) * R} ${-Math.cos(a) * R} A${R} ${R} 0 0 1 ${Math.sin(a) * R} ${-Math.cos(a) * R} Z`);
    el.aim.setAttribute('cx', String(Math.sin(g.aimOff) * 130));
    el.aim.setAttribute('cy', String(-Math.cos(g.aimOff) * 130));
    el.cone.style.opacity = g.racing && P.state === 'ride' ? (ready ? 1 : 0.35) : 0;
    const tgt = g.racing && P.state === 'ride' ? g.combat.findTarget(P, g.aimOff, P.magicReady) : null;
    if (tgt && !g.lookBack) {
      this.v.set(tgt.x, tgt.y + 2.2, tgt.z).project(g.camera);
      const W = g.w, H = g.h;
      el.target.style.display = 'block';
      el.target.style.transform = `translate(${(this.v.x * 0.5 + 0.5) * W}px, ${(-this.v.y * 0.5 + 0.5) * H}px)`;
      const d = Math.hypot(tgt.x - P.x, tgt.z - P.z);
      const state = tgt.immuneT > 0 || tgt.state !== 'ride' ? 'miễn nhiễm' : ready ? 'trong tầm' : 'chờ hồi lưỡi';
      el.tlabel.textContent = `${tgt.name} · ${Math.round(d)} m · ${state}`;
      el.target.classList.toggle('ok', ready && state === 'trong tầm');
    } else el.target.style.display = 'none';
    // cảnh báo lưỡi tới
    const inc = P.incoming;
    const warn = inc && inc.tongue.state !== 'idle' && inc.tongue.state !== 'retract';
    el.warn.classList.toggle('show', !!warn);
    el.vig.classList.toggle('show', !!warn);
    if (warn) {
      const eta = g.combat.eta(inc);
      el.warn.classList.toggle('now', eta < CFG.tongue.biteWindow);
    }
    // thanh tích lực
    const ch = P.charging ? Math.min(1, P.chargeT / CFG.chargeTime) : 0;
    el.charge.classList.toggle('on', P.charging);
    el.cbar.style.width = ch * 100 + '%';
    const tc = g.touch && g.touch.on;
    el.cl.textContent = P.charging ? (ch >= 1 ? (tc ? 'Tối đa! Thả nút Nhảy' : 'Tối đa! Thả Space để nhảy') : 'Đang tích lực…') : tc ? 'Giữ nút Nhảy: nhảy tích lực' : 'Giữ Space: nhảy tích lực';
    if (tc !== this.lastTc) {
      this.lastTc = tc;
      el.warn.textContent = tc ? 'LƯỠI ĐANG TỚI! Nhảy để né, hoặc bấm Lưỡi đúng lúc để cắn' : 'LƯỠI ĐANG TỚI! Nhảy để né, hoặc bấm chuột trái đúng lúc để cắn';
      el.knock.textContent = tc ? 'Bấm Nhảy để leo lên yên nhanh hơn!' : 'Bấm Space để leo lên yên nhanh hơn!';
      this.root.querySelector('.keyhint').innerHTML = tc ? 'Chạm ô này để dùng vật phẩm<br>Kéo cần lái xuống khi dùng: bắn ra sau' : 'Phím E hoặc chuột phải: dùng vật phẩm<br>Giữ S khi dùng: bắn ra sau';
    }
    // buff
    el.buff.classList.toggle('show', P.flyStacks > 0);
    if (P.flyStacks > 0) {
      el.bt.textContent = `Nhảy cao +${P.flyStacks * 25}%`;
      el.bbar.style.width = (P.flyT / CFG.fly.dur) * 100 + '%';
      el.bs.textContent = comma(Math.max(0, P.flyT)) + 's';
    }
    el.mos.classList.toggle('show', P.doubleJump);
    if (P.doubleJump) {
      el.mbar.style.width = (P.mosqT / CFG.mosquito.dur) * 100 + '%';
      el.ms.textContent = comma(Math.max(0, P.mosqT)) + 's';
    }
    el.knock.classList.toggle('show', P.state === 'knocked' && !P.remountUsed);
    // thông báo
    if (this.bigT > 0) { this.bigT -= dt; if (this.bigT <= 0) el.big.classList.remove('show'); }
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) el.flash.classList.remove('show'); }
    this.drawMap();
    this.tgtReady = !!tgt && ready;
    this.updateHints(dt);
  }

  // Gợi ý hiện đúng lúc cần: mỗi gợi ý một lần, nhớ qua các lần chơi
  updateHints(dt) {
    const g = this.g, el = this.el, P = g.player;
    if (!this.seen) {
      try { this.seen = new Set(JSON.parse(localStorage.getItem('duaech-hints') || '[]')); } catch (e) { this.seen = new Set(); }
      this.cur = null; this.curT = 0;
    }
    const tc = g.touch && g.touch.on;
    let h = '';
    if (g.phase === 'countdown') {
      h = tc ? 'Chạm vùng lái đúng lúc số 1 tắt để xuất phát vọt' : 'Giữ W từ đầu là xuất phát thường · bấm W đúng lúc số 1 tắt để vọt';
      this.cur = null;
    } else if (g.racing && P && !P.finished && P.state === 'ride') {
      const want = (id) => !this.seen.has(id) && (!this.cur || this.cur === id);
      const tr = g.track;
      if (this.cur) { this.curT -= dt; if (this.curT <= 0) { this.seen.add(this.cur); this.save(); this.cur = null; } }
      if (!this.cur) {
        let id = null;
        if (want('ctl') && g.raceTime < 8) id = 'ctl';
        else if (want('item') && P.item && P.rollT <= 0) id = 'item';
        else if (want('tongue') && this.tgtReady) id = 'tongue';
        else if (want('drift') && P.speed > 15 && Math.abs(tr.curvature(P.hint, Math.round(40 / tr.step))) > 0.45) id = 'drift';
        else if (want('perfect') && !P.grounded && P.airT > 0.3 && g.raceTime > 15) id = 'perfect';
        else if (want('short') && ((tr.sA - P.hint + tr.N) % tr.N) * tr.step < 70) id = 'short';
        else if (want('fly') && g.raceTime > 40) id = 'fly';
        if (id) { this.cur = id; this.curT = 5; }
      }
      const T = {
        ctl: tc ? 'Ếch tự chạy · kéo ngang bên trái để lái · giữ Nhảy để nhảy cao' : 'W/↑ chạy · A/D lái · Space nhảy (giữ để nhảy cao hơn)',
        item: tc ? 'Có vật phẩm rồi! Chạm ô vật phẩm để dùng' : 'Có vật phẩm rồi! Bấm E để dùng',
        tongue: tc ? 'Có người trong tầm: bấm Lưỡi để kéo ngã' : 'Có người trong tầm: bấm chuột trái để kéo ngã',
        drift: tc ? 'Sắp vào cua: giữ Trượt bụng, thả ra để tăng tốc' : 'Sắp vào cua: giữ Shift + lái để trượt bụng, thả ra để tăng tốc',
        perfect: tc ? 'Bấm Nhảy ngay trước khi chạm đất để Đáp Chuẩn' : 'Bấm Space ngay trước khi chạm đất để Đáp Chuẩn',
        fly: 'Nhảy lên đớp ruồi xanh để nhảy cao hơn · muỗi cho nhảy đôi',
        short: 'Phía trước có đường tắt lá sen: lái ra mép rồi chạy lên lá sen to, lá sẽ tự nảy bạn qua',
      };
      if (this.cur) h = T[this.cur];
    }
    if (h !== this.lastHint) {
      el.hint.textContent = h;
      el.hint.classList.toggle('show', !!h);
      this.lastHint = h;
    }
    // chữ hướng dẫn phím vật phẩm chỉ cần lúc đầu
    this.root.classList.toggle('learned', this.seen.has('item'));
  }

  save() {
    try { localStorage.setItem('duaech-hints', JSON.stringify([...this.seen])); } catch (e) {}
  }

  drawMap() {
    const g = this.g, c = this.mapCtx;
    c.clearRect(0, 0, 400, 340);
    c.drawImage(this.mapBg, 0, 0);
    for (const r of g.racers) {
      if (r === g.player) continue;
      const [x, y] = this.mp(r.x, r.z);
      c.beginPath();
      c.arc(x, y, 7, 0, 7);
      c.fillStyle = r.rider.dot;
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = '#5b3a5e';
      c.stroke();
    }
    const P = g.player;
    const [x, y] = this.mp(P.x, P.z);
    c.save();
    c.translate(x, y);
    c.rotate(P.yaw);
    c.beginPath();
    c.moveTo(0, -13); c.lineTo(9, 9); c.lineTo(0, 4); c.lineTo(-9, 9);
    c.closePath();
    c.fillStyle = '#F5C451';
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = '#5b3a5e';
    c.stroke();
    c.restore();
  }
}
