// MapLibre GL JS：可傾斜的 3D 地形中國地圖、歷史圖層、年代切換與飛行導覽
import { GEO } from './history-data.js';
import { loadScript, loadCss } from './loader.js';

const ML_VER = '4.7.1';
const ML_JS = `https://cdn.jsdelivr.net/npm/maplibre-gl@${ML_VER}/dist/maplibre-gl.js`;
const ML_CSS = `https://cdn.jsdelivr.net/npm/maplibre-gl@${ML_VER}/dist/maplibre-gl.css`;
const STYLE_PRIMARY = 'https://tiles.openfreemap.org/styles/liberty';
const STYLE_FALLBACK = 'https://demotiles.maplibre.org/style.json';
const TERRAIN_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

const POLY_STYLE = {
  manchukuo:       { color: '#b5524a', opacity: 0.22, group: 'occupation', label: '滿洲國（日本扶植，1932–45）' },
  occ1937:         { color: '#c9604a', opacity: 0.28, group: 'occupation', label: '日軍占領區（1937 底，示意）' },
  occ1937b:        { color: '#c9604a', opacity: 0.28, group: 'occupation', label: '日軍占領區（1937 底，示意）' },
  occ1938:         { color: '#c9604a', opacity: 0.26, group: 'occupation', label: '日軍占領區（1938–43，示意）' },
  occGuangzhou:    { color: '#c9604a', opacity: 0.26, group: 'occupation', label: '日軍占領區（廣州一帶）' },
  ichigo1944:      { color: '#8e2f2a', opacity: 0.35, group: 'occupation', label: '一號作戰新占領走廊（1944，示意）' },
  floodZone:       { color: '#4c8fbf', opacity: 0.42, group: 'yellow', label: '黃泛區（1938–47，示意）' },
  drought1942:     { color: '#e0a64a', opacity: 0.3, group: 'climate', label: '1942 旱災核心區（示意）' },
  ccpShaanganning: { color: '#c7a542', opacity: 0.25, group: 'occupation', label: '中共陝甘寧邊區（示意）' },
  henan:           { color: '#f2bc64', opacity: 0.08, group: 'base', label: '河南省（今日行政界，示意）' }
};

const fc = (features) => ({ type: 'FeatureCollection', features });
const lineF = (coords, props = {}) => ({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: coords } });
const polyF = (coords, props = {}) => ({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [coords] } });

export const MAP_TOUR = [
  { center: [111.5, 33.0], zoom: 4.1, pitch: 25, bearing: 0, era: '1942', caption: '1942 年的中國被戰線切割：東北與華北、華東大城多在日軍控制下，國民政府退守重慶。河南正好位在前線。' },
  { center: [114.6, 33.9], zoom: 6.6, pitch: 55, bearing: -10, era: '1942', caption: '1938 年花園口決堤後，黃河改道東南流入淮河，形成黃泛區。洪水阻擋了日軍，也摧毀了河南東部的水利與農田。' },
  { center: [113.4, 33.8], zoom: 6.9, pitch: 45, bearing: 15, era: '1942', caption: '1942 年旱災核心區緊貼戰線：前線軍隊需糧、交通受阻，天災與戰爭在這裡重疊。' },
  { center: [110.4, 34.45], zoom: 7.0, pitch: 62, bearing: -35, era: '1942', caption: '災民沿隴海鐵路向西，經洛陽、穿越潼關進入陝西。秦嶺與黃土高原的地形，讓西行之路更加艱難。' },
  { center: [109.6, 32.0], zoom: 5.0, pitch: 30, bearing: 0, era: '1942', caption: '從洛陽到戰時首都重慶，直線距離約 700 公里。災情消息要穿越層層官僚，才能抵達決策者。' },
  { center: [112.0, 30.5], zoom: 4.3, pitch: 25, bearing: 0, era: '1944', caption: '1944 年日軍「一號作戰」攻入河南、打通南北鐵路。饑荒留下的民心裂痕，成為國軍潰敗的背景之一。' }
];

export class HistoryMap {
  constructor({ container, audio, onCaption, onStatus }) {
    this.container = container;
    this.audio = audio;
    this.onCaption = onCaption;
    this.onStatus = onStatus;
    this.map = null;
    this.era = '1942';
    this.layerOn = { occupation: true, yellow: true, rail: true, front: true, climate: true, refugee: true, cities: true };
    this.terrainOn = false;
    this._dashStep = 0;
    this._tourIdx = -1;
  }

