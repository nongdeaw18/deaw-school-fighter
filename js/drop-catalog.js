/**
 * Deaw School Fighter — Real-Time Action Wave Brawler
 * Single Source of Truth: Classes, Elements, Line Counters, Gear Catalog, Upgrade Math, 18-Enemy Roster
 * Pure ES Module (no DOM dependencies).
 */

export const MAX_UPGRADE = 10;

/**
 * Upgrade success % from +level to +(level+1). Fail keeps level unchanged!
 */
export const UPGRADE_RATES = [100, 100, 100, 90, 80, 70, 60, 45, 30, 15];
export const UPGRADE_BASE_COST = [60, 90, 130, 180, 250, 340, 460, 620, 820, 1100];

export function getUpgradeCost(item, curLv) {
  const tierMult = [1, 1, 1.3, 1.65, 2.1][item?.tier || 1] || 1;
  const lineMult = item?.line === "normal" ? 0.85 : 1.05;
  return Math.round((UPGRADE_BASE_COST[Math.min(9, Math.max(0, curLv))] || 100) * tierMult * lineMult);
}

/**
 * Stat multiplier for upgrade level +0..+10 (+10% per +, 2.0x at +10).
 */
export function getUpgradeMult(lv) {
  return 1 + Math.max(0, Math.min(MAX_UPGRADE, Number(lv || 0))) * 0.1;
}

/**
 * Diablo 2–style Endless Leveling Curve.
 */
export function getExpForNextLevel(level) {
  const lv = Math.max(1, Number(level || 1));
  return Math.round(70 + (lv - 1) * 45 + Math.pow(lv - 1, 1.45) * 14);
}

/**
 * Diablo 2–style Enemy Variants (tint, scale, aura, stat & reward multipliers).
 */
export const ENEMY_VARIANTS = {
  normal: { id: "normal", label: "", filter: "none", scaleMult: 1.0, hpMult: 1.0, atkMult: 1.0, expMult: 1.0, coinMult: 1.0, aura: "" },
  champion: { id: "champion", label: "แชมเปี้ยน", filter: "hue-rotate(190deg) saturate(1.45) brightness(1.08)", scaleMult: 1.12, hpMult: 1.85, atkMult: 1.25, expMult: 2.2, coinMult: 2.0, aura: "#38bdf8" },
  elite: { id: "elite", label: "อีลิท", filter: "hue-rotate(38deg) saturate(1.9) brightness(1.12)", scaleMult: 1.22, hpMult: 2.75, atkMult: 1.45, expMult: 3.5, coinMult: 3.2, aura: "#facc15" },
  boss: { id: "boss", label: "บอส", filter: "saturate(1.3) contrast(1.08)", scaleMult: 1.0, hpMult: 1.0, atkMult: 1.0, expMult: 5.0, coinMult: 1.0, aura: "#ef4444" },
};

export const ELITE_AFFIXES = [
  { id: "haste", name: "วิ่งไว", spdMult: 1.28, atkMult: 1.0, defBonus: 0 },
  { id: "frenzy", name: "คลั่ง", spdMult: 1.08, atkMult: 1.25, defBonus: 0 },
  { id: "iron", name: "เกราะเหล็ก", spdMult: 0.94, atkMult: 1.05, defBonus: 5 },
];

/**
 * Diablo 2–style Gear Affix Pool (rolled onto dropped/bought gear instances!).
 */
export const AFFIX_POOL = [
  { id: "atkPct", label: "ATK", min: 4, max: 14, unit: "%" },
  { id: "crit", label: "CRIT", min: 2, max: 8, unit: "%" },
  { id: "lifesteal", label: "ดูดเลือด", min: 2, max: 6, unit: "%" },
  { id: "hpFlat", label: "HP", min: 20, max: 75, unit: "" },
  { id: "defFlat", label: "DEF", min: 1, max: 4, unit: "" },
  { id: "spRegen", label: "ฟื้น SP", min: 1, max: 4, unit: "/วิ" },
  { id: "speed", label: "ความเร็ว", min: 8, max: 26, unit: "" },
  { id: "expPct", label: "EXP", min: 6, max: 18, unit: "%" },
];

export function rollAffixes(tier = 1) {
  const count = tier >= 4 ? 3 : tier === 3 ? 2 : tier === 2 ? 1 : (Math.random() < 0.35 ? 1 : 0);
  if (count <= 0) return [];
  const scale = [0.6, 0.7, 0.9, 1.15, 1.45][Math.min(4, Math.max(1, tier))] || 1;
  const pool = [...AFFIX_POOL];
  const out = [];
  for (let i = 0; i < count && pool.length; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    const def = pool.splice(idx, 1)[0];
    const val = Math.max(1, Math.round((def.min + Math.random() * (def.max - def.min)) * scale));
    out.push({ id: def.id, val });
  }
  return out;
}

export function formatAffix(a) {
  const def = AFFIX_POOL.find((x) => x.id === a?.id);
  if (!def) return "";
  return `${def.label} +${a.val}${def.unit}`;
}

export function createGearInstance(baseId, withAffixes = true) {
  const g = getGearById(baseId);
  if (!g) return null;
  return {
    uid: "g_" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3),
    id: g.id,
    lv: 0,
    affixes: withAffixes && g.slot !== "pet" ? rollAffixes(g.tier) : [],
  };
}

export function getSalvageValue(baseItem, lv = 0) {
  if (!baseItem) return 20;
  return Math.round(baseItem.price * (0.42 + lv * 0.14));
}

