import { CHAPTERS, SEASONS, WEATHERS, computeClimateReadout } from './data.js';

function radialGaugeSvg({ label, value, unit, min, max, color }) {
  const pct = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const r = 28;
  const c = Math.PI * r; // semicircle arc length
  const dash = (pct * c).toFixed(1);
  return `
    <div class="gauge-card">
      <svg viewBox="0 0 80 54" class="gauge-svg" aria-label="${label}">
        <path d="M 12 44 A 28 28 0 0 1 68 44" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="6" stroke-linecap="round"/>
        <path d="M 12 44 A 28 28 0 0 1 68 44" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round"
              stroke-dasharray="${dash} ${c.toFixed(1)}"/>
        <text x="40" y="38" text-anchor="middle" fill="#f3ead8" font-size="13" font-weight="700" font-family="JetBrains Mono, monospace">${value}</text>
        <text x="40" y="50" text-anchor="middle" fill="#a89e8c" font-size="7.5">${unit}</text>
      </svg>
      <div class="gauge-label">${label}</div>
    </div>
  `;
}

export class DashboardManager {
  constructor() {
    this.climateGrid = document.getElementById('climate-gauges');
    this.solarSvg = document.getElementById('solar-arc');
    this.socialMeters = document.getElementById('social-meters');
    this.trendChart = document.getElementById('trend-chart');
    this.telemetryGrid = document.getElementById('telemetry-grid');
    this.cameraReadout = document.getElementById('camera-readout');
    this.audioCanvas = document.getElementById('audio-scope');
    this.audioCtx = this.audioCanvas ? this.audioCanvas.getContext('2d') : null;
    this.routePath = document.getElementById('route');
    this.corridorActive = document.getElementById('corridor-active');
    this.corridorStage = document.getElementById('corridor-stage');
    this._lastDomUpdate = 0;
  }

  renderClimate(env, chapterIdx) {
    const c = computeClimateReadout(env, chapterIdx);
    const s = SEASONS[env.season];
    const w = WEATHERS[env.weather];

    if (this.climateGrid) {
      this.climateGrid.innerHTML = [
        radialGaugeSvg({ label: '地表氣溫', value: c.temp, unit: '°C', min: -15, max: 45, color: c.temp > 30 ? '#d96b43' : c.temp < 4 ? '#6da9d2' : '#d49a4a' }),
        radialGaugeSvg({ label: '土壤含水', value: c.soilMoisture, unit: '%', min: 0, max: 100, color: c.soilMoisture < 25 ? '#c86049' : '#5b9e84' }),
        radialGaugeSvg({ label: '即時風速', value: c.wind, unit: 'm/s', min: 0, max: 14, color: c.wind > 7 ? '#d98c4a' : '#8cb39c' }),
        radialGaugeSvg({ label: '能見度', value: c.visibility, unit: 'km', min: 0, max: 20, color: '#9bb4c9' })
      ].join('');
    }

    if (this.solarSvg) {
      const h = ((env.time % 24) + 24) % 24;
      const angle = ((h - 6) / 12) * Math.PI;
      const sx = 90 - Math.cos(angle) * 62;
      const sy = 64 - Math.sin(angle) * 48;
      const isDay = sy <= 64;
      this.solarSvg.innerHTML = `
        <line x1="14" y1="64" x2="166" y2="64" stroke="rgba(255,255,255,0.18)" stroke-dasharray="3 3"/>
        <path d="M 28 64 A 62 48 0 0 1 152 64" fill="none" stroke="rgba(235,190,110,0.28)" stroke-width="1.5"/>
        <circle cx="${sx.toFixed(1)}" cy="${Math.min(72, sy).toFixed(1)}" r="6"
                fill="${isDay ? '#f4b95a' : '#8eb0e6'}" stroke="#fff" stroke-opacity="0.4" stroke-width="1.5"/>
        <text x="14" y="14" fill="#d9ceb8" font-size="10" font-family="JetBrains Mono, monospace">${c.clock} · ${c.phase}</text>
        <text x="166" y="14" text-anchor="end" fill="#b4a790" font-size="9.5">${s.label} · ${w.label}</text>
        <text x="90" y="56" text-anchor="middle" fill="#a89e8c" font-size="9">太陽高度角 ${c.sunElevationDeg}°</text>
      `;
    }

    // Update top HUD pill
    const hudClock = document.getElementById('hud-env-pill');
    if (hudClock) {
      hudClock.textContent = `${c.clock} · ${s.label} · ${w.label} · ${c.temp}°C`;
    }
  }

