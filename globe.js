// CesiumJS：3D 地球 — 從世界戰局看河南、逃荒列車動畫、新聞傳向世界的弧線
// 使用 Cesium 內建 Natural Earth II 影像，不需要 Cesium ion 金鑰。
import { GEO } from './history-data.js';
import { loadScript, loadCss } from './loader.js';

const CESIUM_VER = '1.123.0';
const BASE = `https://cdn.jsdelivr.net/npm/cesium@${CESIUM_VER}/Build/Cesium/`;

const WORLD_POINTS = [
  { name: '重慶', lon: 106.55, lat: 29.56, color: '#6ba0c4', desc: '國民政府戰時首都。災情消息需從河南層層上報至此。' },
  { name: '洛陽', lon: 112.45, lat: 34.62, color: '#e9a24d', desc: '1943 年春，白修德等記者從洛陽出發深入災區。' },
  { name: '延安', lon: 109.49, lat: 36.59, color: '#c7a542', desc: '中共陝甘寧邊區中心。' },
  { name: '紐約（《時代》雜誌）', lon: -73.99, lat: 40.75, color: '#f2bc64', desc: '白修德的報導刊登於《時代》雜誌，讓美國讀者看見河南饑荒。' },
  { name: '史達林格勒', lon: 44.52, lat: 48.71, color: '#b5524a', desc: '1942 下半年至 1943 年初的史達林格勒戰役吸走了全球目光——這也是河南饑荒被「遺忘」的背景之一。' },
  { name: '阿拉曼', lon: 28.95, lat: 30.83, color: '#b5524a', desc: '1942 年秋的北非阿拉曼戰役，同樣是當時國際新聞焦點。' },
  { name: '加爾各答（孟加拉饑荒）', lon: 88.36, lat: 22.57, color: '#9b8bc2', desc: '1943 年英屬印度孟加拉也發生大饑荒。Mitter 以此比較，說明戰時政府犯下類似錯誤的不只中國。' }
];

export const GLOBE_VIEWS = {
  world: { lon: 75, lat: 30, h: 17500000, pitch: -90, caption: '1942–43 年的世界：歐洲、北非與太平洋戰場同時燃燒，河南的饑荒很難成為國際頭條。' },
  china: { lon: 112.0, lat: 21.5, h: 2600000, pitch: -62, caption: '紅色立體區塊為日軍占領區（示意），藍色為黃泛區；河南（金色）夾在戰線之間。' },
  route: { lon: 110.4, lat: 30.3, h: 450000, pitch: -38, heading: 8, caption: '隴海鐵路上的逃荒列車：災民從豫中經洛陽、潼關，西行至西安與寶雞。' },
  news: { lon: 175, lat: 32, h: 14500000, pitch: -80, caption: '新聞之路：記者從洛陽到重慶，再把報導送往紐約。資訊流動的速度，影響了救援的速度。' }
};

export class HistoryGlobe {
  constructor({ container, audio, onCaption, onStatus }) {
    this.container = container;
    this.audio = audio;
    this.onCaption = onCaption;
    this.onStatus = onStatus;
    this.viewer = null;
  }

  async init() {
    this.onStatus?.('載入 CesiumJS 3D 地球中（約數 MB，首次需要一點時間）…');
    window.CESIUM_BASE_URL = BASE;
    await loadCss(`${BASE}Widgets/widgets.css`);
    await loadScript(`${BASE}Cesium.js`);
    const C = window.Cesium;
    const imagery = C.ImageryLayer.fromProviderAsync(
      C.TileMapServiceImageryProvider.fromUrl(C.buildModuleUrl('Assets/Textures/NaturalEarthII'))
    );
    const v = new C.Viewer(this.container, {
      baseLayer: imagery,
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      animation: false,
      timeline: false,
      fullscreenButton: false,
      infoBox: true,
      selectionIndicator: true
    });
    this.viewer = v;
    v.scene.globe.enableLighting = false;
    v.scene.skyAtmosphere.show = true;
    v.scene.globe.showGroundAtmosphere = true;
    v.scene.backgroundColor = C.Color.fromCssColorString('#0b0e10');

    this._addRegions(C);
    this._addPoints(C);
    this._addRoutes(C);
    this._addNewsArcs(C);
    this._addTrain(C);
    this.fly('world', 0);
    this.onStatus?.('');
  }

