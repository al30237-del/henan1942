import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CHAPTERS, SEASONS, WEATHERS } from './data.js';
import { getPersona } from './sel-data.js';
import { HISTORY_SPOTS } from './history-data.js';
import { Character } from './characters.js';
import { createProceduralTextures } from './textures.js';

const SKY_VERT = `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = `
  uniform vec3 uTopColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunIntensity;
  uniform float uNightFactor;
  uniform float uTime;
  varying vec3 vWorldPos;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  void main() {
    vec3 dir = normalize(vWorldPos);
    float h = clamp(dir.y, 0.0, 1.0);
    vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.55));

    // Sun glow & disc
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float corona = pow(sunDot, 10.0) * 0.42 * uSunIntensity;
    float disc = smoothstep(0.9985, 0.9994, sunDot) * uSunIntensity;
    col += uSunColor * (corona + disc * 1.4);

    // Moon disc opposite sun when night
    vec3 moonDir = normalize(vec3(-uSunDir.x, abs(uSunDir.y) * 0.7 + 0.25, -uSunDir.z));
    float moonDot = max(dot(dir, moonDir), 0.0);
    float moonHalo = pow(moonDot, 36.0) * 0.25 * uNightFactor;
    float moonDisc = smoothstep(0.9990, 0.9995, moonDot) * uNightFactor;
    col += vec3(0.76, 0.84, 0.98) * (moonHalo + moonDisc * 1.1);

    // Twinkling stars
    if (uNightFactor > 0.05 && dir.y > 0.05) {
      vec3 cell = floor(dir * 260.0);
      float s = hash(cell);
      if (s > 0.9945) {
        float twinkle = 0.55 + 0.45 * sin(uTime * 2.5 + s * 120.0);
        col += vec3(0.9, 0.93, 1.0) * uNightFactor * twinkle * smoothstep(0.05, 0.3, dir.y);
      }
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

function terrainHeight(x, z) {
  // Canal / riverbed trough running around z = 6..10 on left-to-right diagonal
  const canalCenter = 6.5 + Math.sin(x * 0.08) * 1.2;
  const distCanal = Math.abs(z - canalCenter);
  let y = 0;
  if (distCanal < 2.4) {
    y -= (1 - distCanal / 2.4) * 0.75;
  }
  // Gentle rolling hill behind village (z < -12)
  if (z < -11) {
    y += Math.pow((-11 - z) * 0.14, 1.35);
  }
  // Slight organic micro undulation away from road
  if (Math.abs(x) > 3.2) {
    y += Math.sin(x * 0.25) * Math.cos(z * 0.25) * 0.14;
  }
  return y;
}

export class SceneWorld {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;
    this.tex = createProceduralTextures();
    this.world = new T.Group();
    this.scene.add(this.world);

    this.targets = [];
    this.updaters = [];
    this.windowEmissives = [];
    this.lanternLights = [];
    this.snowMeshes = [];
    this.foliageMeshes = [];
    this.blossomMeshes = [];
    this.telemetry = {};

    this.selectedObj = null;
    this.selectionRing = null;
    this._dummy = new T.Object3D();

    this.chapterIdx = 0;
    this.env = { time: 15.2, season: 'spring', weather: 'clear' };
    this.characters = [];
    this.bubblesOn = true;
    this.grassUniforms = { uTime: { value: 0 }, uWind: { value: 1 } };
    this.walkHeight = (x, z) => {
      let y = terrainHeight(x, z);
      if (Math.abs(x) < 2.6) y = Math.max(-0.08, y) + 0.035;
      if (Math.abs(x) < 2.3 && Math.abs(z - 6.5) < 2.75) y = Math.max(y, 0.22);
      return y;
    };

    this._initLightingAndSky();
    this._initScenery();
    this._initParticles();
    this._initSelectionRing();
  }

  _initLightingAndSky() {
    this.skyMat = new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new T.Color(0x527aa6) },
        uHorizonColor: { value: new T.Color(0xdccbb0) },
        uSunDir: { value: new T.Vector3(0.4, 0.6, 0.5) },
        uSunColor: { value: new T.Color(0xffe7b8) },
        uSunIntensity: { value: 1.0 },
        uNightFactor: { value: 0.0 },
        uTime: { value: 0.0 }
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG
    });
    this.skyDome = new T.Mesh(new T.SphereGeometry(120, 32, 20), this.skyMat);
    this.scene.add(this.skyDome);

    this.hemiLight = new T.HemisphereLight(0xffeed4, 0x4f4638, 1.25);
    this.scene.add(this.hemiLight);

    this.sunLight = new T.DirectionalLight(0xffe0ad, 2.6);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.bias = -0.0005;
    Object.assign(this.sunLight.shadow.camera, {
      left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 95
    });
    this.scene.add(this.sunLight);

    this.moonLight = new T.DirectionalLight(0x7c9ad4, 0.0);
    this.moonLight.position.set(16, 22, -18);
    this.scene.add(this.moonLight);

    // Camera flash strobe light (for Ch 5 press camera)
    this.flashLight = new T.PointLight(0xffffff, 0, 22);
    this.scene.add(this.flashLight);

    this.scene.fog = new T.FogExp2(0xc7b9a2, 0.0085);
  }

  _initParticles() {
    // 1. Rain streaks
    const rainCount = 800;
    const rainGeo = new T.BufferGeometry();
    const rainPos = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const x = (Math.random() - 0.5) * 48;
      const y = Math.random() * 24;
      const z = (Math.random() - 0.5) * 48;
      rainPos[i * 6] = x;
      rainPos[i * 6 + 1] = y;
      rainPos[i * 6 + 2] = z;
      rainPos[i * 6 + 3] = x - 0.14;
      rainPos[i * 6 + 4] = y - 0.85;
      rainPos[i * 6 + 5] = z;
    }
    rainGeo.setAttribute('position', new T.BufferAttribute(rainPos, 3));
    this.rainMat = new T.LineBasicMaterial({ color: 0xbcd0e2, transparent: true, opacity: 0.45 });
    this.rainSystem = new T.LineSegments(rainGeo, this.rainMat);
    this.rainSystem.visible = false;
    this.scene.add(this.rainSystem);

    // 2. Snowflakes
    const snowCount = 700;
    const snowGeo = new T.BufferGeometry();
    const snowPos = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 52;
      snowPos[i * 3 + 1] = Math.random() * 22;
      snowPos[i * 3 + 2] = (Math.random() - 0.5) * 52;
    }
    snowGeo.setAttribute('position', new T.BufferAttribute(snowPos, 3));
    this.snowSystem = new T.Points(
      snowGeo,
      new T.PointsMaterial({ color: 0xf4f7fa, size: 0.22, transparent: true, opacity: 0.85 })
    );
    this.snowSystem.visible = false;
    this.scene.add(this.snowSystem);

    // 3. Dust / Autumn leaves
    const dustCount = 420;
    const dustGeo = new T.BufferGeometry();
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 50;
      dustPos[i * 3 + 1] = 0.2 + Math.random() * 11;
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * 50;
    }
    dustGeo.setAttribute('position', new T.BufferAttribute(dustPos, 3));
    this.dustMat = new T.PointsMaterial({ color: 0xc29c6b, size: 0.19, transparent: true, opacity: 0.55 });
    this.dustSystem = new T.Points(dustGeo, this.dustMat);
    this.dustSystem.visible = false;
    this.scene.add(this.dustSystem);

    // 4. Locust swarm (InstancedMesh)
    const locustCount = 160;
    const locustGeo = new T.ConeGeometry(0.06, 0.24, 4);
    locustGeo.rotateX(Math.PI / 2);
    const locustMat = new T.MeshStandardMaterial({ color: 0x62502c, roughness: 0.6 });
    this.locustSystem = new T.InstancedMesh(locustGeo, locustMat, locustCount);
    this.locustData = Array.from({ length: locustCount }, (_, i) => ({
      angle: Math.random() * Math.PI * 2,
      radius: 2 + Math.random() * 14,
      y: 1.0 + Math.random() * 5.5,
      speed: 0.9 + Math.random() * 1.4,
      cx: 6 + (Math.random() - 0.5) * 6,
      cz: 0 + (Math.random() - 0.5) * 8,
      phase: i * 0.37
    }));
    this.locustSystem.visible = false;
    this.scene.add(this.locustSystem);
  }

  _initSelectionRing() {
    const ringGeo = new T.RingGeometry(0.62, 0.78, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new T.MeshBasicMaterial({
      color: 0xf4b95a,
      transparent: true,
      opacity: 0.85,
      side: T.DoubleSide
    });
    this.selectionRing = new T.Mesh(ringGeo, ringMat);
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);
  }

  _mat(opts) {
    return new T.MeshStandardMaterial({ roughness: 0.86, metalness: 0.04, ...opts });
  }

  _mesh(geo, matOpts, x, y, z, parent = this.world) {
    const m = new T.Mesh(geo, matOpts.isMaterial ? matOpts : this._mat(matOpts));
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  _box(w, h, d, matOpts, x, y, z, parent = this.world) {
    return this._mesh(new T.BoxGeometry(w, h, d), matOpts, x, y, z, parent);
  }

  _cyl(rt, rb, h, seg, matOpts, x, y, z, parent = this.world) {
    return this._mesh(new T.CylinderGeometry(rt, rb, h, seg), matOpts, x, y, z, parent);
  }

  _tag(obj, id, name, role, desc, action, focusOffset = [4.5, 3.2, 5.5]) {
    obj.userData = { id, name, role, desc, action, focusOffset };
    this.targets.push(obj);
    return obj;
  }

  selectObject(obj) {
    this.selectedObj = obj;
    this.characters.forEach((c) => (c.lookAtCamera = c.root === obj));
    if (!obj) {
      this.selectionRing.visible = false;
      return;
    }
    const wp = new T.Vector3();
    obj.getWorldPosition(wp);
    this.selectionRing.position.set(wp.x, Math.max(0.06, terrainHeight(wp.x, wp.z) + 0.06), wp.z);
    this.selectionRing.visible = true;
  }

  build(chapterIdx) {
    this.chapterIdx = chapterIdx;
    // Dispose previous world cleanly
    this.world.traverse((o) => {
      if (o.isSprite) {
        if (!o.userData.sharedMap) o.material.map?.dispose();
        o.material.dispose();
      }
      if (o.isMesh) {
        o.geometry?.dispose();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material?.dispose();
      }
    });
    this.scene.remove(this.world);
    this.world = new T.Group();
    this.scene.add(this.world);

    this.targets = [];
    this.updaters = [];
    this.windowEmissives = [];
    this.lanternLights = [];
    this.snowMeshes = [];
    this.foliageMeshes = [];
    this.blossomMeshes = [];
    this.telemetry = {};
    this.characters = [];
    this.grassMat = null;
    this.selectObject(null);

    this._buildTerrainAndBridge();
    this._buildHouses();
    this._buildOldTreeAndShrine();
    this._buildCropsAndField();
    this._buildVegetation();
    this._buildWell();
    this._buildWheelbarrow();
    this._buildWinnowingMill();
    this._buildStoneMill();
    this._buildGrainAndScale();
    this._buildNoticeBoard();
    this._buildChapterSpecifics();
    this._buildHistorySpots();
    this._buildCharacters();

    this.applyEnvironment(this.env);
    return this.targets;
  }

  _buildTerrainAndBridge() {
    // Main sculpted terrain
    const geo = new T.PlaneGeometry(76, 76, 48, 48);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, terrainHeight(x, z));
    }
    geo.computeVertexNormals();
    const isDry = this.chapterIdx === 1 || this.chapterIdx === 2;
    this.groundMat = new T.MeshStandardMaterial({
      map: isDry ? this.tex.crackedEarth : this.tex.groundEarth,
      color: isDry ? 0xb4966e : 0x9b8e64,
      roughness: 0.94
    });
    const ground = new T.Mesh(geo, this.groundMat);
    ground.receiveShadow = true;
    this.world.add(ground);

    // Snow blanket layer (fades in during winter / snow)
    const snowGeo = geo.clone();
    snowGeo.translate(0, 0.03, 0);
    this.groundSnowMat = new T.MeshStandardMaterial({
      color: 0xeaf0f5,
      roughness: 0.85,
      transparent: true,
      opacity: 0
    });
    const snowGround = new T.Mesh(snowGeo, this.groundSnowMat);
    snowGround.receiveShadow = true;
    this.world.add(snowGround);
    this.snowMeshes.push(this.groundSnowMat);

    // Village packed dirt road (running N-S at x = 0)
    const roadGeo = new T.PlaneGeometry(5.2, 56, 4, 24);
    roadGeo.rotateX(-Math.PI / 2);
    const rPos = roadGeo.attributes.position;
    for (let i = 0; i < rPos.count; i++) {
      const rx = rPos.getX(i);
      const rz = rPos.getZ(i);
      rPos.setY(i, Math.max(-0.08, terrainHeight(rx, rz)) + 0.035);
    }
    roadGeo.computeVertexNormals();
    const road = new T.Mesh(
      roadGeo,
      this._mat({ color: 0xb29a75, map: this.tex.groundEarth, roughness: 0.92 })
    );
    road.receiveShadow = true;
    this.world.add(road);

    // Canal water surface
    const waterGeo = new T.PlaneGeometry(74, 4.2);
    waterGeo.rotateX(-Math.PI / 2);
    this.canalWaterMat = new T.MeshStandardMaterial({
      map: this.tex.water,
      color: 0x3b636e,
      roughness: 0.22,
      metalness: 0.15,
      transparent: true,
      opacity: 0.88
    });
    this.canalWater = new T.Mesh(waterGeo, this.canalWaterMat);
    this.canalWater.position.set(0, -0.32, 6.5);
    this.canalWater.receiveShadow = true;
    this.world.add(this.canalWater);

    // Wooden plank bridge over canal at x = 0, z = 6.5
    const bridge = new T.Group();
    bridge.position.set(0, 0, 6.5);
    this.world.add(bridge);
    for (let i = -5; i <= 5; i++) {
      this._box(4.8, 0.12, 0.42, { map: this.tex.woodGrain, color: 0x6f5338 }, 0, 0.16, i * 0.48, bridge);
    }
    for (const sx of [-2.25, 2.25]) {
      this._box(0.16, 0.16, 5.4, { map: this.tex.woodGrain, color: 0x523c27 }, sx, 0.04, 0, bridge);
      for (const pz of [-2.3, 0, 2.3]) {
        this._box(0.16, 0.9, 0.16, { map: this.tex.woodGrain, color: 0x523c27 }, sx, 0.52, pz, bridge);
      }
      this._box(0.1, 0.08, 5.0, { map: this.tex.woodGrain, color: 0x6b5036 }, sx, 0.92, 0, bridge);
    }
  }

  _buildHouses() {
    const configs = [
      { x: -10.5, z: -8.5, rot: 0.08, thatch: false, hasSmoke: true, boarded: this.chapterIdx >= 2 && this.chapterIdx <= 3 },
      { x: -2.2, z: -9.8, rot: -0.04, thatch: true, hasSmoke: this.chapterIdx === 0 || this.chapterIdx === 4, boarded: this.chapterIdx === 3 },
      { x: 7.4, z: -8.8, rot: -0.14, thatch: false, hasSmoke: this.chapterIdx === 0, boarded: this.chapterIdx === 2 || this.chapterIdx === 3 }
    ];

    configs.forEach((cfg, idx) => {
      const g = new T.Group();
      g.position.set(cfg.x, terrainHeight(cfg.x, cfg.z), cfg.z);
      g.rotation.y = cfg.rot;
      this.world.add(g);

      const w = 5.4, h = 2.65, d = 3.9;
      // Stone plinth foundation
      this._box(w + 0.3, 0.35, d + 0.3, { map: this.tex.stoneWall, color: 0x767268 }, 0, 0.175, 0, g);
      // Mud-brick walls
      this._box(w, h, d, { map: this.tex.mudBrick, color: 0xa48460 }, 0, 0.35 + h / 2, 0, g);

      // Corner wooden structural pillars & tie beam
      for (const sx of [-w / 2 + 0.08, w / 2 - 0.08]) {
        for (const sz of [-d / 2 + 0.08, d / 2 - 0.08]) {
          this._box(0.18, h, 0.18, { map: this.tex.woodGrain, color: 0x4c3723 }, sx, 0.35 + h / 2, sz, g);
        }
      }
      this._box(w + 0.2, 0.16, d + 0.15, { map: this.tex.woodGrain, color: 0x493522 }, 0, 0.35 + h, 0, g);

      // Pitched gabled roof (2 sloped slabs + gable triangles)
      const roofTex = cfg.thatch ? this.tex.thatch : this.tex.clayTile;
      const roofCol = cfg.thatch ? 0x8e7448 : 0x5d534a;
      const slopeLen = 2.75;
      for (const side of [-1, 1]) {
        const slope = this._box(w + 0.8, 0.16, slopeLen, { map: roofTex, color: roofCol }, 0, 3.58, side * 1.12, g);
        slope.rotation.x = side * 0.56;

        const snowMat = new T.MeshStandardMaterial({ color: 0xedf2f7, roughness: 0.85, transparent: true, opacity: 0 });
        const snowRoof = this._box(w + 0.78, 0.07, slopeLen - 0.05, snowMat, 0, 3.67, side * 1.12, g);
        snowRoof.rotation.x = side * 0.56;
        this.snowMeshes.push(snowMat);
      }
      // Ridge beam
      this._cyl(0.11, 0.11, w + 0.9, 8, { map: this.tex.woodGrain, color: 0x453220 }, 0, 4.32, 0, g).rotation.z = Math.PI / 2;

      // Door + stone threshold
      this._box(1.05, 1.95, 0.14, { map: this.tex.woodGrain, color: 0x443121 }, -0.5, 1.32, d / 2 + 0.02, g);
      this._box(1.3, 0.16, 0.55, { map: this.tex.stoneWall, color: 0x7c786e }, -0.5, 0.25, d / 2 + 0.25, g);

      // Lattice window with emissive paper backing
      const winMat = new T.MeshStandardMaterial({
        color: 0xd9ccb0,
        emissive: 0xffa84c,
        emissiveIntensity: 0.0,
        roughness: 0.7
      });
      this.windowEmissives.push(winMat);
      this._box(1.1, 0.9, 0.1, winMat, 1.45, 1.75, d / 2 + 0.02, g);
      // Window muntins
      for (const ox of [-0.25, 0, 0.25]) {
        this._box(0.05, 0.9, 0.14, { color: 0x3b2b1d }, 1.45 + ox, 1.75, d / 2 + 0.04, g);
      }
      this._box(1.12, 0.06, 0.14, { color: 0x3b2b1d }, 1.45, 1.75, d / 2 + 0.04, g);

      if (cfg.boarded) {
        const p1 = this._box(1.4, 0.16, 0.08, { map: this.tex.woodGrain, color: 0x674b30 }, 1.45, 1.8, d / 2 + 0.13, g);
        p1.rotation.z = 0.22;
        const p2 = this._box(1.4, 0.16, 0.08, { map: this.tex.woodGrain, color: 0x674b30 }, 1.45, 1.65, d / 2 + 0.14, g);
        p2.rotation.z = -0.18;
      }

      // Hanging dried corn in Ch 1
      if (this.chapterIdx === 0 && idx === 0) {
        for (let c = 0; c < 5; c++) {
          this._cyl(0.05, 0.03, 0.28, 6, { color: 0xd9a73e, roughness: 0.7 }, -1.8 + c * 0.22, 2.72, d / 2 + 0.22, g);
        }
      }

      // Chimney + smoke puffs
      this._box(0.52, 1.4, 0.52, { map: this.tex.mudBrick, color: 0x6f5741 }, -1.8, 3.85, -0.7, g);
      if (cfg.hasSmoke) {
        const puffs = [];
        for (let p = 0; p < 7; p++) {
          const sm = new T.Mesh(
            new T.SphereGeometry(0.18 + p * 0.06, 8, 6),
            new T.MeshStandardMaterial({ color: 0xc8c4bc, transparent: true, opacity: 0.34, depthWrite: false })
          );
          sm.position.set(-1.8, 4.65 + p * 0.45, -0.7);
          g.add(sm);
          puffs.push({ mesh: sm, phase: p * 0.5 + idx });
        }
        this.updaters.push((t) => {
          const active = this.env.season === 'winter' || cfg.hasSmoke;
          const windShift = WEATHERS[this.env.weather].wind * 0.12;
          puffs.forEach((pf) => {
            pf.mesh.visible = active;
            if (!active) return;
            const cycle = ((t * 0.45 + pf.phase) % 3.5) / 3.5;
            pf.mesh.position.set(-1.8 + cycle * windShift, 4.65 + cycle * 3.2, -0.7 + Math.sin(t + pf.phase) * 0.15);
            const sc = 0.7 + cycle * 1.6;
            pf.mesh.scale.setScalar(sc);
            pf.mesh.material.opacity = (1 - cycle) * 0.32;
          });
        });
      }
    });

    // Warm village doorway lantern (on first house)
    const vLantern = new T.PointLight(0xff9d3b, 0, 12);
    vLantern.position.set(-10.5, 2.4, -6.2);
    this.world.add(vLantern);
    this.lanternLights.push({ light: vLantern, max: 2.4, base: 2.1 });
  }

  _buildOldTreeAndShrine() {
    const tree = new T.Group();
    const tx = -8.5, tz = 1.8;
    tree.position.set(tx, terrainHeight(tx, tz), tz);
    this.world.add(tree);

    const stripped = this.chapterIdx === 2 || this.chapterIdx === 3;
    const barkMat = this._mat({ map: this.tex.woodGrain, color: stripped ? 0xa38b6a : 0x574331 });
    this._cyl(0.32, 0.48, 2.7, 10, barkMat, 0, 1.35, 0, tree);
    if (stripped) {
      // Stripped bark scars representing bark eaten during severe famine
      this._cyl(0.34, 0.36, 1.1, 8, { color: 0xc9b38c, roughness: 0.9 }, 0, 1.15, 0, tree);
    }

    const limbs = [
      { pos: [-0.7, 2.7, 0.2], rot: [0.2, 0, 0.6], len: 1.8 },
      { pos: [0.8, 2.8, -0.2], rot: [-0.2, 0, -0.55], len: 1.9 },
      { pos: [0.1, 3.0, 0.6], rot: [0.55, 0, 0.1], len: 1.6 }
    ];
    const crownClusters = [
      [-1.4, 3.6, 0.4, 1.3],
      [1.4, 3.7, -0.3, 1.35],
      [0.1, 4.1, 0.9, 1.2],
      [0.0, 4.4, -0.2, 1.45]
    ];

    limbs.forEach((lb) => {
      const b = this._cyl(0.11, 0.19, lb.len, 7, barkMat, lb.pos[0], lb.pos[1], lb.pos[2], tree);
      b.rotation.set(...lb.rot);
    });

    crownClusters.forEach(([cx, cy, cz, r]) => {
      const fMat = new T.MeshStandardMaterial({ color: 0x5c8044, roughness: 0.9 });
      const leafMesh = this._mesh(new T.DodecahedronGeometry(r, 1), fMat, cx, cy, cz, tree);
      leafMesh.scale.set(1.15, 0.78, 1.15);
      this.foliageMeshes.push(leafMesh);

      const snowCapMat = new T.MeshStandardMaterial({ color: 0xeaf0f5, roughness: 0.85, transparent: true, opacity: 0 });
      const cap = this._mesh(new T.SphereGeometry(r * 0.72, 8, 6), snowCapMat, cx, cy + r * 0.38, cz, tree);
      cap.scale.set(1.2, 0.35, 1.2);
      this.snowMeshes.push(snowCapMat);

      // Spring blossoms
      const bMat = new T.MeshStandardMaterial({ color: 0xf2cad0, roughness: 0.75 });
      const bl = this._mesh(new T.DodecahedronGeometry(r * 0.35, 0), bMat, cx + 0.35, cy + 0.25, cz + 0.3, tree);
      this.blossomMeshes.push(bl);
    });

    this.updaters.push((t) => {
      const sway = Math.sin(t * 1.4) * 0.014 * (WEATHERS[this.env.weather].wind * 0.35);
      tree.rotation.z = sway;
    });

    this._tag(
      tree,
      'old-tree',
      '老槐樹與土地龕',
      '村口地標',
      stripped
        ? '饑荒最劇時，村口老樹樹皮被剝下磨粉充饑；樹葉隨四季更迭而榮枯。'
        : '村口百年老槐樹，見證四季氣候與農村聚落的世代變遷。',
      () => {
        this.audio.playChime(392);
      },
      [4, 3.5, 5]
    );

    // Small wayside stone shrine beside the tree
    const shrine = new T.Group();
    shrine.position.set(-10.8, terrainHeight(-10.8, 2.2), 2.2);
    this.world.add(shrine);
    this._box(1.1, 0.95, 0.9, { map: this.tex.stoneWall, color: 0x7a766d }, 0, 0.48, 0, shrine);
    const sRoof = this._cyl(0.82, 0.82, 1.35, 3, { map: this.tex.clayTile, color: 0x52483f }, 0, 1.25, 0, shrine);
    sRoof.rotation.z = Math.PI / 2;
    sRoof.rotation.y = Math.PI / 2;
    const ember = new T.Mesh(
      new T.SphereGeometry(0.08, 8, 6),
      new T.MeshStandardMaterial({ color: 0xff6e2b, emissive: 0xff5a1f, emissiveIntensity: 1.5 })
    );
    ember.position.set(0, 0.55, 0.55);
    shrine.add(ember);
  }

  _buildCropsAndField() {
    this.cropGroup = new T.Group();
    this.world.add(this.cropGroup);
    const isDrought = this.chapterIdx === 1 || this.chapterIdx === 2;
    const isWinter = this.chapterIdx === 3;

    for (let r = 0; r < 11; r++) {
      for (let c = 0; c < 14; c++) {
        const x = 4.8 + c * 0.72;
        const z = -2.2 + r * 0.68;
        const y = terrainHeight(x, z);
        const h = isDrought ? 0.28 : isWinter ? 0.18 : 0.78;
        const col = isDrought ? 0x775e38 : isWinter ? 0x6f6149 : 0xc7a348;
        const stalk = this._cyl(0.02, 0.036, h, 5, { color: col, roughness: 0.9 }, x, y + h / 2, z, this.cropGroup);
        if (isDrought) {
          stalk.rotation.z = 0.55 + (c % 3) * 0.14;
        } else if (!isWinter) {
          this._mesh(new T.SphereGeometry(0.068, 5, 4), { color: 0xdcb452, roughness: 0.8 }, x, y + h, z, this.cropGroup);
        }
      }
    }

    // Haystacks (麥秸垛) in harvest-related chapters
    if ([0, 4, 5].includes(this.chapterIdx)) {
      [[16.6, -1.2], [17.2, 2.0]].forEach(([x, z]) => {
        const y = terrainHeight(x, z);
        this._cyl(0.95, 1.05, 1.2, 14, { map: this.tex.thatch, color: 0xb59a5c }, x, y + 0.6, z);
        this._mesh(new T.ConeGeometry(1.12, 1.1, 14), { map: this.tex.thatch, color: 0xa88d52 }, x, y + 1.75, z);
      });
    }

    // Soil cracks in drought chapters
    if (isDrought) {
      for (let i = 0; i < 48; i++) {
        const x = 4.6 + (i % 10) * 1.0;
        const z = -2.4 + Math.floor(i / 10) * 1.4;
        const crack = this._box(0.85, 0.02, 0.045, { color: 0x423020 }, x, terrainHeight(x, z) + 0.02, z);
        crack.rotation.y = i * 1.7;
      }
    }

    this.updaters.push((t) => {
      const wind = WEATHERS[this.env.weather].wind;
      this.cropGroup.rotation.z = Math.sin(t * 2.1) * 0.008 * wind;
    });
  }

  _buildWell() {
    const well = new T.Group();
    const wx = -5.6, wz = 2.8;
    well.position.set(wx, terrainHeight(wx, wz), wz);
    this.world.add(well);

    // Stone cylinder rim
    this._cyl(0.92, 0.98, 0.72, 16, { map: this.tex.stoneWall, color: 0x7a766b }, 0, 0.36, 0, well);
    // Dark inner shaft
    this._cyl(0.68, 0.68, 0.74, 14, { color: 0x1b1c1c, roughness: 1 }, 0, 0.37, 0, well);

    // Water surface inside well
    const dry = this.chapterIdx === 1 || this.chapterIdx === 2;
    const waterDisc = this._cyl(
      0.66, 0.66, 0.04, 14,
      { color: dry ? 0x5c4732 : 0x3b6c7a, roughness: dry ? 0.95 : 0.15, metalness: 0.1 },
      0, dry ? 0.18 : 0.62, 0, well
    );

    // Timber A-frame & rotating windlass
    for (const sx of [-0.88, 0.88]) {
      this._box(0.12, 1.55, 0.12, { map: this.tex.woodGrain, color: 0x563f2a }, sx, 1.12, 0, well);
    }
    this._box(2.05, 0.12, 0.14, { map: this.tex.woodGrain, color: 0x4a3522 }, 0, 1.9, 0, well);

    const drum = new T.Group();
    drum.position.set(0, 1.48, 0);
    well.add(drum);
    this._cyl(0.13, 0.13, 1.68, 10, { map: this.tex.woodGrain, color: 0x75573a }, 0, 0, 0, drum).rotation.z = Math.PI / 2;
    // Crank handle
    this._box(0.08, 0.35, 0.08, { color: 0x443628 }, 0.92, -0.15, 0, drum);
    this._box(0.24, 0.07, 0.07, { color: 0x6b5138 }, 1.04, -0.3, 0, drum);

    // Rope + Bucket
    const rope = this._cyl(0.02, 0.02, 1.0, 6, { color: 0xbaa377 }, 0, 1.0, 0, well);
    const bucket = this._cyl(0.21, 0.16, 0.32, 10, { map: this.tex.woodGrain, color: 0x6f5032 }, 0, 0.55, 0, well);

    let operating = false;
    let phase = 0;
    this.telemetry.well = { label: '轆轤水井', active: false, status: dry ? '水位見底' : '可汲水' };

    this.updaters.push((t, dt) => {
      if (operating) {
        phase += dt * 1.9;
        const depth = (Math.sin(phase) * 0.5 + 0.5); // 0 top .. 1 bottom
        drum.rotation.x = phase * 2.2;
        const bucketY = 1.25 - depth * 0.92;
        bucket.position.y = bucketY;
        const ropeLen = Math.max(0.15, 1.48 - bucketY);
        rope.scale.y = ropeLen;
        rope.position.y = 1.48 - ropeLen / 2;
        if (phase > Math.PI * 2) {
          operating = false;
          phase = 0;
          this.telemetry.well.active = false;
          this.telemetry.well.status = dry ? '井底乾涸' : '已汲水';
        }
      }
      // Also reflect dynamic weather rain/drought on water disc
      const wet = this.env.weather === 'rain' || (!dry && this.env.weather !== 'drought');
      waterDisc.material.color.setHex(wet ? 0x3b6c7a : 0x5c4732);
      waterDisc.material.roughness = wet ? 0.18 : 0.94;
      waterDisc.position.y = wet ? 0.6 : 0.16;
    });

    this._tag(
      well,
      'well',
      '轆轤石井',
      '生活與灌溉設施',
      dry
        ? '連月乾旱使地下水位驟降，桶垂入井底也難汲足清水。點擊搖動轆轤。'
        : '農村主要飲水與灌溉來源。點擊搖動轆轤放下木桶汲水。',
      () => {
        operating = !operating;
        this.telemetry.well.active = operating;
        this.telemetry.well.status = operating ? '轆轤運轉中' : '待機';
        this.audio.playWellSplash();
      },
      [3.5, 2.8, 4.2]
    );
  }

  _buildWheelbarrow() {
    const cart = new T.Group();
    const startX = -1.6;
    const startZ = 1.4;
    cart.position.set(startX, terrainHeight(startX, startZ), startZ);
    cart.rotation.y = Math.PI / 2;
    this.world.add(cart);

    // Frame & planks
    this._box(2.1, 0.16, 1.15, { map: this.tex.woodGrain, color: 0x6f5034 }, 0, 0.62, 0, cart);
    this._box(1.5, 0.36, 0.1, { map: this.tex.woodGrain, color: 0x5d422a }, 0, 0.85, 0.56, cart);
    this._box(1.5, 0.36, 0.1, { map: this.tex.woodGrain, color: 0x5d422a }, 0, 0.85, -0.56, cart);
    // Rear handles + legs
    for (const sz of [-0.46, 0.46]) {
      this._box(0.85, 0.09, 0.09, { map: this.tex.woodGrain, color: 0x543c26 }, -1.32, 0.66, sz, cart);
      this._box(0.09, 0.58, 0.09, { map: this.tex.woodGrain, color: 0x45311e }, -0.85, 0.3, sz, cart);
    }
    // Cargo (sack & rolled bedding)
    const sack = this._mesh(new T.SphereGeometry(0.42, 10, 8), { map: this.tex.fabric, color: 0xb7a078 }, 0.15, 0.92, 0, cart);
    sack.scale.set(1.2, 0.72, 0.9);
    this._cyl(0.2, 0.2, 0.85, 10, { map: this.tex.fabric, color: 0x4e5964 }, -0.42, 0.86, 0, cart).rotation.x = Math.PI / 2;

    // Two detailed spoked wheels
    const wheels = [];
    for (const sz of [-0.66, 0.66]) {
      const wg = new T.Group();
      wg.position.set(0.18, 0.48, sz);
      cart.add(wg);
      this._mesh(new T.TorusGeometry(0.45, 0.065, 8, 20), { color: 0x3b2f23, roughness: 0.85 }, 0, 0, 0, wg);
      this._cyl(0.1, 0.1, 0.14, 10, { color: 0x4d3c2c }, 0, 0, 0, wg).rotation.x = Math.PI / 2;
      for (let s = 0; s < 4; s++) {
        const sp = this._box(0.86, 0.045, 0.045, { color: 0x5b442d }, 0, 0, 0, wg);
        sp.rotation.z = (s * Math.PI) / 4;
      }
      wheels.push(wg);
    }

    let moving = this.chapterIdx === 3;
    let travel = 0;
    let prevZ = startZ;
    this.telemetry.cart = { label: '獨輪手推車', active: moving, status: moving ? '沿官道西行' : '停駐路旁' };

    this.updaters.push((t, dt) => {
      if (moving) {
        travel += dt * 0.65;
        const z = 1.4 + Math.sin(travel) * 4.2;
        const dz = z - prevZ;
        prevZ = z;
        cart.position.z = z;
        cart.position.y = Math.max(0.02, terrainHeight(cart.position.x, z)) + Math.abs(Math.sin(travel * 14)) * 0.015;
        wheels.forEach((w) => {
          w.rotation.z -= dz / 0.45;
        });
      }
    });

    this._tag(
      cart,
      'cart',
      '木製手推車',
      '運輸與逃荒載具',
      '戰亂與饑荒迫使無數家庭將僅存家當綁上木車踏上遷徙路。點擊切換推行／停駐。',
      () => {
        moving = !moving;
        this.telemetry.cart.active = moving;
        this.telemetry.cart.status = moving ? '車輪滾動前行' : '停駐路旁';
        this.audio.playCartCreak();
      },
      [4, 2.5, 4]
    );
  }

  _buildWinnowingMill() {
    // Wooden farm windmill / winnowing turbine near the wheat field
    const mill = new T.Group();
    const mx = 4.2, mz = -5.5;
    mill.position.set(mx, terrainHeight(mx, mz), mz);
    this.world.add(mill);

    // Timber A-frame tower
    for (const [lx, lz, rx, rz] of [
      [-0.65, -0.65, -0.14, 0.14],
      [0.65, -0.65, -0.14, -0.14],
      [-0.65, 0.65, 0.14, 0.14],
      [0.65, 0.65, 0.14, -0.14]
    ]) {
      const leg = this._box(0.14, 3.6, 0.14, { map: this.tex.woodGrain, color: 0x5c422a }, lx * 0.85, 1.75, lz * 0.85, mill);
      leg.rotation.set(rx, 0, rz);
    }
    // Cross braces & hub box
    this._box(1.1, 0.12, 1.1, { map: this.tex.woodGrain, color: 0x4b3522 }, 0, 1.6, 0, mill);
    this._box(0.75, 0.75, 1.1, { map: this.tex.woodGrain, color: 0x694c31 }, 0, 3.45, 0, mill);

    // Spinning rotor blades
    const rotor = new T.Group();
    rotor.position.set(0, 3.45, 0.68);
    mill.add(rotor);
    this._cyl(0.16, 0.16, 0.35, 10, { color: 0x3b2c1d }, 0, 0, 0, rotor).rotation.x = Math.PI / 2;

    for (let i = 0; i < 6; i++) {
      const arm = new T.Group();
      arm.rotation.z = (i * Math.PI) / 3;
      rotor.add(arm);
      this._box(0.08, 1.65, 0.06, { map: this.tex.woodGrain, color: 0x553c24 }, 0, 0.85, 0, arm);
      const sail = this._box(0.38, 1.25, 0.03, { map: this.tex.fabric, color: 0xd9ccb2 }, 0.18, 1.0, 0.04, arm);
      sail.rotation.y = 0.25;
    }

    let clutchOn = true;
    this.telemetry.windmill = { label: '木葉風車', active: true, status: '隨風轉動' };

    this.updaters.push((t, dt) => {
      if (clutchOn) {
        const wSpeed = WEATHERS[this.env.weather].wind;
        rotor.rotation.z += dt * (0.35 + wSpeed * 0.22);
        this.telemetry.windmill.status = `轉速 ${Math.round(wSpeed * 6)} RPM`;
      }
    });

    this._tag(
      mill,
      'windmill',
      '木葉風車',
      '農村風力揚穀裝置',
      '轉速隨氣候風力即時變化，展現風速對田間微氣候的影響。點擊切換煞車／放行。',
      () => {
        clutchOn = !clutchOn;
        this.telemetry.windmill.active = clutchOn;
        this.telemetry.windmill.status = clutchOn ? '放行轉動' : '煞車固定';
        this.audio.playChime(330);
      },
      [4.2, 4.2, 5.2]
    );
  }

  _buildStoneMill() {
    const sm = new T.Group();
    const sx = -4.2, sz = -3.8;
    sm.position.set(sx, terrainHeight(sx, sz), sz);
    this.world.add(sm);

    // Base & lower stone
    this._cyl(0.68, 0.78, 0.58, 14, { map: this.tex.stoneWall, color: 0x6b675e }, 0, 0.29, 0, sm);
    this._cyl(0.84, 0.86, 0.22, 18, { map: this.tex.stoneWall, color: 0x878379 }, 0, 0.68, 0, sm);

    // Rotating upper millstone + wooden push lever
    const runner = new T.Group();
    runner.position.set(0, 0.9, 0);
    sm.add(runner);
    this._cyl(0.62, 0.64, 0.24, 18, { map: this.tex.stoneWall, color: 0x99958b }, 0, 0, 0, runner);
    this._box(1.35, 0.08, 0.08, { map: this.tex.woodGrain, color: 0x5c4228 }, 0.55, 0.05, 0, runner);
    this._cyl(0.04, 0.04, 0.45, 8, { color: 0x4b3622 }, 1.18, 0.22, 0, runner);

    let grinding = this.chapterIdx === 0;
    this.telemetry.millstone = { label: '石磨盤', active: grinding, status: grinding ? '碾磨運轉中' : '靜止閒置' };

    this.updaters.push((t, dt) => {
      if (grinding) {
        runner.rotation.y += dt * 1.15;
      }
    });

    this._tag(
      sm,
      'millstone',
      '農村石磨盤',
      '糧食加工器具',
      this.chapterIdx >= 2
        ? '缺乏糧食時石磨閒置，甚至被用來碾磨樹皮、麩皮或草根。點擊啟動／停止。'
        : '將小麥與雜糧碾磨成粉的重要農具。點擊啟動／停止運轉。',
      () => {
        grinding = !grinding;
        this.telemetry.millstone.active = grinding;
        this.telemetry.millstone.status = grinding ? '碾磨運轉中' : '靜止閒置';
        this.audio.playMillGrind();
      },
      [3, 2.2, 3.2]
    );
  }

  _buildGrainAndScale() {
    const grp = new T.Group();
    const gx = -7.8, gz = -3.4;
    grp.position.set(gx, terrainHeight(gx, gz), gz);
    this.world.add(grp);

    const sackCount = this.chapterIdx === 0 ? 8 : this.chapterIdx === 2 ? 5 : 2;
    for (let i = 0; i < sackCount; i++) {
      const s = this._mesh(
        new T.SphereGeometry(0.42, 10, 8),
        { map: this.tex.fabric, color: 0xb69e74 },
        (i % 3) * 0.72 - 0.7,
        0.34 + Math.floor(i / 3) * 0.52,
        0,
        grp
      );
      s.scale.set(1, 1.2, 0.85);
    }

    // Wooden tripod + hanging steelyard scale (桿秤)
    const scalePost = new T.Group();
    scalePost.position.set(1.55, 0, 0.4);
    grp.add(scalePost);
    this._cyl(0.05, 0.06, 2.0, 6, { color: 0x523b25 }, -0.35, 0.95, 0.25, scalePost).rotation.z = -0.18;
    this._cyl(0.05, 0.06, 2.0, 6, { color: 0x523b25 }, 0.35, 0.95, 0.25, scalePost).rotation.z = 0.18;
    this._cyl(0.05, 0.06, 2.0, 6, { color: 0x523b25 }, 0, 0.95, -0.35, scalePost).rotation.x = 0.18;

    const beam = new T.Group();
    beam.position.set(0, 1.65, 0);
    scalePost.add(beam);
    this._cyl(0.03, 0.02, 1.55, 8, { color: 0x3b2a19 }, 0.2, 0, 0, beam).rotation.z = Math.PI / 2;
    // Brass counterweight + weighing pan
    this._cyl(0.09, 0.09, 0.18, 8, { color: 0xc2983d, metalness: 0.6, roughness: 0.35 }, 0.72, -0.35, 0, beam);
    this._cyl(0.28, 0.22, 0.06, 12, { color: 0x765a3a }, -0.45, -0.45, 0, beam);

    let swingVel = 0;
    let swingAngle = this.chapterIdx === 2 ? -0.18 : 0.05;

    this.updaters.push((t, dt) => {
      swingVel += (-swingAngle * 8.0 - swingVel * 2.2) * dt;
      swingAngle += swingVel * dt;
      beam.rotation.z = swingAngle;
    });

    this._tag(
      grp,
      'grain',
      '糧袋與桿秤',
      '徵糧與糧價縮影',
      this.chapterIdx === 2
        ? '糧價飛漲與實物徵糧，使農民收成被秤量調走後仍難填飽家人肚腹。點擊秤量測試。'
        : '糧食產量、市場價格與徵收制度共同決定誰能取得維生口糧。點擊秤量測試。',
      () => {
        swingVel = 2.6;
        this.audio.playScaleClink();
      },
      [3.5, 2.4, 3.8]
    );
  }

  _buildNoticeBoard() {
    const board = new T.Group();
    const bx = 2.8, bz = -3.8;
    board.position.set(bx, terrainHeight(bx, bz), bz);
    board.rotation.y = -0.35;
    this.world.add(board);

    this._box(0.12, 2.2, 0.12, { map: this.tex.woodGrain, color: 0x4b3623 }, -0.85, 1.1, 0, board);
    this._box(0.12, 2.2, 0.12, { map: this.tex.woodGrain, color: 0x4b3623 }, 0.85, 1.1, 0, board);
    this._box(1.85, 1.15, 0.1, { map: this.tex.woodGrain, color: 0x5c442c }, 0, 1.45, 0, board);
    this._box(1.55, 0.92, 0.02, { map: this.tex.newsprint, color: 0xeadcc0 }, 0, 1.45, 0.06, board);
    // Small roof cap
    const roof = this._box(2.1, 0.1, 0.55, { map: this.tex.clayTile, color: 0x544a40 }, 0, 2.15, 0, board);
    roof.rotation.x = 0.25;

    // Hanging lantern
    const lanternMesh = this._mesh(
      new T.SphereGeometry(0.11, 8, 8),
      new T.MeshStandardMaterial({ color: 0xffd388, emissive: 0xff9a33, emissiveIntensity: 0.4 }),
      0.98, 1.92, 0.2, board
    );
    const lLight = new T.PointLight(0xffa445, 0, 8);
    lLight.position.set(0.98, 1.9, 0.25);
    board.add(lLight);
    this.lanternLights.push({ light: lLight, max: 1.8, base: 1.5, meshMat: lanternMesh.material });

    // Cloth banner waving with the wind (per-vertex cloth simulation)
    this._cyl(0.035, 0.045, 3.2, 6, { map: this.tex.woodGrain, color: 0x4b3623 }, -1.3, 1.6, 0, board);
    const flagGeo = new T.PlaneGeometry(0.8, 0.5, 12, 4);
    flagGeo.translate(0.4, 0, 0);
    const flagMat = new T.MeshStandardMaterial({ color: this.chapterIdx === 5 ? 0xe8e2d2 : 0x9c3b2e, roughness: 0.85, side: T.DoubleSide });
    this._mesh(flagGeo, flagMat, -1.27, 2.88, 0, board);
    const flagBase = Float32Array.from(flagGeo.attributes.position.array);
    this.updaters.push((t) => {
      const pos = flagGeo.attributes.position;
      const wind = 0.4 + WEATHERS[this.env.weather].wind * 0.12;
      for (let i = 0; i < pos.count; i++) {
        const x0 = flagBase[i * 3];
        const y0 = flagBase[i * 3 + 1];
        const amp = x0 / 0.8;
        pos.setZ(i, Math.sin(x0 * 7 - t * 5.5 * wind + y0 * 2) * 0.07 * amp * wind);
        pos.setY(i, y0 - amp * amp * 0.05 * Math.max(0.2, 1.6 - wind * 0.5));
      }
      pos.needsUpdate = true;
      flagGeo.computeVertexNormals();
    });

    this._tag(
      board,
      'notice',
      '村口佈告欄',
      '現場告示顯示器',
      CHAPTERS[this.chapterIdx].noticeText,
      () => {
        this.audio.playChime(440);
      },
      [2.6, 2.0, 3.2]
    );
  }

  _buildChapterSpecifics() {
    // Chapter 4 (idx === 3): Longhai Railway tracks, moving semaphore signal & handcar
    if (this.chapterIdx === 3) {
      const railGroup = new T.Group();
      railGroup.position.set(12.2, 0, 0);
      this.world.add(railGroup);

      // Crushed gravel ballast
      this._box(3.4, 0.22, 42, { map: this.tex.stoneWall, color: 0x67635c }, 0, 0.05, 0, railGroup);
      // Sleepers
      for (let i = -20; i <= 20; i++) {
        this._box(2.4, 0.12, 0.24, { map: this.tex.woodGrain, color: 0x4b3828 }, 0, 0.16, i * 0.95, railGroup);
      }
      // Steel rails
      for (const sx of [-0.72, 0.72]) {
        this._box(0.11, 0.13, 42, { color: 0x7d8084, metalness: 0.65, roughness: 0.4 }, sx, 0.26, 0, railGroup);
      }
      // Telegraph poles
      for (let pz = -16; pz <= 16; pz += 16) {
        this._cyl(0.09, 0.12, 5.2, 8, { map: this.tex.woodGrain, color: 0x4b3a29 }, 2.3, 2.6, pz, railGroup);
        this._box(1.3, 0.08, 0.08, { color: 0x4b3a29 }, 2.3, 4.8, pz, railGroup);
      }

      // Semaphore Signal
      const sig = new T.Group();
      sig.position.set(-1.9, 0, -4);
      railGroup.add(sig);
      this._cyl(0.08, 0.11, 4.4, 8, { color: 0x5c6064, metalness: 0.4 }, 0, 2.2, 0, sig);
      const arm = new T.Group();
      arm.position.set(0, 4.1, 0.1);
      sig.add(arm);
      this._box(1.15, 0.22, 0.05, { color: 0xb54434 }, 0.5, 0, 0, arm);
      const sigLampMat = new T.MeshStandardMaterial({ color: 0xff493b, emissive: 0xff3b2b, emissiveIntensity: 1.6 });
      this._mesh(new T.SphereGeometry(0.14, 10, 8), sigLampMat, -0.15, 0, 0.08, arm);

      let signalClear = false;
      this.updaters.push((t, dt) => {
        const targetRot = signalClear ? -0.65 : 0.05;
        arm.rotation.z += (targetRot - arm.rotation.z) * Math.min(1, dt * 5);
      });
      this._tag(
        sig,
        'semaphore',
        '鐵路臂板信號機',
        '隴海線調度信號',
        '1942 年冬，大量災民沿隴海鐵路西行逃荒，車站與沿線秩序瀕臨崩潰。點擊切換信號。',
        () => {
          signalClear = !signalClear;
          sigLampMat.color.setHex(signalClear ? 0x4de07a : 0xff493b);
          sigLampMat.emissive.setHex(signalClear ? 0x3ad167 : 0xff3b2b);
          this.audio.playScaleClink();
        },
        [4.5, 4.0, 5.5]
      );

      // Railway Handcar (手搖軌道車)
      const handcar = new T.Group();
      handcar.position.set(0, 0.34, 2);
      railGroup.add(handcar);
      this._box(1.75, 0.14, 2.2, { map: this.tex.woodGrain, color: 0x6a4d32 }, 0, 0.25, 0, handcar);
      const pump = this._box(0.12, 0.1, 1.3, { color: 0x4c4f52, metalness: 0.5 }, 0, 0.92, 0, handcar);
      this._box(0.12, 0.7, 0.14, { color: 0x3b3d40 }, 0, 0.6, 0, handcar);
      const hWheels = [];
      for (const wx of [-0.72, 0.72]) {
        for (const wz of [-0.75, 0.75]) {
          const hw = this._cyl(0.22, 0.22, 0.09, 12, { color: 0x383b3f, metalness: 0.7 }, wx, 0.12, wz, handcar);
          hw.rotation.z = Math.PI / 2;
          hWheels.push(hw);
        }
      }
      let carMoving = true;
      let carT = 0;
      this.telemetry.handcar = { label: '鐵路手搖車', active: true, status: '沿鐵軌巡行' };
      this.updaters.push((t, dt) => {
        if (carMoving) {
          carT += dt * 0.55;
          const z = Math.sin(carT) * 11;
          handcar.position.z = z;
          pump.rotation.x = Math.sin(carT * 8) * 0.35;
          hWheels.forEach((w) => (w.rotation.x = carT * 6));
        }
      });
      this._tag(
        handcar,
        'handcar',
        '鐵路手搖板車',
        '軌道運輸工具',
        '沿鐵路軌道行進的簡易工程與物資車。點擊切換行駛／暫停。',
        () => {
          carMoving = !carMoving;
          this.telemetry.handcar.active = carMoving;
          this.telemetry.handcar.status = carMoving ? '沿鐵軌巡行' : '軌道停駐';
          this.audio.playCartCreak();
        },
        [5, 3, 5]
      );
    }

    // Chapter 5 (idx === 4): Journalist Field Desk, Oil Lamp, Typewriter, Press Camera, Telegraph
    if (this.chapterIdx === 4) {
      const desk = new T.Group();
      const dx = -2.2, dz = -1.8;
      desk.position.set(dx, terrainHeight(dx, dz), dz);
      this.world.add(desk);

      // Folding wooden table & legs
      this._box(2.3, 0.1, 1.25, { map: this.tex.woodGrain, color: 0x6d4f33 }, 0, 0.85, 0, desk);
      for (const lx of [-1.0, 1.0]) {
        for (const lz of [-0.5, 0.5]) {
          this._box(0.09, 0.85, 0.09, { map: this.tex.woodGrain, color: 0x523a23 }, lx, 0.42, lz, desk);
        }
      }
      // Dispatch papers
      this._box(0.62, 0.02, 0.46, { map: this.tex.newsprint, color: 0xeae0c5 }, -0.55, 0.91, 0.1, desk);

      // Oil Lamp (toggleable warm light)
      const lamp = new T.Group();
      lamp.position.set(0.75, 0.9, -0.25);
      desk.add(lamp);
      this._cyl(0.14, 0.18, 0.12, 12, { color: 0xb68a3e, metalness: 0.6 }, 0, 0.06, 0, lamp);
      const flameMat = new T.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xff8d24, emissiveIntensity: 1.6, transparent: true, opacity: 0.85 });
      this._cyl(0.08, 0.1, 0.28, 10, flameMat, 0, 0.25, 0, lamp);
      const lampLight = new T.PointLight(0xff9b38, 2.5, 11);
      lampLight.position.set(0, 0.35, 0);
      lamp.add(lampLight);
      let lampOn = true;
      this.telemetry.oilLamp = { label: '煤油燈', active: true, status: '照明開啟' };
      this.updaters.push((t) => {
        if (lampOn) {
          lampLight.intensity = 2.2 + Math.sin(t * 14) * 0.25;
        } else {
          lampLight.intensity = 0;
        }
      });
      this._tag(
        lamp,
        'oil-lamp',
        '戰地煤油燈',
        '夜間採訪照明',
        '記者在斷電與簡陋環境中點燈整理採訪筆記。點擊開關燈火。',
        () => {
          lampOn = !lampOn;
          flameMat.emissiveIntensity = lampOn ? 1.6 : 0;
          this.telemetry.oilLamp.active = lampOn;
          this.telemetry.oilLamp.status = lampOn ? '照明開啟' : '已熄滅';
          this.audio.playChime(587);
        },
        [2.5, 1.8, 2.8]
      );

      // Typewriter (with moving carriage)
      const tw = new T.Group();
      tw.position.set(0.05, 0.9, 0.12);
      desk.add(tw);
      this._box(0.54, 0.18, 0.44, { color: 0x26292b, metalness: 0.4, roughness: 0.5 }, 0, 0.09, 0, tw);
      const carriage = this._box(0.58, 0.09, 0.12, { color: 0x45494d, metalness: 0.5 }, 0, 0.22, -0.1, tw);
      this._box(0.32, 0.22, 0.015, { color: 0xf0e7cf }, 0, 0.31, -0.12, carriage).rotation.x = -0.25;
      let typing = false;
      this.updaters.push((t) => {
        if (typing) {
          carriage.position.x = Math.sin(t * 6) * 0.12;
        }
      });
      this._tag(
        tw,
        'typewriter',
        '手提打字機',
        '新聞發稿器材',
        '白修德等記者將目擊紀錄敲成一篇篇報導，突破封鎖傳向國際社會。點擊模擬打字。',
        () => {
          typing = !typing;
          this.audio.playTypewriterKey();
        },
        [2.4, 1.8, 2.6]
      );

      // Telegraph Key (Morse code)
      const tele = new T.Group();
      tele.position.set(-0.62, 0.9, -0.32);
      desk.add(tele);
      this._box(0.28, 0.05, 0.18, { color: 0x3b2c1d }, 0, 0.025, 0, tele);
      this._box(0.18, 0.03, 0.04, { color: 0xc8a146, metalness: 0.7 }, 0, 0.07, 0, tele);
      const ledMat = new T.MeshStandardMaterial({ color: 0xffaa33, emissive: 0xff8800, emissiveIntensity: 0 });
      this._mesh(new T.SphereGeometry(0.04, 8, 6), ledMat, 0.1, 0.06, -0.05, tele);
      let morseBlink = 0;
      this.updaters.push((t, dt) => {
        if (morseBlink > 0) {
          morseBlink -= dt;
          ledMat.emissiveIntensity = Math.sin(t * 28) > 0 ? 2.5 : 0.2;
        } else {
          ledMat.emissiveIntensity = 0;
        }
      });
      this._tag(
        tele,
        'telegraph',
        '摩斯電報發報機',
        '緊急通訊設備',
        '點擊發送電報訊號（SOS 摩斯電碼），將災情急電傳往後方與海外。',
        () => {
          morseBlink = 1.4;
          this.audio.playTelegraphMorse();
        },
        [2.2, 1.8, 2.5]
      );

      // Folding Press Camera on Tripod
      const cam = new T.Group();
      cam.position.set(-4.2, terrainHeight(-4.2, -0.8), -0.8);
      cam.rotation.y = 0.55;
      this.world.add(cam);
      for (const [lx, lz, rx, rz] of [
        [0, 0.25, -0.22, 0],
        [-0.22, -0.18, 0.18, -0.18],
        [0.22, -0.18, 0.18, 0.18]
      ]) {
        const leg = this._cyl(0.025, 0.018, 1.35, 6, { color: 0x5c462e }, lx, 0.65, lz, cam);
        leg.rotation.set(rx, 0, rz);
      }
      this._box(0.32, 0.28, 0.24, { color: 0x242424 }, 0, 1.4, 0, cam);
      this._cyl(0.07, 0.07, 0.14, 12, { color: 0x8b8e94, metalness: 0.7 }, 0, 1.4, 0.16, cam).rotation.x = Math.PI / 2;
      let flashTimer = 0;
      this.updaters.push((t, dt) => {
        if (flashTimer > 0) {
          flashTimer -= dt;
          this.flashLight.intensity = Math.max(0, flashTimer * 28);
        } else {
          this.flashLight.intensity = 0;
        }
      });
      this._tag(
        cam,
        'camera',
        '三腳架新聞相機',
        '影像紀實工具',
        '留下的災區影像震撼世人，成為促使救援行動的重要證據。點擊觸發閃光拍攝！',
        () => {
          this.flashLight.position.set(-4.0, 1.8, -0.5);
          flashTimer = 0.28;
          this.audio.playCameraFlash();
        },
        [2.8, 2.2, 3.2]
      );
    }

    // Chapter 6 (idx === 5): Memorial Stele & Eternal Flame Lantern
    if (this.chapterIdx === 5) {
      const mem = new T.Group();
      const mx = 0, mz = -3.4;
      mem.position.set(mx, terrainHeight(mx, mz), mz);
      this.world.add(mem);

      // Stepped stone plinth
      this._box(3.4, 0.25, 2.0, { map: this.tex.stoneWall, color: 0x6e716a }, 0, 0.125, 0, mem);
      this._box(2.5, 0.25, 1.4, { map: this.tex.stoneWall, color: 0x7b7e76 }, 0, 0.375, 0, mem);
      // Stele shaft & bronze relief plate
      this._box(1.5, 2.6, 0.52, { map: this.tex.stoneWall, color: 0x888b83 }, 0, 1.8, 0, mem);
      this._box(1.75, 0.22, 0.68, { map: this.tex.stoneWall, color: 0x696c65 }, 0, 3.15, 0, mem);
      this._box(0.95, 1.35, 0.06, { color: 0x9b793e, metalness: 0.55, roughness: 0.45 }, 0, 1.85, 0.26, mem);

      // Eternal memorial lantern
      const flameMat = new T.MeshStandardMaterial({ color: 0xffcc66, emissive: 0xff881a, emissiveIntensity: 2.0 });
      this._cyl(0.18, 0.22, 0.42, 8, { color: 0x3b3d3a, metalness: 0.5 }, 0, 0.72, 0.9, mem);
      const flame = this._mesh(new T.SphereGeometry(0.1, 8, 8), flameMat, 0, 1.02, 0.9, mem);
      const memLight = new T.PointLight(0xff9c3b, 2.2, 14);
      memLight.position.set(0, 1.15, 0.95);
      mem.add(memLight);

      let lit = true;
      this.updaters.push((t) => {
        if (lit) {
          memLight.intensity = 2.1 + Math.sin(t * 9.5) * 0.35;
          flame.scale.setScalar(0.92 + Math.sin(t * 11) * 0.12);
        } else {
          memLight.intensity = 0;
        }
      });

      this._tag(
        mem,
        'memorial',
        '追思紀念碑與長明燈',
        '生命尊嚴象徵',
        '追念逝者並反思人道責任：生命尊嚴不應取決於身分、地域或戰時處境。點擊長明燈致意。',
        () => {
          lit = !lit;
          flame.visible = lit;
          this.audio.playChime(523.25);
        },
        [4.2, 3.2, 5.0]
      );
    }
  }

  _buildVegetation() {
    const ci = this.chapterIdx;
    const dry = ci === 1 || ci === 2;

    // 1. 風吹草叢（InstancedMesh + 頂點著色器擺動）
    const blades = [];
    for (let k = 0; k < 3; k++) {
      const g = new T.ConeGeometry(0.045, 0.45, 3);
      g.translate(0, 0.225, 0);
      g.rotateZ((k - 1) * 0.35);
      g.rotateY(k * 2.1);
      g.translate((k - 1) * 0.05, 0, 0);
      blades.push(g);
    }
    const tuft = mergeGeometries(blades);
    blades.forEach((b) => b.dispose());
    const mat = new T.MeshStandardMaterial({ color: 0x86a85e, roughness: 0.95, side: T.DoubleSide });
    mat.customProgramCacheKey = () => 'grass-sway';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.grassUniforms.uTime;
      shader.uniforms.uWind = this.grassUniforms.uWind;
      shader.vertexShader =
        'uniform float uTime;\nuniform float uWind;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            float gPh = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.51;
          #else
            float gPh = 0.0;
          #endif
          float gBend = position.y * position.y * 4.0;
          transformed.x += sin(uTime * 1.9 + gPh) * 0.05 * uWind * gBend;
          transformed.z += cos(uTime * 1.4 + gPh) * 0.025 * uWind * gBend;`
        );
    };
    this.grassMat = mat;

    const count = dry ? 700 : 1500;
    const grass = new T.InstancedMesh(tuft, mat, count);
    grass.receiveShadow = true;
    const d = this._dummy;
    const col = new T.Color();
    const blocked = [
      [-10.5, -8.5, 4.2], [-2.2, -9.8, 4.2], [7.4, -8.8, 4.2], [-5.6, 2.8, 1.6], [-4.2, -3.8, 1.4],
      [-7.0, -3.4, 2.2], [2.8, -3.8, 1.5], [4.2, -5.5, 1.6], [-8.5, 1.8, 1.5], [-10.8, 2.2, 1.2],
      [0, -3.4, 2.6], [-2.2, -1.8, 1.8], [-4.2, -0.8, 1]
    ];
    let placed = 0;
    let tries = 0;
    while (placed < count && tries < count * 8) {
      tries++;
      const x = (Math.random() - 0.5) * 70;
      const z = (Math.random() - 0.5) * 70;
      if (Math.abs(x) < 3.1) continue;
      if (Math.abs(z - (6.5 + Math.sin(x * 0.08) * 1.2)) < 1.9) continue;
      if (x > 4.2 && x < 15.2 && z > -2.8 && z < 5.2) continue;
      if (ci === 3 && x > 9.8 && x < 14.8) continue;
      if (blocked.some(([bx, bz, r]) => (x - bx) ** 2 + (z - bz) ** 2 < r * r)) continue;
      d.position.set(x, terrainHeight(x, z) - 0.02, z);
      d.rotation.set(0, Math.random() * Math.PI * 2, 0);
      const s = (dry ? 0.55 : 0.8) + Math.random() * 0.6;
      d.scale.set(s, s * (0.7 + Math.random() * 0.6), s);
      d.updateMatrix();
      grass.setMatrixAt(placed, d.matrix);
      const v = 0.75 + Math.random() * 0.35;
      col.setRGB(v, v * (0.95 + Math.random() * 0.1), v * 0.88);
      grass.setColorAt(placed, col);
      placed++;
    }
    grass.count = placed;
    grass.instanceMatrix.needsUpdate = true;
    if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
    this.world.add(grass);

    // 2. 白楊樹列（增加景深與季節感）
    const trunkMat = this._mat({ map: this.tex.woodGrain, color: 0x5a4632 });
    const crownMat = new T.MeshStandardMaterial({ color: 0x5c8044, roughness: 0.9 });
    const crownGeo = new T.DodecahedronGeometry(1, 1);
    const spots = [
      [-17, 3.4], [-21.5, 3.8], [-26, 3.3], [17.5, 3.8], [22, 3.4], [26.5, 4.0],
      [-16, -14], [-7, -15.5], [2.5, -15], [12.5, -14.5], [18, -12], [-22, -10]
    ];
    spots.forEach(([x, z], i) => {
      if (ci === 3 && Math.abs(x - 12.2) < 3) return;
      const y = terrainHeight(x, z);
      const hgt = 2.4 + (i % 3) * 0.5;
      this._cyl(0.13, 0.2, hgt, 7, trunkMat, x, y + hgt / 2, z);
      const crown = this._mesh(crownGeo, crownMat, x, y + hgt + 1.3, z);
      crown.scale.set(0.95, 2.1 + (i % 2) * 0.4, 0.95);
      this.foliageMeshes.push(crown);
    });
  }

  _buildHistorySpots() {
    const spots = HISTORY_SPOTS[this.chapterIdx] || [];
    spots.forEach((s, i) => {
      const g = new T.Group();
      g.position.set(s.x, this.walkHeight(s.x, s.z), s.z);
      this.world.add(g);
      this._cyl(0.32, 0.42, 0.22, 10, { map: this.tex.stoneWall, color: 0x77736a }, 0, 0.11, 0, g);
      const orbMat = new T.MeshStandardMaterial({
        color: 0xffe2a8, emissive: 0xf2a94a, emissiveIntensity: 1.8, transparent: true, opacity: 0.92
      });
      const orb = this._mesh(new T.IcosahedronGeometry(0.2, 2), orbMat, 0, 1.25, 0, g);
      orb.castShadow = false;
      const ring = new T.Mesh(
        new T.TorusGeometry(0.34, 0.012, 6, 32),
        new T.MeshBasicMaterial({ color: 0xf2bc64, transparent: true, opacity: 0.6, side: T.DoubleSide })
      );
      ring.position.y = 1.25;
      g.add(ring);
      const beam = new T.Mesh(
        new T.CylinderGeometry(0.03, 0.07, 1.05, 8, 1, true),
        new T.MeshBasicMaterial({ color: 0xf2bc64, transparent: true, opacity: 0.22, depthWrite: false })
      );
      beam.position.y = 0.72;
      g.add(beam);
      const light = new T.PointLight(0xffb45a, 0.9, 5);
      light.position.y = 1.25;
      g.add(light);
      const ph = i * 1.7;
      this.updaters.push((t) => {
        orb.position.y = 1.25 + Math.sin(t * 1.6 + ph) * 0.08;
        ring.position.y = orb.position.y;
        ring.rotation.x = t * 0.9 + ph;
        ring.rotation.y = t * 0.6;
        orbMat.emissiveIntensity = 1.5 + Math.sin(t * 3 + ph) * 0.4;
      });
      this._tag(
        g,
        `spot-${i}`,
        `史料光點：${s.title}`,
        '歷史背景',
        s.text,
        () => this.audio.playPageTurn?.(),
        [2.4, 1.9, 2.8]
      );
      g.userData.lens = s.lens;
    });
  }

  _buildCharacters() {
    const ci = this.chapterIdx;
    const gaunt = [0, 0.35, 0.8, 0.95, 0.75, 0.1][ci];
    const winter = ci === 3;

    const add = (cfg) => {
      const persona = getPersona(cfg.id, ci);
      const ch = new Character({
        fabricTex: this.tex.fabric,
        gaunt,
        ...cfg,
        emotion: persona?.emotion || cfg.emotion || 'calm',
        heightAt: this.walkHeight,
        telemetry: this.telemetry
      });
      this.world.add(ch.root);
      this.characters.push(ch);
      this._tag(
        ch.root,
        cfg.id,
        cfg.name,
        cfg.role,
        cfg.desc,
        () => {
          ch.toggleWalk();
          this.audio.playChime(493.88);
        },
        cfg.focus || [2.4, 2.0, 3.0]
      );
      ch.root.userData.character = ch;
      ch.setBubbleVisible(this.bubblesOn);
      return ch;
    };

    const farmerDesc = [
      '「這季雖然軍糧徵得多，但只要老天肯下雨，我們一家勉強還能撐住。」',
      '「這麥苗再不下雨就全完了，天上還飛來一大片螞蚱……」',
      '「地都裂成這樣了，麥苗全枯死，糧價又翻了好幾倍，家裡的米缸早就見底。」',
      '「守著乾裂的田地只剩一條死路，只能推著車往西走看看。」',
      '「記者先生，你要我說實話？說了……會不會給村裡惹麻煩？」',
      '（晚年回憶）「那一年的事，我到老都記得。只盼後人別再受這種罪。」'
    ];
    const villagerDesc = [
      '「村裡男丁有些被徵調，留下的老弱婦孺得一起張羅水源與口糧。」',
      '「每天天沒亮就來井邊排隊，桶放到底也只舀到半瓢渾水，孩子還等著喝粥。」',
      '「家裡只剩樹皮和草根了，磨成粉摻點糠，孩子吃了直喊肚子疼。」',
      '「抓緊孩子的手，千萬別在人堆裡走散了！」',
      '「聽說洋記者把我們的事登出去了，救濟糧真的會來嗎？」',
      '「活下來的人，要替走了的人好好活著。」'
    ];
    const childDesc = [
      '「娘，麥子什麼時候可以收？我想吃白麵饅頭！」',
      '「天上那一大片黑黑的是什麼？好可怕……」',
      '「我肚子好餓，可是娘說要省著吃……」',
      '「腳好冷，我們還要走多遠？」',
      '「那個會閃光的箱子是什麼？」',
      '（長大後）「我常想起那年冬天，娘把最後一口粥留給了我。」'
    ];

    const fPos = [[2.2, 1.6], [5.6, 2.6], [2.2, 1.6], [1.5, 10.6], [2.2, 1.6], [-2.6, -1.4]][ci];
    const vPos = [[-3.6, 2.9], [-3.6, 2.9], [-3.6, 2.9], [-0.5, 11.6], [-3.6, 2.9], [-1.6, -0.4]][ci];
    const cPos = [[-2.4, 4.2], [-3.0, 3.7], [-3.0, 3.7], [0.4, 12.5], [-4.7, 0.7], [2.9, -1.0]][ci];

    add({
      id: 'farmer', name: '農民陳伯（虛構）', role: '中原小農代表', desc: farmerDesc[ci],
      x: fPos[0], z: fPos[1], gender: 'm', tunicColor: 0x625a48, sashColor: 0x5b3a26,
      hat: winter ? 'winter' : 'straw', prop: winter ? 'staff' : ci === 5 ? 'none' : 'hoe', bundle: winter,
      gaunt: ci === 5 ? 0.15 : gaunt, facing: 0.6
    });
    add({
      id: 'villager', name: '村婦阿蘭（虛構）', role: '村落家庭支柱', desc: villagerDesc[ci],
      x: vPos[0], z: vPos[1], gender: 'f', tunicColor: 0x5c6870, sashColor: 0x8a5a3c,
      hat: 'scarf', prop: 'basket', bundle: winter, facing: 0.3
    });
    const adultChild = ci === 5;
    add({
      id: 'child', name: adultChild ? '小石頭（長大後，虛構）' : '孩子小石頭（虛構）', role: adultChild ? '饑荒倖存者' : '家中幼子',
      desc: childDesc[ci], x: cPos[0], z: cPos[1], gender: 'm', isChild: !adultChild, scale: adultChild ? 0.96 : 0.62,
      tunicColor: adultChild ? 0x4a5560 : 0x8a5a44, sashColor: 0x3c3a36, hat: winter ? 'winter' : 'none', prop: 'none',
      autoWalk: ci === 0, walkRadius: 1.2, speed: 1.4, facing: 0.4, gaunt: adultChild ? 0 : gaunt
    });

    if (ci === 2) {
      add({
        id: 'clerk', name: '徵糧書吏（虛構）', role: '戰時徵發執行者',
        desc: '「前線吃緊，配額上頭早就派下來了，我只是照冊清點。」反映戰時制度與基層災情之間的斷裂。',
        x: -6.0, z: -2.6, gender: 'm', tunicColor: 0x42474a, sashColor: 0x262a2c, hat: 'winter', prop: 'ledger', gaunt: 0, facing: 0.8
      });
    } else if (ci === 3) {
      for (let i = 0; i < 4; i++) {
        add({
          id: `migrant-${i}`, name: `西遷災民 ${i + 1}（虛構）`, role: '逃荒難民群像',
          desc: '1942 冬至 1943 年西遷逃荒者的群像重建：冒著風雪沿鐵道與官道尋求生路。',
          x: -1.4 + (i % 2) * 1.6, z: 13.6 + i * 1.5, gender: i % 2 ? 'f' : 'm',
          isChild: i === 3, scale: i === 3 ? 0.66 : 1,
          tunicColor: [0x6c6050, 0x5a5f66, 0x6f5a46, 0x7a5a48][i], hat: i % 2 ? 'scarf' : 'winter',
          prop: i % 2 === 0 ? 'staff' : 'basket', bundle: i !== 3, autoWalk: true, walkRadius: 1.5, speed: 0.8
        });
      }
    } else if (ci === 4) {
      add({
        id: 'journalist', name: '戰地記者（白修德視角重建）', role: '新聞見證與報導者',
        desc: '「我必須拍下這些真實面孔並發電報出去——沉默比饑荒本身更致命。」',
        x: -3.6, z: -2.1, gender: 'm', tunicColor: 0x766c55, pantsColor: 0x3f3a32, sashColor: 0x2f2a24,
        hat: 'press', prop: 'camera', gaunt: 0, facing: 1.2
      });
    } else if (ci === 5) {
      add({
        id: 'witness', name: '追思訪客（象徵）', role: '當代歷史反思者',
        desc: '站在紀念碑前追問：今天的我們，如何讓饑餓與制度冷漠不再重演？',
        x: 1.5, z: -1.8, gender: 'f', tunicColor: 0x4f5a60, pantsColor: 0x2d3540, sashColor: 0x4f5a60,
        hat: 'none', prop: 'none', gaunt: 0, facing: Math.PI
      });
    }
  }

  reactCharacter(obj, kind) {
    obj?.userData?.character?.react(kind);
  }

  talk(obj) {
    obj?.userData?.character?.talk(3);
  }

  setBubblesVisible(v) {
    this.bubblesOn = v;
    this.characters.forEach((c) => c.setBubbleVisible(v));
  }

  _initScenery() {
    this.scenery = new T.Group();
    this.scene.add(this.scenery);

    // 遠景地面環帶，消除地形邊界
    this.farGroundMat = new T.MeshStandardMaterial({ color: 0x8e7d58, roughness: 1 });
    const far = new T.Mesh(new T.RingGeometry(36, 140, 48, 1), this.farGroundMat);
    far.rotation.x = -Math.PI / 2;
    far.position.y = -0.25;
    this.scenery.add(far);

    // 遠山（低多邊形）
    this.hillMat = new T.MeshStandardMaterial({ color: 0x7b7f62, roughness: 1, flatShading: true });
    const hillGeo = new T.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + Math.random() * 0.2;
      const r = 58 + Math.random() * 18;
      const h = new T.Mesh(hillGeo, this.hillMat);
      h.position.set(Math.cos(a) * r, -1.5, Math.sin(a) * r);
      h.scale.set(9 + Math.random() * 10, 4 + Math.random() * 7 + (Math.sin(a) < -0.3 ? 6 : 0), 8 + Math.random() * 6);
      h.rotation.y = Math.random() * Math.PI;
      this.scenery.add(h);
    }

    // 雲層
    this.cloudMat = new T.MeshStandardMaterial({ color: 0xf4efe6, roughness: 1, transparent: true, opacity: 0.9, depthWrite: false });
    const puff = new T.SphereGeometry(1, 12, 9);
    this.clouds = [];
    for (let i = 0; i < 11; i++) {
      const g = new T.Group();
      const n = 5 + Math.floor(Math.random() * 4);
      for (let j = 0; j < n; j++) {
        const m = new T.Mesh(puff, this.cloudMat);
        m.position.set((j - n / 2) * 2.2 + Math.random(), Math.random() * 1.2, (Math.random() - 0.5) * 2.5);
        m.scale.set(2.4 + Math.random() * 2, 1.3 + Math.random() * 0.9, 2 + Math.random() * 1.5);
        g.add(m);
      }
      g.position.set((Math.random() - 0.5) * 140, 30 + Math.random() * 10, -75 + Math.random() * 120);
      g.userData.speed = 0.6 + Math.random() * 0.6;
      this.scenery.add(g);
      this.clouds.push(g);
    }

    // 飛鳥群（拍翅動畫）
    this.birds = new T.Group();
    const birdMat = new T.MeshStandardMaterial({ color: 0x2b2a28, roughness: 0.8 });
    this.birdList = [];
    for (let i = 0; i < 9; i++) {
      const b = new T.Group();
      this._mesh(new T.BoxGeometry(0.12, 0.07, 0.34), birdMat, 0, 0, 0, b);
      const wings = [];
      for (const s of [-1, 1]) {
        const wp = new T.Group();
        b.add(wp);
        this._mesh(new T.BoxGeometry(0.42, 0.015, 0.15), birdMat, s * 0.21, 0, 0, wp);
        wings.push(wp);
      }
      b.userData = { wings, off: i * 0.09, dr: (i % 3) * 1.4, dy: Math.random() * 1.2, flap: Math.random() * 6 };
      this.birds.add(b);
      this.birdList.push(b);
    }
    this.scenery.add(this.birds);
  }

  _updateScenery(elapsedSec, dt) {
    const cw = WEATHERS[this.env.weather].wind;
    this.clouds.forEach((c) => {
      c.position.x += dt * c.userData.speed * (0.4 + cw * 0.12);
      if (c.position.x > 75) c.position.x = -75;
    });
    if (this.birds.visible) {
      const a0 = elapsedSec * 0.11;
      this.birdList.forEach((b, i) => {
        const u = b.userData;
        const a = a0 - u.off;
        const R = 24 + u.dr;
        b.position.set(Math.cos(a) * R, 14 + u.dy + Math.sin(elapsedSec * 0.5 + i) * 0.4, Math.sin(a) * R * 0.75 - 4);
        b.rotation.y = Math.atan2(-Math.sin(a), 0.75 * Math.cos(a));
        const f = Math.sin(elapsedSec * 9 + u.flap) * 0.55;
        u.wings[0].rotation.z = -f;
        u.wings[1].rotation.z = f;
      });
    }
    this.grassUniforms.uTime.value = elapsedSec;
    this.grassUniforms.uWind.value = cw * 0.18 + 0.25;
    if (this.tex.water) {
      this.tex.water.offset.x += dt * 0.025;
      this.tex.water.offset.y = Math.sin(elapsedSec * 0.3) * 0.05;
    }
  }
  applyEnvironment(env) {
    this.env = { ...env };
    const h = ((env.time % 24) + 24) % 24;
    const season = SEASONS[env.season];
    const weather = WEATHERS[env.weather];

    // Solar orbital position (06:00 rise East -> 12:00 high South -> 18:00 set West)
    const dayAngle = ((h - 6) / 12) * Math.PI;
    const sunY = Math.sin(dayAngle);
    const sunX = -Math.cos(dayAngle);
    const sunZ = 0.42;

    const sunVec = new T.Vector3(sunX, sunY, sunZ).normalize();
    this.skyMat.uniforms.uSunDir.value.copy(sunVec);

    const elev = sunY; // -1 .. +1
    const isNight = elev < 0.02;
    const nightFactor = T.MathUtils.clamp((0.08 - elev) / 0.25, 0, 1);
    const duskFactor = T.MathUtils.clamp(1 - Math.abs(elev - 0.08) / 0.22, 0, 1);
    const cloudSuppress = env.weather === 'overcast' || env.weather === 'rain' || env.weather === 'snow' ? 0.55 : env.weather === 'drought' ? 0.78 : 1.0;

    // Sky colors
    const dayTop = new T.Color(env.weather === 'overcast' || env.weather === 'rain' ? 0x5c6670 : env.weather === 'drought' ? 0x9c825d : env.season === 'winter' ? 0x6b7c8c : 0x4a77a8);
    const dayHoriz = new T.Color(env.weather === 'rain' ? 0x7b858d : env.weather === 'drought' ? 0xd2b07d : env.season === 'winter' ? 0xb5c1c9 : 0xe4d4b7);
    const duskTop = new T.Color(0x4a3b59);
    const duskHoriz = new T.Color(0xe08b55);
    const nightTop = new T.Color(0x090e1a);
    const nightHoriz = new T.Color(0x1b2436);

    const topCol = dayTop.clone().lerp(duskTop, duskFactor * 0.75).lerp(nightTop, nightFactor);
    const horizCol = dayHoriz.clone().lerp(duskHoriz, duskFactor * 0.8).lerp(nightHoriz, nightFactor);

    this.skyMat.uniforms.uTopColor.value.copy(topCol);
    this.skyMat.uniforms.uHorizonColor.value.copy(horizCol);
    this.skyMat.uniforms.uSunColor.value.setHex(duskFactor > 0.4 ? 0xff9d52 : 0xfff0c9);
    this.skyMat.uniforms.uSunIntensity.value = Math.max(0, elev * 1.3) * cloudSuppress;
    this.skyMat.uniforms.uNightFactor.value = nightFactor;

    // Fog
    this.scene.fog.color.copy(horizCol);
    this.scene.fog.density = weather.fogDensity * (isNight ? 1.18 : 1.0);

    // Directional Sun & Moon
    if (!isNight) {
      this.sunLight.position.copy(sunVec).multiplyScalar(38);
      this.sunLight.intensity = (0.65 + Math.max(0, elev) * 2.2) * cloudSuppress;
      this.sunLight.color.setHex(duskFactor > 0.38 ? 0xffa663 : 0xffe4b8);
      this.moonLight.intensity = 0;
    } else {
      this.sunLight.intensity = 0;
      this.moonLight.intensity = 0.55 * (1 - (1 - cloudSuppress) * 0.5);
    }

    // Hemisphere ambient
    this.hemiLight.color.copy(topCol).lerp(new T.Color(0xffffff), 0.25);
    this.hemiLight.groundColor.setHex(env.season === 'winter' ? 0x5c646b : 0x4c4234);
    this.hemiLight.intensity = (0.38 + Math.max(0, elev) * 0.95) * (0.75 + cloudSuppress * 0.25);

    // Night window glow & village lanterns
    const glowFactor = Math.max(nightFactor, env.weather === 'rain' || env.weather === 'snow' ? 0.35 : 0);
    this.windowEmissives.forEach((m) => (m.emissiveIntensity = glowFactor * 1.4));
    this.lanternLights.forEach((l) => {
      l.light.intensity = glowFactor * l.max;
      if (l.meshMat) l.meshMat.emissiveIntensity = 0.3 + glowFactor * 1.5;
    });

    // Seasonal foliage, blossoms & snow overlays
    const showLeaves = env.season !== 'winter';
    const droughtTint = this.chapterIdx === 1 || this.chapterIdx === 2 || env.weather === 'drought';
    this.foliageMeshes.forEach((m) => {
      m.visible = showLeaves;
      m.material.color.setHex(season.foliageColor);
      if (droughtTint) m.material.color.lerp(new T.Color(0x9a7a45), 0.55);
    });
    this.blossomMeshes.forEach((m) => {
      m.visible = season.blossomVisible && this.chapterIdx !== 1 && this.chapterIdx !== 2;
    });

    const snowOpacity = env.weather === 'snow' ? 0.88 : env.season === 'winter' ? 0.62 : 0;
    this.snowMeshes.forEach((m) => (m.opacity = snowOpacity));

    // Ground wetness & canal water
    if (this.groundMat) {
      this.groundMat.roughness = env.weather === 'rain' ? 0.35 : 0.94;
      this.groundMat.color.setHex(
        env.weather === 'rain' ? 0x6f654c : env.weather === 'drought' ? 0xb4966e : season.groundTint
      );
    }
    if (this.canalWater && this.canalWaterMat) {
      if (env.season === 'winter' || env.weather === 'snow') {
        this.canalWaterMat.color.setHex(0xb8cad4);
        this.canalWaterMat.roughness = 0.25;
        this.canalWater.position.y = -0.35;
      } else if (env.weather === 'drought' || this.chapterIdx === 1 || this.chapterIdx === 2) {
        this.canalWaterMat.color.setHex(0x6e583e);
        this.canalWaterMat.roughness = 0.95;
        this.canalWater.position.y = -0.64;
      } else {
        this.canalWaterMat.color.setHex(0x3a6470);
        this.canalWaterMat.roughness = 0.18;
        this.canalWater.position.y = -0.28;
      }
    }

    // Weather particles visibility
    this.rainSystem.visible = weather.rain > 0;
    this.snowSystem.visible = weather.snow > 0;
    this.dustSystem.visible = weather.dust > 0.2 || env.season === 'autumn';
    this.dustMat.color.setHex(env.season === 'autumn' && env.weather !== 'drought' ? 0xc77e36 : 0xc29e6d);
    this.locustSystem.visible = weather.locust > 0;

    // Vegetation, distant hills, clouds & birds
    const dry = droughtTint;
    if (this.grassMat) {
      this.grassMat.color.setHex(
        env.season === 'winter' ? 0x9a957f : dry ? 0xa88d5c : env.season === 'autumn' ? 0xb0904e : env.season === 'summer' ? 0x6f8f45 : 0x86a85e
      );
    }
    this.farGroundMat.color.setHex(env.season === 'winter' ? 0xb7bcbc : dry ? 0x9c8158 : season.groundTint);
    this.hillMat.color.setHex(env.season === 'winter' ? 0xaeb4b6 : dry ? 0x9a8462 : env.season === 'autumn' ? 0x8c7a55 : 0x707a58);
    const overcast = env.weather === 'overcast' || env.weather === 'rain' || env.weather === 'snow';
    const cloudCol = new T.Color(overcast ? 0x8f969c : env.weather === 'drought' ? 0xd9c29a : 0xf6f1e8);
    cloudCol.lerp(new T.Color(0xf0a878), duskFactor * 0.55).lerp(new T.Color(0x2a3242), nightFactor * 0.85);
    this.cloudMat.color.copy(cloudCol);
    this.cloudMat.opacity = overcast ? 0.97 : 0.85;
    this.clouds.forEach((c, i) => (c.visible = overcast || env.weather === 'clear' || i % 2 === 0));
    this.birds.visible =
      !isNight && [0, 4, 5].includes(this.chapterIdx) && (env.weather === 'clear' || env.weather === 'overcast') && env.season !== 'winter';
  }

  update(elapsedSec, dt, camera) {
    this.skyMat.uniforms.uTime.value = elapsedSec;
    this.updaters.forEach((fn) => fn(elapsedSec, dt));

    const camPos = camera ? camera.position : null;
    this.characters.forEach((c) => c.update(elapsedSec, dt, camPos));
    const selChar = this.selectedObj?.userData?.character;
    if (selChar) {
      this.selectionRing.position.set(selChar.root.position.x, selChar.root.position.y + 0.05, selChar.root.position.z);
    }
    this._updateScenery(elapsedSec, dt);

    // Pulse selection ring
    if (this.selectionRing.visible) {
      const s = 1 + Math.sin(elapsedSec * 4) * 0.08;
      this.selectionRing.scale.set(s, s, s);
    }

    // Update Rain
    if (this.rainSystem.visible) {
      const arr = this.rainSystem.geometry.attributes.position.array;
      const windX = WEATHERS[this.env.weather].wind * 0.45;
      for (let i = 0; i < arr.length; i += 6) {
        arr[i] -= windX * dt;
        arr[i + 1] -= 22 * dt;
        arr[i + 3] = arr[i] - 0.16;
        arr[i + 4] = arr[i + 1] - 0.85;
        if (arr[i + 1] < 0) {
          arr[i] = (Math.random() - 0.5) * 48;
          arr[i + 1] = 22 + Math.random() * 4;
          arr[i + 2] = (Math.random() - 0.5) * 48;
          arr[i + 3] = arr[i] - 0.16;
          arr[i + 4] = arr[i + 1] - 0.85;
          arr[i + 5] = arr[i + 2];
        }
      }
      this.rainSystem.geometry.attributes.position.needsUpdate = true;
    }

    // Update Snow
    if (this.snowSystem.visible) {
      const arr = this.snowSystem.geometry.attributes.position.array;
      const wind = WEATHERS[this.env.weather].wind * 0.35;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += (Math.sin(elapsedSec + i) * 0.6 + wind) * dt;
        arr[i + 1] -= 2.4 * dt;
        if (arr[i + 1] < 0) {
          arr[i] = (Math.random() - 0.5) * 52;
          arr[i + 1] = 21 + Math.random() * 3;
          arr[i + 2] = (Math.random() - 0.5) * 52;
        }
      }
      this.snowSystem.geometry.attributes.position.needsUpdate = true;
    }

    // Update Dust / Leaves
    if (this.dustSystem.visible) {
      const arr = this.dustSystem.geometry.attributes.position.array;
      const speed = Math.max(2.0, WEATHERS[this.env.weather].wind * 1.15);
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += speed * dt;
        arr[i + 1] += Math.sin(elapsedSec * 2 + i) * 0.4 * dt;
        if (arr[i] > 25) arr[i] = -25;
      }
      this.dustSystem.geometry.attributes.position.needsUpdate = true;
    }

    // Update Locust Swarm
    if (this.locustSystem.visible) {
      const dummy = this._dummy;
      for (let i = 0; i < this.locustData.length; i++) {
        const d = this.locustData[i];
        const a = d.angle + elapsedSec * d.speed;
        const x = d.cx + Math.cos(a) * d.radius;
        const z = d.cz + Math.sin(a * 0.8) * d.radius * 0.7;
        const y = d.y + Math.sin(elapsedSec * 5 + d.phase) * 0.45;
        dummy.position.set(x, y, z);
        dummy.rotation.y = -a;
        dummy.rotation.z = Math.sin(elapsedSec * 25 + d.phase) * 0.25;
        dummy.updateMatrix();
        this.locustSystem.setMatrixAt(i, dummy.matrix);
      }
      this.locustSystem.instanceMatrix.needsUpdate = true;
    }
  }
}
