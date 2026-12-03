// 插圖與圖解：成因網絡、歷史時間軸、氣候圖解、史觀比較與「史實／詮釋」判讀遊戲
import { PERSPECTIVES, CAUSES, TIMELINE, CLAIM_CARDS, CLAIM_LABELS } from './history-data.js';

const $ = (id) => document.getElementById(id);
const KIND_COLOR = { core: '#f2bc64', war: '#c9604a', nature: '#7ba668', policy: '#6ba0c4' };
const CAT_COLOR = { war: '#c9604a', nature: '#7ba668', policy: '#6ba0c4', media: '#f2bc64', world: '#9b8bc2', memory: '#c4ab7c' };

export const COMPARE_ROWS = [
  ['作品性質', '文學與電影：以情感與群像喚起記憶', '學術史著：以史料建構論證'],
  ['誕生脈絡', '1993 年小說、2012 年電影，在中國大陸創作並經官方審查上映', '2013 年由英國牛津大學史家寫給英語讀者，回應西方長期低估中國抗戰的看法'],
  ['主要歸因', '重慶高層冷漠、地方徵糧不減；也呈現日軍轟炸與占領區的道德困境', '國府治理失敗與貪腐須負責，但強調前線戰爭壓力、交通阻絕與地方官員失職'],
  ['如何描寫蔣介石', '忙於國際外交與戰局，對災情反應遲疑', '放在戰時多重壓力下理解其決策；評價較同情，但不免除責任'],
  ['國際比較', '較少', '對照 1943 年孟加拉饑荒：戰時犯類似錯誤的政府不只一個'],
  ['可能的盲點', '史實細節受史家批評；審查環境可能影響「能怪誰」', '以國家與領袖為主，災民的聲音較少；被部分評論視為偏向同情蔣'],
  ['給我們的提醒', '讓「被遺忘」的苦難被看見', '讓苦難放回脈絡中被理解']
];

export const GUIDE_QUESTIONS = [
  '電影在中國大陸拍攝並經審查——這可能如何影響它對國民政府、共產黨與日本的描寫？又為什麼有人認為它其實是在「借古諷今」？',
  'Mitter 同時寫「國府必須負責」與「戰爭壓力巨大」，這兩句話互相矛盾嗎？「解釋」和「開脫」的界線在哪裡？',
  '如果你是 2012 年的臺灣觀眾、中國大陸觀眾、日本觀眾，看這部電影的感受可能有什麼不同？（社會覺察）',
  '找出一個你原本以為是「史實」、讀完後發現其實是「詮釋」或「有爭議」的說法。是什麼讓你改變想法？'
];

export class Illustrations {
  constructor({ audio, onLens } = {}) {
    this.audio = audio;
    this.onLens = onLens;
    this.activeLens = null;
    this.claimState = {};
    try {
      this.claimState = JSON.parse(localStorage.getItem('henan1942-claims') || '{}');
    } catch {}
    this.renderCauseWeb();
    this.renderTimeline();
    this.renderClimate();
    this.renderPerspectiveCards();
    this.renderCompare();
    this.renderClaims();
    this.renderGuide();
  }

  // ---------- 成因網絡 ----------
  renderCauseWeb() {
    const svg = $('cause-web');
    if (!svg) return;
    const N = Object.fromEntries(CAUSES.nodes.map((n) => [n.id, n]));
    const edges = CAUSES.edges
      .map(([a, b]) => {
        const A = N[a];
        const Bn = N[b];
        return `<line class="cw-edge" data-a="${a}" data-b="${b}" x1="${A.x}" y1="${A.y}" x2="${Bn.x}" y2="${Bn.y}" marker-end="url(#cw-arrow)"/>`;
      })
      .join('');
    const nodes = CAUSES.nodes
      .map((n) => {
        const r = n.kind === 'core' ? 40 : 30;
        return `<g class="cw-node" data-id="${n.id}" transform="translate(${n.x},${n.y})" tabindex="0" role="button" aria-label="${n.label}">
          <circle r="${r}" fill="${KIND_COLOR[n.kind]}22" stroke="${KIND_COLOR[n.kind]}" stroke-width="2"/>
          <text y="-2" text-anchor="middle" font-size="${n.kind === 'core' ? 22 : 18}">${n.icon}</text>
          <text y="${r + 15}" text-anchor="middle" class="cw-label">${n.label}</text>
        </g>`;
      })
      .join('');
    svg.innerHTML = `
      <defs><marker id="cw-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" fill="rgba(232,217,189,0.5)"/></marker></defs>
      ${edges}${nodes}`;
    svg.querySelectorAll('.cw-node').forEach((g) => {
      const act = () => this._focusCause(g.dataset.id);
      g.addEventListener('click', act);
      g.addEventListener('keydown', (e) => e.key === 'Enter' && act());
    });

    const chips = $('cause-lens-chips');
    chips.innerHTML =
      `<button class="lens-chip active" data-lens="">全部成因</button>` +
      PERSPECTIVES.map((p) => `<button class="lens-chip" data-lens="${p.id}" style="--lc:${p.color}">${p.icon} ${p.title}</button>`).join('');
    chips.addEventListener('click', (e) => {
      const b = e.target.closest('.lens-chip');
      if (!b) return;
      this.highlightLens(b.dataset.lens || null, true);
    });
  }