  _poly(C, coords, color, alpha, height, name, desc) {
    return this.viewer.entities.add({
      name,
      description: desc ? `<p style="font-size:14px">${desc}</p>` : undefined,
      polygon: {
        hierarchy: C.Cartesian3.fromDegreesArray(coords.flat()),
        material: C.Color.fromCssColorString(color).withAlpha(alpha),
        extrudedHeight: height,
        height: 0,
        outline: true,
        outlineColor: C.Color.fromCssColorString(color).withAlpha(0.9)
      }
    });
  }

  _addRegions(C) {
    const P = GEO.polygons;
    this._poly(C, P.manchukuo, '#b5524a', 0.35, 25000, '滿洲國（日本扶植）', '1932 年由日本扶植成立，1945 年覆滅。');
    this._poly(C, P.occ1938, '#c9604a', 0.4, 40000, '日軍占領區（1938–43，示意）', '主要城市與鐵路沿線為日軍控制，廣大鄉村仍有拉鋸。');
    this._poly(C, P.occ1937b, '#c9604a', 0.4, 40000, '日軍占領區（上海、南京一帶）', '');
    this._poly(C, P.occGuangzhou, '#c9604a', 0.4, 40000, '日軍占領區（廣州一帶）', '');
    this._poly(C, P.floodZone, '#4c8fbf', 0.6, 12000, '黃泛區（1938–47，示意）', '1938 年花園口決堤後形成的洪泛區。');
    this._poly(C, P.henan, '#f2bc64', 0.45, 70000, '河南省（今日行政界，示意）', '1942–43 年饑荒的主要災區，東半部為日軍占領，西半部為國府控制。');
    this._poly(C, P.ccpShaanganning, '#c7a542', 0.35, 20000, '中共陝甘寧邊區（示意）', '');
  }

  _addPoints(C) {
    WORLD_POINTS.forEach((p) => {
      this.viewer.entities.add({
        name: p.name,
        description: `<p style="font-size:14px">${p.desc}</p>`,
        position: C.Cartesian3.fromDegrees(p.lon, p.lat, 0),
        point: { pixelSize: 11, color: C.Color.fromCssColorString(p.color), outlineColor: C.Color.WHITE, outlineWidth: 2 },
        label: {
          text: p.name,
          font: '600 15px "Noto Sans TC", "Microsoft JhengHei", sans-serif',
          fillColor: C.Color.WHITE,
          outlineColor: C.Color.BLACK,
          outlineWidth: 3,
          style: C.LabelStyle.FILL_AND_OUTLINE,
          pixelOffset: new C.Cartesian2(0, -20),
          distanceDisplayCondition: new C.DistanceDisplayCondition(0, 2.2e7)
        }
      });
    });
  }

  _addRoutes(C) {
    this.viewer.entities.add({
      name: '隴海鐵路',
      polyline: {
        positions: C.Cartesian3.fromDegreesArrayHeights(GEO.lines.longhai.flatMap(([x, y]) => [x, y, 2500])),
        width: 4,
        material: new C.PolylineDashMaterialProperty({ color: C.Color.fromCssColorString('#f4ecd8'), gapColor: C.Color.fromCssColorString('#2b2621'), dashLength: 18 }),
        clampToGround: false
      }
    });
    this.viewer.entities.add({
      name: '災民西逃路線（示意）',
      description: '<p style="font-size:14px">災民沿隴海鐵路與官道西行，經洛陽、潼關前往陝西。</p>',
      polyline: {
        positions: C.Cartesian3.fromDegreesArrayHeights(GEO.lines.refugeeWest.flatMap(([x, y]) => [x, y, 2500])),
        width: 10,
        material: new C.PolylineGlowMaterialProperty({ glowPower: 0.25, color: C.Color.fromCssColorString('#f2a03c') }),
        clampToGround: false
      }
    });
    this.viewer.entities.add({
      name: '黃河決堤後河道（示意）',
      polyline: {
        positions: C.Cartesian3.fromDegreesArrayHeights(GEO.lines.yellowFlood.flatMap(([x, y]) => [x, y, 2500])),
        width: 5,
        material: C.Color.fromCssColorString('#2f78b0'),
        clampToGround: false
      }
    });
  }