  renderChapterDashboards(chapterIdx) {
    const ch = CHAPTERS[chapterIdx];
    const m = ch.metrics;

    if (this.socialMeters) {
      const rows = [
        { name: '糧食可得性', val: m.food, tag: ch.qualitative[0], color: m.food < 30 ? '#c95c48' : '#6ea884' },
        { name: '糧價通膨壓力', val: m.priceStress, tag: m.priceStress > 70 ? '急遽飆升' : '承壓', color: m.priceStress > 70 ? '#d96b43' : '#d49a4a' },
        { name: '作物生態生機', val: m.ecology, tag: m.ecology < 30 ? '乾旱受損' : '尚可', color: m.ecology < 30 ? '#b96945' : '#7ba668' },
        { name: '生存與遷徙壓力', val: m.migration, tag: ch.qualitative[2], color: m.migration > 65 ? '#cf624a' : '#c9974c' },
        { name: '外部關注與救援', val: m.relief, tag: m.relief > 60 ? '逐步聚焦' : '嚴重不足', color: '#6ba0c4' }
      ];
      this.socialMeters.innerHTML = rows
        .map(
          (r) => `
          <div class="meter-row">
            <div class="meter-head">
              <span>${r.name}</span>
              <span class="meter-val">${r.tag} (${r.val})</span>
            </div>
            <div class="meter-track">
              <div class="meter-fill" style="width:${r.val}%;background:${r.color}"></div>
            </div>
          </div>`
        )
        .join('');
    }

    if (this.trendChart) {
      const w = 320, h = 112, padX = 24, padY = 14;
      const plotW = w - padX * 2;
      const plotH = h - padY * 2;
      const pts = (key) =>
        CHAPTERS.map((c, i) => {
          const x = padX + (i / (CHAPTERS.length - 1)) * plotW;
          const y = padY + (1 - c.metrics[key] / 100) * plotH;
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        }).join(' ');

      const curX = (padX + (chapterIdx / (CHAPTERS.length - 1)) * plotW).toFixed(1);

      this.trendChart.innerHTML = `
        <line x1="${padX}" y1="${padY}" x2="${padX}" y2="${h - padY}" stroke="rgba(255,255,255,0.14)"/>
        <line x1="${padX}" y1="${h - padY}" x2="${w - padX}" y2="${h - padY}" stroke="rgba(255,255,255,0.14)"/>
        <line x1="${curX}" y1="${padY - 4}" x2="${curX}" y2="${h - padY + 4}" stroke="#f4b95a" stroke-width="1.5" stroke-dasharray="3 2"/>
        <polyline fill="none" stroke="#6ea884" stroke-width="2" points="${pts('food')}"/>
        <polyline fill="none" stroke="#d96b43" stroke-width="2" points="${pts('priceStress')}"/>
        <polyline fill="none" stroke="#cf9c4a" stroke-width="2" points="${pts('migration')}"/>
        <polyline fill="none" stroke="#6ba0c4" stroke-width="2" points="${pts('relief')}"/>
        ${CHAPTERS.map((_, i) => {
          const x = padX + (i / (CHAPTERS.length - 1)) * plotW;
          return `<circle cx="${x.toFixed(1)}" cy="${h - padY}" r="${i === chapterIdx ? 3.5 : 2}" fill="${i === chapterIdx ? '#f4b95a' : '#777'}"/>`;
        }).join('')}
        <text x="${padX}" y="10" fill="#6ea884" font-size="8.5">■ 糧食可得</text>
        <text x="${padX + 62}" y="10" fill="#d96b43" font-size="8.5">■ 糧價壓力</text>
        <text x="${padX + 124}" y="10" fill="#cf9c4a" font-size="8.5">■ 遷徙壓力</text>
        <text x="${padX + 186}" y="10" fill="#6ba0c4" font-size="8.5">■ 外部救援</text>
      `;
    }

    // Geo-route map sync
    if (this.routePath) {
      this.routePath.style.opacity = chapterIdx === 3 ? '1' : chapterIdx >= 2 ? '0.5' : '0.15';
    }
    if (this.corridorActive) {
      this.corridorActive.style.opacity = chapterIdx === 3 ? '1' : chapterIdx >= 2 ? '0.65' : '0.22';
      this.corridorActive.setAttribute('stroke-width', chapterIdx === 3 ? '3.5' : '2');
    }
    if (this.corridorStage) {
      const stages = [
        '1941：河南農村承受戰時徵糧重負',
        '1942 夏：豫中豫東嚴重旱災與蝗災擴散',
        '1942 秋：糧荒與高物價迫使農戶典當求生',
        '1942 冬：災民沿隴海鐵路西越潼關赴陝西',
        '1943 春：洛陽與鄭州災情經記者電報傳向世界',
        '歷史反思：從區域災難看見糧食與制度責任'
      ];
      this.corridorStage.textContent = stages[chapterIdx];
    }
  }