  _focusCause(id) {
    const svg = $('cause-web');
    svg.querySelectorAll('.cw-node').forEach((g) => g.classList.toggle('focus', g.dataset.id === id));
    svg.querySelectorAll('.cw-edge').forEach((l) => l.classList.toggle('focus', l.dataset.a === id || l.dataset.b === id));
    const n = CAUSES.nodes.find((x) => x.id === id);
    const lenses = PERSPECTIVES.filter((p) => CAUSES.lensFocus[p.id]?.includes(id));
    $('cause-note').innerHTML = `<strong>${n.icon} ${n.label}</strong>　${CAUSES.notes[id]}
      <div class="cause-lenses">特別強調此因素的觀點：${lenses.length ? lenses.map((p) => `<span class="mini-tag" style="--lc:${p.color}">${p.icon} ${p.title}</span>`).join('') : '—'}</div>`;
    this.audio?.playClick?.();
  }

  highlightLens(lensId, fromChip = false) {
    this.activeLens = lensId;
    const focus = lensId ? CAUSES.lensFocus[lensId] || [] : null;
    const svg = $('cause-web');
    svg?.querySelectorAll('.cw-node').forEach((g) => {
      g.classList.toggle('dim', !!focus && !focus.includes(g.dataset.id));
      g.classList.toggle('lit', !!focus && focus.includes(g.dataset.id));
    });
    svg?.querySelectorAll('.cw-edge').forEach((l) => {
      l.classList.toggle('dim', !!focus && !(focus.includes(l.dataset.a) && focus.includes(l.dataset.b)) && !(focus.includes(l.dataset.a) && l.dataset.b === 'famine'));
    });
    document.querySelectorAll('#cause-lens-chips .lens-chip').forEach((b) => b.classList.toggle('active', (b.dataset.lens || null) === lensId));
    if (lensId) {
      const p = PERSPECTIVES.find((x) => x.id === lensId);
      $('cause-note').innerHTML = `<strong>${p.icon} ${p.title}</strong> 的視角特別照亮：${focus
        .map((id) => CAUSES.nodes.find((n) => n.id === id).label)
        .join('、')}。<br><small>被「調暗」的因素不代表不存在，只是在這個敘事裡較少被強調。</small>`;
    } else {
      $('cause-note').textContent = '點選任一節點查看說明；或選擇上方的史觀，看看不同立場各自「照亮」了哪些成因。';
    }
    if (fromChip && lensId) this.onLens?.(lensId);
  }

  // ---------- 時間軸 ----------
  renderTimeline() {
    const el = $('history-timeline');
    if (!el) return;
    el.innerHTML = TIMELINE.map(
      (e) => `<div class="tl-item" style="--tc:${CAT_COLOR[e.cat]}">
        <div class="tl-icon">${e.icon}</div>
        <div class="tl-year">${e.y}</div>
        <div class="tl-text">${e.t}</div>
      </div>`
    ).join('');
    $('timeline-legend').innerHTML = Object.entries({ war: '戰爭', nature: '自然', policy: '政策', media: '媒體', world: '世界', memory: '記憶與詮釋' })
      .map(([k, v]) => `<span><i style="background:${CAT_COLOR[k]}"></i>${v}</span>`)
      .join('');
  }