/**
 * Hero Classes (1 hero per run).
 * Tank: highest HP/DEF, shortest vision & range
 * Fighter: highest melee burst/ATK, thin armor (low DEF), mid vision
 * Archer: longest range & vision (Fog of War advantage!), lower per-hit DMG
 * Mage: mid range, highest burst skill DMG, thin armor, mid-high vision
 */
export const HERO_CLASSES = [
  {
    id: "tank",
    name: "แทงค์",
    en: "Tank",
    icon: "🛡️",
    role: "เลือดหนา · ป้องกันสูงสุด · ยืนชนเก่ง",
    sheet: "./assets/characters/player/sheets/tank-sheet-8x10.png",
    portrait: "./assets/characters/player/tank-avatar.png",
    bgType: "white",
    hp: 340,
    sp: 90,
    atk: 26,
    def: 12,
    speed: 195,
    atkRange: 95,
    atkCooldown: 0.48,
    visionRadius: 215,
    critChance: 0.08,
    chargeStyle: "slam",
    projectileSpeed: 0,
    color: "#38bdf8",
  },
  {
    id: "fighter",
    name: "ไฟต์เตอร์",
    en: "Fighter",
    icon: "⚔️",
    role: "สู้ประชิดแรง · คอมโบไว · เกราะบาง",
    sheet: "./assets/characters/player/sheets/fighter-sheet-8x10.png",
    portrait: "./assets/characters/player/fighter idle.png",
    bgType: "white",
    hp: 210,
    sp: 100,
    atk: 42,
    def: 4,
    speed: 240,
    atkRange: 105,
    atkCooldown: 0.35,
    visionRadius: 270,
    critChance: 0.22,
    chargeStyle: "dashPunch",
    projectileSpeed: 0,
    color: "#f97316",
  },
  {
    id: "archer",
    name: "อาร์เชอร์",
    en: "Archer",
    icon: "🏹",
    role: "ยิงไกลสุด · มองเห็นไกลสุด · ตอดปลอดภัย",
    sheet: "./assets/characters/player/sheets/archer-sheet-8x10.png",
    portrait: "./assets/characters/player/acher idle.png",
    bgType: "white",
    hp: 195,
    sp: 100,
    atk: 24,
    def: 5,
    speed: 228,
    atkRange: 440,
    atkCooldown: 0.34,
    visionRadius: 430,
    critChance: 0.18,
    chargeStyle: "pierceShot",
    projectileSpeed: 640,
    color: "#22c55e",
  },
  {
    id: "mage",
    name: "เมจ",
    en: "Mage",
    icon: "🔮",
    role: "ยิงระยะกลาง · ดาเมจแรงสุด · เกราะบาง",
    sheet: "./assets/characters/player/sheets/mage-sheet-8x10.png",
    portrait: "./assets/characters/player/mage idle.png",
    bgType: "white",
    hp: 180,
    sp: 140,
    atk: 46,
    def: 3,
    speed: 212,
    atkRange: 300,
    atkCooldown: 0.44,
    visionRadius: 340,
    critChance: 0.16,
    chargeStyle: "arcaneBurst",
    projectileSpeed: 500,
    color: "#a855f7",
  },
];

export const GUARDIAN_LIST = [
  { id: "math", name: "ครูคณิตศาสตร์", skill: "สมการสายฟ้า", color: "#facc15", file: "math.png", icon: "📐", power: 72, spCost: 35, radius: 190 },
  { id: "science", name: "ครูวิทยาศาสตร์", skill: "ระเบิดเคมี", color: "#2dd4bf", file: "math.png", icon: "⚗️", power: 82, spCost: 38, radius: 210 },
  { id: "thai", name: "ครูภาษาไทย", skill: "อักษรสะกด", color: "#f472b6", file: "thai.png", icon: "📖", power: 62, spCost: 30, radius: 180 },
  { id: "social", name: "ครูสังคมศึกษา", skill: "พลังชุมชน", color: "#eab308", file: "social.png", icon: "🌏", power: 52, spCost: 35, radius: 220, healPct: 0.25 },
  { id: "art", name: "ครูศิลปะ", skill: "พู่กันสะบัด", color: "#fb923c", file: "art.png", icon: "🎨", power: 68, spCost: 32, radius: 200 },
  { id: "pe", name: "ครูพละ", skill: "พุ่งทะลวงสนาม", color: "#ef4444", file: "sport.png", icon: "⚽", power: 85, spCost: 36, radius: 170 },
  { id: "music", name: "ครูดนตรี", skill: "คลื่นเสียงก้อง", color: "#c084fc", file: "music.png", icon: "🎵", power: 66, spCost: 32, radius: 240 },
  { id: "language", name: "ครูภาษาอังกฤษ", skill: "อักษรเวท", color: "#38bdf8", file: "eng.png", icon: "🇬🇧", power: 74, spCost: 34, radius: 200 },
];

export const ELEMENTS = {
  "": { id: "", name: "ไร้ธาตุ", icon: "⚪", color: "#cbd5e1" },
  fire: { id: "fire", name: "ไฟ", icon: "🔥", color: "#f97316", beats: "wind", losesTo: "water" },
  water: { id: "water", name: "น้ำ", icon: "💧", color: "#38bdf8", beats: "fire", losesTo: "earth" },
  earth: { id: "earth", name: "ดิน", icon: "🪨", color: "#d97706", beats: "water", losesTo: "wind" },
  wind: { id: "wind", name: "ลม", icon: "🌪️", color: "#4ade80", beats: "earth", losesTo: "fire" },
  light: { id: "light", name: "แสง", icon: "✨", color: "#fde047", beats: "dark", losesTo: "dark" },
  dark: { id: "dark", name: "มืด", icon: "🌑", color: "#a855f7", beats: "light", losesTo: "light" },
};

