export const CHAPTERS = [
  {
    id: 'before-storm',
    date: '1941–1942 初',
    title: '風暴之前',
    subtitle: '戰時重負下的中原農村日常',
    story: '戰時河南農村依靠小農耕作與家戶儲糧維生。連年戰事與物資動員已使農村承受沉重賦稅與勞役壓力，但田間尚有收成、水井尚能汲水，村莊秩序仍在艱難中維持。',
    question: '戰爭如何改變農家的日常與承受風險的能力？',
    qualitative: ['尚有收成', '戰時承壓', '尚可維持'],
    metrics: { food: 68, priceStress: 42, ecology: 74, migration: 12, relief: 18 },
    defaultEnv: { time: 15.2, season: 'spring', weather: 'clear' },
    musicMood: { scale: [293.66, 329.63, 392.0, 440.0, 493.88, 587.33], tempo: 0.9, brightness: 0.72 },
    noticeText: '【村莊佈告】春耕備糧、按額徵集軍糧，各戶妥善儲水防旱。'
  },
  {
    id: 'parched-earth',
    date: '1942 年夏',
    title: '土地失去生機',
    subtitle: '高溫乾旱與蝗災交織的生態崩潰',
    story: '1942 年春末至盛夏，河南多地遭遇嚴重乾旱，河溝乾涸、龜裂蔓延；部分地區更伴隨蝗災過境，啃食僅存的麥苗與秋糧，農家一夕間失去糧食與收入來源。',
    question: '自然災害為何不一定必然造成大規模饑荒？制度與預警扮演什麼角色？',
    qualitative: ['嚴重受損', '危機加劇', '急遽惡化'],
    metrics: { food: 26, priceStress: 74, ecology: 18, migration: 45, relief: 15 },
    defaultEnv: { time: 13.5, season: 'summer', weather: 'locust' },
    musicMood: { scale: [293.66, 311.13, 392.0, 415.3, 493.88, 587.33], tempo: 1.15, brightness: 0.45 },
    noticeText: '【災情警示】連月無雨、蝗群南移，井水見底，請節約汲水。'
  },
  {
    id: 'vanishing-grain',
    date: '1942 年秋',
    title: '消失的糧食',
    subtitle: '徵糧、物價飛漲與分配失靈',
    story: '糧價急劇上漲、戰時實物徵糧未減，加上戰區封鎖與交通運輸困難，使許多農家即便身處產糧農村也無力購買糧食；部分居民開始剝食樹皮、碾磨草根以求存活。',
    question: '「糧食存在」與「人人能取得糧食（糧食權利）」之間有何本質不同？',
    qualitative: ['極度不足', '壓力破表', '生活困難'],
    metrics: { food: 14, priceStress: 94, ecology: 22, migration: 68, relief: 16 },
    defaultEnv: { time: 17.6, season: 'autumn', weather: 'drought' },
    musicMood: { scale: [261.63, 293.66, 311.13, 392.0, 440.0, 523.25], tempo: 0.78, brightness: 0.34 },
    noticeText: '【糧價公告】米麥飛漲、實物徵糧照舊，嚴禁私運出境。'
  },
  {
    id: 'road-west',
    date: '1942 冬–1943 初',
    title: '離家的道路',
    subtitle: '嚴冬風雪下的西遷逃荒潮',
    story: '絕望之下，數以百萬計的災民被迫離開家園，推著獨輪車、挑著僅存家當，冒著嚴寒沿隴海鐵路與官道向西翻越潼關前往陝西等地，沿途面臨饑寒、疫病與骨肉分離。',
    question: '離開家鄉踏上未知遷徙路途，背後需要付出哪些社會與生命代價？',
    qualitative: ['糧食斷絕', '嚴寒致命', '被迫遷徙'],
    metrics: { food: 10, priceStress: 92, ecology: 16, migration: 96, relief: 24 },
    defaultEnv: { time: 8.8, season: 'winter', weather: 'snow' },
    musicMood: { scale: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0], tempo: 0.65, brightness: 0.28 },
    noticeText: '【鐵道調度】西行列車擁擠，潼關以西災民暫設臨時收容站。'
  },
  {
    id: 'seen-by-world',
    date: '1943 年春',
    title: '被世界看見',
    subtitle: '戰地報導、電報傳訊與有限救援',
    story: '包括美國《時代》雜誌記者白修德（Theodore H. White）等中外新聞工作者深入災區拍攝與撰稿，透過電報與照片打破沉默，促使外部救援逐步啟動；然而在戰時物資與交通限制下，救濟仍顯遲緩且分配不均。',
    question: '新聞報導與見證記錄如何影響公共決策與人道援助的速度？',
    qualitative: ['持續短缺', '逐步揭露', '救濟不均'],
    metrics: { food: 28, priceStress: 76, ecology: 40, migration: 72, relief: 68 },
    defaultEnv: { time: 6.4, season: 'spring', weather: 'rain' },
    musicMood: { scale: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25], tempo: 0.95, brightness: 0.58 },
    noticeText: '【發報紀錄】1943.03 洛陽發往重慶急電：災情實況照片已附卷。'
  },
  {
    id: 'historical-echo',
    date: '歷史反思',
    title: '歷史的回聲',
    subtitle: '從苦難記憶走向制度責任與生命尊嚴',
    story: '理解 1942 年河南饑荒不是為了消費苦難，而是看見天災如何與戰爭、行政失靈交織成悲劇，進而思索糧食安全網、資訊透明、制度問責與對每個生命尊嚴的守護。',
    question: '在今日的危機與衝突中，我們能建立哪些機制保障每個人的基本生存權？',
    qualitative: ['記憶保存', '制度檢視', '生命尊嚴'],
    metrics: { food: 55, priceStress: 38, ecology: 64, migration: 22, relief: 84 },
    defaultEnv: { time: 18.1, season: 'autumn', weather: 'clear' },
    musicMood: { scale: [293.66, 329.63, 392.0, 440.0, 523.25, 587.33], tempo: 0.72, brightness: 0.65 },
    noticeText: '【追思銘文】願歷史不被遺忘，願饑餓不再成為制度的代價。'
  }
];