  async init() {
    this.onStatus?.('載入 MapLibre GL JS 與底圖中…');
    await loadCss(ML_CSS);
    await loadScript(ML_JS);
    const ml = window.maplibregl;
    let style = STYLE_PRIMARY;
    try {
      const r = await fetch(STYLE_PRIMARY, { method: 'GET' });
      if (!r.ok) throw new Error('style');
    } catch {
      style = STYLE_FALLBACK;
    }
    this.map = new ml.Map({
      container: this.container,
      style,
      center: [111.5, 33.2],
      zoom: 4.1,
      pitch: 25,
      maxPitch: 75,
      attributionControl: { compact: true },
      localIdeographFontFamily: '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif'
    });
    this.map.addControl(new ml.NavigationControl({ visualizePitch: true }), 'top-right');
    this.map.addControl(new ml.ScaleControl({ unit: 'metric' }), 'bottom-left');
    await new Promise((res, rej) => {
      this.map.on('load', res);
      setTimeout(() => (this.map.loaded() ? res() : rej(new Error('地圖載入逾時'))), 25000);
    });
    this._localizeLabels();
    this._addTerrain();
    this._addHistoryLayers();
    this.setEra(this.era, false);
    this._animateDash();
    this.onStatus?.('');
  }

  _labelFont() {
    const layers = this.map.getStyle().layers || [];
    for (const l of layers) {
      const f = l.layout?.['text-font'];
      if (Array.isArray(f) && typeof f[0] === 'string') return f;
    }
    return ['Noto Sans Regular'];
  }

  _localizeLabels() {
    const layers = this.map.getStyle().layers || [];
    this._firstSymbol = layers.find((l) => l.type === 'symbol')?.id;
    for (const l of layers) {
      if (l.type !== 'symbol' || !l.layout?.['text-field']) continue;
      try {
        this.map.setLayoutProperty(l.id, 'text-field', [
          'coalesce', ['get', 'name:zh-Hant'], ['get', 'name:zh'], ['get', 'name_int'], ['get', 'name']
        ]);
      } catch {}
    }
  }

  _addTerrain() {
    try {
      this.map.addSource('dem', {
        type: 'raster-dem',
        tiles: [TERRAIN_TILES],
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 12,
        attribution: 'Terrain: Mapzen / AWS Terrain Tiles'
      });
      this.map.addSource('dem-hs', {
        type: 'raster-dem',
        tiles: [TERRAIN_TILES],
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 12
      });
      this.map.addLayer(
        {
          id: 'hillshade',
          type: 'hillshade',
          source: 'dem-hs',
          paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#3b2f22', 'hillshade-highlight-color': '#fff6e0' }
        },
        this._firstSymbol
      );
    } catch (e) {
      console.warn('terrain unavailable', e);
    }
  }

  setTerrain(on) {
    this.terrainOn = on;
    if (!this.map?.getSource('dem')) return;
    this.map.setTerrain(on ? { source: 'dem', exaggeration: 1.6 } : null);
    if (on && this.map.getPitch() < 45) this.map.easeTo({ pitch: 58, duration: 900 });
  }

  _addHistoryLayers() {
    const m = this.map;
    const font = this._labelFont();
    const before = this._firstSymbol;

    Object.entries(GEO.polygons).forEach(([key, coords]) => {
      const st = POLY_STYLE[key];
      m.addSource(`poly-${key}`, { type: 'geojson', data: fc([polyF(coords, { label: st.label })]) });
      m.addLayer({ id: `poly-${key}`, type: 'fill', source: `poly-${key}`, paint: { 'fill-color': st.color, 'fill-opacity': st.opacity } }, before);
      m.addLayer({
        id: `poly-${key}-line`, type: 'line', source: `poly-${key}`,
        paint: key === 'henan'
          ? { 'line-color': st.color, 'line-width': 2.4, 'line-opacity': 0.9 }
          : { 'line-color': st.color, 'line-width': 1.2, 'line-opacity': 0.85, 'line-dasharray': [3, 2] }
      }, before);
    });

    const L = GEO.lines;
    m.addSource('rail', { type: 'geojson', data: fc([lineF(L.longhai, { name: '隴海鐵路' }), lineF(L.pinghan, { name: '平漢鐵路' })]) });
    m.addLayer({ id: 'rail-base', type: 'line', source: 'rail', paint: { 'line-color': '#2b2621', 'line-width': 4.5 } });
    m.addLayer({ id: 'rail-dash', type: 'line', source: 'rail', paint: { 'line-color': '#f4ecd8', 'line-width': 2.2, 'line-dasharray': [2, 2] } });
    m.addLayer({
      id: 'rail-label', type: 'symbol', source: 'rail',
      layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 12, 'text-offset': [0, -0.9] },
      paint: { 'text-color': '#3b2f22', 'text-halo-color': '#fff7e6', 'text-halo-width': 1.6 }
    });