  updateLiveTelemetry(nowMs, world, camera, controls, audio, fps) {
    // 1. Audio Scope @ 30fps+
    this._drawAudioScope(audio);

    // 2. DOM Telemetry @ ~6Hz
    if (nowMs - this._lastDomUpdate < 160) return;
    this._lastDomUpdate = nowMs;

    if (this.telemetryGrid) {
      const items = Object.values(world.telemetry);
      this.telemetryGrid.innerHTML = items
        .map(
          (item) => `
          <div class="tele-item ${item.active ? 'is-on' : ''}">
            <span class="tele-dot"></span>
            <div class="tele-meta">
              <div class="tele-name">${item.label}</div>
              <div class="tele-status">${item.status}</div>
            </div>
          </div>`
        )
        .join('');
    }

    if (this.cameraReadout && camera && controls) {
      const dist = camera.position.distanceTo(controls.target).toFixed(1);
      const az = Math.round((controls.getAzimuthalAngle() * 180) / Math.PI);
      this.cameraReadout.textContent = `鏡頭距 ${dist}m · 方位 ${az}° · ${Math.round(fps)} FPS`;
    }
  }

  _drawAudioScope(audio) {
    if (!this.audioCtx || !this.audioCanvas) return;
    const ctx = this.audioCtx;
    const w = this.audioCanvas.width;
    const h = this.audioCanvas.height;

    ctx.fillStyle = '#111514';
    ctx.fillRect(0, 0, w, h);

    // Subtle grid line
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const fft = audio.getSpectrumData();
    const wave = audio.getWaveformData();

    if (!audio.enabled || !fft || !wave) {
      ctx.fillStyle = '#7e7667';
      ctx.font = '11px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('音訊待機中 — 點擊「開啟音訊 (Tone.js)」啟動即時聲景與頻譜', w / 2, h / 2 + 4);
      return;
    }

    // Draw FFT bars
    const barCount = Math.min(36, fft.length);
    const barW = w / barCount;
    for (let i = 0; i < barCount; i++) {
      const db = fft[i]; // typically -100 .. 0
      const norm = Math.max(0.03, Math.min(1, (db + 95) / 80));
      const bh = norm * (h - 10);
      ctx.fillStyle = `rgba(212, 154, 74, ${0.22 + norm * 0.55})`;
      ctx.fillRect(i * barW + 1, h - bh, barW - 2, bh);
    }

    // Draw Waveform line
    ctx.strokeStyle = '#89c4a3';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < wave.length; i++) {
      const x = (i / (wave.length - 1)) * w;
      const y = h / 2 - wave[i] * (h * 0.42);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}