  // ---------- 氣候圖解（定性示意） ----------
  renderClimate() {
    const svg = $('climate-strip');
    if (!svg) return;
    const seasons = [
      { t: '1942 春', icon: '🌤️', rain: 0.35, price: 0.35, note: '春旱，小麥減產' },
      { t: '1942 夏', icon: '☀️', rain: 0.18, price: 0.55, note: '夏旱持續' },
      { t: '1942 秋', icon: '🦗', rain: 0.22, price: 0.85, note: '秋作歉收、蝗災' },
      { t: '1942 冬', icon: '❄️', rain: 0.3, price: 0.98, note: '嚴寒逃荒潮' },
      { t: '1943 春', icon: '🌧️', rain: 0.55, price: 0.8, note: '春雨、救濟漸至' },
      { t: '1943 夏', icon: '🌾', rain: 0.65, price: 0.55, note: '收成恢復中' }
    ];
    const W = 620;
    const H = 230;
    const px = 50;
    const step = (W - px * 2) / (seasons.length - 1);
    const y0 = 190;
    const scaleY = 120;
    const pts = (key) => seasons.map((s, i) => `${(px + i * step).toFixed(1)},${(y0 - s[key] * scaleY).toFixed(1)}`).join(' ');
    svg.innerHTML = `
      <rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/>
      ${seasons
        .map((s, i) => {
          const x = px + i * step;
          return `<g transform="translate(${x},0)">
            <rect x="${-step / 2 + 3}" y="58" width="${step - 6}" height="${y0 - 58}" rx="8" fill="${s.rain < 0.3 ? 'rgba(217,107,67,0.10)' : 'rgba(109,169,210,0.08)'}"/>
            <text y="30" text-anchor="middle" font-size="22">${s.icon}</text>
            <text y="50" text-anchor="middle" fill="#e6dcc6" font-size="11" font-weight="700">${s.t}</text>
            <rect x="-9" y="${y0 - s.rain * scaleY}" width="18" height="${s.rain * scaleY}" rx="4" fill="#6da9d2" opacity="0.85"/>
            <text y="${y0 + 16}" text-anchor="middle" fill="#a89e8c" font-size="10">${s.note}</text>
          </g>`;
        })
        .join('')}
      <polyline points="${pts('price')}" fill="none" stroke="#d96b43" stroke-width="2.5"/>
      ${seasons.map((s, i) => `<circle cx="${px + i * step}" cy="${y0 - s.price * scaleY}" r="4" fill="#d96b43"/>`).join('')}
      <line x1="${px - 30}" y1="${y0}" x2="${W - px + 30}" y2="${y0}" stroke="rgba(255,255,255,0.2)"/>
      <g font-size="10.5" fill="#d9ceb8"><rect x="${px - 30}" y="${H - 14}" width="10" height="10" fill="#6da9d2"/><text x="${px - 16}" y="${H - 5}">降水（定性）</text>
      <rect x="${px + 70}" y="${H - 9}" width="14" height="3" fill="#d96b43"/><text x="${px + 90}" y="${H - 5}">糧價壓力（定性）</text>
      <text x="${W - px + 30}" y="${H - 5}" text-anchor="end" fill="#7f7666">教學示意，非實測數據</text></g>`;
  }

  // ---------- 史觀卡片 ----------
  renderPerspectiveCards() {
    const el = $('perspective-cards');
    if (!el) return;
    el.innerHTML = PERSPECTIVES.map(
      (p) => `<article class="lens-card" data-lens="${p.id}" style="--lc:${p.color}" tabindex="0">
        <header><span class="lens-icon">${p.icon}</span><h4>${p.title}</h4></header>
        <div class="lens-src">${p.source}</div>
        <p>${p.claim}</p>
        <div class="lens-tags">${p.emphasis.map((t) => `<span>${t}</span>`).join('')}</div>
        <details><summary>優勢與盲點</summary>
          <p><strong>優勢：</strong>${p.strength}</p>
          <p><strong>可能的盲點：</strong>${p.blind}</p>
        </details>
        <div class="lens-q">🤔 ${p.question}</div>
      </article>`
    ).join('');
    el.querySelectorAll('.lens-card').forEach((c) => {
      const act = (e) => {
        if (e.target.closest('details')) return;
        this.setActiveCard(c.dataset.lens);
        this.onLens?.(c.dataset.lens);
      };
      c.addEventListener('click', act);
      c.addEventListener('keydown', (e) => e.key === 'Enter' && act(e));
    });
  }