export const LINES = {
  normal: { id: "normal", name: "Normal", th: "ปกติ", icon: "🏫", color: "#e2e8f0", beats: "cyber", losesTo: "magic" },
  cyber: { id: "cyber", name: "Cyber", th: "ไซเบอร์", icon: "⚡", color: "#38bdf8", beats: "magic", losesTo: "normal" },
  magic: { id: "magic", name: "Magic", th: "เวทมนตร์", icon: "🔮", color: "#c084fc", beats: "normal", losesTo: "cyber" },
};

/**
 * Dual Counter Calculation (Element + Line).
 * Element: beat +20%, lose -15%
 * Line (Normal > Cyber > Magic > Normal): beat +15%, lose -10%
 * Combined multiplier is clamped to [0.75, 1.35] so matchups matter without one-shots.
 */
export function computeMatchup(atkEl, atkLine, defEl, defLine) {
  let elDelta = 0;
  let lineDelta = 0;
  const aEl = ELEMENTS[atkEl || ""];
  const dEl = ELEMENTS[defEl || ""];
  if (aEl && dEl && aEl.id && dEl.id) {
    if (aEl.beats === dEl.id) elDelta = 0.2;
    else if (dEl.beats === aEl.id) elDelta = -0.15;
  }
  const aLn = LINES[atkLine || "normal"];
  const dLn = LINES[defLine || "normal"];
  if (aLn && dLn && aLn.id !== dLn.id) {
    if (aLn.beats === dLn.id) lineDelta = 0.15;
    else if (dLn.beats === aLn.id) lineDelta = -0.1;
  }
  const mult = Math.max(0.75, Math.min(1.35, Number((1 + elDelta + lineDelta).toFixed(3))));
  const label = mult >= 1.12 ? "win" : mult <= 0.88 ? "lose" : "even";
  return { mult, elDelta, lineDelta, label };
}

export const TIER_COLORS = {
  1: { name: "พื้นฐาน", border: "#94a3b8", bg: "rgba(148,163,184,0.16)", text: "#e2e8f0" },
  2: { name: "ชั้นดี", border: "#4ade80", bg: "rgba(74,222,128,0.16)", text: "#86efac" },
  3: { name: "หายาก", border: "#38bdf8", bg: "rgba(56,189,248,0.18)", text: "#7dd3fc" },
  4: { name: "ตำนาน", border: "#facc15", bg: "rgba(250,204,21,0.2)", text: "#fde047" },
};

/**
 * Curated balanced Gear Catalog — strictly 4 slots: weapon | armor | boots | pet.
 * Ordered weakest (T1) -> strongest (T4) across Normal / Cyber / Magic.
 */