export const SEASONS = {
  spring: { label: '春', full: '春季・新芽與春雨', baseTemp: 17, baseHumidity: 62, foliageColor: 0x628b48, blossomVisible: true, groundTint: 0x7e7a4b },
  summer: { label: '夏', full: '夏季・盛夏酷暑', baseTemp: 34, baseHumidity: 36, foliageColor: 0x4b6e35, blossomVisible: false, groundTint: 0x8e7c4d },
  autumn: { label: '秋', full: '秋季・蕭瑟枯黃', baseTemp: 15, baseHumidity: 42, foliageColor: 0xb77333, blossomVisible: false, groundTint: 0x92744a },
  winter: { label: '冬', full: '冬季・嚴寒積雪', baseTemp: -4, baseHumidity: 48, foliageColor: 0x63574a, blossomVisible: false, groundTint: 0x9ea5a6 }
};

export const WEATHERS = {
  clear: { label: '晴朗', wind: 2.8, humidityMod: 0, tempMod: 2, visibility: 18, fogDensity: 0.0085, rain: 0, snow: 0, dust: 0.08, locust: 0 },
  drought: { label: '酷旱塵風', wind: 8.6, humidityMod: -28, tempMod: 6, visibility: 5.5, fogDensity: 0.022, rain: 0, snow: 0, dust: 1.0, locust: 0 },
  overcast: { label: '陰霾', wind: 4.5, humidityMod: 10, tempMod: -2, visibility: 10.5, fogDensity: 0.015, rain: 0, snow: 0, dust: 0.15, locust: 0 },
  rain: { label: '降雨', wind: 6.4, humidityMod: 32, tempMod: -4, visibility: 7.2, fogDensity: 0.02, rain: 1.0, snow: 0, dust: 0, locust: 0 },
  snow: { label: '風雪', wind: 7.9, humidityMod: 18, tempMod: -7, visibility: 4.8, fogDensity: 0.026, rain: 0, snow: 1.0, dust: 0, locust: 0 },
  locust: { label: '蝗災過境', wind: 5.4, humidityMod: -20, tempMod: 5, visibility: 6.5, fogDensity: 0.017, rain: 0, snow: 0, dust: 0.55, locust: 1.0 }
};

export const TIME_PRESETS = [
  { label: '破曉', time: 5.6 },
  { label: '上午', time: 9.5 },
  { label: '正午', time: 13.0 },
  { label: '黃昏', time: 18.0 },
  { label: '深夜', time: 22.5 }
];

export function formatClock(hours) {
  const normalized = ((hours % 24) + 24) % 24;
  const h = Math.floor(normalized);
  const m = Math.floor((normalized - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getDayPhaseLabel(hours) {
  const h = ((hours % 24) + 24) % 24;
  if (h >= 5 && h < 7.5) return '破曉晨光';
  if (h >= 7.5 && h < 11.5) return '上午';
  if (h >= 11.5 && h < 14.5) return '正午烈日';
  if (h >= 14.5 && h < 17) return '午後';
  if (h >= 17 && h < 19.3) return '黃昏暮色';
  return '深夜星空';
}

export function computeClimateReadout(env, chapterIdx) {
  const s = SEASONS[env.season];
  const w = WEATHERS[env.weather];
  const h = ((env.time % 24) + 24) % 24;
  // Diurnal temperature wave peaking around 14:30
  const diurnal = Math.sin(((h - 8.5) / 24) * Math.PI * 2) * 5.5;
  const droughtExtra = chapterIdx === 1 || chapterIdx === 2 ? 2.5 : 0;
  const temp = Math.round((s.baseTemp + w.tempMod + diurnal + droughtExtra) * 10) / 10;

  let soilMoisture = s.baseHumidity + w.humidityMod - (chapterIdx === 1 ? 26 : chapterIdx === 2 ? 22 : 0);
  soilMoisture = Math.max(4, Math.min(98, Math.round(soilMoisture)));

  const wind = Math.round((w.wind + Math.sin(h * 0.7) * 0.7) * 10) / 10;
  const sunElevationDeg = Math.round(Math.sin(((h - 6) / 12) * Math.PI) * 72);
  const visibility = Math.max(1.5, Math.round((w.visibility - (sunElevationDeg < 0 ? 3.5 : 0)) * 10) / 10);

  return {
    temp,
    soilMoisture,
    wind,
    visibility,
    sunElevationDeg,
    isNight: sunElevationDeg < 2,
    phase: getDayPhaseLabel(h),
    clock: formatClock(h)
  };
}