  setActiveCard(id) {
    document.querySelectorAll('#perspective-cards .lens-card').forEach((c) => c.classList.toggle('active', c.dataset.lens === id));
    const p = PERSPECTIVES.find((x) => x.id === id);
    const out = $('prism-readout');
    if (!out) return;
    if (id === 'synthesis') {
      out.innerHTML = `<strong>🔆 疊加所有透鏡</strong>　當七種光同時照向稜晶，它才呈現最完整的樣貌。歷史理解不是選邊站，而是知道每一種說法「從哪裡看、看見什麼、看不見什麼」。`;
      return;
    }
    if (!p) return;
    out.innerHTML = `<strong style="color:${p.color}">${p.icon} ${p.title}</strong>　${p.claim}<br><em>盲點：</em>${p.blind}`;
  }

  renderCompare() {
    const el = $('compare-table');
    if (!el) return;
    el.innerHTML = `<table class="compare">
      <thead><tr><th>比較面向</th><th>🎬 電影《一九四二》與原著</th><th>📘《被遺忘的盟友》</th></tr></thead>
      <tbody>${COMPARE_ROWS.map(([k, a, b]) => `<tr><th>${k}</th><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody>
    </table>`;
  }

  renderGuide() {
    const el = $('guide-questions');
    if (!el) return;
    el.innerHTML = GUIDE_QUESTIONS.map((q, i) => `<li><span class="gq-n">${i + 1}</span>${q}</li>`).join('');
    const ta = $('lens-note');
    if (ta) {
      try {
        ta.value = localStorage.getItem('henan1942-lens-note') || '';
      } catch {}
      ta.addEventListener('input', () => {
        try {
          localStorage.setItem('henan1942-lens-note', ta.value);
        } catch {}
      });
    }
  }

  // ---------- 史實 / 詮釋 / 有爭議 判讀 ----------
  renderClaims() {
    const el = $('claim-game');
    if (!el) return;
    el.innerHTML = CLAIM_CARDS.map(
      (c, i) => `<div class="claim-card" data-i="${i}">
        <p class="claim-text">「${c.text}」</p>
        <div class="claim-btns">${Object.entries(CLAIM_LABELS)
          .map(([k, v]) => `<button class="claim-btn" data-k="${k}" style="--cc:${v.color}" title="${v.hint}">${v.label}</button>`)
          .join('')}</div>
        <div class="claim-fb"></div>
      </div>`
    ).join('');
    el.querySelectorAll('.claim-card').forEach((card) => {
      const i = +card.dataset.i;
      card.querySelectorAll('.claim-btn').forEach((b) => {
        b.onclick = () => {
          this.claimState[i] = b.dataset.k;
          try {
            localStorage.setItem('henan1942-claims', JSON.stringify(this.claimState));
          } catch {}
          this._showClaim(card, i, true);
        };
      });
      if (this.claimState[i]) this._showClaim(card, i, false);
    });
    this._claimScore();
  }

  _showClaim(card, i, sound) {
    const c = CLAIM_CARDS[i];
    const pick = this.claimState[i];
    const ok = pick === c.answer;
    card.querySelectorAll('.claim-btn').forEach((b) => {
      b.classList.toggle('picked', b.dataset.k === pick);
      b.classList.toggle('answer', b.dataset.k === c.answer);
    });
    card.classList.toggle('ok', ok);
    card.classList.toggle('no', !ok);
    const fb = card.querySelector('.claim-fb');
    fb.innerHTML = `<strong>${ok ? '✓ 判讀一致' : `△ 建議歸類為「${CLAIM_LABELS[c.answer].label}」`}</strong>　${c.why}`;
    if (sound) ok ? this.audio?.playEmpathy?.() : this.audio?.playSoftThud?.();
    this._claimScore();
  }

  _claimScore() {
    const done = Object.keys(this.claimState).length;
    const ok = Object.entries(this.claimState).filter(([i, k]) => CLAIM_CARDS[i]?.answer === k).length;
    const el = $('claim-score');
    if (el) el.textContent = `已判讀 ${done} / ${CLAIM_CARDS.length}　·　與史料判讀一致 ${ok} 題`;
  }

  exportText() {
    const lines = ['', '==============================', '史觀思辨紀錄', '=============================='];
    CLAIM_CARDS.forEach((c, i) => {
      const k = this.claimState[i];
      lines.push(`・${c.text} → 我的判讀：${k ? CLAIM_LABELS[k].label : '（未作答）'}（參考：${CLAIM_LABELS[c.answer].label}）`);
    });
    let note = '';
    try {
      note = localStorage.getItem('henan1942-lens-note') || '';
    } catch {}
    lines.push('', `我的史觀比較筆記：${note || '（未填寫）'}`);
    return lines.join('\n');
  }
}