    m.addSource('yellow', {
      type: 'geojson',
      data: fc([lineF(L.yellowOld, { name: '黃河 1938 前河道（示意）', kind: 'old' }), lineF(L.yellowFlood, { name: '1938 決堤後河道（示意）', kind: 'flood' })])
    });
    m.addLayer({
      id: 'yellow-line', type: 'line', source: 'yellow', filter: ['==', ['get', 'kind'], 'flood'],
      paint: { 'line-color': '#2f78b0', 'line-width': 4.5 }
    });
    m.addLayer({
      id: 'yellow-old', type: 'line', source: 'yellow', filter: ['==', ['get', 'kind'], 'old'],
      paint: { 'line-color': '#8fb6cf', 'line-width': 2.5, 'line-dasharray': [2, 2] }
    });
    m.addLayer({
      id: 'yellow-label', type: 'symbol', source: 'yellow',
      layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 11.5 },
      paint: { 'text-color': '#1f4f78', 'text-halo-color': '#f2f6f8', 'text-halo-width': 1.6 }
    });

    m.addSource('front', { type: 'geojson', data: fc([lineF(L.front1942, { name: '1942 前線（示意）' })]) });
    m.addLayer({ id: 'front-line', type: 'line', source: 'front', paint: { 'line-color': '#b3261e', 'line-width': 3, 'line-dasharray': [1, 1.4] } });
    m.addLayer({
      id: 'front-label', type: 'symbol', source: 'front',
      layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 11.5, 'text-offset': [0, 1] },
      paint: { 'text-color': '#8e1f19', 'text-halo-color': '#fff', 'text-halo-width': 1.5 }
    });

    m.addSource('locust', { type: 'geojson', data: fc([lineF(L.locust, { name: '蝗群移動（示意）' })]) });
    m.addLayer({ id: 'locust-line', type: 'line', source: 'locust', paint: { 'line-color': '#7a5a24', 'line-width': 3, 'line-dasharray': [0.5, 1.5] } });
    m.addLayer({
      id: 'locust-arrow', type: 'symbol', source: 'locust',
      layout: { 'symbol-placement': 'line', 'symbol-spacing': 60, 'text-field': '▶', 'text-font': font, 'text-size': 14, 'text-keep-upright': false, 'text-allow-overlap': true },
      paint: { 'text-color': '#7a5a24' }
    });

    m.addSource('refugee', {
      type: 'geojson',
      data: fc([lineF(L.refugeeWest, { name: '西逃路線（往陝西）' }), lineF(L.refugeeSouth, { name: '南逃路線（往鄂西北）' })])
    });
    m.addLayer({ id: 'refugee-glow', type: 'line', source: 'refugee', paint: { 'line-color': '#f2a03c', 'line-width': 10, 'line-opacity': 0.25, 'line-blur': 4 } });
    m.addLayer({ id: 'refugee-line', type: 'line', source: 'refugee', paint: { 'line-color': '#e9862a', 'line-width': 3.5, 'line-dasharray': [0, 4, 3] } });
    m.addLayer({
      id: 'refugee-arrow', type: 'symbol', source: 'refugee',
      layout: { 'symbol-placement': 'line', 'symbol-spacing': 70, 'text-field': '▶', 'text-font': font, 'text-size': 15, 'text-keep-upright': false, 'text-allow-overlap': true },
      paint: { 'text-color': '#c4621a' }
    });

    const cityColor = { henan: '#e9a24d', event: '#2f78b0', route: '#e9862a', capital: '#6ba0c4', ccp: '#c7a542', occupied: '#b5524a' };
    m.addSource('cities', {
      type: 'geojson',
      data: fc(GEO.cities.map((c) => ({ type: 'Feature', properties: { name: c.name, note: c.note, color: cityColor[c.tag] || '#ccc' }, geometry: { type: 'Point', coordinates: c.c } })))
    });
    m.addLayer({
      id: 'city-dot', type: 'circle', source: 'cities',
      paint: { 'circle-radius': 6, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.6 }
    });
    m.addLayer({
      id: 'city-label', type: 'symbol', source: 'cities',
      layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 13, 'text-offset': [0, 1.2], 'text-anchor': 'top' },
      paint: { 'text-color': '#2a2017', 'text-halo-color': '#fff8ea', 'text-halo-width': 2 }
    });

    const ml = window.maplibregl;
    m.on('click', 'city-dot', (e) => {
      const f = e.features[0];
      new ml.Popup({ offset: 10, className: 'hist-popup' })
        .setLngLat(f.geometry.coordinates)
        .setHTML(`<strong>${f.properties.name}</strong><p>${f.properties.note}</p>`)
        .addTo(m);
      this.audio?.playClick?.();
    });
    Object.keys(GEO.polygons).forEach((key) => {
      m.on('click', `poly-${key}`, (e) => {
        if (m.queryRenderedFeatures(e.point, { layers: ['city-dot'] }).length) return;
        new ml.Popup({ className: 'hist-popup' }).setLngLat(e.lngLat).setHTML(`<strong>${POLY_STYLE[key].label}</strong>`).addTo(m);
      });
    });
    ['city-dot'].forEach((id) => {
      m.on('mouseenter', id, () => (m.getCanvas().style.cursor = 'pointer'));
      m.on('mouseleave', id, () => (m.getCanvas().style.cursor = ''));
    });
  }

  _vis(id, on) {
    if (this.map?.getLayer(id)) this.map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  }

  setEra(key, sound = true) {
    this.era = key;
    const era = GEO.eras.find((e) => e.key === key);
    if (!era || !this.map) return;
    Object.keys(GEO.polygons).forEach((p) => {
      const group = POLY_STYLE[p].group;
      const inEra = p === 'henan' || p === 'ccpShaanganning' || era.layers.includes(p);
      const groupOn = group === 'base' || this.layerOn[group];
      this._vis(`poly-${p}`, inEra && groupOn);
      this._vis(`poly-${p}-line`, inEra && groupOn);
    });
    const showFront = key === '1942' && this.layerOn.front;
    ['front-line', 'front-label'].forEach((id) => this._vis(id, showFront));
    const showClimate = key === '1942' && this.layerOn.climate;
    ['locust-line', 'locust-arrow'].forEach((id) => this._vis(id, showClimate));
    ['refugee-glow', 'refugee-line', 'refugee-arrow'].forEach((id) => this._vis(id, this.layerOn.refugee && (key === '1942' || key === '1944')));
    ['yellow-line', 'yellow-label'].forEach((id) => this._vis(id, this.layerOn.yellow && key !== '1937'));
    this._vis('yellow-old', this.layerOn.yellow);
    ['rail-base', 'rail-dash', 'rail-label'].forEach((id) => this._vis(id, this.layerOn.rail));
    ['city-dot', 'city-label'].forEach((id) => this._vis(id, this.layerOn.cities));
    this.onCaption?.(era.caption, era.label);
    if (sound) this.audio?.playPageTurn?.();
  }

  setLayer(group, on) {
    this.layerOn[group] = on;
    this.setEra(this.era, false);
  }

  _animateDash() {
    const seq = [
      [0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0],
      [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5]
    ];
    let last = 0;
    const step = (ts) => {
      if (!this.map) return;
      if (ts - last > 70) {
        last = ts;
        this._dashStep = (this._dashStep + 1) % seq.length;
        if (this.map.getLayer('refugee-line')) this.map.setPaintProperty('refugee-line', 'line-dasharray', seq[this._dashStep]);
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  tour(dir = 1) {
    if (!this.map) return;
    this._tourIdx = (this._tourIdx + dir + MAP_TOUR.length) % MAP_TOUR.length;
    const s = MAP_TOUR[this._tourIdx];
    if (s.era !== this.era) this.setEra(s.era, false);
    this.map.flyTo({ center: s.center, zoom: s.zoom, pitch: s.pitch, bearing: s.bearing, duration: 3200, essential: true });
    this.onCaption?.(s.caption, `導覽 ${this._tourIdx + 1} / ${MAP_TOUR.length}`);
    this.audio?.playWhoosh?.();
    return this._tourIdx;
  }

  resize() {
    this.map?.resize();
  }
}
