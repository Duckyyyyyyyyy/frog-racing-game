// Điều khiển cảm ứng cho điện thoại và máy tính bảng.
// Bên trái: cần lái nổi (chạm chỗ nào trong nửa trái cũng được, kéo ngang để lái, kéo xuống để phanh hoặc lùi).
// Bên phải: nút Nhảy (giữ để tích lực), Lưỡi, Trượt bụng, Nhìn sau. Ô vật phẩm góc trên bên phải chạm để dùng.
// Ếch tự chạy; chạm cần lái đúng lúc số 1 biến mất để xuất phát vọt.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Touch {
  constructor(game) {
    this.g = game;
    this.on = false;
    this.steer = 0;
    this.brake = false;
    this.go = false; // vừa chạm cần lái (để tính xuất phát vọt)
    this.lastTouch = 0;
    this.stick = null; // { id, x0, y0 }
    this.R = 56;
    const root = (this.root = document.createElement('div'));
    root.id = 'touch';
    root.innerHTML = `
      <div class="t-base" id="t-base"><div class="t-knob" id="t-knob"></div></div>
      <div class="t-zone" id="t-zone"><div class="t-tip" id="t-tip">Chạm và kéo ngang để lái<br>kéo xuống để phanh</div></div>
      <div class="t-btns">
        <button class="t-b t-look" data-k="look">Nhìn<br>sau</button>
        <button class="t-b t-drift" data-k="drift">Trượt<br>bụng</button>
        <button class="t-b t-tongue" data-k="tongue" id="t-tongue"><span>Lưỡi</span></button>
        <button class="t-b t-jump" data-k="jump">Nhảy</button>
      </div>
      <button class="t-pause" id="t-pause" aria-label="Tạm dừng"><i></i><i></i></button>
    `;
    document.body.appendChild(root);
    const $ = (id) => document.getElementById(id);
    this.zone = $('t-zone');
    this.base = $('t-base');
    this.knob = $('t-knob');
    this.tongueBtn = $('t-tongue');

    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    this.setOn(coarse || ('ontouchstart' in window && navigator.maxTouchPoints > 0 && !window.matchMedia('(hover: hover)').matches));
    // chạm màn hình thì bật, gõ phím thì tắt (máy lai vừa có màn cảm ứng vừa có bàn phím)
    window.addEventListener('touchstart', () => { this.lastTouch = performance.now(); if (!this.on) this.setOn(true); }, { passive: true, capture: true });
    window.addEventListener('keydown', (e) => { if (this.on && !e.repeat && /^(Key[WASD]|Arrow|Space)/.test(e.code)) this.setOn(false); });

    // cần lái
    this.zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.stick) return;
      this.g.audio.init();
      this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY };
      try { this.zone.setPointerCapture(e.pointerId); } catch (_) {}
      this.base.style.left = e.clientX + 'px';
      this.base.style.top = e.clientY + 'px';
      this.base.classList.add('on');
      this.zone.classList.add('used');
      this.moveStick(e.clientX, e.clientY);
      const g = this.g;
      if (g.phase === 'countdown' && g.firstPress === null) g.firstPress = g.cdT;
      this.go = true;
    });
    this.zone.addEventListener('pointermove', (e) => {
      if (!this.stick || e.pointerId !== this.stick.id) return;
      e.preventDefault();
      this.moveStick(e.clientX, e.clientY);
    });
    const endStick = (e) => {
      if (!this.stick || e.pointerId !== this.stick.id) return;
      this.stick = null;
      this.steer = 0;
      this.brake = false;
      this.base.classList.remove('on');
      this.knob.style.transform = '';
    };
    this.zone.addEventListener('pointerup', endStick);
    this.zone.addEventListener('pointercancel', endStick);
    this.zone.addEventListener('lostpointercapture', endStick);

    // nút giữ
    for (const b of root.querySelectorAll('.t-b')) {
      const k = b.dataset.k;
      const ids = new Set();
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.g.audio.init();
        ids.add(e.pointerId);
        try { b.setPointerCapture(e.pointerId); } catch (_) {}
        b.classList.add('down');
        if (k !== 'tongue' && !this.g.keys[k]) this.g.edges[k] = true;
        if (k === 'tongue') this.g.edges.tongue = true;
        else this.g.keys[k] = true;
        if (navigator.vibrate) try { navigator.vibrate(8); } catch (_) {}
      });
      const up = (e) => {
        if (!ids.delete(e.pointerId)) return;
        if (ids.size) return;
        b.classList.remove('down');
        if (k !== 'tongue') this.g.keys[k] = false;
      };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('lostpointercapture', up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    $('t-pause').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.g.phase === 'race' || this.g.phase === 'countdown') this.g.togglePause(true);
    });
    // ô vật phẩm trên HUD: chạm để dùng
    const item = document.getElementById('h-item');
    if (item) {
      item.addEventListener('pointerdown', (e) => {
        if (!this.on) return;
        e.preventDefault();
        this.g.edges.item = true;
      });
    }
    // chặn chạm đúp phóng to và kéo trang trên iOS
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
  }

  setOn(v) {
    this.on = v;
    document.body.classList.toggle('touch', v);
    if (!v) { this.steer = 0; this.brake = false; this.stick = null; }
  }

  moveStick(x, y) {
    const s = this.stick;
    let dx = x - s.x0, dy = y - s.y0;
    const R = this.R;
    // cần lái nổi: kéo quá xa thì tâm đi theo ngón tay
    const d = Math.hypot(dx, dy);
    if (d > R * 1.25) {
      const k = (d - R * 1.25) / d;
      s.x0 += dx * k; s.y0 += dy * k;
      dx = x - s.x0; dy = y - s.y0;
      this.base.style.left = s.x0 + 'px';
      this.base.style.top = s.y0 + 'px';
    }
    const nx = clamp(dx / R, -1, 1);
    const dead = 0.12;
    const ax = Math.abs(nx) < dead ? 0 : (Math.abs(nx) - dead) / (1 - dead);
    this.steer = Math.sign(nx) * Math.min(1, Math.pow(ax, 1.15) * 1.05);
    this.brake = dy > R * 0.55;
    this.knob.style.transform = `translate(${clamp(dx, -R, R)}px, ${clamp(dy, -R, R)}px)`;
  }

  // gọi mỗi khung hình: cập nhật vòng hồi chiêu trên nút Lưỡi
  update() {
    if (!this.on) return;
    const P = this.g.player;
    if (!P) return;
    const t = P.tongue;
    const f = t.cd > 0 ? 1 - t.cd / (t.cdMax || 1) : 1;
    const q = Math.round(f * 40) / 40;
    if (q !== this.lastCd) {
      this.lastCd = q;
      this.tongueBtn.style.setProperty('--cd', String(q));
      this.tongueBtn.classList.toggle('ready', q >= 1);
    }
  }
}