export const GEAR_CATALOG = [
  // === NORMAL WEAPONS (T1-T3, affordable school/tool theme) ===
  { id: "n_w_tank_1", slot: "weapon", line: "normal", cls: "tank", tier: 1, name: "ไม้นวดแป้งโรงเรียน", atk: 7, price: 80, img: "./assets/drops/normal/w-tank-rollingpin.png" },
  { id: "n_w_tank_2", slot: "weapon", line: "normal", cls: "tank", tier: 2, name: "กระทะเหล็กโรงอาหาร", atk: 14, price: 180, img: "./assets/drops/normal/w-tank-pan.png" },
  { id: "n_w_tank_3", slot: "weapon", line: "normal", cls: "tank", tier: 3, name: "เก้าอี้พับเหล็ก", atk: 22, def: 2, price: 340, img: "./assets/drops/normal/w-tank-chair.png" },
  { id: "n_w_tank_4", slot: "weapon", line: "normal", cls: "tank", tier: 4, name: "ค้อนปอนด์ภารโรง", atk: 33, def: 3, price: 620, img: "./assets/drops/normal/w-tank-sledge.png" },

  { id: "n_w_fighter_1", slot: "weapon", line: "normal", cls: "fighter", tier: 1, name: "คัตเตอร์เด็กช่าง", atk: 9, price: 80, img: "./assets/drops/normal/w-fighter-cutter.png" },
  { id: "n_w_fighter_2", slot: "weapon", line: "normal", cls: "fighter", tier: 2, name: "ท่อเหล็กสนาม", atk: 17, price: 180, img: "./assets/drops/normal/w-fighter-pipe.png" },
  { id: "n_w_fighter_3", slot: "weapon", line: "normal", cls: "fighter", tier: 3, name: "ไม้เบสบอลชมรม", atk: 27, crit: 0.05, price: 340, img: "./assets/drops/normal/w-fighter-bat.png" },
  { id: "n_w_fighter_4", slot: "weapon", line: "normal", cls: "fighter", tier: 4, name: "ชะแลงหัวหน้าแก๊ง", atk: 36, crit: 0.08, price: 620, img: "./assets/drops/normal/w-fighter-crowbar.png" },

  { id: "n_w_archer_1", slot: "weapon", line: "normal", cls: "archer", tier: 1, name: "ประแจกากบาท", atk: 6, price: 80, img: "./assets/drops/normal/w-archer-crosswrench.png" },
  { id: "n_w_archer_2", slot: "weapon", line: "normal", cls: "archer", tier: 2, name: "โซ่เหล็กขว้าง", atk: 13, price: 180, img: "./assets/drops/normal/w-archer-chain.png" },
  { id: "n_w_archer_3", slot: "weapon", line: "normal", cls: "archer", tier: 3, name: "สว่านไร้สาย", atk: 21, crit: 0.05, price: 340, img: "./assets/drops/normal/w-archer-drill.png" },
  { id: "n_w_archer_4", slot: "weapon", line: "normal", cls: "archer", tier: 4, name: "ธนูโรงเรียนรุ่นท็อป", atk: 30, range: 25, price: 620, img: "./assets/weapons/archer-4.png" },

  { id: "n_w_mage_1", slot: "weapon", line: "normal", cls: "mage", tier: 1, name: "ไฟฉายลูกเสือ", atk: 8, price: 80, img: "./assets/drops/normal/w-mage-flashlight.png" },
  { id: "n_w_mage_2", slot: "weapon", line: "normal", cls: "mage", tier: 2, name: "แม่กุญแจเหล็ก", atk: 16, sp: 10, price: 180, img: "./assets/drops/normal/w-mage-padlock.png" },
  { id: "n_w_mage_3", slot: "weapon", line: "normal", cls: "mage", tier: 3, name: "พลั่วเกษตร", atk: 25, sp: 15, price: 340, img: "./assets/drops/normal/w-mage-shovel.png" },
  { id: "n_w_mage_4", slot: "weapon", line: "normal", cls: "mage", tier: 4, name: "ตำราคทาโรงเรียน", atk: 35, sp: 20, price: 620, img: "./assets/weapons/mage-4.png" },

  // === NORMAL ARMOR & BOOTS ===
  { id: "n_a_1", slot: "armor", line: "normal", tier: 1, name: "เสื้อนักเรียนผ้าหนา", hp: 35, def: 1, price: 75, img: "./assets/items/gear/01.png" },
  { id: "n_a_2", slot: "armor", line: "normal", tier: 2, name: "เสื้อช็อปช่างทนทาน", hp: 65, def: 3, price: 170, img: "./assets/items/gear/04.png" },
  { id: "n_a_3", slot: "armor", line: "normal", tier: 3, name: "เกราะกรรมการนักเรียน", hp: 105, def: 4, price: 330, img: "./assets/items/gear/08.png" },
  { id: "n_a_4", slot: "armor", line: "normal", tier: 4, name: "เสื้อคลุมประธานนักเรียน", hp: 160, def: 6, price: 620, img: "./assets/items/gear/master.webp" },
  { id: "n_b_1", slot: "boots", line: "normal", tier: 1, name: "รองเท้าผ้าใบขาว", sp: 10, speed: 12, price: 70, img: "./assets/items/gear/02.png" },
  { id: "n_b_2", slot: "boots", line: "normal", tier: 2, name: "รองเท้านักเรียนหนัง", sp: 18, def: 1, speed: 20, price: 165, img: "./assets/items/gear/06.png" },
  { id: "n_b_3", slot: "boots", line: "normal", tier: 3, name: "รองเท้ากีฬาทีมโรงเรียน", sp: 24, def: 2, speed: 34, price: 320, img: "./assets/items/gear/09.png" },
  { id: "n_b_4", slot: "boots", line: "normal", tier: 4, name: "บูทสารวัตรนักเรียน", sp: 32, def: 3, speed: 46, price: 590, img: "./assets/items/gear/11.png" },

  // === CYBER WEAPONS (T2-T4, fast / crit / tech) ===
  { id: "c_w_tank_2", slot: "weapon", line: "cyber", cls: "tank", tier: 2, name: "กระบองไฟฟ้าไซเบอร์", atk: 16, crit: 0.04, price: 280, img: "./assets/drops/cyber/w-tank-baton.png" },
  { id: "c_w_tank_3", slot: "weapon", line: "cyber", cls: "tank", tier: 3, name: "ค้อนพลังงานพลาสม่า", atk: 27, def: 2, crit: 0.06, price: 540, img: "./assets/drops/cyber/w-tank-hammer.png" },
  { id: "c_w_tank_4", slot: "weapon", line: "cyber", cls: "tank", tier: 4, name: "ถุงมือพลังเหล็ก MK-X", atk: 42, def: 4, crit: 0.08, price: 980, img: "./assets/drops/cyber/w-tank-gauntlet.png" },

  { id: "c_w_fighter_2", slot: "weapon", line: "cyber", cls: "fighter", tier: 2, name: "มีดแทคติคอลส้ม", atk: 19, crit: 0.08, price: 280, img: "./assets/drops/cyber/w-fighter-knife.png" },
  { id: "c_w_fighter_3", slot: "weapon", line: "cyber", cls: "fighter", tier: 3, name: "ดาบพลังงานฟ้า", atk: 31, crit: 0.12, price: 540, img: "./assets/drops/cyber/w-fighter-blade.png" },
  { id: "c_w_fighter_4", slot: "weapon", line: "cyber", cls: "fighter", tier: 4, name: "คาตานะพลาสม่า", atk: 48, crit: 0.16, price: 980, img: "./assets/drops/cyber/w-fighter-katana.png" },

  { id: "c_w_archer_2", slot: "weapon", line: "cyber", cls: "archer", tier: 2, name: "ปืนพกเลเซอร์", atk: 15, crit: 0.08, price: 280, img: "./assets/drops/cyber/w-archer-pistol.png" },
  { id: "c_w_archer_3", slot: "weapon", line: "cyber", cls: "archer", tier: 3, name: "ธนูพลังงานฟ้า", atk: 25, range: 35, crit: 0.12, price: 540, img: "./assets/drops/cyber/w-archer-bow.png" },
  { id: "c_w_archer_4", slot: "weapon", line: "cyber", cls: "archer", tier: 4, name: "สไนเปอร์เรลกัน", atk: 39, range: 55, crit: 0.18, price: 980, img: "./assets/drops/cyber/w-archer-railgun.png" },

  { id: "c_w_mage_2", slot: "weapon", line: "cyber", cls: "mage", tier: 2, name: "ปืนแช่แข็งไครโอ", atk: 18, sp: 12, price: 280, img: "./assets/drops/cyber/w-mage-freeze.png" },
  { id: "c_w_mage_3", slot: "weapon", line: "cyber", cls: "mage", tier: 3, name: "ปืนคลื่นเสียงโซนิค", atk: 30, sp: 18, crit: 0.08, price: 540, img: "./assets/drops/cyber/w-mage-sonic.png" },
  { id: "c_w_mage_4", slot: "weapon", line: "cyber", cls: "mage", tier: 4, name: "ปืนเทสลาสายฟ้า", atk: 46, sp: 24, crit: 0.12, price: 980, img: "./assets/drops/cyber/w-mage-tesla.png" },

  // === CYBER ARMOR & BOOTS ===
  { id: "c_a_2", slot: "armor", line: "cyber", tier: 2, name: "เสื้อกั๊กไซเบอร์ม่วง", hp: 70, def: 2, crit: 0.04, price: 260, img: "./assets/drops/cyber/a-vest.png" },
  { id: "c_a_3", slot: "armor", line: "cyber", tier: 3, name: "เกราะอกไซเบอร์ฟ้า", hp: 125, def: 4, crit: 0.06, price: 520, img: "./assets/drops/cyber/a-chest.png" },
  { id: "c_a_4", slot: "armor", line: "cyber", tier: 4, name: "ผ้าคลุมโฮโลแกรม", hp: 185, def: 6, crit: 0.08, price: 950, img: "./assets/drops/cyber/a-holocloak.png" },
  { id: "c_b_2", slot: "boots", line: "cyber", tier: 2, name: "บูทบูสต์ฟ้า", sp: 15, speed: 28, price: 250, img: "./assets/drops/cyber/b-boost.png" },
  { id: "c_b_3", slot: "boots", line: "cyber", tier: 3, name: "รองเท้าเจ็ตไฟ", sp: 20, speed: 44, crit: 0.05, price: 500, img: "./assets/drops/cyber/b-jet.png" },
  { id: "c_b_4", slot: "boots", line: "cyber", tier: 4, name: "รองเท้าไอพ่นคู่", sp: 28, speed: 62, crit: 0.10, price: 900, img: "./assets/drops/cyber/b-thruster.png" },

  // === MAGIC WEAPONS (T2-T4, SP / skill burst / arcane) ===
  { id: "m_w_tank_2", slot: "weapon", line: "magic", cls: "tank", tier: 2, name: "ถุงมือรูนอาคม", atk: 15, sp: 14, price: 290, img: "./assets/drops/magic/w-tank-gauntlet.png" },
  { id: "m_w_tank_3", slot: "weapon", line: "magic", cls: "tank", tier: 3, name: "ตรีศูลสายฟ้าเวท", atk: 26, def: 3, sp: 20, price: 560, img: "./assets/drops/magic/w-tank-trident.png" },
  { id: "m_w_tank_4", slot: "weapon", line: "magic", cls: "tank", tier: 4, name: "ดาบแสงทองพาลาดิน", atk: 41, def: 5, sp: 28, price: 1020, img: "./assets/drops/magic/w-tank-paladin.png" },

  { id: "m_w_fighter_2", slot: "weapon", line: "magic", cls: "fighter", tier: 2, name: "มีดคู่คริสตัล", atk: 18, sp: 12, price: 290, img: "./assets/drops/magic/w-fighter-daggers.png" },
  { id: "m_w_fighter_3", slot: "weapon", line: "magic", cls: "fighter", tier: 3, name: "ดาบรูนม่วง", atk: 30, sp: 18, crit: 0.08, price: 560, img: "./assets/drops/magic/w-fighter-runesword.png" },
  { id: "m_w_fighter_4", slot: "weapon", line: "magic", cls: "fighter", tier: 4, name: "เคียวเพลิงนรก", atk: 49, sp: 24, crit: 0.12, price: 1020, img: "./assets/drops/magic/w-fighter-scythe.png" },

  { id: "m_w_archer_2", slot: "weapon", line: "magic", cls: "archer", tier: 2, name: "เขี้ยวพระจันทร์", atk: 14, sp: 14, price: 290, img: "./assets/drops/magic/w-archer-boomerang.png" },
  { id: "m_w_archer_3", slot: "weapon", line: "magic", cls: "archer", tier: 3, name: "ธนูคริสตัลเวท", atk: 24, range: 35, sp: 20, price: 560, img: "./assets/drops/magic/w-archer-bow.png" },
  { id: "m_w_archer_4", slot: "weapon", line: "magic", cls: "archer", tier: 4, name: "ไพ่เวทพยากรณ์", atk: 38, range: 50, sp: 32, price: 1020, img: "./assets/drops/magic/w-archer-cards.png" },

  { id: "m_w_mage_1", slot: "weapon", line: "magic", cls: "mage", tier: 1, name: "ไม้กายสิทธิ์ฝึกหัด", atk: 10, sp: 10, price: 110, img: "./assets/drops/magic/w-mage-wand.png" },
  { id: "m_w_mage_2", slot: "weapon", line: "magic", cls: "mage", tier: 2, name: "คทาคริสตัลฟ้า", atk: 20, sp: 20, price: 290, img: "./assets/drops/magic/w-mage-crystal.png" },
  { id: "m_w_mage_3", slot: "weapon", line: "magic", cls: "mage", tier: 3, name: "คทามังกรเพลิง", atk: 33, sp: 28, price: 560, img: "./assets/drops/magic/w-mage-dragon.png" },
  { id: "m_w_mage_4", slot: "weapon", line: "magic", cls: "mage", tier: 4, name: "คทากาแล็กซี", atk: 50, sp: 40, price: 1020, img: "./assets/drops/magic/w-mage-galaxy.png" },

  // === MAGIC ARMOR & BOOTS ===
  { id: "m_a_2", slot: "armor", line: "magic", tier: 2, name: "ชุดคลุมจอมเวทม่วง", hp: 65, def: 2, sp: 22, price: 270, img: "./assets/drops/magic/a-robe-purple.png" },
  { id: "m_a_3", slot: "armor", line: "magic", tier: 3, name: "ชุดนักบวชขาวทอง", hp: 118, def: 4, sp: 36, price: 540, img: "./assets/drops/magic/a-robe-holy.png" },
  { id: "m_a_4", slot: "armor", line: "magic", tier: 4, name: "ผ้าคลุมดวงดาวกาแล็กซี", hp: 175, def: 7, sp: 52, price: 980, img: "./assets/drops/magic/a-cloak-galaxy.png" },
  { id: "m_b_2", slot: "boots", line: "magic", tier: 2, name: "รองเท้าจันทร์เสี้ยว", sp: 22, speed: 24, price: 255, img: "./assets/drops/magic/b-slipper.png" },
  { id: "m_b_3", slot: "boots", line: "magic", tier: 3, name: "บูทดวงดาวติดปีก", sp: 32, speed: 40, price: 515, img: "./assets/drops/magic/b-starboot.png" },
  { id: "m_b_4", slot: "boots", line: "magic", tier: 4, name: "รองเท้าปีกทองเฮอร์มีส", sp: 45, speed: 58, hpRegen: 3, price: 920, img: "./assets/drops/magic/b-hermes.png" },

  // === PETS (4th slot: Normal 6 + Cyber 3 + Magic 2) ===
  { id: "pet_dog", slot: "pet", line: "normal", tier: 1, name: "เจ้าตูบผู้พิทักษ์", mode: "atk", power: 28, cd: 9, desc: "กัดศัตรูที่ใกล้สุด", price: 160, img: "./assets/pets/dog.png" },
  { id: "pet_cat", slot: "pet", line: "normal", tier: 2, name: "เหมียวนินจา", mode: "atk", power: 38, cd: 8, desc: "พุ่งข่วนไว", price: 220, img: "./assets/pets/cat.png" },
  { id: "pet_bird", slot: "pet", line: "normal", tier: 2, name: "นกน้อยสอดแนม", mode: "sp", power: 24, spRestore: 30, cd: 10, desc: "โฉบ + ฟื้น SP 30", price: 200, img: "./assets/pets/bird.png" },
  { id: "pet_rabbit", slot: "pet", line: "normal", tier: 2, name: "กระต่ายใจดี", mode: "heal", power: 0, healPct: 0.25, cd: 12, desc: "ฟื้น HP +25%", price: 240, img: "./assets/pets/rabbit.png" },
  { id: "pet_turtle", slot: "pet", line: "normal", tier: 2, name: "เต่าเกราะเหล็ก", mode: "shield", power: 20, defBuff: 8, cd: 11, desc: "เพิ่มเกราะชั่วคราว", price: 210, img: "./assets/pets/turtle.png" },
  { id: "pet_monkey", slot: "pet", line: "normal", tier: 2, name: "จ๋อจอมป่วน", mode: "aoe", power: 34, cd: 10, desc: "ปาระเบิดรอบตัว", price: 230, img: "./assets/pets/monkey.png" },

  { id: "pet_eye", slot: "pet", line: "cyber", tier: 2, name: "ตาโดรนสแกน", mode: "atk", power: 42, cd: 8, desc: "ยิงเลเซอร์เจาะเกราะ", price: 360, img: "./assets/drops/cyber/p-eye.png" },
  { id: "pet_drone", slot: "pet", line: "cyber", tier: 3, name: "โดรนบินรบ", mode: "aoe", power: 58, cd: 9, desc: "ยิงพลาสม่าวงกว้าง", price: 540, img: "./assets/drops/cyber/p-drone.png" },
  { id: "pet_spider", slot: "pet", line: "cyber", tier: 4, name: "หุ่นแมงมุมจักรกล", mode: "aoe", power: 76, cd: 9, desc: "ระเบิด EMP + ชะลอศัตรู", price: 880, img: "./assets/drops/cyber/p-spider.png" },

  { id: "pet_fairy", slot: "pet", line: "magic", tier: 3, name: "ภูตแฟรี่ในขวด", mode: "heal", power: 35, healPct: 0.3, spRestore: 25, cd: 11, desc: "ฮีล 30% + SP 25 + ยิงแสง", price: 600, img: "./assets/drops/magic/p-fairy.png" },
  { id: "pet_galaxy", slot: "pet", line: "magic", tier: 4, name: "ลูกแก้วกาแล็กซี", mode: "aoe", power: 88, spRestore: 20, cd: 10, desc: "ระเบิดดวงดาว + ฟื้น SP", price: 960, img: "./assets/drops/magic/p-galaxy.png" },
];