  _arc(C, from, to, peak, steps = 80) {
    const g = new C.EllipsoidGeodesic(C.Cartographic.fromDegrees(from[0], from[1]), C.Cartographic.fromDegrees(to[0], to[1]));
    const pos = [];
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const c = g.interpolateUsingFraction(f);
      pos.push(C.Cartesian3.fromRadians(c.longitude, c.latitude, Math.sin(f * Math.PI) * peak));
    }
    return pos;
  }

  _addNewsArcs(C) {
    const luoyang = [112.45, 34.62];
    const chongqing = [106.55, 29.56];
    const ny = [-73.99, 40.75];
    [
      { from: luoyang, to: chongqing, peak: 250000, name: '記者返回重慶發稿', color: '#f2bc64' },
      { from: chongqing, to: ny, peak: 2600000, name: '報導傳往美國《時代》雜誌', color: '#ffd98a' }
    ].forEach((a) => {
      this.viewer.entities.add({
        name: a.name,
        polyline: {
          positions: this._arc(C, a.from, a.to, a.peak),
          width: 6,
          material: new C.PolylineGlowMaterialProperty({ glowPower: 0.3, color: C.Color.fromCssColorString(a.color) })
        }
      });
    });
  }

  _addTrain(C) {
    const v = this.viewer;
    const start = C.JulianDate.fromIso8601('1942-12-01T00:00:00Z');
    const pts = GEO.lines.refugeeWest;
    const pos = new C.SampledPositionProperty();
    let total = 0;
    const segs = [];
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      segs.push(d);
      total += d;
    }
    const duration = 60;
    let acc = 0;
    pts.forEach((p, i) => {
      if (i > 0) acc += segs[i - 1];
      pos.addSample(C.JulianDate.addSeconds(start, (acc / total) * duration, new C.JulianDate()), C.Cartesian3.fromDegrees(p[0], p[1], 3000));
    });
    pos.setInterpolationOptions({ interpolationDegree: 2, interpolationAlgorithm: C.LagrangePolynomialApproximation });
    const stop = C.JulianDate.addSeconds(start, duration, new C.JulianDate());
    v.clock.startTime = start.clone();
    v.clock.stopTime = stop.clone();
    v.clock.currentTime = start.clone();
    v.clock.clockRange = C.ClockRange.LOOP_STOP;
    v.clock.multiplier = 1;
    v.clock.shouldAnimate = true;
    v.entities.add({
      name: '西行逃荒列車（示意）',
      description: '<p style="font-size:14px">寒冬中，列車車頂與車廂外擠滿災民。動畫僅為路線示意。</p>',
      availability: new C.TimeIntervalCollection([new C.TimeInterval({ start, stop })]),
      position: pos,
      point: { pixelSize: 14, color: C.Color.fromCssColorString('#ff7a2e'), outlineColor: C.Color.WHITE, outlineWidth: 2 },
      label: {
        text: '🚂 西行列車',
        font: '600 14px "Noto Sans TC", sans-serif',
        fillColor: C.Color.fromCssColorString('#ffe2b5'),
        outlineColor: C.Color.BLACK,
        outlineWidth: 3,
        style: C.LabelStyle.FILL_AND_OUTLINE,
        pixelOffset: new C.Cartesian2(0, -22),
        distanceDisplayCondition: new C.DistanceDisplayCondition(0, 4e6)
      },
      path: { leadTime: 0, trailTime: 12, width: 4, material: new C.PolylineGlowMaterialProperty({ glowPower: 0.3, color: C.Color.ORANGE }) }
    });
  }

  fly(key, duration = 3) {
    const C = window.Cesium;
    const s = GLOBE_VIEWS[key];
    if (!C || !this.viewer || !s) return;
    this.viewer.camera.flyTo({
      destination: C.Cartesian3.fromDegrees(s.lon, s.lat, s.h),
      orientation: { heading: C.Math.toRadians(s.heading || 0), pitch: C.Math.toRadians(s.pitch), roll: 0 },
      duration
    });
    this.onCaption?.(s.caption);
    if (duration > 0) this.audio?.playWhoosh?.();
  }

  resize() {
    this.viewer?.resize();
  }
}
