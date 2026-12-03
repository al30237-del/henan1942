import * as T from 'three';
import { EMOTIONS } from './sel-data.js';

// ---------- 小工具 ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const lerpAngle = (a, b, k) => a + wrapAngle(b - a) * k;

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const TEXT_FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';

function makeBubbleTexture(key) {
  const e = EMOTIONS[key] || EMOTIONS.calm;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  roundRectPath(ctx, 6, 8, 244, 62, 31);
  ctx.fillStyle = 'rgba(16,19,18,0.84)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = e.color;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(116, 69);
  ctx.lineTo(128, 90);
  ctx.lineTo(140, 69);
  ctx.closePath();
  ctx.fillStyle = e.color;
  ctx.fill();
  ctx.textBaseline = 'middle';
  ctx.font = `34px ${EMOJI_FONT}`;
  const ew = ctx.measureText(e.emoji).width;
  ctx.font = `700 29px ${TEXT_FONT}`;
  const lw = ctx.measureText(e.label).width;
  const x0 = (256 - (ew + 10 + lw)) / 2;
  ctx.font = `34px ${EMOJI_FONT}`;
  ctx.fillStyle = '#fff';
  ctx.fillText(e.emoji, x0, 41);
  ctx.font = `700 29px ${TEXT_FONT}`;
  ctx.fillStyle = e.color;
  ctx.fillText(e.label, x0 + ew + 10, 41);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

let _heartTex = null;
function heartTexture() {
  if (_heartTex) return _heartTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 8, 0, 56);
  g.addColorStop(0, '#ffd98a');
  g.addColorStop(1, '#e8963e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(32, 56);
  ctx.bezierCurveTo(2, 36, 6, 8, 22, 9);
  ctx.bezierCurveTo(28, 9, 32, 15, 32, 20);
  ctx.bezierCurveTo(32, 15, 36, 9, 42, 9);
  ctx.bezierCurveTo(58, 8, 62, 36, 32, 56);
  ctx.fill();
  _heartTex = new T.CanvasTexture(c);
  _heartTex.colorSpace = T.SRGBColorSpace;
  return _heartTex;
}

// ---------- 虛擬人物 ----------
export class Character {
  /**
   * @param {object} o 設定：id, name, x, z, scale, gender('m'|'f'), isChild, tunicColor, pantsColor,
   *  sashColor, hat, prop, bundle, gaunt(0..1), emotion, autoWalk, walkRadius, speed, facing,
   *  heightAt(x,z), telemetry
   */
  constructor(o) {
    this.id = o.id;
    this.name = o.name;
    this.heightAt = o.heightAt;
    this.telemetry = o.telemetry;
    this.anchorX = o.x;
    this.anchorZ = o.z;
    this.scale = o.scale || 1;
    this.isChild = !!o.isChild;
    this.baseEmotion = EMOTIONS[o.emotion] ? o.emotion : 'calm';
    this.emotion = this.baseEmotion;
    this.tempTimer = 0;
    this.walking = !!o.autoWalk;
    this.walkBlend = this.walking ? 1 : 0;
    this.phase = Math.random() * 6;
    this.seed = o.x * 0.7 + o.z * 0.3;
    this.pathT = this.seed;
    this.walkRadius = o.walkRadius ?? 2.2;
    this.speed = o.speed ?? 1;
    this.talkTimer = 0;
    this.waveTimer = 0;
    this.turnAwayTimer = 0;
    this.nodTimer = 0;
    this.blinkTimer = 1 + Math.random() * 3;
    this.blinkHold = 0;
    this.lookAtCamera = false;
    this.headYaw = 0;
    this.bubbleVisible = true;
    this.hearts = [];

    const e = EMOTIONS[this.emotion];
    this.p = { slump: e.slump, brow: e.brow, mouth: e.mouth, hug: e.hug, up: e.up };

    this.root = new T.Group();
    this.root.position.set(o.x, this.heightAt(o.x, o.z), o.z);
    this.root.rotation.y = o.facing ?? 0;
    this.body = new T.Group();
    this.body.scale.setScalar(this.scale);
    this.root.add(this.body);

    this._buildBody(o);
    this._buildBubble();
    this._syncTelemetry();
  }

  _part(geo, mat, parent, x = 0, y = 0, z = 0, shadow = true) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  _buildBody(o) {
    const std = (color, extra = {}) => new T.MeshStandardMaterial({ color, roughness: 0.84, metalness: 0.02, ...extra });
    const gaunt = clamp(o.gaunt || 0, 0, 1);
    const skinCol = new T.Color(0xc99c74).lerp(new T.Color(0xa99079), gaunt * 0.55);
    const M = {
      skin: std(skinCol, { roughness: 0.7 }),
      tunic: std(o.tunicColor ?? 0x625a48, { map: o.fabricTex || null }),
      tunicDark: std(new T.Color(o.tunicColor ?? 0x625a48).multiplyScalar(0.62)),
      pants: std(o.pantsColor ?? 0x3b3730, { map: o.fabricTex || null }),
      wrap: std(0x8c8068),
      sash: std(o.sashColor ?? 0x7a3b2e),
      shoe: std(0x2b251f),
      hair: std(0x1d1915, { roughness: 0.6 }),
      eyeW: new T.MeshStandardMaterial({ color: 0xf1ebe0, roughness: 0.3 }),
      pupil: new T.MeshBasicMaterial({ color: 0x15110e }),
      mouth: new T.MeshBasicMaterial({ color: 0x5a2a22 }),
      mouthIn: new T.MeshBasicMaterial({ color: 0x2a1310 }),
      patch: std(0x8a7a5e)
    };
    this.mats = M;

    // 下半身
    this.hips = new T.Group();
    this.hipBaseY = 0.945;
    this.hips.position.y = this.hipBaseY;
    this.body.add(this.hips);
    this._part(new T.CylinderGeometry(0.2, 0.21, 0.16, 12), M.pants, this.hips, 0, 0, 0);

    this.thighs = [];
    this.knees = [];
    for (const s of [-1, 1]) {
      const thigh = new T.Group();
      thigh.position.set(s * 0.1, -0.02, 0);
      this.hips.add(thigh);
      this._part(new T.CylinderGeometry(0.082, 0.068, 0.46, 10), M.pants, thigh, 0, -0.23, 0);
      const knee = new T.Group();
      knee.position.y = -0.46;
      thigh.add(knee);
      this._part(new T.CylinderGeometry(0.066, 0.05, 0.42, 10), M.pants, knee, 0, -0.21, 0);
      this._part(new T.CylinderGeometry(0.06, 0.055, 0.17, 10), M.wrap, knee, 0, -0.29, 0);
      this._part(new T.BoxGeometry(0.11, 0.07, 0.23), M.shoe, knee, 0, -0.44, 0.045);
      this.thighs.push(thigh);
      this.knees.push(knee);
    }

    // 上身
    this.torso = new T.Group();
    this.torso.position.y = 0.04;
    this.hips.add(this.torso);
    const jacket = this._part(new T.CylinderGeometry(0.2, 0.245, 0.6, 14), M.tunic, this.torso, 0, 0.3, 0);
    jacket.scale.set(1 - gaunt * 0.08, 1, 0.86 - gaunt * 0.06);
    if (o.gender === 'f') {
      this._part(new T.CylinderGeometry(0.245, 0.3, 0.3, 14), M.tunic, this.torso, 0, -0.02, 0);
    } else {
      this._part(new T.CylinderGeometry(0.247, 0.262, 0.1, 14), M.tunic, this.torso, 0, 0.02, 0);
    }
    this._part(new T.CylinderGeometry(0.25, 0.25, 0.06, 14), M.sash, this.torso, 0, 0.12, 0).scale.z = 0.88;
    // 大襟斜線、立領
    const placket = this._part(new T.BoxGeometry(0.025, 0.46, 0.02), M.tunicDark, this.torso, 0.06, 0.36, 0.2, false);
    placket.rotation.z = 0.35;
    this._part(new T.CylinderGeometry(0.085, 0.1, 0.07, 12), M.tunicDark, this.torso, 0, 0.62, 0);
    for (const s of [-1, 1]) {
      this._part(new T.SphereGeometry(0.08, 10, 8), M.tunic, this.torso, s * 0.21, 0.55, 0).scale.set(1, 0.8, 0.9);
    }
    // 補丁（越到饑荒後期越破舊）
    if (gaunt > 0.45) {
      this._part(new T.BoxGeometry(0.1, 0.09, 0.02), M.patch, this.torso, -0.1, 0.3, 0.205, false).rotation.z = 0.2;
      this._part(new T.BoxGeometry(0.08, 0.1, 0.02), M.patch, this.torso, 0.14, 0.18, -0.2, false);
    }
    // 背上包袱
    if (o.bundle) {
      const b = this._part(new T.SphereGeometry(0.2, 12, 10), std(0x8e7656, { map: o.fabricTex || null }), this.torso, 0, 0.42, -0.24);
      b.scale.set(1.15, 0.9, 0.72);
      const strap = this._part(new T.TorusGeometry(0.2, 0.014, 6, 18), M.sash, this.torso, 0, 0.42, -0.02, false);
      strap.rotation.set(0.2, 0, 0.75);
    }

    // 頸與頭
    this._part(new T.CylinderGeometry(0.05, 0.056, 0.09, 10), M.skin, this.torso, 0, 0.67, 0);
    this.head = new T.Group();
    this.head.position.y = 0.79;
    if (this.isChild) this.head.scale.setScalar(1.24);
    this.torso.add(this.head);
    const skull = this._part(new T.SphereGeometry(0.125, 22, 18), M.skin, this.head, 0, 0, 0);
    skull.scale.set(0.94 - gaunt * 0.05, 1.08, 0.98);
    this._part(new T.BoxGeometry(0.026, 0.042, 0.032), M.skin, this.head, 0, -0.008, 0.122, false);
    for (const s of [-1, 1]) {
      this._part(new T.SphereGeometry(0.028, 8, 6), M.skin, this.head, s * 0.118, 0, 0, false).scale.set(0.5, 1, 0.8);
    }
    // 眼睛
    this.eyes = [];
    for (const s of [-1, 1]) {
      const eg = new T.Group();
      eg.position.set(s * 0.044, 0.02, 0.107);
      this.head.add(eg);
      this._part(new T.SphereGeometry(0.02, 10, 8), M.eyeW, eg, 0, 0, 0, false).scale.set(1, 0.78, 0.6);
      this._part(new T.SphereGeometry(0.0115, 8, 6), M.pupil, eg, 0, 0, 0.011, false);
      this.eyes.push(eg);
    }
    // 眉毛
    this.brows = [];
    for (const s of [-1, 1]) {
      const br = this._part(new T.BoxGeometry(0.052, 0.011, 0.012), M.hair, this.head, s * 0.046, 0.064, 0.116, false);
      this.brows.push(br);
    }
    // 嘴（弧形，依情緒翻轉成微笑或下垂）
    this.mouth = this._part(new T.TorusGeometry(0.03, 0.0065, 6, 14, Math.PI), M.mouth, this.head, 0, -0.062, 0.114, false);
    this.mouthOpen = this._part(new T.SphereGeometry(0.018, 10, 8), M.mouthIn, this.head, 0, -0.066, 0.108, false);
    this.mouthOpen.scale.set(1, 0.05, 0.4);
    // 頭髮
    const hairCap = this._part(new T.SphereGeometry(0.131, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.46), M.hair, this.head, 0, 0.014, -0.008);
    hairCap.scale.set(0.96, 1.08, 1);
    if (o.gender === 'f' && o.hat !== 'scarf') {
      this._part(new T.SphereGeometry(0.055, 10, 8), M.hair, this.head, 0, 0.03, -0.125);
    }
    if (this.isChild) {
      this._part(new T.ConeGeometry(0.03, 0.06, 6), M.hair, this.head, 0, 0.15, 0.02).rotation.x = 0.3;
    }
    this._buildHat(o.hat, std);

    // 手臂（肩、肘雙關節）
    this.shoulders = [];
    this.elbows = [];
    this.hands = [];
    for (const s of [-1, 1]) {
      const sh = new T.Group();
      sh.position.set(s * 0.25, 0.53, 0);
      this.torso.add(sh);
      this._part(new T.CylinderGeometry(0.066, 0.072, 0.32, 10), M.tunic, sh, 0, -0.15, 0);
      const el = new T.Group();
      el.position.y = -0.3;
      sh.add(el);
      this._part(new T.CylinderGeometry(0.06, 0.066, 0.25, 10), M.tunic, el, 0, -0.12, 0);
      this._part(new T.CylinderGeometry(0.076, 0.068, 0.05, 10), M.tunicDark, el, 0, -0.245, 0);
      const hand = new T.Group();
      hand.position.y = -0.3;
      el.add(hand);
      this._part(new T.SphereGeometry(0.042, 10, 8), M.skin, hand, 0, 0, 0).scale.set(0.9, 1.15, 0.7);
      this.shoulders.push(sh);
      this.elbows.push(el);
      this.hands.push(hand);
    }
    this._buildProp(o.prop, std);
  }

  _buildHat(type, std) {
    const h = this.head;
    if (type === 'straw') {
      this._part(new T.ConeGeometry(0.3, 0.15, 18), std(0xc9ab65, { roughness: 0.95 }), h, 0, 0.15, 0);
    } else if (type === 'scarf') {
      const mat = std(0x52616e);
      const sc = this._part(new T.SphereGeometry(0.139, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), mat, h, 0, 0.012, -0.004);
      sc.scale.set(1, 1.08, 1.02);
      this._part(new T.SphereGeometry(0.035, 8, 6), mat, h, 0, -0.04, -0.13);
    } else if (type === 'winter') {
      const mat = std(0x3b352d);
      this._part(new T.CylinderGeometry(0.135, 0.142, 0.11, 14), mat, h, 0, 0.085, 0);
      for (const s of [-1, 1]) this._part(new T.BoxGeometry(0.03, 0.11, 0.08), mat, h, s * 0.13, -0.01, 0);
    } else if (type === 'press') {
      const mat = std(0x454a42);
      this._part(new T.CylinderGeometry(0.125, 0.135, 0.1, 14), mat, h, 0, 0.11, 0);
      this._part(new T.CylinderGeometry(0.21, 0.21, 0.012, 18), std(0x2e312c), h, 0, 0.065, 0);
    }
  }

  _buildProp(type, std) {
    const right = this.hands[1];
    const left = this.hands[0];
    if (type === 'hoe') {
      const hoe = new T.Group();
      right.add(hoe);
      hoe.rotation.x = 0.15;
      this._part(new T.CylinderGeometry(0.018, 0.018, 1.35, 6), std(0x5d4329), hoe, 0, 0.3, 0.02);
      this._part(new T.BoxGeometry(0.22, 0.035, 0.13), std(0x4e5256, { metalness: 0.6, roughness: 0.4 }), hoe, 0, 0.96, 0.08);
    } else if (type === 'staff') {
      this._part(new T.CylinderGeometry(0.02, 0.018, 1.45, 6), std(0x62472d), right, 0, -0.2, 0.03);
    } else if (type === 'camera') {
      this._part(new T.BoxGeometry(0.18, 0.13, 0.12), std(0x252628, { metalness: 0.4 }), right, 0, -0.04, 0.09);
      this._part(new T.CylinderGeometry(0.035, 0.035, 0.06, 10), std(0x8b8e94, { metalness: 0.7 }), right, 0, -0.04, 0.17).rotation.x = Math.PI / 2;
    }
    if (type === 'basket') {
      this._part(new T.CylinderGeometry(0.16, 0.115, 0.17, 12), std(0x9b7f4c, { roughness: 0.95 }), left, 0, -0.1, 0.02);
      this._part(new T.TorusGeometry(0.11, 0.012, 6, 14, Math.PI), std(0x7d6338), left, 0, -0.02, 0.02);
    } else if (type === 'ledger') {
      // 徵糧名冊
      const book = this._part(new T.BoxGeometry(0.2, 0.04, 0.26), std(0x5a3b26), left, 0, -0.04, 0.08);
      book.rotation.x = 0.5;
      this._part(new T.BoxGeometry(0.18, 0.042, 0.24), std(0xe8dcc0), left, 0.005, -0.035, 0.08).rotation.x = 0.5;
    }
  }

  _buildBubble() {
    this.bubbleMat = new T.SpriteMaterial({
      map: makeBubbleTexture(this.emotion),
      transparent: true,
      depthWrite: false,
      fog: false,
      toneMapped: false
    });
    this.bubble = new T.Sprite(this.bubbleMat);
    this.bubbleY = (this.isChild ? 1.72 : 2.18) * this.scale + (this.isChild ? 0.35 : 0.12);
    this.bubble.scale.set(0.95, 0.36, 1);
    this.bubble.position.y = this.bubbleY;
    this.bubble.renderOrder = 10;
    this.root.add(this.bubble);
  }

  _refreshBubble() {
    const old = this.bubbleMat.map;
    this.bubbleMat.map = makeBubbleTexture(this.emotion);
    this.bubbleMat.needsUpdate = true;
    old?.dispose();
  }

  _syncTelemetry() {
    if (!this.telemetry) return;
    const e = EMOTIONS[this.emotion];
    this.telemetry[this.id] = {
      label: this.name,
      active: this.walking,
      status: `${e.emoji} ${e.label} · ${this.walking ? '行進中' : '駐足'}`
    };
  }

  setEmotion(key, permanent = true) {
    if (!EMOTIONS[key]) return;
    if (permanent) {
      this.baseEmotion = key;
      this.tempTimer = 0;
    }
    if (key === this.emotion) return;
    this.emotion = key;
    this._refreshBubble();
    this._syncTelemetry();
  }

  setTempEmotion(key, seconds) {
    this.setEmotion(key, false);
    this.tempTimer = seconds;
  }

  setBubbleVisible(v) {
    this.bubbleVisible = v;
    this.bubble.visible = v;
  }

  toggleWalk() {
    this.walking = !this.walking;
    if (!this.walking) this.waveTimer = 1.1;
    this._syncTelemetry();
  }

  stopWalk() {
    if (this.walking) {
      this.walking = false;
      this._syncTelemetry();
    }
  }

  talk(seconds = 2.8) {
    this.talkTimer = seconds;
  }

  react(kind) {
    if (kind === 'empathy' || kind === 'act') {
      this.setTempEmotion('comforted', 9);
      this.nodTimer = 1.2;
      this.burstHearts();
      this.talk(1.6);
    } else if (kind === 'fix') {
      this.nodTimer = 0.6;
      this.talk(1.0);
    } else {
      this.setTempEmotion(this.isChild ? 'afraid' : 'sad', 6);
      this.turnAwayTimer = 2.6;
    }
  }

  burstHearts() {
    for (let i = 0; i < 4; i++) {
      const mat = new T.SpriteMaterial({ map: heartTexture(), transparent: true, depthWrite: false, fog: false, toneMapped: false });
      const sp = new T.Sprite(mat);
      sp.userData.sharedMap = true;
      sp.scale.setScalar(0.18 + Math.random() * 0.08);
      sp.position.set((Math.random() - 0.5) * 0.5, this.bubbleY - 0.25, (Math.random() - 0.5) * 0.3);
      this.root.add(sp);
      this.hearts.push({ sp, life: 1.8 + i * 0.25, max: 1.8 + i * 0.25, drift: (Math.random() - 0.5) * 0.3 });
    }
  }

  update(t, dt, camPos) {
    const k = 1 - Math.exp(-dt * 3.2);
    if (this.tempTimer > 0) {
      this.tempTimer -= dt;
      if (this.tempTimer <= 0) this.setEmotion(this.baseEmotion, true);
    }
    const e = EMOTIONS[this.emotion];
    for (const key of ['slump', 'brow', 'mouth', 'hug', 'up']) {
      this.p[key] += (e[key] - this.p[key]) * k;
    }
    const p = this.p;

    // 行走路徑
    if (this.walking) {
      const prevX = this.root.position.x;
      const prevZ = this.root.position.z;
      const tiredMul = 1 - p.slump * 0.35;
      this.pathT += dt * 0.4 * this.speed * tiredMul;
      const nx = this.anchorX + Math.sin(this.pathT) * this.walkRadius;
      const nz = this.anchorZ + Math.sin(this.pathT * 0.7) * this.walkRadius * 0.5;
      const dx = nx - prevX;
      const dz = nz - prevZ;
      this.root.position.x = nx;
      this.root.position.z = nz;
      const dist = Math.hypot(dx, dz);
      if (dist > 1e-5) {
        this.root.rotation.y = lerpAngle(this.root.rotation.y, Math.atan2(dx, dz), 1 - Math.exp(-dt * 6));
        this.phase += (dist / (0.62 * this.scale)) * Math.PI;
      }
    }
    this.root.position.y = this.heightAt(this.root.position.x, this.root.position.z);
    this.walkBlend += ((this.walking ? 1 : 0) - this.walkBlend) * (1 - Math.exp(-dt * 5));
    const w = this.walkBlend;
    const ph = this.phase;
    const sinP = Math.sin(ph);

    // 腿
    this.thighs[0].rotation.x = -sinP * 0.48 * w + p.slump * 0.05;
    this.thighs[1].rotation.x = sinP * 0.48 * w + p.slump * 0.05;
    this.knees[0].rotation.x = (0.06 + Math.max(0, Math.sin(ph + 1.7)) * 0.75) * w + p.slump * 0.12;
    this.knees[1].rotation.x = (0.06 + Math.max(0, Math.sin(ph + 1.7 + Math.PI)) * 0.75) * w + p.slump * 0.12;
    this.hips.position.y = this.hipBaseY + (Math.abs(Math.cos(ph)) - 0.6) * 0.04 * w - p.slump * 0.03;
    this.hips.rotation.y = sinP * 0.08 * w;

    // 軀幹：呼吸、情緒姿態
    const breathRate = 1.5 + (this.emotion === 'afraid' ? 1.4 : 0) + w * 0.8;
    const br = Math.sin(t * breathRate + this.seed);
    this.torso.scale.set(1 + br * 0.012, 1 + br * 0.006, 1 + br * 0.02);
    this.torso.rotation.x = p.slump * 0.3 + w * 0.06;
    this.torso.rotation.y = -sinP * 0.1 * w;
    this.torso.rotation.z = Math.sin(t * 0.5 + this.seed) * 0.018 * (1 - w);

    // 頭：看向鏡頭 / 轉開 / 點頭
    let targetYaw = Math.sin(t * 0.4 + this.seed) * 0.25 * (1 - w);
    if (this.lookAtCamera && camPos) {
      const ang = Math.atan2(camPos.x - this.root.position.x, camPos.z - this.root.position.z);
      targetYaw = clamp(wrapAngle(ang - this.root.rotation.y), -1.1, 1.1);
    }
    if (this.turnAwayTimer > 0) {
      this.turnAwayTimer -= dt;
      targetYaw = (targetYaw >= 0 ? -1 : 1) * 0.95;
    }
    this.headYaw += (targetYaw - this.headYaw) * (1 - Math.exp(-dt * 5));
    this.head.rotation.y = this.headYaw;
    let nod = 0;
    if (this.nodTimer > 0) {
      this.nodTimer -= dt;
      nod = Math.sin(this.nodTimer * 12) * 0.12;
    }
    const talking = this.talkTimer > 0;
    if (talking) this.talkTimer -= dt;
    this.head.rotation.x = p.slump * 0.38 - p.up * 0.5 + nod + (talking ? Math.sin(t * 6) * 0.035 : 0);
    this.head.rotation.z = (this.emotion === 'curious' ? 0.14 : 0) * (1 - w);

    // 手臂
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1;
      const swing = (i === 0 ? sinP : -sinP) * 0.4 * w;
      const sh = this.shoulders[i];
      const el = this.elbows[i];
      sh.rotation.x = swing - p.hug * 0.95;
      sh.rotation.z = s * (0.09 + 0.05 * (1 - p.slump)) - s * p.hug * 0.42;
      el.rotation.x = -0.15 - 0.25 * w - p.hug * 1.45;
      if (i === 1 && this.waveTimer > 0) {
        sh.rotation.x = -2.55;
        sh.rotation.z = s * 0.25;
        el.rotation.x = -0.35 + Math.sin(t * 12) * 0.35;
      }
    }
    if (this.waveTimer > 0) this.waveTimer -= dt;

    // 臉部表情
    const b = p.brow;
    this.brows[0].rotation.z = b * 0.5;
    this.brows[1].rotation.z = -b * 0.5;
    this.brows[0].position.y = this.brows[1].position.y = 0.064 + b * 0.006;
    const m = p.mouth;
    this.mouth.rotation.z = m >= 0 ? Math.PI : 0;
    this.mouth.scale.set(1 - Math.abs(m) * 0.12, Math.max(0.14, Math.abs(m)), 1);
    this.mouth.position.y = m >= 0 ? -0.052 : -0.07;
    this.mouthOpen.scale.y = talking ? 0.35 + Math.abs(Math.sin(t * 15)) * 0.85 : 0.05;

    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkHold = 0.13;
      this.blinkTimer = 2.2 + Math.random() * 3.5;
    }
    if (this.blinkHold > 0) this.blinkHold -= dt;
    const lid = this.blinkHold > 0 ? 0.12 : clamp(1 - p.slump * 0.38 + (this.emotion === 'afraid' ? 0.15 : 0), 0.45, 1.2);
    this.eyes[0].scale.y = this.eyes[1].scale.y = lid;

    // 情緒泡泡與愛心
    this.bubble.position.y = this.bubbleY + Math.sin(t * 1.8 + this.seed) * 0.035;
    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const h = this.hearts[i];
      h.life -= dt;
      h.sp.position.y += dt * 0.55;
      h.sp.position.x += h.drift * dt;
      h.sp.material.opacity = clamp(h.life / h.max, 0, 1);
      if (h.life <= 0) {
        this.root.remove(h.sp);
        h.sp.material.dispose();
        this.hearts.splice(i, 1);
      }
    }
  }
}