/**
 * Element Stones — bought in Co-op and socketed onto weapon / armor!
 * Heroes and Guardians start element-less (Neutral) until stone is equipped.
 */
export const STONE_CATALOG = [
  { id: "st_none", element: "", name: "ไร้ธาตุ (ล้าง)", price: 0, img: "./assets/stones/neutral-0.png" },
  { id: "st_fire", element: "fire", name: "หินธาตุไฟ", price: 140, img: "./assets/stones/stone-fire-1.png" },
  { id: "st_water", element: "water", name: "หินธาตุน้ำ", price: 140, img: "./assets/stones/stone-water-1.png" },
  { id: "st_earth", element: "earth", name: "หินธาตุดิน", price: 140, img: "./assets/stones/stone-earth-1.png" },
  { id: "st_wind", element: "wind", name: "หินธาตุลม", price: 140, img: "./assets/stones/stone-wind-1.png" },
  { id: "st_light", element: "light", name: "หินธาตุแสง", price: 240, img: "./assets/stones/stone-light-2.png" },
  { id: "st_dark", element: "dark", name: "หินธาตุมืด", price: 240, img: "./assets/stones/stone-dark-2.png" },
];

export const ITEM_CATALOG = [
  { id: "milk", name: "นมโรงเรียน", desc: "ฟื้น HP +40%", healPct: 0.4, price: 60, img: "./assets/items/school-milk.png" },
  { id: "energy", name: "เครื่องดื่มชูกำลัง", desc: "ฟื้น SP +60 & ATK ชั่วคราว", spRestore: 60, atkBuffSec: 8, price: 85, img: "./assets/items/energy-drink.png" },
  { id: "icepop", name: "ไอติมแท่ง", desc: "ฟื้น HP +25% & ล้างคูลดาวน์ Dash", healPct: 0.25, resetDash: true, price: 50, img: "./assets/items/ice-pop.png" },
];

