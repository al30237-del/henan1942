import * as T from 'three';

function makeCanvas(w, h, drawFn, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

export function createProceduralTextures() {
  const mudBrick = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#8b6c4a';
    ctx.fillRect(0, 0, w, h);
    const rows = 8;
    const cols = 4;
    const bh = h / rows;
    const bw = w / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (bw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = (Math.sin(r * 7 + c * 13) * 12) | 0;
        ctx.fillStyle = `rgb(${144 + shade}, ${112 + shade}, ${76 + shade})`;
        ctx.fillRect(c * bw + offset + 2, r * bh + 2, bw - 4, bh - 4);
      }
    }
    // Straw flecks & weathered noise
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(210,185,130,0.28)' : 'rgba(55,40,25,0.2)';
      ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 4, 1.2);
    }
  }, 2, 1.5);

  const clayTile = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#484038';
    ctx.fillRect(0, 0, w, h);
    const rows = 10;
    const cols = 12;
    for (let r = 0; r < rows; r++) {
      const y = (r / rows) * h;
      const rh = h / rows;
      for (let c = 0; c < cols; c++) {
        const x = (c / cols) * w;
        const cw = w / cols;
        const grad = ctx.createLinearGradient(x, y, x + cw, y);
        grad.addColorStop(0, '#36302a');
        grad.addColorStop(0.5, '#62564a');
        grad.addColorStop(1, '#2f2924');
        ctx.fillStyle = grad;
        ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2);
      }
      ctx.fillStyle = 'rgba(20,16,14,0.45)';
      ctx.fillRect(0, y + rh - 2, w, 2);
    }
  }, 2, 2);

  const thatch = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#7c6540';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(175,146,88,0.45)' : 'rgba(65,48,25,0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (Math.random() - 0.5) * 6, y + 14 + Math.random() * 14);
      ctx.stroke();
    }
  }, 2, 2);

  const woodGrain = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#5e442c';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(40,26,14,0.28)' : 'rgba(130,98,64,0.18)';
      ctx.fillRect(0, Math.random() * h, w, 1 + Math.random() * 3);
    }
    ctx.fillStyle = 'rgba(25,18,10,0.45)';
    for (let p = 1; p < 4; p++) {
      ctx.fillRect(0, (p * h) / 4, w, 2);
    }
  }, 1, 1);

  const stoneWall = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#5f5e57';
    ctx.fillRect(0, 0, w, h);
    const rows = 6;
    const cols = 4;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (w / cols / 2);
      for (let c = -1; c <= cols; c++) {
        const shade = ((Math.sin(r * 5 + c * 9) * 18) | 0);
        ctx.fillStyle = `rgb(${112 + shade},${110 + shade},${102 + shade})`;
        ctx.fillRect(c * (w / cols) + off + 2, r * (h / rows) + 2, w / cols - 4, h / rows - 4);
      }
    }
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = 'rgba(30,30,28,0.22)';
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  }, 2, 1.5);

  const groundEarth = makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#8d7a56';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3500; i++) {
      const r = Math.random();
      ctx.fillStyle = r > 0.65 ? 'rgba(176,154,112,0.22)' : r > 0.3 ? 'rgba(92,74,48,0.22)' : 'rgba(125,112,72,0.2)';
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 8, 8);

  const crackedEarth = makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#9b7b55';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(184,152,110,0.22)' : 'rgba(105,78,48,0.22)';
      ctx.fillRect(Math.random() * w, Math.random() * h, 3, 3);
    }
    // Deep Voronoi-like polygon cracks
    ctx.strokeStyle = 'rgba(54,38,24,0.82)';
    ctx.lineWidth = 2.5;
    const pts = [];
    for (let gx = 0; gx < 8; gx++) {
      for (let gy = 0; gy < 8; gy++) {
        pts.push([
          (gx + 0.2 + Math.random() * 0.6) * (w / 8),
          (gy + 0.2 + Math.random() * 0.6) * (h / 8)
        ]);
      }
    }
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
        if (d < 86) {
          ctx.beginPath();
          ctx.moveTo(pts[i][0], pts[i][1]);
          ctx.lineTo((pts[i][0] + pts[j][0]) / 2 + (Math.random() - 0.5) * 10, (pts[i][1] + pts[j][1]) / 2 + (Math.random() - 0.5) * 10);
          ctx.lineTo(pts[j][0], pts[j][1]);
          ctx.stroke();
        }
      }
    }
  }, 7, 7);

  const fabric = makeCanvas(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#a8926d';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(72,56,36,0.22)';
    ctx.lineWidth = 1;
    for (let i = 0; i < w; i += 4) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(w, i);
      ctx.stroke();
    }
  }, 2, 2);

  const newsprint = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#dfd1b2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2d261e';
    ctx.fillRect(16, 18, w - 32, 18);
    ctx.fillStyle = '#d9ccb0';
    ctx.font = 'bold 11px serif';
    ctx.fillText('1943 DISPATCH / 災情紀實', 24, 31);
    ctx.fillStyle = '#3b3328';
    for (let y = 52; y < h - 20; y += 11) {
      ctx.fillRect(18, y, (y % 33 === 0 ? 0.65 : 0.88) * (w - 36), 4);
    }
    ctx.strokeStyle = '#6f5f47';
    ctx.strokeRect(10, 10, w - 20, h - 20);
  }, 1, 1);

  // Flowing water ripples (scrolled in world.update)
  const water = makeCanvas(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#d6dde0';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      const y = Math.random() * h;
      const x = Math.random() * w;
      const len = 20 + Math.random() * 60;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,255,255,0.75)' : 'rgba(150,165,172,0.45)';
      ctx.lineWidth = 1 + Math.random() * 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len / 2, y + (Math.random() - 0.5) * 6, x + len, y);
      ctx.stroke();
    }
  }, 14, 1);

  return {
    water,
    mudBrick,
    clayTile,
    thatch,
    woodGrain,
    stoneWall,
    groundEarth,
    crackedEarth,
    fabric,
    newsprint
  };
}
