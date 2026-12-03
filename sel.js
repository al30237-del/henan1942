import { CHAPTERS } from './data.js';
import { CHAPTER_SEL, CASEL, MOOD_METER, EMOTIONS, KIND_LABEL, getPersona } from './sel-data.js';

const KEY = 'henan1942-sel';
const NOTICE_KEY = 'henan1942-notice-seen';
const $ = (id) => document.getElementById(id);
const COMP_KEYS = ['self', 'manage', 'social', 'relation', 'decision'];

function seededShuffle(arr, seedStr) {
  let h = 2166136261;
  for (const ch of seedStr) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const j = Math.abs(h) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export class SELManager {
  constructor({ audio } = {}) {
    this.audio = audio;
    this.chapterIdx = 0;
    this.personaIds = [];
    this.state = { moods: {}, choices: {}, replies: {}, breaths: 0 };
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
      Object.assign(this.state, saved);
    } catch {}
    this._breathTimer = null;
    this._breathTicks = 0;
    this._buildCaselRow();
    this._buildMoodGrid();
    this._bindOverlays();
    this.renderGrowth();
  }

  _save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.state));
    } catch {}
    this.renderGrowth();
  }

  // ---------- 章節切換 ----------
  setChapter(idx, personaIds = []) {
    this.chapterIdx = idx;
    this.personaIds = [...new Set(personaIds)];
    const sel = CHAPTER_SEL[idx];
    const comp = CASEL[sel.competency];
    [...$('casel-row').children].forEach((el) => {
      el.classList.toggle('active', el.dataset.key === sel.competency || sel.competency === 'all');
    });
    $('sel-focus').innerHTML = `<strong>${comp.icon} 本幕焦點：${comp.label}</strong>　${sel.focus}`;
    $('sel-strategy').innerHTML = `💡 <strong>情緒小策略</strong>　${sel.strategy}`;
    this._renderDilemma();
    this._renderMoodSelection();
    this._renderEmpathyHint();
  }

  _buildCaselRow() {
    $('casel-row').innerHTML = COMP_KEYS.map((k) => {
      const c = CASEL[k];
      return `<span class="casel-chip" data-key="${k}" title="${c.en}｜${c.desc}">${c.icon} ${c.label}</span>`;
    }).join('');
  }

  // ---------- 情緒溫度計 ----------
  _buildMoodGrid() {
    const grid = $('mood-grid');
    grid.innerHTML = MOOD_METER.map(
      (q) => `
      <div class="mood-q" style="--q:${q.color}">
        <div class="mood-q-title">${q.title}</div>
        <div class="mood-words">${q.words.map((w) => `<button class="mood-word" data-q="${q.key}" data-w="${w}">${w}</button>`).join('')}</div>
      </div>`
    ).join('');
    grid.addEventListener('click', (e) => {
      const btn = e.target.closest('.mood-word');
      if (!btn) return;
      this.state.moods[this.chapterIdx] = { q: btn.dataset.q, w: btn.dataset.w };
      this._save();
      this._renderMoodSelection();
      this.audio?.playClick?.();
    });
  }

  _renderMoodSelection() {
    const m = this.state.moods[this.chapterIdx];
    document.querySelectorAll('#mood-grid .mood-word').forEach((b) => {
      b.classList.toggle('picked', !!m && b.dataset.w === m.w);
    });
    const echo = $('mood-echo');
    if (!m) {
      echo.textContent = '點一個最接近你此刻感受的詞。沒有對錯，覺察本身就是練習。';
      echo.style.removeProperty('--q');
      return;
    }
    const q = MOOD_METER.find((x) => x.key === m.q);
    echo.style.setProperty('--q', q.color);
    echo.innerHTML = `你選擇了「<strong>${m.w}</strong>」。${q.echo}${
      q.key === 'red' || q.key === 'blue' ? ' <button class="link-btn" data-act="breathe">🌬️ 現在做一次</button>' : ''
    }`;
    echo.querySelector('[data-act="breathe"]')?.addEventListener('click', () => this.openBreathing());
  }

  // ---------- 兩難抉擇 ----------
  _renderDilemma() {
    const d = CHAPTER_SEL[this.chapterIdx].dilemma;
    $('dilemma-prompt').textContent = d.prompt;
    const picked = this.state.choices[this.chapterIdx];
    $('dilemma-options').innerHTML = d.options
      .map((o, i) => `<button class="dilemma-btn ${picked === i ? 'picked' : ''}" data-i="${i}"><span class="dl-letter">${'ABC'[i]}</span>${o.text}</button>`)
      .join('');
    $('dilemma-options').querySelectorAll('.dilemma-btn').forEach((b) => {
      b.onclick = () => {
        this.state.choices[this.chapterIdx] = +b.dataset.i;
        this._save();
        this._renderDilemma();
        this.audio?.playStamp?.();
      };
    });
    const box = $('dilemma-reflect');
    if (picked === undefined) {
      box.innerHTML = '';
      box.classList.remove('show');
      return;
    }
    const o = d.options[picked];
    box.innerHTML = `
      <div class="values">${o.values.map((v) => `<span class="value-tag">${v}</span>`).join('')}</div>
      <p>${o.reflection}</p>
      <p class="reflect-q">✍️ 這個選擇保護了誰？又讓誰承擔代價？把你的想法寫進下方「思辨任務」。</p>`;
    box.classList.add('show');
  }

  // ---------- 角色同理對話（顯示於 3D 場景的對話卡） ----------
  renderPersona(personaId, onReact) {
    const p = getPersona(personaId, this.chapterIdx);
    const box = $('sc-sel');
    const emo = $('sc-emotion');
    if (!p) {
      box.innerHTML = '';
      emo.innerHTML = '';
      return;
    }
    const e = EMOTIONS[p.emotion];
    emo.innerHTML = `<span class="emo-badge" style="--emo:${e.color}">${e.emoji} ${e.label}</span>`;
    const key = `${this.chapterIdx}:${personaId.startsWith('migrant') ? 'migrant' : personaId}`;
    const replies = seededShuffle(p.replies.map((r, i) => ({ ...r, i })), key);
    box.innerHTML = `
      <div class="persona-row"><span class="persona-k">💭 可能的感受</span><span>${p.feeling}</span></div>
      <div class="persona-row"><span class="persona-k">🌱 內在需要</span><span>${p.need}</span></div>
      <div class="persona-ask">你會怎麼回應？</div>
      <div class="reply-list">${replies.map((r) => `<button class="reply-btn" data-i="${r.i}">${r.text}</button>`).join('')}</div>
      <div class="reply-feedback"></div>`;
    const prev = this.state.replies[key];
    box.querySelectorAll('.reply-btn').forEach((btn) => {
      const r = p.replies[+btn.dataset.i];
      if (prev && prev === r.kind) btn.classList.add('was-picked');
      btn.onclick = () => {
        box.querySelectorAll('.reply-btn').forEach((b) => b.classList.remove('picked', 'k-empathy', 'k-act', 'k-fix', 'k-dismiss', 'was-picked'));
        btn.classList.add('picked', `k-${r.kind}`);
        const fb = box.querySelector('.reply-feedback');
        fb.className = `reply-feedback show k-${r.kind}`;
        fb.innerHTML = `<strong>${KIND_LABEL[r.kind]}</strong>${r.feedback}${
          r.kind === 'dismiss' || r.kind === 'fix' ? '<em>　再試一次其他回應看看他的反應？</em>' : ''
        }`;
        this.state.replies[key] = r.kind;
        this._save();
        this._renderEmpathyHint();
        if (r.kind === 'empathy' || r.kind === 'act') this.audio?.playEmpathy?.();
        else if (r.kind === 'dismiss') this.audio?.playSoftThud?.();
        else this.audio?.playClick?.();
        onReact?.(r.kind);
      };
    });
  }

  clearPersona() {
    $('sc-sel').innerHTML = '';
    $('sc-emotion').innerHTML = '';
  }

  _renderEmpathyHint() {
    const ids = this.personaIds.map((id) => (id.startsWith('migrant') ? 'migrant' : id));
    const uniq = [...new Set(ids)];
    const done = uniq.filter((id) => {
      const k = this.state.replies[`${this.chapterIdx}:${id}`];
      return k === 'empathy' || k === 'act';
    }).length;
    const pct = uniq.length ? Math.round((done / uniq.length) * 100) : 0;
    $('empathy-hint').innerHTML = `
      <div class="empathy-bar"><span style="width:${pct}%"></span></div>
      本幕已用同理方式回應 <strong>${done} / ${uniq.length}</strong> 位人物。點選場景中的人物（或下方人物按鈕）開始對話；頭上的泡泡顯示他們此刻的情緒。`;
  }

  // ---------- 成長儀表 ----------
  computeScores() {
    const s = { self: 0, manage: 0, social: 0, relation: 0, decision: 0 };
    s.self += Object.keys(this.state.moods).length;
    s.manage += Math.min(6, this.state.breaths || 0);
    Object.values(this.state.replies).forEach((kind) => {
      if (kind === 'empathy') {
        s.social += 1;
        s.relation += 1;
      } else if (kind === 'act') {
        s.social += 0.5;
        s.relation += 1;
        s.decision += 1;
      } else if (kind === 'fix') {
        s.decision += 0.25;
      }
    });
    Object.keys(this.state.choices).forEach((ch) => {
      s.decision += 1;
      const comp = CHAPTER_SEL[ch]?.competency;
      if (comp && comp !== 'all') s[comp] += 1;
      else COMP_KEYS.forEach((k) => (s[k] += 0.4));
    });
    return s;
  }

  renderGrowth() {
    const s = this.computeScores();
    const svg = $('sel-radar');
    if (svg) {
      const cx = 130;
      const cy = 112;
      const R = 78;
      const max = Math.max(4, ...Object.values(s));
      const pt = (i, r) => {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
      };
      const ring = (f) => COMP_KEYS.map((_, i) => pt(i, R * f).map((v) => v.toFixed(1)).join(',')).join(' ');
      const poly = COMP_KEYS.map((k, i) => pt(i, R * Math.max(0.04, s[k] / max)).map((v) => v.toFixed(1)).join(',')).join(' ');
      svg.innerHTML = `
        ${[0.33, 0.66, 1].map((f) => `<polygon points="${ring(f)}" fill="none" stroke="rgba(255,255,255,0.12)"/>`).join('')}
        ${COMP_KEYS.map((_, i) => {
          const [x, y] = pt(i, R);
          return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,0.1)"/>`;
        }).join('')}
        <polygon points="${poly}" fill="rgba(143,194,168,0.35)" stroke="#8fc2a8" stroke-width="2"/>
        ${COMP_KEYS.map((k, i) => {
          const [x, y] = pt(i, R + 20);
          return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" fill="#e6dcc6" font-size="10.5">${CASEL[k].icon} ${CASEL[k].label}</text>`;
        }).join('')}
      `;
    }
    const fp = $('sel-footprint');
    if (fp) {
      fp.innerHTML = `
        <table class="fp-table">
          <thead><tr><th>幕</th><th>我的心情</th><th>我的抉擇</th><th>同理對話</th></tr></thead>
          <tbody>${CHAPTERS.map((c, i) => {
            const m = this.state.moods[i];
            const ch = this.state.choices[i];
            const replies = Object.entries(this.state.replies).filter(([k]) => k.startsWith(`${i}:`));
            const good = replies.filter(([, v]) => v === 'empathy' || v === 'act').length;
            return `<tr><td>${i + 1} ${c.title}</td><td>${m ? m.w : '—'}</td><td>${ch !== undefined ? 'ABC'[ch] : '—'}</td><td>${replies.length ? `${good}/${replies.length} 同理` : '—'}</td></tr>`;
          }).join('')}</tbody>
        </table>
        <small>🌬️ 安定呼吸完成次數：${this.state.breaths || 0}　·　資料只保存在你的瀏覽器。</small>`;
    }
  }

  exportText() {
    const s = this.computeScores();
    const lines = ['', '==============================', 'SEL 社會情緒學習紀錄', '=============================='];
    CHAPTERS.forEach((c, i) => {
      const m = this.state.moods[i];
      const ch = this.state.choices[i];
      const d = CHAPTER_SEL[i].dilemma;
      lines.push(`【第 ${i + 1} 幕｜${c.title}】`);
      lines.push(`  我的心情：${m ? `${m.w}（${MOOD_METER.find((q) => q.key === m.q).title}）` : '（未記錄）'}`);
      lines.push(`  兩難抉擇：${ch !== undefined ? d.options[ch].text : '（未作答）'}`);
      const replies = Object.entries(this.state.replies).filter(([k]) => k.startsWith(`${i}:`));
      if (replies.length) lines.push(`  同理對話：${replies.map(([k, v]) => `${k.split(':')[1]}→${KIND_LABEL[v]}`).join('、')}`);
    });
    lines.push('', `五大能力練習量：${COMP_KEYS.map((k) => `${CASEL[k].label} ${s[k].toFixed(1)}`).join('｜')}`);
    lines.push(`安定呼吸完成次數：${this.state.breaths || 0}`);
    return lines.join('\n');
  }

  // ---------- 心理準備提示與安定呼吸 ----------
  _bindOverlays() {
    $('calm-btn').onclick = () => this.openBreathing();
    $('breath-start').onclick = () => this._startBreathing();
    $('breath-close').onclick = () => this.closeBreathing();
    $('notice-ok').onclick = () => this._closeNotice();
    $('notice-breath').onclick = () => {
      this._closeNotice();
      this.openBreathing();
    };
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!$('calm-overlay').classList.contains('hidden')) this.closeBreathing();
      if (!$('notice-overlay').classList.contains('hidden')) this._closeNotice();
    });
    let seen = false;
    try {
      seen = localStorage.getItem(NOTICE_KEY) === '1';
    } catch {}
    if (!seen) $('notice-overlay').classList.remove('hidden');
  }

  _closeNotice() {
    $('notice-overlay').classList.add('hidden');
    try {
      localStorage.setItem(NOTICE_KEY, '1');
    } catch {}
  }

  openBreathing() {
    $('calm-overlay').classList.remove('hidden');
    $('breath-text').textContent = '準備';
    $('breath-count').textContent = '第 0 / 4 輪　·　按「開始」';
    $('breath-circle').className = 'breath-circle';
    $('breath-start').focus();
  }

  _startBreathing() {
    this._stopTimer();
    const phases = [
      ['吸氣', 'in'],
      ['停住', 'hold-in'],
      ['吐氣', 'out'],
      ['停住', 'hold-out']
    ];
    this._breathTicks = 0;
    const tick = () => {
      const t = this._breathTicks;
      const cycle = Math.floor(t / 16) + 1;
      if (cycle > 4) {
        this._stopTimer();
        $('breath-circle').className = 'breath-circle done';
        $('breath-text').textContent = '完成 🌿';
        $('breath-count').textContent = '做得很好。留意一下：現在的身體感覺和剛才有什麼不同？';
        this.state.breaths = (this.state.breaths || 0) + 1;
        this._save();
        this.audio?.playBell?.(196);
        return;
      }
      const pi = Math.floor(t / 4) % 4;
      const sec = 4 - (t % 4);
      if (t % 4 === 0) {
        $('breath-circle').className = `breath-circle ${phases[pi][1]}`;
        this.audio?.playBreathCue?.(phases[pi][1]);
      }
      $('breath-text').textContent = `${phases[pi][0]} ${sec}`;
      $('breath-count').textContent = `第 ${cycle} / 4 輪`;
      this._breathTicks++;
    };
    tick();
    this._breathTimer = setInterval(tick, 1000);
  }

  _stopTimer() {
    if (this._breathTimer) clearInterval(this._breathTimer);
    this._breathTimer = null;
  }

  closeBreathing() {
    if (this._breathTimer && this._breathTicks >= 16) {
      this.state.breaths = (this.state.breaths || 0) + 1;
      this._save();
    }
    this._stopTimer();
    $('calm-overlay').classList.add('hidden');
  }
}