/**
 * Full 18-Enemy Roster: 9 existing (8 mobs + demon-lord) + 9 new 8x10 sheets!
 * All follow universal 8x10 row order: 0 idle, 1 walk, 2 run, 3 atk, 4 skill, 5 hurt, 6 dead, 7 jump, 8 dash, 9 guard
 */
export const ENEMY_ROSTER = [
  // === 8 OLD MOBS ===
  { id: "mob_green", name: "นักเลงแจ็คเก็ตเขียว", sheet: "./assets/monsters/sheets-8x10/mob-green-jacket.png", bgType: "white", line: "normal", element: "earth", archetype: "melee", hp: 78, atk: 12, def: 2, speed: 120, range: 64, scale: 1.0, role: "mob" },
  { id: "mob_red", name: "นักสู้แจ็คเก็ตแดง", sheet: "./assets/monsters/sheets-8x10/mob-red-jacket.png", bgType: "white", line: "normal", element: "fire", archetype: "melee", hp: 85, atk: 14, def: 2, speed: 128, range: 66, scale: 1.0, role: "mob" },
  { id: "mob_mohawk", name: "หนุ่มโมฮอว์ก", sheet: "./assets/monsters/sheets-8x10/mob-mohawk.png", bgType: "white", line: "normal", element: "", archetype: "melee", hp: 96, atk: 16, def: 3, speed: 112, range: 68, scale: 1.05, role: "mob" },
  { id: "mob_muaythai", name: "นักมวยไทย", sheet: "./assets/monsters/sheets-8x10/mob-muaythai.png", bgType: "white", line: "normal", element: "wind", archetype: "melee", hp: 90, atk: 17, def: 2, speed: 138, range: 68, scale: 1.02, role: "mob" },
  { id: "mob_ponytail", name: "สาวหางม้า", sheet: "./assets/monsters/sheets-8x10/mob-ponytail-girl.png", bgType: "white", line: "normal", element: "wind", archetype: "ranged", hp: 65, atk: 11, def: 1, speed: 122, range: 260, scale: 0.96, role: "mob" },
  { id: "mob_flame", name: "หนุ่มเสื้อไฟ", sheet: "./assets/monsters/sheets-8x10/mob-flame-shirt.png", bgType: "white", line: "normal", element: "fire", archetype: "charger", hp: 86, atk: 16, def: 2, speed: 134, range: 220, scale: 1.02, role: "mob" },
  { id: "mob_mask", name: "หน้ากากผมทอง", sheet: "./assets/monsters/sheets-8x10/mob-mask-blonde.png", bgType: "white", line: "normal", element: "dark", archetype: "charger", hp: 80, atk: 15, def: 2, speed: 146, range: 240, scale: 1.0, role: "mob" },
  { id: "mob_vest", name: "เสื้อกั๊กม่วง", sheet: "./assets/monsters/sheets-8x10/mob-purple-vest.png", bgType: "white", line: "normal", element: "dark", archetype: "aoe", hp: 92, atk: 15, def: 3, speed: 108, range: 165, scale: 1.04, role: "mob" },

  // === 1 OLD MAIN BOSS ===
  { id: "boss_demon", name: "จอมมารครูใหญ่", sheet: "./assets/bosses/sheets-8x10/demon-lord.png", bgType: "white", line: "magic", element: "dark", archetype: "aoe", hp: 680, atk: 28, def: 6, speed: 118, range: 230, scale: 1.48, role: "boss" },

  // === 9 NEW 8x10 SHEETS ===
  { id: "new_chainsaw", name: "ช่างเลื่อยฟ้า Jetpack", sheet: "./assets/monsters/new-8x10/chainsaw-jet.png", bgType: "white", line: "cyber", element: "wind", archetype: "charger", hp: 115, atk: 19, def: 3, speed: 148, range: 240, scale: 1.06, role: "mob" },
  { id: "new_fireblade", name: "นักดาบเพลิงคู่", sheet: "./assets/monsters/new-8x10/fire-blade.png", bgType: "white", line: "normal", element: "fire", archetype: "melee", hp: 105, atk: 20, def: 2, speed: 140, range: 74, scale: 1.04, role: "mob" },
  { id: "new_gunslinger", name: "สาวปืนคู่โดรน", sheet: "./assets/monsters/new-8x10/cyber-gunslinger.jpg", bgType: "black", line: "cyber", element: "", archetype: "ranged", hp: 82, atk: 15, def: 2, speed: 126, range: 290, scale: 1.02, role: "mob" },
  { id: "new_broom", name: "เด็กขี่ไม้กวาดเจ็ต", sheet: "./assets/monsters/new-8x10/broom-rider.png", bgType: "white", line: "magic", element: "wind", archetype: "ranged", hp: 86, atk: 16, def: 1, speed: 146, range: 270, scale: 1.04, role: "mob" },
  { id: "new_boombox", name: "สาวลำโพงโซนิค", sheet: "./assets/monsters/new-8x10/boombox-sonic.jpg", bgType: "black", line: "cyber", element: "", archetype: "aoe", hp: 98, atk: 17, def: 2, speed: 118, range: 185, scale: 1.04, role: "mob" },
  { id: "new_witch", name: "แม่มดหม้อเพลิงม่วง", sheet: "./assets/monsters/new-8x10/cauldron-witch.jpg", bgType: "black", line: "magic", element: "dark", archetype: "aoe", hp: 280, atk: 24, def: 4, speed: 110, range: 230, scale: 1.24, role: "miniboss" },
  { id: "new_cyborg", name: "ไซบอร์กประแจฟ้า", sheet: "./assets/monsters/new-8x10/cyborg-wrench.jpg", bgType: "black", line: "cyber", element: "water", archetype: "melee", hp: 340, atk: 23, def: 7, speed: 106, range: 96, scale: 1.28, role: "miniboss" },
  { id: "new_fairyfan", name: "หนุ่มปีกแฟรี่พัดเวท", sheet: "./assets/monsters/new-8x10/fairy-fan.jpg", bgType: "black", line: "magic", element: "light", archetype: "ranged", hp: 95, atk: 17, def: 2, speed: 136, range: 265, scale: 1.04, role: "mob" },
  { id: "boss_biker", name: "นักซิ่งหน้ากากไซเบอร์", sheet: "./assets/monsters/new-8x10/cyber-biker.jpg", bgType: "black", line: "cyber", element: "fire", archetype: "charger", hp: 720, atk: 30, def: 6, speed: 158, range: 290, scale: 1.44, role: "boss" },
];

export function getGearById(id) {
  return GEAR_CATALOG.find((g) => g.id === id) || null;
}

export function getClassById(id) {
  return HERO_CLASSES.find((c) => c.id === id) || HERO_CLASSES[0];
}

export function getGuardianById(id) {
  return GUARDIAN_LIST.find((g) => g.id === id) || GUARDIAN_LIST[0];
}

/**
 * Roll item drop on kill — Boss Hunt strictly drops better Cyber/Magic T3-T4!
 */
export function rollDrop(mode, wave, role = "mob") {
  const isBoss = role === "boss";
  const isMini = role === "miniboss";
  const gearDropChance =
    mode === "boss"
      ? isBoss ? 1.0 : isMini ? 0.55 : 0.22
      : mode === "coop"
        ? isBoss ? 0.85 : isMini ? 0.45 : 0.16
        : isBoss ? 0.72 : isMini ? 0.35 : 0.12;

  if (Math.random() > gearDropChance) return null;

  let pool;
  if (mode === "boss") {
    // Boss Hunt guarantees Cyber / Magic, heavily weighted toward T3-T4!
    const roll = Math.random();
    const targetTier = isBoss ? (roll < 0.7 ? 4 : 3) : (roll < 0.3 ? 4 : roll < 0.8 ? 3 : 2);
    pool = GEAR_CATALOG.filter((g) => g.line !== "normal" && g.tier === targetTier);
    if (!pool.length) pool = GEAR_CATALOG.filter((g) => g.line !== "normal" && g.tier >= 2);
  } else if (mode === "coop") {
    const r = Math.random();
    if (isBoss || r > 0.45) pool = GEAR_CATALOG.filter((g) => (g.line === "cyber" || g.line === "magic") && g.tier <= (wave >= 5 || isBoss ? 4 : 3));
    else pool = GEAR_CATALOG.filter((g) => g.line === "normal" && g.tier <= 3);
  } else {
    const r = Math.random();
    if (isBoss && r > 0.3) pool = GEAR_CATALOG.filter((g) => g.line !== "normal" && g.tier >= 2 && g.tier <= (wave >= 6 ? 4 : 3));
    else if (wave >= 4 && r > 0.65) pool = GEAR_CATALOG.filter((g) => g.line === "cyber" && g.tier <= 3);
    else pool = GEAR_CATALOG.filter((g) => g.line === "normal" && g.tier <= (wave >= 3 ? 3 : 2));
  }
  if (!pool.length) pool = GEAR_CATALOG.filter((g) => g.tier <= 2);
  return pool[Math.floor(Math.random() * pool.length)];
}
