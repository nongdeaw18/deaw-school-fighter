/**
 * Deaw School Fighter — Real-Time 2.5D Action Wave Brawler (Plan B)
 * Flow: Login -> Mode Select -> One-Stop Prep Hub (3 tabs) -> Real-Time Arena -> Lose returns to Prep Hub
 * Note: UI windows/buttons are pure HTML/DOM + real assets/ui/* images (ZERO Canvas-drawn UI).
 *       Original js/game-shell.js (Turn-Based) is untouched as backup.
 */

import {
  MAX_UPGRADE,
  UPGRADE_RATES,
  getUpgradeCost,
  getUpgradeMult,
  getExpForNextLevel,
  ENEMY_VARIANTS,
  ELITE_AFFIXES,
  formatAffix,
  createGearInstance,
  getSalvageValue,
  HERO_CLASSES,
  GUARDIAN_LIST,
  ELEMENTS,
  LINES,
  computeMatchup,
  TIER_COLORS,
  GEAR_CATALOG,
  STONE_CATALOG,
  ITEM_CATALOG,
  ENEMY_ROSTER,
  getGearById,
  getClassById,
  getGuardianById,
  rollDrop,
} from "./drop-catalog.js?v=2";
import { getTitleForLevel } from "./titles.js";
import * as store from "./store.js?v=20261229c";

const STORAGE_KEY = "dsf_action_profile_v1";
const LB_KEY = "dsf_action_leaderboard_v1";
const GAME_VER = "Action Wave v1.0";

const ARENA_W = 1280;
const ARENA_H = 720;
const WORLD_W = 2800;
const WORLD_H = 1600;
const WALK_TOP = 160;
const WALK_BOTTOM = 1520;
const WALK_LEFT = 80;
const WALK_RIGHT = 2720;

const STAGE_BGS = [
  "./assets/stages/001.jpeg",
  "./assets/stages/Gemini_Generated_Image%20(24).jpeg",
  "./assets/stages/Gemini_Generated_Image%20(25).jpeg",
  "./assets/stages/Gemini_Generated_Image%20(26).jpeg",
  "./assets/stages/Gemini_Generated_Image%20(27).jpeg",
  "./assets/stages/Gemini_Generated_Image%20(28).jpeg",
  "./assets/stages/Gemini_Generated_Image%20(29).jpeg",
  "./assets/stages/Gemini_Generated_Image%20(30).jpeg",
  "./assets/stages/Gemini_Generated_Image%20(31).jpeg",
  "./assets/stages/Gemini_Generated_Image%20(32).jpeg",
];

const WEATHER_LIST = [
  { id: "clear", name: "แดดใส", img: "", visionMult: 1.0, spdMult: 1.0 },
  { id: "blossom", name: "ซากุระ", img: "./assets/weathers/blossom.png", visionMult: 0.96, spdMult: 1.0 },
  { id: "sunset", name: "ยามเย็น", img: "./assets/weathers/sunset.png", visionMult: 0.92, spdMult: 1.0 },
  { id: "windy", name: "ลมแรง", img: "./assets/weathers/windy.png", visionMult: 0.9, spdMult: 1.05 },
  { id: "rain", name: "ฝนตก", img: "./assets/weathers/rain.png", visionMult: 0.82, spdMult: 0.95 },
  { id: "frost", name: "หิมะ/หนาว", img: "./assets/weathers/frost.png", visionMult: 0.84, spdMult: 0.92 },
];

const MODE_META = {
  solo: { id: "solo", icon: "⚔️", name: "โซโล่เวฟ", desc: "ฮีโร่ 1 ตัววิ่งลุยเวฟต่อเนื่อง บอสทุก 3 เวฟ", badge: "Endless" },
  coop: { id: "coop", icon: "🤝", name: "โคโปรเวฟ", desc: "มีเพื่อน AI ช่วยสู้! ศัตรูอึดขึ้น รางวัล ×1.4", badge: "เงิน ×1.4" },
  boss: { id: "boss", icon: "👑", name: "ล่าบอส", desc: "ดวลบอสใหญ่โดยตรง การันตีของ Cyber/Magic สูง!", badge: "ดรอปโหด" },
  pvp: { id: "pvp", icon: "🆚", name: "PVP 1v1", desc: "ดวลฮีโร่แต่งเต็ม 1 ต่อ 1 วัดธาตุ+สาย!", badge: "1 vs 1" },
};

const ROW_MAP = { idle: 0, walk: 1, run: 2, attack: 3, skill: 4, hurt: 5, dead: 6, jump: 7, dash: 8, guard: 9 };

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

function defaultProfile() {
  return {
    name: "",
    pass: "",
    avatar: "",
    level: 1,
    exp: 0,
    coins: 260,
    tickets: 1,
    heroClass: "fighter",
    guardianId: "math",
    ownedGear: {
      n_w_tank_1: 0,
      n_w_fighter_1: 0,
      n_w_archer_1: 0,
      n_w_mage_1: 0,
      n_a_1: 0,
      n_b_1: 0,
      pet_dog: 0,
    },
    equipped: {
      weapon: "n_w_fighter_1",
      armor: "n_a_1",
      boots: "n_b_1",
      pet: "pet_dog",
    },
    ownedStones: [""],
    weaponStone: "",
    armorStone: "",
    items: { milk: 2, energy: 1, icepop: 1 },
    quickItem: "milk",
    bossLevel: 1,
    bestWave: { solo: 0, coop: 0 },
    bestScore: { solo: 0, coop: 0, boss: 0, pvp: 0 },
    wins: { boss: 0, pvp: 0 },
  };
}

function ensureBagMigrated(p) {
  if (!Array.isArray(p.gearBag)) {
    p.gearBag = [];
    for (const [id, lv] of Object.entries(p.ownedGear || {})) {
      const inst = createGearInstance(id, false);
      if (inst) { inst.lv = Number(lv || 0); p.gearBag.push(inst); }
    }
  }
  p.equipped ??= {};
  for (const slot of ["weapon", "armor", "boots", "pet"]) {
    const val = p.equipped[slot];
    if (!val) continue;
    if (!p.gearBag.some((x) => x.uid === val)) {
      const byId = p.gearBag.find((x) => x.id === val);
      if (byId) p.equipped[slot] = byId.uid;
    }
  }
  return p;
}

function getEquippedInst(slot) {
  const uid = profile.equipped?.[slot];
  if (!uid) return null;
  return (profile.gearBag || []).find((x) => x.uid === uid) || null;
}

function loadProfile() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (raw && typeof raw === "object") {
      const base = defaultProfile();
      return ensureBagMigrated({
        ...base,
        ...raw,
        ownedGear: { ...base.ownedGear, ...(raw.ownedGear || {}) },
        equipped: { ...base.equipped, ...(raw.equipped || {}) },
        items: { ...base.items, ...(raw.items || {}) },
        ownedStones: Array.isArray(raw.ownedStones) ? [...new Set(["", ...raw.ownedStones])] : [""],
        bestWave: { ...base.bestWave, ...(raw.bestWave || {}) },
        bestScore: { ...base.bestScore, ...(raw.bestScore || {}) },
        wins: { ...base.wins, ...(raw.wins || {}) },
      });
    }
  } catch {}
  return ensureBagMigrated(defaultProfile());
}

function saveProfile() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(profile)); } catch {}
  if (profile.name) {
    store.saveFirebasePlayer({
      username: profile.name,
      avatar: profile.avatar || "",
      coins: profile.coins || 0,
      scores: profile.bestScore || {},
      wins: profile.wins || {},
    }).catch(() => {});
  }
}

function loadLocalLb() {
  try {
    const arr = JSON.parse(localStorage.getItem(LB_KEY) || "null");
    if (Array.isArray(arr) && arr.length) return arr;
  } catch {}
  return [
    { username: "ประธานนักเรียน", bestWave: { solo: 9, coop: 11 }, bestScore: { solo: 1200, coop: 1850, boss: 900, pvp: 600 } },
    { username: "หัวหน้าชมรมเคนโด้", bestWave: { solo: 7, coop: 8 }, bestScore: { solo: 920, coop: 1320, boss: 650, pvp: 480 } },
    { username: "อัจฉริยะห้องคิง", bestWave: { solo: 5, coop: 6 }, bestScore: { solo: 680, coop: 980, boss: 450, pvp: 320 } },
  ];
}

function recordLb(mode, score, wave) {
  if (mode === "solo" || mode === "coop") {
    profile.bestWave[mode] = Math.max(profile.bestWave[mode] || 0, wave);
  }
  profile.bestScore[mode] = Math.max(profile.bestScore[mode] || 0, score);
  saveProfile();
  const rows = loadLocalLb();
  const name = profile.name || "ผู้เล่น";
  let row = rows.find((r) => r.username === name);
  if (!row) {
    row = { username: name, bestWave: { solo: 0, coop: 0 }, bestScore: { solo: 0, coop: 0, boss: 0, pvp: 0 } };
    rows.push(row);
  }
  row.bestWave[mode] = Math.max(row.bestWave?.[mode] || 0, wave || 0);
  row.bestScore[mode] = Math.max(row.bestScore?.[mode] || 0, score || 0);
  try { localStorage.setItem(LB_KEY, JSON.stringify(rows.slice(0, 40))); } catch {}
}

function computeHeroStats() {
  const cls = getClassById(profile.heroClass);
  const wInst = getEquippedInst("weapon");
  const aInst = getEquippedInst("armor");
  const bInst = getEquippedInst("boots");
  const pInst = getEquippedInst("pet");
  const w = wInst ? getGearById(wInst.id) : null;
  const a = aInst ? getGearById(aInst.id) : null;
  const b = bInst ? getGearById(bInst.id) : null;
  const p = pInst ? getGearById(pInst.id) : null;

  const wLv = wInst?.lv || 0;
  const aLv = aInst?.lv || 0;
  const bLv = bInst?.lv || 0;

  const wMult = getUpgradeMult(wLv);
  const aMult = getUpgradeMult(aLv);
  const bMult = getUpgradeMult(bLv);

  const lv = Math.max(1, Number(profile.level || 1));
  let hp = cls.hp + (lv - 1) * 18 + Math.round((a?.hp || 0) * aMult);
  let sp = cls.sp + (lv - 1) * 6 + Math.round((w?.sp || 0) * wMult) + Math.round((a?.sp || 0) * aMult) + Math.round((b?.sp || 0) * bMult);
  let atk = cls.atk + (lv - 1) * 3 + Math.round((w?.atk || 0) * wMult);
  let def = cls.def + Math.floor((lv - 1) * 0.6) + Math.round((w?.def || 0) * wMult) + Math.round((a?.def || 0) * aMult) + Math.round((b?.def || 0) * bMult);
  let speed = cls.speed + Math.round((b?.speed || 0) * bMult);
  let crit = cls.critChance + (w?.crit || 0) + (a?.crit || 0) + (b?.crit || 0);
  let atkRange = cls.atkRange + (w?.range || 0);
  let hpRegen = b?.hpRegen || 0;
  let spRegen = 3.8;
  let lifesteal = 0;
  let expMult = 1.0;
  let atkPct = 0;

  for (const inst of [wInst, aInst, bInst]) {
    for (const af of inst?.affixes || []) {
      if (af.id === "atkPct") atkPct += af.val / 100;
      if (af.id === "crit") crit += af.val / 100;
      if (af.id === "lifesteal") lifesteal += af.val / 100;
      if (af.id === "hpFlat") hp += af.val;
      if (af.id === "defFlat") def += af.val;
      if (af.id === "spRegen") spRegen += af.val;
      if (af.id === "speed") speed += af.val;
      if (af.id === "expPct") expMult += af.val / 100;
    }
  }
  atk = Math.round(atk * (1 + atkPct));

  // Set bonus if weapon + armor + boots share same line!
  const setLine = w && a && b && w.line === a.line && a.line === b.line ? w.line : "";
  if (setLine === "normal") hp = Math.round(hp * 1.1);
  if (setLine === "cyber") { atk = Math.round(atk * 1.15); crit += 0.06; }
  if (setLine === "magic") { sp = Math.round(sp * 1.2); }

  return {
    cls,
    maxHp: hp,
    maxSp: sp,
    atk,
    def,
    speed,
    crit: Math.min(0.65, crit),
    atkRange,
    visionRadius: cls.visionRadius,
    hpRegen,
    spRegen,
    lifesteal: Math.min(0.35, lifesteal),
    expMult,
    atkLine: w?.line || "normal",
    defLine: a?.line || "normal",
    atkElement: profile.weaponStone || "",
    defElement: profile.armorStone || "",
    setLine,
    weapon: w,
    armor: a,
    boots: b,
    pet: p,
    weaponLv: wLv,
    armorLv: aLv,
    bootsLv: bLv,
  };
}

/* ==================== 8x10 SPRITE SHEET LOADER (AUTO WHITE/BLACK BG KEY) ==================== */
const sheetCache = new Map();
const sheetPending = new Map();

function loadSheet8x10(url, bgType = "white") {
  const key = url + "::" + bgType;
  if (sheetCache.has(key)) return Promise.resolve(sheetCache.get(key));
  if (sheetPending.has(key)) return sheetPending.get(key);

  const prom = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const cols = 8;
        const rows = 10;
        const cw = Math.floor(img.naturalWidth / cols);
        const ch = Math.floor(img.naturalHeight / rows);
        const framesByRow = Array.from({ length: rows }, () => []);

        // Sample corner to confirm actual bg (white vs black)
        const probe = document.createElement("canvas");
        probe.width = 4; probe.height = 4;
        const pctx = probe.getContext("2d", { willReadFrequently: true });
        pctx.drawImage(img, 0, 0, 4, 4, 0, 0, 4, 4);
        const pd = pctx.getImageData(0, 0, 1, 1).data;
        const detectedDark = pd[3] > 200 && pd[0] + pd[1] + pd[2] < 95;
        const isBlackBg = bgType === "black" || detectedDark;
        const alreadyAlpha = pd[3] < 30;

        // Pre-scale each cell down to max 160px tall for silky 60 FPS canvas draw
        const targetH = Math.min(ch, 152);
        const scale = targetH / Math.max(1, ch);
        const dw = Math.max(1, Math.round(cw * scale));
        const dh = Math.max(1, Math.round(ch * scale));

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cv = document.createElement("canvas");
            cv.width = dw; cv.height = dh;
            const ctx = cv.getContext("2d", { willReadFrequently: true });
            ctx.drawImage(img, c * cw, r * ch, cw, ch, 0, 0, dw, dh);
            if (!alreadyAlpha) {
              const id = ctx.getImageData(0, 0, dw, dh);
              const d = id.data;
              const visited = new Uint8Array(dw * dh);
              const qx = new Int16Array(dw * dh);
              const qy = new Int16Array(dw * dh);
              let head = 0, tail = 0;
              const push = (x, y) => {
                const i = y * dw + x;
                if (visited[i]) return;
                visited[i] = 1;
                qx[tail] = x; qy[tail] = y; tail++;
              };
              for (let x = 0; x < dw; x++) { push(x, 0); push(x, dh - 1); }
              for (let y = 0; y < dh; y++) { push(0, y); push(dw - 1, y); }
              while (head < tail) {
                const x = qx[head], y = qy[head]; head++;
                const off = (y * dw + x) * 4;
                const rr = d[off], gg = d[off + 1], bb = d[off + 2];
                const isBg = isBlackBg
                  ? (rr < 34 && gg < 34 && bb < 38)
                  : (rr > 218 && gg > 218 && bb > 218 && Math.abs(rr - gg) < 28 && Math.abs(gg - bb) < 28);
                if (isBg) {
                  d[off + 3] = 0;
                  if (x > 0) push(x - 1, y);
                  if (x < dw - 1) push(x + 1, y);
                  if (y > 0) push(x, y - 1);
                  if (y < dh - 1) push(x, y + 1);
                }
              }
              ctx.putImageData(id, 0, 0);
            }
            framesByRow[r].push(cv);
          }
        }
        const out = { framesByRow, w: dw, h: dh };
        sheetCache.set(key, out);
        resolve(out);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
  sheetPending.set(key, prom);
  return prom;
}

const imgCache = new Map();
function loadSimpleImg(url) {
  if (!url) return null;
  if (imgCache.has(url)) return imgCache.get(url);
  const img = new Image();
  img.src = url;
  imgCache.set(url, img);
  return img;
}

/* ==================== 6x4 ELEMENTAL AURA LOADER ==================== */
const AURA_ELEMENTS = ["earth", "water", "wind", "light", "dark"];
const auraCache = new Map();
const auraPending = new Map();

function loadAura6x4(el) {
  if (!el || !AURA_ELEMENTS.includes(el)) return Promise.resolve(null);
  if (auraCache.has(el)) return Promise.resolve(auraCache.get(el));
  if (auraPending.has(el)) return auraPending.get(el);
  const prom = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const cols = 6, rows = 4;
        const cw = Math.floor(img.naturalWidth / cols);
        const ch = Math.floor(img.naturalHeight / rows);
        const targetH = Math.min(ch, 128);
        const sc = targetH / Math.max(1, ch);
        const dw = Math.max(1, Math.round(cw * sc));
        const dh = Math.max(1, Math.round(ch * sc));
        const rowsOut = Array.from({ length: rows }, () => []);
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cv = document.createElement("canvas");
            cv.width = dw; cv.height = dh;
            const ctx = cv.getContext("2d", { willReadFrequently: true });
            ctx.drawImage(img, c * cw, r * ch, cw, ch, 0, 0, dw, dh);
            const id = ctx.getImageData(0, 0, dw, dh);
            const d = id.data;
            for (let i = 0; i < d.length; i += 4) {
              const rr = d[i], gg = d[i + 1], bb = d[i + 2];
              const minC = Math.min(rr, gg, bb);
              const maxC = Math.max(rr, gg, bb);
              // Soft white-background removal preserving colored glow!
              if (minC > 228 && maxC - minC < 26) {
                d[i + 3] = 0;
              } else if (minC > 205 && maxC - minC < 32) {
                d[i + 3] = Math.round(d[i + 3] * Math.max(0, (232 - minC) / 27));
              }
            }
            ctx.putImageData(id, 0, 0);
            rowsOut[r].push(cv);
          }
        }
        const out = { rowsOut, w: dw, h: dh };
        auraCache.set(el, out);
        resolve(out);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = `./assets/effects/auras-6x4/${el}.png`;
  });
  auraPending.set(el, prom);
  return prom;
}

/* ==================== GLOBAL APP STATE ==================== */
let root = null;
let profile = loadProfile();
let selectedMode = "solo";
let prepTab = "hero"; // "hero" | "gear" | "shop"
let shopSub = "gear"; // "gear" | "stones" | "items" | "pets"
let gearSub = "all"; // "all" | "weapon" | "armor" | "boots" | "pet"
let unreadDrop = false;
let rafId = 0;
let battle = null;
let toastTimer = 0;
let activeCleanup = null;

function showToast(msg) {
  const stage = root?.querySelector(".aa-stage");
  if (!stage) return;
  stage.querySelector(".aa-toast")?.remove();
  const el = document.createElement("div");
  el.className = "aa-toast";
  el.textContent = msg;
  stage.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 2100);
}

function canAnyUpgrade() {
  return ["weapon", "armor", "boots"].some((slot) => {
    const inst = getEquippedInst(slot);
    if (!inst) return false;
    const g = getGearById(inst.id);
    if (!g || inst.lv >= MAX_UPGRADE) return false;
    return profile.tickets > 0 || profile.coins >= getUpgradeCost(g, inst.lv);
  });
}

function getHeroTitle() {
  return getTitleForLevel(Math.max(1, profile.level || 1));
}

function plusTagClass(lv) {
  if (lv >= 10) return "p10";
  if (lv >= 7) return "p7";
  if (lv >= 4) return "p4";
  return "";
}

function tryFullscreen() {
  try {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      screen.orientation?.lock?.("landscape").catch(() => {});
    }
  } catch {}
}

function stopLoop() {
  if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  if (activeCleanup) { activeCleanup(); activeCleanup = null; }
  battle = null;
}

/* ==================== SCREEN 1: LOGIN ==================== */
function renderLogin() {
  stopLoop();
  let lbTab = "solo";
  const avatarSrc = profile.avatar || "./assets/characters/player/tank-avatar.png";
  root.innerHTML = `
    <div class="aa-outer">
      <div class="aa-stage">
        <img class="aa-bg" src="${STAGE_BGS[0]}" alt="">
        <div class="aa-ver-badge">${GAME_VER}</div>
        <div class="aa-top-tools">
          <button type="button" id="aa-btn-fs" class="aa-icon-chip" title="เต็มหน้าจอ">⛶</button>
          <a href="admin.html" class="aa-icon-chip" data-ui-btn="btnDashboard" title="Admin Studio">⚙</a>
        </div>
        <div class="aa-overlay">
          <img class="aa-login-logo" src="./assets/branding/game-logo.png" alt="นักสู้โรงเรียนเดียว">
          <div class="aa-login-split">
            <form class="aa-wood-panel aa-login-card" id="aa-login-form" data-ui-win="login">
              <div class="aa-avatar-row">
                <img class="aa-avatar-img" id="aa-av-preview" src="${esc(avatarSrc)}" alt="avatar">
                <label class="aa-img-btn aa-btn-yellow" style="height:40px;padding:0 16px;flex:1;">
                  อัปโหลดรูปโปรไฟล์
                  <input type="file" id="aa-av-input" accept="image/*" hidden>
                </label>
              </div>
              <input id="aa-name" maxlength="20" value="${esc(profile.name)}" placeholder="ชื่อเล่น (เว้นว่าง = ผู้เยี่ยมชม)">
              <input id="aa-pass" type="password" maxlength="32" value="${esc(profile.pass)}" placeholder="รหัสผ่าน (ไม่บังคับ)">
              <button type="submit" class="aa-img-btn aa-btn-play" style="height:50px;width:100%;" data-ui-btn="btnPlayGame" title="เข้าเล่นเกม">เข้าเล่นเกม</button>
            </form>
            <section class="aa-wood-panel aa-lb-card">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <b style="color:#fde047;font-size:14px;">🏆 ตารางอันดับ</b>
                <span style="font-size:10px;color:#4ade80;font-weight:800;">${store.getFirebaseUrl() ? "🔥 Firebase" : "💾 Local"}</span>
              </div>
              <div class="aa-lb-tabs">
                <button type="button" class="aa-tab-pill active" data-lb="solo">โซโล่</button>
                <button type="button" class="aa-tab-pill" data-lb="coop">โคโปร</button>
                <button type="button" class="aa-tab-pill" data-lb="boss">ล่าบอส</button>
                <button type="button" class="aa-tab-pill" data-lb="pvp">PVP</button>
              </div>
              <div class="aa-lb-list" id="aa-lb-list"></div>
            </section>
          </div>
        </div>
      </div>
    </div>
  `;

  const paintLb = () => {
    const list = root.querySelector("#aa-lb-list");
    if (!list) return;
    const rows = loadLocalLb()
      .slice()
      .sort((a, b) => (b.bestScore?.[lbTab] || 0) - (a.bestScore?.[lbTab] || 0));
    list.innerHTML = rows.slice(0, 12).map((r, i) => {
      const sc = r.bestScore?.[lbTab] || 0;
      const wv = (lbTab === "solo" || lbTab === "coop") ? ` · W${r.bestWave?.[lbTab] || 0}` : "";
      const isMe = profile.name && r.username === profile.name;
      return `<div class="aa-lb-row ${isMe ? "me" : ""}">
        <span style="width:22px;color:#fde047;">#${i + 1}</span>
        <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(r.username)}</span>
        <span style="color:#7dd3fc;">${sc}${wv}</span>
      </div>`;
    }).join("");
  };
  paintLb();

  root.querySelectorAll("[data-lb]").forEach((b) => {
    b.onclick = () => {
      lbTab = b.dataset.lb;
      root.querySelectorAll("[data-lb]").forEach((x) => x.classList.toggle("active", x === b));
      paintLb();
    };
  });
  root.querySelector("#aa-btn-fs").onclick = tryFullscreen;
  root.querySelector("#aa-av-input").onchange = (ev) => {
    const f = ev.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      profile.avatar = String(reader.result || "");
      root.querySelector("#aa-av-preview").src = profile.avatar;
      saveProfile();
    };
    reader.readAsDataURL(f);
  };
  root.querySelector("#aa-login-form").onsubmit = (e) => {
    e.preventDefault();
    tryFullscreen();
    const n = root.querySelector("#aa-name").value.trim();
    profile.name = n || `Guest-${Math.floor(100 + Math.random() * 900)}`;
    profile.pass = root.querySelector("#aa-pass").value.trim();
    saveProfile();
    renderModeSelect();
  };
}

/* ==================== SCREEN 2: MODE SELECT ==================== */
function renderModeSelect() {
  stopLoop();
  root.innerHTML = `
    <div class="aa-outer">
      <div class="aa-stage">
        <img class="aa-bg" src="${STAGE_BGS[1]}" alt="">
        <div class="aa-ver-badge">${GAME_VER}</div>
        <div class="aa-overlay">
          <section class="aa-wood-panel aa-mode-panel" data-ui-win="lobby">
            <h2 class="aa-mode-title">เลือกโหมดการต่อสู้</h2>
            <small style="color:#fde68a;font-weight:800;">${esc(profile.name)} · ฉายา: ${esc(getHeroTitle())}</small>
            <div class="aa-mode-grid">
              ${Object.values(MODE_META).map((m) => `
                <button type="button" class="aa-mode-card" data-pick-mode="${m.id}">
                  <div class="aa-mode-icon">${m.icon}</div>
                  <div class="aa-mode-name">${m.name}</div>
                  <div class="aa-mode-desc">${m.desc}</div>
                  <div class="aa-mode-badge">${m.id === "boss" ? `บอส Lv.${profile.bossLevel}` : m.badge}</div>
                </button>
              `).join("")}
            </div>
            <div style="display:flex;align-items:center;gap:12px;margin-top:4px;">
              <button type="button" id="aa-mode-back" class="aa-img-btn aa-btn-back" style="width:110px;height:40px;" title="กลับ">กลับ</button>
              <span class="aa-pill-money">💰 ${profile.coins}</span>
              <span class="aa-pill-money aa-pill-ticket">🎟️ ${profile.tickets}</span>
            </div>
          </section>
        </div>
      </div>
    </div>
  `;
  root.querySelector("#aa-mode-back").onclick = renderLogin;
  root.querySelectorAll("[data-pick-mode]").forEach((btn) => {
    btn.onclick = () => {
      selectedMode = btn.dataset.pickMode;
      renderPrepHub();
    };
  });
}

/* ==================== SCREEN 3: PLAN B ONE-STOP PREP HUB ==================== */
function renderPrepHub() {
  stopLoop();
  const st = computeHeroStats();
  const cls = st.cls;
  const gObj = getGuardianById(profile.guardianId);
  const modeInfo = MODE_META[selectedMode] || MODE_META.solo;
  const showDot = unreadDrop || canAnyUpgrade();

  const slotIcon = (slot) => {
    const inst = getEquippedInst(slot);
    const g = inst ? getGearById(inst.id) : null;
    if (!g) return `<div class="aa-mini-slot" data-jump-slot="${slot}"><span style="font-size:16px;opacity:.45;">${slot === "weapon" ? "⚔️" : slot === "armor" ? "🛡️" : slot === "boots" ? "👟" : "🐾"}</span></div>`;
    const lv = slot === "pet" ? 0 : (inst?.lv || 0);
    const tc = TIER_COLORS[g.tier] || TIER_COLORS[1];
    return `<div class="aa-mini-slot" style="border-color:${tc.border};" data-jump-slot="${slot}" title="${esc(g.name)}">
      <img src="${esc(g.img)}" alt="">
      ${lv > 0 ? `<span class="aa-plus-tag ${plusTagClass(lv)}">+${lv}</span>` : ""}
    </div>`;
  };

  let bodyHtml = "";
  if (prepTab === "hero") {
    bodyHtml = `
      <div style="font-size:12px;font-weight:900;color:#fde68a;margin-bottom:5px;">1) เลือกฮีโร่ (1 ตัว — ธาตุเลือกจากหินในสหกรณ์)</div>
      <div class="aa-cards-4" style="margin-bottom:10px;">
        ${HERO_CLASSES.map((c) => `
          <button type="button" class="aa-choice-card ${profile.heroClass === c.id ? "selected" : ""}" data-pick-cls="${c.id}">
            <img src="${esc(c.portrait)}" alt="${esc(c.name)}">
            <div class="aa-choice-title">${c.icon} ${c.name}</div>
            <div class="aa-choice-sub">HP ${c.hp} · ATK ${c.atk} · DEF ${c.def}<br>ระยะ ${c.atkRange} · มอง ${c.visionRadius}</div>
          </button>
        `).join("")}
      </div>
      <div style="font-size:12px;font-weight:900;color:#fde68a;margin-bottom:5px;">2) เลือกครูผู้พิทักษ์ (1 ตัว)</div>
      <div class="aa-cards-4">
        ${GUARDIAN_LIST.map((gu) => `
          <button type="button" class="aa-choice-card ${profile.guardianId === gu.id ? "selected" : ""}" data-pick-guard="${gu.id}">
            <div style="font-size:26px;line-height:1.1;">${gu.icon}</div>
            <div class="aa-choice-title">${esc(gu.name)}</div>
            <div class="aa-choice-sub">✦ ${esc(gu.skill)}</div>
          </button>
        `).join("")}
      </div>
    `;
  } else if (prepTab === "gear") {
    unreadDrop = false;
    const ownedList = (profile.gearBag || [])
      .map((inst) => ({ inst, g: getGearById(inst.id) }))
      .filter(({ g }) => g && (gearSub === "all" || g.slot === gearSub))
      .filter(({ g }) => g.slot !== "weapon" || !g.cls || g.cls === profile.heroClass)
      .sort((a, b) => (b.g.tier - a.g.tier) || (b.inst.lv - a.inst.lv) || a.g.line.localeCompare(b.g.line));

    bodyHtml = `
      <div class="aa-subtabs">
        ${[["all", "ทั้งหมด"], ["weapon", "⚔️ อาวุธ"], ["armor", "🛡️ เกราะ"], ["boots", "👟 รองเท้า"], ["pet", "🐾 สัตว์เลี้ยง"]].map(([k, lbl]) => `
          <button type="button" class="aa-subtab ${gearSub === k ? "active" : ""}" data-gsub="${k}">${lbl}</button>
        `).join("")}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;padding:6px 8px;border-radius:10px;background:rgba(2,6,23,0.72);border:1px solid #334155;">
        <div style="flex:1;min-width:140px;">
          <small style="color:#fde68a;font-weight:800;">💎 หินธาตุอาวุธ:</small>
          <div style="display:flex;gap:3px;flex-wrap:wrap;margin-top:3px;">
            ${profile.ownedStones.map((el) => {
              const eo = ELEMENTS[el] || ELEMENTS[""];
              return `<button type="button" class="aa-subtab ${profile.weaponStone === el ? "active" : ""}" data-wstone="${el}">${eo.icon}${eo.name}</button>`;
            }).join("")}
          </div>
        </div>
        <div style="flex:1;min-width:140px;">
          <small style="color:#7dd3fc;font-weight:800;">🛡️ หินธาตุเกราะ:</small>
          <div style="display:flex;gap:3px;flex-wrap:wrap;margin-top:3px;">
            ${profile.ownedStones.map((el) => {
              const eo = ELEMENTS[el] || ELEMENTS[""];
              return `<button type="button" class="aa-subtab ${profile.armorStone === el ? "active" : ""}" data-astone="${el}">${eo.icon}${eo.name}</button>`;
            }).join("")}
          </div>
        </div>
      </div>
      ${ownedList.length ? ownedList.map(({ inst, g }) => {
        const lv = inst.lv || 0;
        const tc = TIER_COLORS[g.tier] || TIER_COLORS[1];
        const ln = LINES[g.line] || LINES.normal;
        const isEq = profile.equipped[g.slot] === inst.uid;
        const cost = getUpgradeCost(g, lv);
        const rate = UPGRADE_RATES[lv] ?? 0;
        const sellVal = getSalvageValue(g, lv);
        const affixTxt = (inst.affixes || []).map(formatAffix).filter(Boolean).join(" · ");
        const statTxt = [
          g.atk ? `ATK+${Math.round(g.atk * getUpgradeMult(lv))}` : "",
          g.hp ? `HP+${Math.round(g.hp * getUpgradeMult(lv))}` : "",
          g.def ? `DEF+${Math.round(g.def * getUpgradeMult(lv))}` : "",
          g.sp ? `SP+${Math.round(g.sp * getUpgradeMult(lv))}` : "",
          g.speed ? `SPD+${Math.round(g.speed * getUpgradeMult(lv))}` : "",
          g.crit ? `CRIT+${Math.round(g.crit * 100)}%` : "",
          g.desc || "",
        ].filter(Boolean).join(" · ");
        return `<div class="aa-gear-row ${isEq ? "equipped" : ""}" style="border-color:${isEq ? "#facc15" : tc.border};">
          <img src="${esc(g.img)}" alt="">
          <div style="min-width:0;">
            <div style="font-size:12px;font-weight:900;color:${tc.text};">
              ${esc(g.name)} ${lv > 0 ? `<span style="color:#fde047;">+${lv}</span>` : ""}
              <span style="font-size:10px;color:${ln.color};">[${ln.icon}${ln.name}]</span>
            </div>
            <div style="font-size:10.5px;color:#cbd5e1;">${statTxt}</div>
            ${affixTxt ? `<div style="font-size:10px;color:#7dd3fc;font-weight:800;">✦ ${esc(affixTxt)}</div>` : ""}
          </div>
          <div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;justify-content:flex-end;">
            ${g.slot !== "pet" && lv < MAX_UPGRADE ? `
              <button type="button" class="aa-act-btn amber" data-up-uid="${inst.uid}" data-use-ticket="0" ${profile.coins >= cost ? "" : "disabled"}>ตีบวก ${cost} (${rate}%)</button>
              ${profile.tickets > 0 ? `<button type="button" class="aa-act-btn purple" data-up-uid="${inst.uid}" data-use-ticket="1" title="ใช้ตั๋วตีบวกฟรี 1 ใบ">🎟️ (${rate}%)</button>` : ""}
            ` : ""}
            <button type="button" class="aa-act-btn ${isEq ? "" : "green"}" data-eq-uid="${inst.uid}" ${isEq ? "disabled" : ""}>${isEq ? "ใส่อยู่" : "สวมใส่"}</button>
            ${!isEq ? `<button type="button" class="aa-act-btn" style="background:#7f1d1d;border-color:#fca5a5;" data-sell-uid="${inst.uid}" title="ขายย่อยเป็นเหรียญ">ขาย ${sellVal}💰</button>` : ""}
          </div>
        </div>`;
      }).join("") : `<div style="text-align:center;color:#94a3b8;padding:18px;font-size:12px;">ยังไม่มีอุปกรณ์ในหมวดนี้ — ซื้อได้ที่แท็บ 🏪 สหกรณ์ หรือฟาร์มจากเวฟ!</div>`}
    `;
  } else {
    // SHOP TAB
    let shopRows = "";
    if (shopSub === "gear") {
      const list = GEAR_CATALOG.filter((g) => g.slot !== "pet" && g.tier <= 3 && (g.slot !== "weapon" || g.cls === profile.heroClass));
      shopRows = list.map((g) => {
        const owned = Object.hasOwn(profile.ownedGear, g.id);
        const tc = TIER_COLORS[g.tier] || TIER_COLORS[1];
        const ln = LINES[g.line] || LINES.normal;
        return `<div class="aa-gear-row" style="border-color:${tc.border};">
          <img src="${esc(g.img)}" alt="">
          <div>
            <div style="font-size:12px;font-weight:900;color:${tc.text};">${esc(g.name)} <span style="font-size:10px;color:${ln.color};">[${ln.icon}${ln.name}]</span></div>
            <div style="font-size:10px;color:#cbd5e1;">T${g.tier} ${g.slot} · ${g.atk ? `ATK+${g.atk} ` : ""}${g.hp ? `HP+${g.hp} ` : ""}${g.def ? `DEF+${g.def} ` : ""}${g.sp ? `SP+${g.sp} ` : ""}${g.speed ? `SPD+${g.speed}` : ""}</div>
          </div>
          <button type="button" class="aa-act-btn ${owned ? "" : "green"}" data-buy-gear="${g.id}" ${owned || profile.coins < g.price ? "disabled" : ""}>${owned ? "มีแล้ว" : `ซื้อ ${g.price}💰`}</button>
        </div>`;
      }).join("");
    } else if (shopSub === "stones") {
      shopRows = STONE_CATALOG.filter((s) => s.element).map((s) => {
        const owned = profile.ownedStones.includes(s.element);
        return `<div class="aa-gear-row">
          <img src="${esc(s.img)}" alt="">
          <div>
            <div style="font-size:12px;font-weight:900;color:#fde68a;">${esc(s.name)}</div>
            <div style="font-size:10px;color:#cbd5e1;">ซื้อครั้งเดียว สลับฝังใส่อาวุธ/เกราะได้ตลอด!</div>
          </div>
          <button type="button" class="aa-act-btn ${owned ? "" : "purple"}" data-buy-stone="${s.element}" ${owned || profile.coins < s.price ? "disabled" : ""}>${owned ? "มีแล้ว" : `ซื้อ ${s.price}💰`}</button>
        </div>`;
      }).join("");
    } else if (shopSub === "pets") {
      shopRows = GEAR_CATALOG.filter((g) => g.slot === "pet").map((g) => {
        const owned = Object.hasOwn(profile.ownedGear, g.id);
        const ln = LINES[g.line] || LINES.normal;
        return `<div class="aa-gear-row">
          <img src="${esc(g.img)}" alt="">
          <div>
            <div style="font-size:12px;font-weight:900;color:#fde68a;">${esc(g.name)} <span style="font-size:10px;color:${ln.color};">[${ln.icon}${ln.name}]</span></div>
            <div style="font-size:10px;color:#cbd5e1;">${esc(g.desc)} · CD ${g.cd}s</div>
          </div>
          <button type="button" class="aa-act-btn ${owned ? "" : "green"}" data-buy-gear="${g.id}" ${owned || profile.coins < g.price ? "disabled" : ""}>${owned ? "มีแล้ว" : `ซื้อ ${g.price}💰`}</button>
        </div>`;
      }).join("");
    } else {
      shopRows = ITEM_CATALOG.map((it) => {
        const qty = profile.items[it.id] || 0;
        const isQ = profile.quickItem === it.id;
        return `<div class="aa-gear-row ${isQ ? "equipped" : ""}">
          <img src="${esc(it.img)}" alt="">
          <div>
            <div style="font-size:12px;font-weight:900;color:#fde68a;">${esc(it.name)} <span style="color:#7dd3fc;">×${qty}</span></div>
            <div style="font-size:10px;color:#cbd5e1;">${esc(it.desc)}</div>
          </div>
          <div style="display:flex;gap:4px;">
            <button type="button" class="aa-act-btn ${isQ ? "" : "amber"}" data-set-quick="${it.id}" ${isQ ? "disabled" : ""}>${isQ ? "พกอยู่" : "พก"}</button>
            <button type="button" class="aa-act-btn green" data-buy-item="${it.id}" ${profile.coins < it.price ? "disabled" : ""}>+${it.price}💰</button>
          </div>
        </div>`;
      }).join("");
    }

    bodyHtml = `
      <div class="aa-subtabs">
        ${[["gear", "⚔️ อุปกรณ์"], ["stones", "💎 หินธาตุ"], ["pets", "🐾 สัตว์เลี้ยง"], ["items", "🧪 ยา/ไอเทม"]].map(([k, lbl]) => `
          <button type="button" class="aa-subtab ${shopSub === k ? "active" : ""}" data-ssub="${k}">${lbl}</button>
        `).join("")}
      </div>
      ${shopRows}
      <div style="text-align:center;color:#94a3b8;font-size:10.5px;margin-top:6px;">💡 ของระดับตำนาน (T4 สาย Cyber/Magic) ดรอปพิเศษจากโหมด 👑 ล่าบอส!</div>
    `;
  }

  const atkLn = LINES[st.atkLine] || LINES.normal;
  const defLn = LINES[st.defLine] || LINES.normal;
  const atkEl = ELEMENTS[st.atkElement] || ELEMENTS[""];
  const defEl = ELEMENTS[st.defElement] || ELEMENTS[""];

  root.innerHTML = `
    <div class="aa-outer">
      <div class="aa-stage">
        <img class="aa-bg" src="${STAGE_BGS[2]}" alt="">
        <div class="aa-prep-wrap">
          <aside class="aa-prep-left" data-ui-win="lobby">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <b style="color:#fde047;font-size:13px;">${modeInfo.icon} ${modeInfo.name}</b>
              <span style="font-size:10px;color:#7dd3fc;font-weight:800;">${selectedMode === "boss" ? `Lv.${profile.bossLevel}` : (selectedMode === "pvp" ? "1v1" : `Best W${profile.bestWave[selectedMode] || 0}`)}</span>
            </div>
            <div class="aa-hero-stage">
              <img src="${esc(cls.portrait)}" alt="${esc(cls.name)}">
            </div>
            <div style="text-align:center;margin-top:4px;">
              <div style="font-size:13px;font-weight:900;color:#fef3c7;">${cls.icon} ${cls.name} · ${esc(profile.name)}</div>
              <div style="font-size:10px;color:#fde68a;">${esc(getHeroTitle())}</div>
              <div style="font-size:10px;color:#cbd5e1;margin-top:2px;">🛡️ ${esc(gObj.name)}</div>
            </div>
            <div class="aa-stat-grid">
              <div class="aa-stat-box"><span>HP</span><b style="color:#4ade80;">${st.maxHp}</b></div>
              <div class="aa-stat-box"><span>SP</span><b style="color:#38bdf8;">${st.maxSp}</b></div>
              <div class="aa-stat-box"><span>ATK</span><b style="color:#fb923c;">${st.atk}</b></div>
              <div class="aa-stat-box"><span>DEF</span><b style="color:#e2e8f0;">${st.def}</b></div>
              <div class="aa-stat-box"><span>SPD</span><b>${st.speed}</b></div>
              <div class="aa-stat-box"><span>CRIT</span><b style="color:#facc15;">${Math.round(st.crit * 100)}%</b></div>
            </div>
            <div style="font-size:10px;color:#cbd5e1;margin-top:5px;text-align:center;">
              โจมตี: <b style="color:${atkLn.color};">${atkLn.icon}${atkLn.name}</b> ${atkEl.icon} ·
              ป้องกัน: <b style="color:${defLn.color};">${defLn.icon}${defLn.name}</b> ${defEl.icon}
              ${st.setLine ? `<br><span style="color:#fde047;">★ ครบเซ็ต ${LINES[st.setLine].name}!</span>` : ""}
            </div>
            <div class="aa-equip-strip">
              ${slotIcon("weapon")}${slotIcon("armor")}${slotIcon("boots")}${slotIcon("pet")}
            </div>
            <div style="display:flex;gap:6px;justify-content:center;margin-top:auto;padding-top:6px;">
              <span class="aa-pill-money">💰 ${profile.coins}</span>
              <span class="aa-pill-money aa-pill-ticket">🎟️ ${profile.tickets}</span>
            </div>
          </aside>

          <section class="aa-prep-right" data-ui-win="shop">
            <div class="aa-prep-tabs">
              <button type="button" class="aa-prep-tab ${prepTab === "hero" ? "active" : ""}" data-ptab="hero">👤 ฮีโร่ & ผู้พิทักษ์</button>
              <button type="button" class="aa-prep-tab ${prepTab === "gear" ? "active" : ""}" data-ptab="gear">⚔️ สวมใส่ & ตีบวก${showDot ? `<span class="aa-dot-badge"></span>` : ""}</button>
              <button type="button" class="aa-prep-tab ${prepTab === "shop" ? "active" : ""}" data-ptab="shop">🏪 สหกรณ์</button>
            </div>
            <div class="aa-prep-body">${bodyHtml}</div>
            <div class="aa-prep-foot">
              <button type="button" id="aa-prep-back" class="aa-img-btn aa-btn-back" style="width:108px;height:40px;" title="เปลี่ยนโหมด">เปลี่ยนโหมด</button>
              <button type="button" id="aa-btn-fight" class="aa-img-btn aa-btn-green" style="height:44px;padding:0 26px;font-size:15px;" data-ui-btn="btnPlayGame">
                ▶ เริ่ม${modeInfo.name}!
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  `;

  root.querySelectorAll("[data-ptab]").forEach((b) => {
    b.onclick = () => { prepTab = b.dataset.ptab; renderPrepHub(); };
  });
  root.querySelectorAll("[data-jump-slot]").forEach((el) => {
    el.onclick = () => { prepTab = "gear"; gearSub = el.dataset.jumpSlot; renderPrepHub(); };
  });
  root.querySelectorAll("[data-gsub]").forEach((b) => {
    b.onclick = () => { gearSub = b.dataset.gsub; renderPrepHub(); };
  });
  root.querySelectorAll("[data-ssub]").forEach((b) => {
    b.onclick = () => { shopSub = b.dataset.ssub; renderPrepHub(); };
  });
  root.querySelectorAll("[data-pick-cls]").forEach((b) => {
    b.onclick = () => {
      const next = b.dataset.pickCls;
      profile.heroClass = next;
      const curInst = getEquippedInst("weapon");
      const curW = curInst ? getGearById(curInst.id) : null;
      if (!curW || (curW.cls && curW.cls !== next)) {
        const own = (profile.gearBag || []).find((x) => {
          const g = getGearById(x.id);
          return g && g.slot === "weapon" && g.cls === next;
        });
        if (own) profile.equipped.weapon = own.uid;
      }
      saveProfile();
      renderPrepHub();
    };
  });
  root.querySelectorAll("[data-pick-guard]").forEach((b) => {
    b.onclick = () => { profile.guardianId = b.dataset.pickGuard; saveProfile(); renderPrepHub(); };
  });
  root.querySelectorAll("[data-wstone]").forEach((b) => {
    b.onclick = () => { profile.weaponStone = b.dataset.wstone; saveProfile(); renderPrepHub(); };
  });
  root.querySelectorAll("[data-astone]").forEach((b) => {
    b.onclick = () => { profile.armorStone = b.dataset.astone; saveProfile(); renderPrepHub(); };
  });
  root.querySelectorAll("[data-eq-uid]").forEach((b) => {
    b.onclick = () => {
      const inst = (profile.gearBag || []).find((x) => x.uid === b.dataset.eqUid);
      const g = inst ? getGearById(inst.id) : null;
      if (!inst || !g) return;
      profile.equipped[g.slot] = inst.uid;
      saveProfile();
      renderPrepHub();
    };
  });
  root.querySelectorAll("[data-sell-uid]").forEach((b) => {
    b.onclick = () => {
      const uid = b.dataset.sellUid;
      if (Object.values(profile.equipped).includes(uid)) return;
      const idx = (profile.gearBag || []).findIndex((x) => x.uid === uid);
      if (idx < 0) return;
      const inst = profile.gearBag[idx];
      const g = getGearById(inst.id);
      const val = getSalvageValue(g, inst.lv);
      profile.gearBag.splice(idx, 1);
      profile.coins += val;
      saveProfile();
      showToast(`💰 ขาย ${g?.name || "อุปกรณ์"} ได้ +${val} เหรียญ`);
      renderPrepHub();
    };
  });
  root.querySelectorAll("[data-up-uid]").forEach((b) => {
    b.onclick = () => {
      const inst = (profile.gearBag || []).find((x) => x.uid === b.dataset.upUid);
      const g = inst ? getGearById(inst.id) : null;
      if (!inst || !g || g.slot === "pet") return;
      const lv = inst.lv || 0;
      if (lv >= MAX_UPGRADE) return;
      const cost = getUpgradeCost(g, lv);
      const useTicket = b.dataset.useTicket === "1";
      if (useTicket && profile.tickets <= 0) return;
      if (!useTicket && profile.coins < cost) return;
      if (useTicket) profile.tickets--;
      else profile.coins -= cost;
      const ok = Math.random() * 100 < UPGRADE_RATES[lv];
      if (ok) {
        inst.lv = lv + 1;
        showToast(`✅ ตีบวก ${g.name} สำเร็จ +${lv + 1}!`);
      } else {
        showToast(`⚠️ ตีบวกพลาด — ระดับ +${lv} คงเดิม`);
      }
      saveProfile();
      renderPrepHub();
    };
  });
  root.querySelectorAll("[data-buy-gear]").forEach((b) => {
    b.onclick = () => {
      const g = getGearById(b.dataset.buyGear);
      if (!g || profile.coins < g.price) return;
      profile.coins -= g.price;
      const inst = createGearInstance(g.id, true);
      if (inst) {
        profile.gearBag.push(inst);
        profile.equipped[g.slot] = inst.uid;
      }
      saveProfile();
      const af = inst?.affixes?.length ? ` (✦ ${inst.affixes.map(formatAffix).join(", ")})` : "";
      showToast(`🛍️ ซื้อและสวมใส่ ${g.name}${af}!`);
      renderPrepHub();
    };
  });
  root.querySelectorAll("[data-buy-stone]").forEach((b) => {
    b.onclick = () => {
      const s = STONE_CATALOG.find((x) => x.element === b.dataset.buyStone);
      if (!s || profile.ownedStones.includes(s.element) || profile.coins < s.price) return;
      profile.coins -= s.price;
      profile.ownedStones.push(s.element);
      profile.weaponStone = s.element; // Auto-socket onto weapon for instant convenience!
      saveProfile();
      showToast(`💎 ซื้อและฝัง ${s.name} ที่อาวุธแล้ว!`);
      renderPrepHub();
    };
  });
  root.querySelectorAll("[data-buy-item]").forEach((b) => {
    b.onclick = () => {
      const it = ITEM_CATALOG.find((x) => x.id === b.dataset.buyItem);
      if (!it || profile.coins < it.price) return;
      profile.coins -= it.price;
      profile.items[it.id] = (profile.items[it.id] || 0) + 1;
      profile.quickItem = it.id;
      saveProfile();
      renderPrepHub();
    };
  });
  root.querySelectorAll("[data-set-quick]").forEach((b) => {
    b.onclick = () => { profile.quickItem = b.dataset.setQuick; saveProfile(); renderPrepHub(); };
  });
  root.querySelector("#aa-prep-back").onclick = renderModeSelect;
  root.querySelector("#aa-btn-fight").onclick = () => startArena(selectedMode);
}

/* ==================== SCREEN 4: REAL-TIME 2.5D ACTION ARENA ==================== */
function startArena(mode) {
  stopLoop();
  const hStats = computeHeroStats();
  const guardian = getGuardianById(profile.guardianId);
  const startBg = STAGE_BGS[Math.floor(Math.random() * STAGE_BGS.length)];
  const initWeather = WEATHER_LIST[0];

  root.innerHTML = `
    <div class="aa-outer">
      <div class="aa-stage" id="aa-arena-stage">
        <img class="aa-bg" id="aa-arena-bg" src="${startBg}" alt="">
        <canvas class="aa-canvas" id="aa-canvas" width="${ARENA_W}" height="${ARENA_H}"></canvas>
        <div class="aa-weather-layer" id="aa-weather-layer"></div>
        <div class="aa-night-veil" id="aa-night-veil"></div>

        <!-- Top-Left Hero HUD (Real HTML/DOM + bar-dark.png) -->
        <div class="aa-hud-tl">
          <img class="aa-hud-avatar" src="${esc(hStats.cls.portrait)}" alt="">
          <div class="aa-hud-bars">
            <div class="aa-hud-name">${hStats.cls.icon} Lv.<span id="hud-lv-txt">${profile.level || 1}</span> ${esc(profile.name)} ${LINES[hStats.atkLine].icon}${ELEMENTS[hStats.atkElement].icon}</div>
            <div class="aa-bar"><div class="aa-bar-fill aa-bar-hp" id="hud-hp-fill" style="width:100%"></div><div class="aa-bar-txt" id="hud-hp-txt">${hStats.maxHp}/${hStats.maxHp}</div></div>
            <div class="aa-bar"><div class="aa-bar-fill aa-bar-sp" id="hud-sp-fill" style="width:100%"></div><div class="aa-bar-txt" id="hud-sp-txt">${hStats.maxSp}/${hStats.maxSp}</div></div>
            <div class="aa-bar" style="height:5px;"><div class="aa-bar-fill aa-bar-exp" id="hud-exp-fill" style="width:0%"></div></div>
          </div>
        </div>

        <!-- Top-Center Wave / Boss Bar -->
        <div class="aa-hud-topcenter">
          <div class="aa-wave-pill" id="hud-wave-pill">${mode === "boss" ? `👑 ล่าบอส Lv.${profile.bossLevel}` : mode === "pvp" ? "🆚 PVP 1 vs 1" : "🌊 WAVE 1"}</div>
          <div class="aa-boss-bar-wrap" id="hud-boss-wrap" style="display:none;">
            <div style="display:flex;justify-content:space-between;font-size:10px;font-weight:900;color:#fecaca;margin-bottom:2px;">
              <span id="hud-boss-name">บอส</span><span id="hud-boss-hp-txt"></span>
            </div>
            <div class="aa-bar"><div class="aa-bar-fill aa-bar-boss" id="hud-boss-fill" style="width:100%"></div></div>
          </div>
        </div>

        <!-- Top-Right Coins + Exit -->
        <div class="aa-hud-tr">
          <span class="aa-pill-money" id="hud-run-coins">💰 0</span>
          <span class="aa-pill-money" style="border-color:#7dd3fc;color:#e0f2fe;" id="hud-time-badge">☀️</span>
          <button type="button" id="aa-btn-exit" class="aa-img-btn aa-btn-exit" style="width:76px;height:30px;" title="ออกกลับสหกรณ์">ออก</button>
        </div>

        <!-- Non-blocking Wave Banner -->
        <div class="aa-wave-banner" id="aa-wave-banner">WAVE 1</div>

        <!-- Virtual Joystick Left (Real joy.webp + thumb.webp) -->
        <div class="aa-joy-zone" id="aa-joy">
          <img class="aa-joy-base" src="./assets/ui/joy.webp" alt="">
          <img class="aa-joy-thumb" id="aa-joy-thumb" src="./assets/ui/thumb.webp" alt="">
        </div>

        <!-- Right Action Controls (Real attack/jump/stand/dash-btn/pet/item assets!) -->
        <div class="aa-act-zone">
          <button type="button" class="aa-ctrl-btn aa-btn-attack" id="btn-act-atk" aria-label="โจมตี/ชาร์จ">
            <div class="aa-charge-ring" id="aa-charge-ring"></div>
            <img src="./assets/ui/attack.webp" alt="Attack">
          </button>
          <button type="button" class="aa-ctrl-btn aa-btn-dash" id="btn-act-dash" aria-label="Dash">
            <img src="./assets/ui/dash-btn.png" alt="Dash">
            <div class="aa-cd-mask" id="cd-dash" style="display:none;"></div>
          </button>
          <button type="button" class="aa-ctrl-btn aa-btn-jump" id="btn-act-jump" aria-label="Jump">
            <img src="./assets/ui/jump.webp" alt="Jump">
            <div class="aa-cd-mask" id="cd-jump" style="display:none;"></div>
          </button>
          <button type="button" class="aa-ctrl-btn aa-btn-stand" id="btn-act-stand" aria-label="ผู้พิทักษ์">
            <img src="./assets/ui/stand.webp" alt="Guardian">
            <div class="aa-cd-mask" id="cd-stand" style="display:none;"></div>
          </button>
          <button type="button" class="aa-ctrl-btn aa-btn-pet" id="btn-act-pet" aria-label="สัตว์เลี้ยง">
            <img src="${esc(hStats.pet?.img || "./assets/ui/btn20/pet.png")}" alt="Pet">
            <div class="aa-cd-mask" id="cd-pet" style="display:none;"></div>
          </button>
          <button type="button" class="aa-ctrl-btn aa-btn-item" id="btn-act-item" aria-label="ไอเทม">
            <img src="${esc(ITEM_CATALOG.find((x) => x.id === profile.quickItem)?.img || "./assets/ui/btn20/item.png")}" alt="Item">
            <span class="aa-mini-label" id="hud-item-qty">×${profile.items[profile.quickItem] || 0}</span>
          </button>
        </div>
      </div>
    </div>
  `;

  const canvas = root.querySelector("#aa-canvas");
  const ctx = canvas.getContext("2d");

  const hero = {
    x: mode === "pvp" ? WORLD_W / 2 - 260 : WORLD_W / 2,
    y: WORLD_H / 2,
    z: 0,
    vz: 0,
    vx: 0,
    vy: 0,
    facing: 1,
    hp: hStats.maxHp,
    maxHp: hStats.maxHp,
    sp: hStats.maxSp,
    maxSp: hStats.maxSp,
    atk: hStats.atk,
    def: hStats.def,
    speed: hStats.speed,
    crit: hStats.crit,
    atkRange: hStats.atkRange,
    visionRadius: hStats.visionRadius,
    hpRegen: hStats.hpRegen,
    spRegen: hStats.spRegen || 3.8,
    lifesteal: hStats.lifesteal || 0,
    expMult: hStats.expMult || 1.0,
    atkLine: hStats.atkLine,
    defLine: hStats.defLine,
    atkElement: hStats.atkElement,
    defElement: hStats.defElement,
    cls: hStats.cls,
    sheet: null,
    state: "idle",
    stateTimer: 0,
    animT: 0,
    atkCd: 0,
    dashCd: 0,
    dashTime: 0,
    dashDirX: 1,
    dashDirY: 0,
    jumpCd: 0,
    standCd: 0,
    petCd: 0,
    invuln: 0,
    atkBuffTimer: 0,
    defBuffTimer: 0,
    chargeHold: 0,
    isCharging: false,
  };

  battle = {
    mode,
    wave: 1,
    running: true,
    isNight: false,
    weather: initWeather,
    hero,
    guardian,
    guardianFx: null,
    ally: null,
    petFx: null,
    enemies: [],
    projectiles: [],
    telegraphs: [],
    loots: [],
    popups: [],
    slashFx: [],
    runCoins: 0,
    runTickets: 0,
    runDrops: [],
    kills: 0,
    score: 0,
    waveClearDelay: 0,
    spawnTimer: 0,
    elapsed: 0,
    nextBossKill: 32,
    dangerTier: 1,
    // Hit sparks particles & ambient motes
    particles: [],
    motes: Array.from({ length: 28 }, () => ({
      x: Math.random() * ARENA_W,
      y: Math.random() * ARENA_H,
      vx: -18 - Math.random() * 28,
      vy: 14 + Math.random() * 22,
      r: 1.5 + Math.random() * 2.5,
      a: 0.25 + Math.random() * 0.45,
    })),
    bannerTimer: 0,
    keys: {},
    joyX: 0,
    joyY: 0,
    lastTs: performance.now(),
    hitstop: 0,
    shake: 0,
  };

  // Load Hero & Guardian sprite sheets + preload 6x4 foot aura sheets
  loadSheet8x10(hero.cls.sheet, hero.cls.bgType).then((s) => { hero.sheet = s; });
  loadSheet8x10(`./assets/teachers/stands/sheets-8x10/${guardian.file}`, "white").then((s) => { battle.guardianSheet = s; });
  for (const ae of AURA_ELEMENTS) loadAura6x4(ae);

  // Spawn Co-op AI Ally if mode === "coop"
  if (mode === "coop") {
    const allyCls = HERO_CLASSES.find((c) => c.id !== hero.cls.id) || HERO_CLASSES[0];
    battle.ally = {
      x: hero.x - 90, y: hero.y + 40, facing: 1, hp: Math.round(hero.maxHp * 0.85), maxHp: Math.round(hero.maxHp * 0.85),
      atk: Math.round(hero.atk * 0.68), def: Math.round(hero.def * 0.75 + 2), speed: 205,
      atkRange: allyCls.atkRange, cls: allyCls, atkCd: 0.4, state: "idle", animT: 0, sheet: null,
    };
    loadSheet8x10(allyCls.sheet, allyCls.bgType).then((s) => { if (battle?.ally) battle.ally.sheet = s; });
  }

  const showBanner = (txt, isBoss = false) => {
    const el = root?.querySelector("#aa-wave-banner");
    if (!el) return;
    el.textContent = txt;
    el.classList.toggle("boss", isBoss);
    el.classList.add("show");
    battle.bannerTimer = 1.65;
  };

  const applyEnv = (isBossWave) => {
    if (isBossWave && battle.wave > 1) {
      const bgEl = root.querySelector("#aa-arena-bg");
      if (bgEl) bgEl.src = STAGE_BGS[Math.floor(Math.random() * STAGE_BGS.length)];
      battle.weather = WEATHER_LIST[Math.floor(Math.random() * WEATHER_LIST.length)];
      battle.isNight = Math.random() < 0.55;
    } else if (battle.mode === "boss") {
      battle.weather = WEATHER_LIST[Math.floor(Math.random() * WEATHER_LIST.length)];
      battle.isNight = Math.random() < 0.5;
    }
    const wl = root.querySelector("#aa-weather-layer");
    if (wl) {
      wl.style.backgroundImage = battle.weather.img ? `url("${battle.weather.img}")` : "none";
      wl.style.opacity = battle.weather.img ? "0.46" : "0";
    }
    root.querySelector("#aa-night-veil")?.classList.toggle("active", battle.isNight);
    const badge = root.querySelector("#hud-time-badge");
    if (badge) badge.textContent = `${battle.isNight ? "🌙 กลางคืน" : "☀️"} ${battle.weather.name}`;
    // Night darkness is now rendered as a smooth hero-centered spotlight on Canvas!
    root.querySelector("#aa-night-veil")?.classList.remove("active");
  };

  const spawnEnemy = (tpl, hpScale, atkScale, spawnX, spawnY, variantKey = "normal") => {
    const v = ENEMY_VARIANTS[variantKey] || ENEMY_VARIANTS.normal;
    const affix = variantKey === "elite" ? ELITE_AFFIXES[Math.floor(Math.random() * ELITE_AFFIXES.length)] : null;
    const displayName = affix ? `${v.label} · ${tpl.name} (${affix.name})` : v.label && tpl.role !== "boss" ? `${v.label} · ${tpl.name}` : tpl.name;
    const e = {
      id: tpl.id + "_" + Math.random().toString(36).slice(2, 7),
      tpl,
      name: displayName,
      x: spawnX,
      y: spawnY,
      z: 0,
      facing: -1,
      hp: Math.round(tpl.hp * hpScale * v.hpMult),
      maxHp: Math.round(tpl.hp * hpScale * v.hpMult),
      atk: Math.round(tpl.atk * atkScale * v.atkMult * (affix?.atkMult || 1) * (battle.isNight ? 1.2 : 1.0)),
      def: tpl.def + (affix?.defBonus || 0),
      speed: tpl.speed * (affix?.spdMult || 1),
      range: tpl.range,
      scale: (tpl.scale || 1) * v.scaleMult,
      variant: v,
      line: tpl.line || "normal",
      element: tpl.element || "",
      archetype: tpl.archetype || "melee",
      role: tpl.role || "mob",
      sheet: null,
      state: "idle",
      stateTimer: 0,
      animT: Math.random() * 5,
      atkCd: 0.7 + Math.random() * 0.7,
      chargeVx: 0,
      chargeVy: 0,
      chargeTime: 0,
      deadTimer: 0,
      isPvp: false,
    };
    loadSheet8x10(tpl.sheet, tpl.bgType || "white").then((s) => { e.sheet = s; });
    battle.enemies.push(e);
    return e;
  };

  const spawnWave = (w) => {
    battle.wave = w;
    const wavePill = root.querySelector("#hud-wave-pill");
    if (mode === "pvp") {
      // Spawn 1v1 Opponent Hero with random gear line + element!
      const oppCls = HERO_CLASSES[Math.floor(Math.random() * HERO_CLASSES.length)];
      const oppLine = ["normal", "cyber", "magic"][Math.floor(Math.random() * 3)];
      const oppEl = ["", "fire", "water", "earth", "wind", "light", "dark"][Math.floor(Math.random() * 7)];
      const oppScale = 0.92 + Math.random() * 0.22;
      const opp = spawnEnemy({
        id: "pvp_opp",
        name: `คู่ต่อสู้ (${oppCls.name} · ${LINES[oppLine].name}${ELEMENTS[oppEl].icon})`,
        sheet: oppCls.sheet,
        bgType: oppCls.bgType,
        line: oppLine,
        element: oppEl,
        archetype: oppCls.id === "archer" ? "ranged" : oppCls.id === "mage" ? "aoe" : oppCls.id === "tank" ? "charger" : "melee",
        hp: Math.round(hero.maxHp * 1.15 * oppScale),
        atk: Math.round(hero.atk * 0.72 * oppScale),
        def: Math.round(oppCls.def + hero.def * 0.45),
        speed: oppCls.speed * 0.74,
        range: oppCls.atkRange * 0.85,
        scale: 1.08,
        role: "boss",
      }, 1, 1, hero.x + 480, hero.y);
      opp.isPvp = true;
      showBanner(`🆚 PVP vs ${oppCls.name} (${LINES[oppLine].name})`, true);
      if (wavePill) { wavePill.textContent = `🆚 PVP 1 vs 1`; wavePill.classList.add("boss"); }
      return;
    }

    if (mode === "boss") {
      applyEnv(true);
      const bLvl = profile.bossLevel;
      const bosses = ENEMY_ROSTER.filter((e) => e.role === "boss");
      const pickBoss = bosses[(bLvl - 1) % bosses.length];
      spawnEnemy(pickBoss, 1 + (bLvl - 1) * 0.45, 1 + (bLvl - 1) * 0.25, hero.x + 420, hero.y, "boss");
      const escPool = ENEMY_ROSTER.filter((e) => e.role === "mob");
      for (let i = 0; i < 2; i++) {
        spawnEnemy(escPool[Math.floor(Math.random() * escPool.length)], 1 + (bLvl - 1) * 0.25, 1 + (bLvl - 1) * 0.15, hero.x + 340 + i * 70, hero.y - 110 + i * 220);
      }
      showBanner(`👑 ล่าบอส Lv.${bLvl} · ${pickBoss.name}`, true);
      if (wavePill) { wavePill.textContent = `👑 ล่าบอส Lv.${bLvl}`; wavePill.classList.add("boss"); }
      return;
    }

    // Solo / Co-op Endless Wave (NON-STOP!)
    const isBossWave = w % 3 === 0;
    applyEnv(isBossWave);
    const coopBoost = mode === "coop" ? 1.32 : 1.0;
    const hpScale = (1 + (w - 1) * 0.18) * coopBoost;
    const atkScale = 1 + (w - 1) * 0.11;
    const count = Math.min(9, 3 + Math.floor(w * 0.9) + (mode === "coop" ? 1 : 0));

    const mobPool = w <= 2
      ? ENEMY_ROSTER.filter((e) => e.role === "mob" && e.line === "normal")
      : ENEMY_ROSTER.filter((e) => e.role === "mob");
    const miniPool = ENEMY_ROSTER.filter((e) => e.role === "miniboss");
    const bossPool = ENEMY_ROSTER.filter((e) => e.role === "boss");

    for (let i = 0; i < count; i++) {
      const tpl = mobPool[Math.floor(Math.random() * mobPool.length)];
      const side = Math.random() < 0.72 ? 1 : -1;
      const sx = side > 0 ? WALK_RIGHT + 30 + Math.random() * 140 : WALK_LEFT - 30 - Math.random() * 120;
      const sy = WALK_TOP + 30 + Math.random() * (WALK_BOTTOM - WALK_TOP - 60);
      spawnEnemy(tpl, hpScale, atkScale, sx, sy);
    }
    if (isBossWave) {
      const bTpl = w >= 6 ? bossPool[Math.floor(w / 3) % bossPool.length] : miniPool[Math.floor(w / 3) % miniPool.length];
      spawnEnemy(bTpl, hpScale * 0.92, atkScale * 1.05, WALK_RIGHT + 80, 470);
      showBanner(`👑 BOSS WAVE ${w}!`, true);
      if (wavePill) { wavePill.textContent = `👑 WAVE ${w} (BOSS)`; wavePill.classList.add("boss"); }
    } else {
      showBanner(`🌊 WAVE ${w}`, false);
      if (wavePill) { wavePill.textContent = `🌊 WAVE ${w}`; wavePill.classList.remove("boss"); }
    }
  };

  const spawnSparks = (x, y, color = "#fde047", count = 8, speed = 180) => {
    if (!battle) return;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.85);
      battle.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        r: 2.5 + Math.random() * 3.5,
        color,
        life: 0.28 + Math.random() * 0.22,
        maxLife: 0.5,
      });
    }
  };

  const addPopup = (x, y, text, color = "#fff", size = 18) => {
    battle.popups.push({ x, y, text, color, size, life: 0.75, vy: -52 });
  };

  const getHeroVision = () => {
    const nightMult = battle.isNight ? 0.8 : 1.0;
    return hero.visionRadius * nightMult * (battle.weather?.visionMult || 1);
  };

  const findNearestEnemy = (fromX, fromY, maxDist = 9999) => {
    let best = null, bestD = maxDist;
    for (const e of battle.enemies) {
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.x - fromX, e.y - fromY);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  };

  const hurtEnemy = (e, rawDmg, srcEl, srcLine, isCrit = false, knockX = 0, knockY = 0) => {
    if (!e || e.hp <= 0) return;
    const mu = computeMatchup(srcEl, srcLine, e.element, e.line);
    const dmg = Math.max(4, Math.round((rawDmg * mu.mult - e.def) * (isCrit ? 1.55 : 1)));
    e.hp -= dmg;
    if (hero.lifesteal > 0 && hero.hp > 0) {
      hero.hp = Math.min(hero.maxHp, hero.hp + Math.max(1, Math.round(dmg * hero.lifesteal)));
    }
    e.x = Math.max(WALK_LEFT, Math.min(WALK_RIGHT, e.x + knockX));
    e.y = Math.max(WALK_TOP, Math.min(WALK_BOTTOM, e.y + knockY));
    e.state = "hurt";
    e.stateTimer = 0.22;
    if (Math.hypot(e.x - hero.x, e.y - hero.y) <= getHeroVision()) {
      const color = isCrit ? "#fde047" : mu.label === "win" ? "#f87171" : mu.label === "lose" ? "#cbd5e1" : "#ffffff";
      spawnSparks(e.x, e.y - 36 * e.scale, color, isCrit ? 12 : 6, isCrit ? 240 : 155);
      addPopup(e.x + (Math.random() - 0.5) * 20, e.y - 78 * e.scale, `${isCrit ? "CRIT " : ""}-${dmg}`, color, isCrit ? 22 : 17);
    }
    if (e.hp <= 0) {
      e.hp = 0;
      e.state = "dead";
      e.deadTimer = 0.9;
      onEnemyKill(e);
    }
  };

  const hurtHero = (rawDmg, srcEl, srcLine, kbX = 0) => {
    if (hero.invuln > 0 || hero.dashTime > 0 || hero.hp <= 0) return;
    const mu = computeMatchup(srcEl, srcLine, hero.defElement, hero.defLine);
    const defBonus = hero.defBuffTimer > 0 ? 10 : 0;
    const dmg = Math.max(3, Math.round(rawDmg * mu.mult - (hero.def + defBonus)));
    hero.hp = Math.max(0, hero.hp - dmg);
    hero.invuln = 0.35;
    hero.state = "hurt";
    hero.stateTimer = 0.24;
    hero.x = Math.max(WALK_LEFT, Math.min(WALK_RIGHT, hero.x + kbX));
    battle.shake = 6;
    addPopup(hero.x, hero.y - 84, `-${dmg}`, "#fca5a5", 20);
    if (hero.hp <= 0) {
      hero.state = "dead";
      finishBattle(false);
    }
  };

  const onEnemyKill = (e) => {
    battle.kills++;
    if (mode === "solo" || mode === "coop") {
      const wp = root.querySelector("#hud-wave-pill");
      if (wp) wp.textContent = `♾️ LV.${battle.dangerTier} · สังหาร ${battle.kills}`;
    }
    const mult = mode === "coop" ? 1.4 : mode === "boss" ? 1.6 : 1.0;
    const vCoin = e.variant?.coinMult || 1.0;
    const vExp = e.variant?.expMult || 1.0;
    const baseCoin = e.role === "boss" ? 160 : e.role === "miniboss" ? 65 : 22;
    const coins = Math.round(baseCoin * mult * vCoin);
    const expGain = Math.round((e.role === "boss" ? 120 : e.role === "miniboss" ? 55 : 22) * mult * vExp * (hero.expMult || 1));
    battle.score += Math.round((e.role === "boss" ? 280 : e.role === "miniboss" ? 120 : 40) * vCoin);
    // Diablo 2–style live EXP & Level Up!
    profile.exp = (profile.exp || 0) + expGain;
    let need = getExpForNextLevel(profile.level || 1);
    while (profile.exp >= need) {
      profile.exp -= need;
      profile.level = (profile.level || 1) + 1;
      hero.maxHp += 18; hero.hp = hero.maxHp;
      hero.maxSp += 6; hero.sp = hero.maxSp;
      hero.atk += 3;
      if (profile.level % 2 === 0) hero.def += 1;
      battle.slashFx.push({ x: hero.x, y: hero.y - 34, r: 120, color: "#fde047", life: 0.45, maxLife: 0.45 });
      spawnSparks(hero.x, hero.y - 40, "#fde047", 20, 260);
      showBanner(`⬆️ LEVEL UP! Lv.${profile.level}`, false);
      saveProfile();
      need = getExpForNextLevel(profile.level);
    }
    battle.loots.push({ x: e.x, y: e.y, type: "coin", val: coins, life: 30 });
    if (Math.random() < (e.role === "boss" ? 1 : 0.25)) {
      battle.loots.push({ x: e.x + 18, y: e.y + 8, type: "hp", val: Math.round(hero.maxHp * 0.14), life: 30 });
    }
    if (e.role === "boss" && (mode === "boss" || Math.random() < 0.7)) {
      battle.loots.push({ x: e.x - 20, y: e.y + 6, type: "ticket", val: 1, life: 30 });
    }
    const dropped = rollDrop(mode, battle.wave, e.role);
    if (dropped) {
      battle.loots.push({ x: e.x + (Math.random() - 0.5) * 28, y: e.y - 8, type: "gear", gear: dropped, life: 35 });
    }
  };

  const collectLoot = (l) => {
    if (l.type === "coin") {
      battle.runCoins += l.val;
      addPopup(hero.x, hero.y - 98, `+${l.val}💰`, "#fde047", 15);
    } else if (l.type === "hp") {
      hero.hp = Math.min(hero.maxHp, hero.hp + l.val);
      addPopup(hero.x, hero.y - 98, `+${l.val} HP`, "#4ade80", 15);
    } else if (l.type === "ticket") {
      battle.runTickets += l.val;
      addPopup(hero.x, hero.y - 108, `+${l.val}🎟️ ตั๋วตีบวก!`, "#e879f9", 16);
    } else if (l.type === "gear" && l.gear) {
      battle.runDrops.push(l.gear);
      addPopup(hero.x, hero.y - 114, `🎁 ${l.gear.name}`, TIER_COLORS[l.gear.tier]?.text || "#fde047", 15);
    }
  };

  const performAttack = (chargeRatio = 0) => {
    if (!battle?.running || hero.hp <= 0 || hero.atkCd > 0) return;
    const charged = chargeRatio >= 0.35;
    const dmgMult = charged
      ? (hero.cls.id === "mage" ? (1.65 + chargeRatio * 1.25) : (1.45 + chargeRatio * 1.15))
      : 1.0;
    const atkBuff = hero.atkBuffTimer > 0 ? 1.25 : 1.0;
    const isCrit = Math.random() < (hero.crit + (charged ? 0.15 : 0));
    const dmg = hero.atk * dmgMult * atkBuff;

    // Auto-aim nearest visible enemy within wide lock range
    const vis = getHeroVision();
    const target = findNearestEnemy(hero.x, hero.y, Math.max(hero.atkRange + 60, vis));
    let dx = hero.facing, dy = 0;
    if (target) {
      const len = Math.hypot(target.x - hero.x, target.y - hero.y) || 1;
      dx = (target.x - hero.x) / len;
      dy = (target.y - hero.y) / len;
      hero.facing = dx >= 0 ? 1 : -1;
    }

    hero.atkCd = charged ? hero.cls.atkCooldown * 1.2 : hero.cls.atkCooldown;
    hero.state = charged ? "skill" : "attack";
    hero.stateTimer = charged ? 0.32 : 0.22;
    hero.sp = Math.min(hero.maxSp, hero.sp + (charged ? 8 : 5));

    if (hero.cls.projectileSpeed > 0) {
      const sp = hero.cls.projectileSpeed * (charged ? 1.2 : 1);
      battle.projectiles.push({
        from: "player",
        x: hero.x + dx * 28,
        y: hero.y - 38 + dy * 14,
        vx: dx * sp,
        vy: dy * sp,
        dmg,
        isCrit,
        el: hero.atkElement,
        line: hero.atkLine,
        radius: charged ? (hero.cls.id === "mage" ? 26 : 16) : 11,
        pierce: charged && hero.cls.id === "archer" ? 3 : 1,
        hitIds: new Set(),
        color: charged ? "#fde047" : (ELEMENTS[hero.atkElement]?.color || hero.cls.color),
        life: Math.max(0.45, (hero.atkRange * (charged ? 1.25 : 1)) / sp),
      });
    } else {
      // Melee (Tank / Fighter) — slight forward lunge + arc slash VFX!
      const lunge = charged ? 72 : 16;
      hero.x = Math.max(WALK_LEFT, Math.min(WALK_RIGHT, hero.x + dx * lunge));
      hero.y = Math.max(WALK_TOP, Math.min(WALK_BOTTOM, hero.y + dy * lunge * 0.6));
      const range = hero.atkRange * (charged ? 1.4 : 1);
      battle.slashFx.push({ x: hero.x + dx * 34, y: hero.y - 38, r: range * 0.72, color: charged ? "#fde047" : hero.cls.color, life: 0.18, maxLife: 0.18 });
      for (const e of battle.enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - hero.x, e.y - hero.y) <= range + 22 * e.scale) {
          hurtEnemy(e, dmg, hero.atkElement, hero.atkLine, isCrit, dx * (charged ? 36 : 14), dy * 8);
        }
      }
    }
  };

  const triggerDash = () => {
    if (!battle?.running || hero.dashCd > 0 || hero.hp <= 0) return;
    let dx = battle.joyX, dy = battle.joyY;
    if (battle.keys.w || battle.keys.arrowup) dy -= 1;
    if (battle.keys.s || battle.keys.arrowdown) dy += 1;
    if (battle.keys.a || battle.keys.arrowleft) dx -= 1;
    if (battle.keys.d || battle.keys.arrowright) dx += 1;
    if (Math.abs(dx) < 0.1 && Math.abs(dy) < 0.1) { dx = hero.facing; dy = 0; }
    const len = Math.hypot(dx, dy) || 1;
    hero.dashDirX = dx / len;
    hero.dashDirY = dy / len;
    hero.dashTime = 0.2;
    hero.dashCd = 2.2;
    hero.invuln = 0.28;
    hero.state = "dash";
    hero.stateTimer = 0.24;
  };

  const triggerJump = () => {
    if (!battle?.running || hero.jumpCd > 0 || hero.z > 0 || hero.hp <= 0) return;
    hero.vz = 420;
    hero.jumpCd = 1.1;
    hero.state = "jump";
    hero.stateTimer = 0.38;
  };

  const triggerGuardian = () => {
    if (!battle?.running || hero.standCd > 0 || hero.hp <= 0) return;
    if (hero.sp < guardian.spCost) { showToast(`SP ไม่พอ (ต้องใช้ ${guardian.spCost})`); return; }
    hero.sp -= guardian.spCost;
    hero.standCd = 8.0;
    hero.state = "skill";
    hero.stateTimer = 0.45;
    battle.guardianFx = { x: hero.x - hero.facing * 52, y: hero.y, life: 1.15, maxLife: 1.15, r: guardian.radius, color: guardian.color };
    battle.shake = 10;
    if (guardian.healPct) {
      const h = Math.round(hero.maxHp * guardian.healPct);
      hero.hp = Math.min(hero.maxHp, hero.hp + h);
      addPopup(hero.x, hero.y - 96, `+${h} HP`, "#4ade80", 18);
    }
    const gDmg = guardian.power + hero.atk * 1.3;
    for (const e of battle.enemies) {
      if (e.hp <= 0) continue;
      if (Math.hypot(e.x - hero.x, e.y - hero.y) <= guardian.radius) {
        hurtEnemy(e, gDmg, hero.atkElement, hero.atkLine, true, (e.x >= hero.x ? 1 : -1) * 32, 0);
      }
    }
    showBanner(`🛡️ ${guardian.name}: ${guardian.skill}!`, false);
  };

  const triggerPet = () => {
    const pet = hStats.pet;
    if (!battle?.running || !pet || hero.petCd > 0 || hero.hp <= 0) return;
    hero.petCd = pet.cd || 9;
    battle.petFx = { x: hero.x + hero.facing * 44, y: hero.y - 16, life: 1.1, img: loadSimpleImg(pet.img) };
    if (pet.healPct) {
      const h = Math.round(hero.maxHp * pet.healPct);
      hero.hp = Math.min(hero.maxHp, hero.hp + h);
      addPopup(hero.x, hero.y - 94, `🐾 +${h} HP`, "#4ade80", 17);
    }
    if (pet.spRestore) {
      hero.sp = Math.min(hero.maxSp, hero.sp + pet.spRestore);
      addPopup(hero.x, hero.y - 110, `🐾 +${pet.spRestore} SP`, "#38bdf8", 16);
    }
    if (pet.defBuff) hero.defBuffTimer = 6.0;
    if (pet.power > 0) {
      const range = pet.mode === "aoe" ? 210 : 300;
      const targets = pet.mode === "aoe"
        ? battle.enemies.filter((e) => e.hp > 0 && Math.hypot(e.x - hero.x, e.y - hero.y) <= range)
        : [findNearestEnemy(hero.x, hero.y, range)].filter(Boolean);
      for (const t of targets) {
        hurtEnemy(t, pet.power + hero.atk * 0.65, hero.atkElement, pet.line || hero.atkLine, false, 10, 0);
      }
    }
  };

  const triggerItem = () => {
    if (!battle?.running || hero.hp <= 0) return;
    const id = profile.quickItem;
    const it = ITEM_CATALOG.find((x) => x.id === id);
    if (!it || (profile.items[id] || 0) <= 0) { showToast("ไอเทมหมดแล้ว — ซื้อได้ที่สหกรณ์"); return; }
    profile.items[id]--;
    saveProfile();
    if (it.healPct) {
      const h = Math.round(hero.maxHp * it.healPct);
      hero.hp = Math.min(hero.maxHp, hero.hp + h);
      addPopup(hero.x, hero.y - 96, `🧪 +${h} HP`, "#4ade80", 18);
    }
    if (it.spRestore) hero.sp = Math.min(hero.maxSp, hero.sp + it.spRestore);
    if (it.atkBuffSec) hero.atkBuffTimer = it.atkBuffSec;
    if (it.resetDash) hero.dashCd = 0;
    const qEl = root.querySelector("#hud-item-qty");
    if (qEl) qEl.textContent = `×${profile.items[id] || 0}`;
  };

  const finishBattle = (victory, retreated = false) => {
    if (!battle || !battle.running) return;
    battle.running = false;
    // Magnet remaining coins/drops on retreat or win
    if (victory) {
      for (const l of battle.loots) collectLoot(l);
      battle.loots = [];
    }
    // Partial consolation in Boss Hunt on loss based on boss HP damaged!
    if (!victory && !retreated && mode === "boss") {
      const b = battle.enemies.find((e) => e.role === "boss");
      if (b) {
        const pct = Math.max(0.15, 1 - b.hp / Math.max(1, b.maxHp));
        battle.runCoins += Math.round(140 * pct);
      }
    }
    if (victory && mode === "boss") {
      profile.bossLevel++;
      profile.wins.boss = (profile.wins.boss || 0) + 1;
      battle.runTickets += 1;
    }
    if (victory && mode === "pvp") {
      profile.wins.pvp = (profile.wins.pvp || 0) + 1;
      battle.runCoins += 150;
      battle.score += 220;
    }
    profile.coins += battle.runCoins;
    profile.tickets += battle.runTickets;
    for (const g of battle.runDrops) {
      const inst = createGearInstance(g.id, true);
      if (inst) {
        profile.gearBag.push(inst);
        unreadDrop = true;
      }
    }
    recordLb(mode, battle.score, battle.wave);

    const stage = root.querySelector("#aa-arena-stage");
    if (!stage) return;
    const modal = document.createElement("div");
    modal.className = "aa-modal-bg";
    modal.innerHTML = `
      <div class="aa-wood-panel aa-modal" data-ui-win="result">
        <h2 style="margin:0;color:${victory ? "#fde047" : "#fca5a5"};font-size:22px;">
          ${victory ? (mode === "pvp" ? "🏆 ชนะ PVP 1v1!" : `🏆 ชนะ${MODE_META[mode].name}!`) : retreated ? "🚪 ถอนตัวกลับสหกรณ์" : `💀 พ่ายแพ้ที่ WAVE ${battle.wave}`}
        </h2>
        <div style="font-size:13px;font-weight:800;color:#fef3c7;">
          กำจัด ${battle.kills} ตัว · คะแนน ${battle.score} · +${battle.runCoins} 💰${battle.runTickets ? ` · +${battle.runTickets} 🎟️` : ""}
        </div>
        ${battle.runDrops.length ? `
          <div class="aa-drop-chips">
            ${battle.runDrops.map((g) => `<span class="aa-drop-chip" style="border-color:${TIER_COLORS[g.tier].border};"><img src="${esc(g.img)}" alt="">${esc(g.name)}</span>`).join("")}
          </div>
        ` : `<div style="font-size:11px;color:#cbd5e1;">นำเงินกลับไปตีบวกอาวุธ/เกราะที่สหกรณ์แล้วลุยใหม่ได้เลย!</div>`}
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:4px;">
          <button type="button" id="res-coop" class="aa-img-btn aa-btn-green" style="height:44px;padding:0 22px;">🏫 กลับสหกรณ์ (อัปของ!)</button>
          <button type="button" id="res-retry" class="aa-img-btn aa-btn-yellow" style="height:44px;padding:0 18px;">🔄 สู้ใหม่ทันที</button>
        </div>
      </div>
    `;
    stage.appendChild(modal);
    modal.querySelector("#res-coop").onclick = () => {
      if (canAnyUpgrade() || unreadDrop) prepTab = "gear";
      renderPrepHub();
    };
    modal.querySelector("#res-retry").onclick = () => startArena(mode);
  };

  /* ---- Input Wiring (Touch Virtual Joystick + Keyboard WASD/J/Shift/Space/U/I/O) ---- */
  const joyEl = root.querySelector("#aa-joy");
  const thumbEl = root.querySelector("#aa-joy-thumb");
  let joyPid = null;
  const updateJoy = (clientX, clientY) => {
    const r = joyEl.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const maxR = r.width * 0.36;
    let dx = clientX - cx, dy = clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
    battle.joyX = dx / maxR;
    battle.joyY = dy / maxR;
    thumbEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  };
  const resetJoy = () => {
    joyPid = null;
    if (battle) { battle.joyX = 0; battle.joyY = 0; }
    thumbEl.style.transform = "translate(-50%, -50%)";
  };
  joyEl.addEventListener("pointerdown", (e) => { joyPid = e.pointerId; joyEl.setPointerCapture(e.pointerId); updateJoy(e.clientX, e.clientY); });
  joyEl.addEventListener("pointermove", (e) => { if (e.pointerId === joyPid) updateJoy(e.clientX, e.clientY); });
  joyEl.addEventListener("pointerup", resetJoy);
  joyEl.addEventListener("pointercancel", resetJoy);

  const atkBtn = root.querySelector("#btn-act-atk");
  const startCharge = (e) => {
    e?.preventDefault();
    if (!battle) return;
    if (e?.pointerId != null) { try { atkBtn.setPointerCapture(e.pointerId); } catch {} }
    hero.isCharging = true;
    hero.chargeHold = 0;
  };
  const releaseCharge = (e) => {
    e?.preventDefault();
    if (!battle || !hero.isCharging) return;
    const ratio = Math.min(1, hero.chargeHold / 0.85);
    hero.isCharging = false;
    hero.chargeHold = 0;
    performAttack(ratio);
  };
  atkBtn.addEventListener("pointerdown", startCharge);
  atkBtn.addEventListener("pointerup", releaseCharge);
  atkBtn.addEventListener("pointercancel", releaseCharge);

  root.querySelector("#btn-act-dash").onclick = triggerDash;
  root.querySelector("#btn-act-jump").onclick = triggerJump;
  root.querySelector("#btn-act-stand").onclick = triggerGuardian;
  root.querySelector("#btn-act-pet").onclick = triggerPet;
  root.querySelector("#btn-act-item").onclick = triggerItem;
  root.querySelector("#aa-btn-exit").onclick = () => finishBattle(false, true);

  const onKeyDown = (e) => {
    if (!battle?.running) return;
    const k = e.key.toLowerCase();
    battle.keys[k] = true;
    if (k === "j" && !e.repeat) startCharge();
    if (k === "shift" || k === "k") triggerDash();
    if (k === " " || k === "l") triggerJump();
    if (k === "u" || k === "1") triggerGuardian();
    if (k === "i" || k === "2") triggerPet();
    if (k === "o" || k === "3") triggerItem();
  };
  const onKeyUp = (e) => {
    if (!battle) return;
    const k = e.key.toLowerCase();
    battle.keys[k] = false;
    if (k === "j") releaseCharge();
  };
  const onBlur = () => {
    if (!battle) return;
    battle.keys = {};
    hero.isCharging = false;
    hero.chargeHold = 0;
  };
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  activeCleanup = () => {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
  };

  /* ---- Update & Render Loop (60 FPS) ---- */
  spawnWave(1);

  const drawUnit = (u, scaleExtra = 1) => {
    const s = u.sheet;
    const row = ROW_MAP[u.state] ?? 0;
    const frames = s?.framesByRow?.[row]?.length ? s.framesByRow[row] : s?.framesByRow?.[0];
    const frame = frames?.length ? frames[Math.floor(u.animT * (u.state === "run" || u.state === "dash" ? 13 : 9)) % frames.length] : null;
    const sc = (u.scale || 1) * scaleExtra;
    const drawY = u.y - (u.z || 0);

    // Champion / Elite / Boss ground aura ring
    if (u !== hero && u.variant?.aura && u.hp > 0) {
      ctx.save();
      ctx.strokeStyle = u.variant.aura;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(u.x, u.y + 4, 38 * sc, 14 * sc, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Ground shadow
    ctx.fillStyle = "rgba(0,0,0,0.34)";
    ctx.beginPath();
    ctx.ellipse(u.x, u.y + 4, 28 * sc, 10 * sc, 0, 0, Math.PI * 2);
    ctx.fill();

    // Foot Aura Ring (Row 1 of 6x4 sheet) during idle / walk / run / jump / dash
    const uEl = u.atkElement || u.element || u.defElement || "";
    const auraSheet = auraCache.get(uEl);
    if (auraSheet && u.hp > 0) {
      const r0 = auraSheet.rowsOut[0];
      const fIdx = Math.floor(u.animT * (u.state === "run" || u.state === "dash" ? 11 : 7)) % r0.length;
      const af = r0[fIdx];
      const aw = 112 * sc;
      const ah = aw * (auraSheet.h / auraSheet.w);
      ctx.save();
      ctx.globalAlpha = u.state === "idle" ? 0.68 : 0.92;
      ctx.drawImage(af, u.x - aw / 2, drawY - ah * 0.56 + 6, aw, ah);
      ctx.restore();
    }

    // Charge Aura Pillar (Row 2 of 6x4 sheet) when Hero holds Attack to charge
    if (u === hero && hero.isCharging && auraSheet) {
      const r1 = auraSheet.rowsOut[1];
      const af1 = r1[Math.floor(u.animT * 10) % r1.length];
      const pw = 132 * sc;
      const ph = pw * (auraSheet.h / auraSheet.w);
      ctx.save();
      ctx.globalAlpha = Math.min(0.95, 0.45 + hero.chargeHold * 0.5);
      ctx.drawImage(af1, u.x - pw / 2, drawY - ph + 16, pw, ph);
      ctx.restore();
    }

    if (frame) {
      ctx.save();
      if (u.variant?.filter && u.variant.filter !== "none") ctx.filter = u.variant.filter;
      ctx.translate(u.x, drawY);
      ctx.scale(u.facing >= 0 ? sc : -sc, sc);
      ctx.drawImage(frame, -s.w / 2, -s.h + 14);
      ctx.restore();
    } else {
      // Fallback silhouette while sheet loads
      ctx.fillStyle = u === hero ? hero.cls.color : "#ef4444";
      ctx.fillRect(u.x - 18 * sc, drawY - 68 * sc, 36 * sc, 68 * sc);
    }
  };

  const loop = (ts) => {
    if (!battle || !document.body.contains(canvas)) {
      if (activeCleanup) { activeCleanup(); activeCleanup = null; }
      return;
    }
    const dt = Math.min(0.05, (ts - battle.lastTs) / 1000);
    battle.lastTs = ts;

    if (battle.running) {
      // Cooldowns & timers
      hero.atkCd = Math.max(0, hero.atkCd - dt);
      hero.dashCd = Math.max(0, hero.dashCd - dt);
      hero.jumpCd = Math.max(0, hero.jumpCd - dt);
      hero.standCd = Math.max(0, hero.standCd - dt);
      hero.petCd = Math.max(0, hero.petCd - dt);
      hero.invuln = Math.max(0, hero.invuln - dt);
      hero.atkBuffTimer = Math.max(0, hero.atkBuffTimer - dt);
      hero.defBuffTimer = Math.max(0, hero.defBuffTimer - dt);
      hero.stateTimer = Math.max(0, hero.stateTimer - dt);
      hero.sp = Math.min(hero.maxSp, hero.sp + dt * (hero.spRegen || 3.8));
      if (hero.hpRegen > 0 && hero.hp > 0) hero.hp = Math.min(hero.maxHp, hero.hp + hero.hpRegen * dt);
      if (hero.isCharging) hero.chargeHold = Math.min(1.0, hero.chargeHold + dt);

      if (battle.bannerTimer > 0) {
        battle.bannerTimer -= dt;
        if (battle.bannerTimer <= 0) root.querySelector("#aa-wave-banner")?.classList.remove("show");
      }

      // Hero movement (Joystick + WASD)
      let mx = battle.joyX, my = battle.joyY;
      if (battle.keys.w || battle.keys.arrowup) my -= 1;
      if (battle.keys.s || battle.keys.arrowdown) my += 1;
      if (battle.keys.a || battle.keys.arrowleft) mx -= 1;
      if (battle.keys.d || battle.keys.arrowright) mx += 1;
      const mlen = Math.hypot(mx, my);
      if (mlen > 1) { mx /= mlen; my /= mlen; }

      const wSpd = battle.weather?.spdMult || 1;
      if (hero.dashTime > 0) {
        hero.dashTime -= dt;
        hero.x += hero.dashDirX * 640 * dt;
        hero.y += hero.dashDirY * 440 * dt;
      } else {
        const moveSlow = hero.isCharging ? 0.68 : 1.0;
        hero.x += mx * hero.speed * wSpd * moveSlow * dt;
        hero.y += my * hero.speed * 0.78 * wSpd * moveSlow * dt;
        if (Math.abs(mx) > 0.08) hero.facing = mx >= 0 ? 1 : -1;
      }
      hero.x = Math.max(WALK_LEFT, Math.min(WALK_RIGHT, hero.x));
      hero.y = Math.max(WALK_TOP, Math.min(WALK_BOTTOM, hero.y));

      // Jump physics
      if (hero.z > 0 || hero.vz !== 0) {
        hero.z += hero.vz * dt;
        hero.vz -= 1280 * dt;
        if (hero.z <= 0) { hero.z = 0; hero.vz = 0; }
      }
      if (hero.stateTimer <= 0 && hero.dashTime <= 0 && hero.z <= 0) {
        hero.state = mlen > 0.12 ? "run" : "idle";
      }
      hero.animT += dt;

      // Co-op AI Ally (respects hero vision radius so it never leaks hidden enemies!)
      if (battle.ally && battle.ally.hp > 0) {
        const a = battle.ally;
        a.animT += dt;
        a.atkCd = Math.max(0, a.atkCd - dt);
        const t = findNearestEnemy(hero.x, hero.y, getHeroVision());
        if (t) {
          const dx = t.x - a.x, dy = t.y - a.y, d = Math.hypot(dx, dy) || 1;
          a.facing = dx >= 0 ? 1 : -1;
          if (d > a.atkRange * 0.85) {
            a.x += (dx / d) * a.speed * dt;
            a.y += (dy / d) * a.speed * 0.78 * dt;
            a.state = "run";
          } else if (a.atkCd <= 0) {
            a.atkCd = 0.65;
            a.state = "attack";
            hurtEnemy(t, a.atk, "", "normal", false, a.facing * 8, 0);
          }
        }
      }

      // Enemies AI (4 archetypes: melee | ranged | aoe | charger)
      for (let i = battle.enemies.length - 1; i >= 0; i--) {
        const e = battle.enemies[i];
        e.animT += dt;
        if (e.hp <= 0) {
          e.deadTimer -= dt;
          if (e.deadTimer <= 0) battle.enemies.splice(i, 1);
          continue;
        }
        e.stateTimer = Math.max(0, e.stateTimer - dt);
        e.atkCd = Math.max(0, e.atkCd - dt);

        if (e.chargeTime > 0) {
          e.chargeTime -= dt;
          e.x = Math.max(WALK_LEFT, Math.min(WALK_RIGHT, e.x + e.chargeVx * dt));
          e.y = Math.max(WALK_TOP, Math.min(WALK_BOTTOM, e.y + e.chargeVy * dt));
          e.state = "dash";
          if (hero.z < 34 && Math.hypot(e.x - hero.x, e.y - hero.y) < 42 * e.scale) {
            hurtHero(e.atk * 1.2, e.element, e.line, e.chargeVx >= 0 ? 28 : -28);
          }
          continue;
        }

        const dx = hero.x - e.x, dy = hero.y - e.y, d = Math.hypot(dx, dy) || 1;
        e.facing = dx >= 0 ? 1 : -1;

        if (d > e.range) {
          e.x += (dx / d) * e.speed * dt;
          e.y += (dy / d) * e.speed * 0.78 * dt;
          if (e.stateTimer <= 0) e.state = "walk";
        } else if (e.atkCd <= 0) {
          if (e.archetype === "melee") {
            e.atkCd = 1.25;
            e.state = "attack"; e.stateTimer = 0.3;
            if (hero.z < 30 && d <= e.range + 24) hurtHero(e.atk, e.element, e.line, e.facing * 20);
          } else if (e.archetype === "ranged") {
            e.atkCd = 1.9;
            e.state = "attack"; e.stateTimer = 0.3;
            battle.projectiles.push({
              from: "enemy",
              x: e.x + e.facing * 24, y: e.y - 36,
              vx: (dx / d) * 300, vy: (dy / d) * 300,
              dmg: e.atk, el: e.element, line: e.line, radius: 10,
              pierce: 1, hitIds: new Set(), color: "#fb7185", life: 2.2, owner: e,
            });
          } else if (e.archetype === "aoe") {
            e.atkCd = 2.8;
            e.state = "skill"; e.stateTimer = 0.55;
            battle.telegraphs.push({ type: "circle", x: hero.x, y: hero.y, r: e.role === "boss" ? 115 : 85, t: 0.78, maxT: 0.78, dmg: e.atk * 1.2, el: e.element, line: e.line, owner: e });
          } else if (e.archetype === "charger") {
            e.atkCd = 2.9;
            e.state = "skill"; e.stateTimer = 0.45;
            battle.telegraphs.push({ type: "line", x: e.x, y: e.y, dx: dx / d, dy: dy / d, len: 290, t: 0.65, maxT: 0.65, dmg: e.atk * 1.2, el: e.element, line: e.line, owner: e });
          }
        } else if (e.stateTimer <= 0) {
          e.state = "idle";
        }
      }

      // Telegraphs (strict Fog of War applies during render!)
      for (let i = battle.telegraphs.length - 1; i >= 0; i--) {
        const tg = battle.telegraphs[i];
        tg.t -= dt;
        if (tg.t <= 0) {
          if (tg.type === "circle") {
            battle.slashFx.push({ x: tg.x, y: tg.y, r: tg.r, color: "#ef4444", life: 0.28, maxLife: 0.28 });
            if (hero.z < 36 && Math.hypot(hero.x - tg.x, hero.y - tg.y) <= tg.r) {
              hurtHero(tg.dmg, tg.el, tg.line, 0);
            }
          } else if (tg.type === "line" && tg.owner && tg.owner.hp > 0) {
            tg.owner.chargeVx = tg.dx * 540;
            tg.owner.chargeVy = tg.dy * 420;
            tg.owner.chargeTime = 0.46;
          }
          battle.telegraphs.splice(i, 1);
        }
      }

      // Projectiles
      for (let i = battle.projectiles.length - 1; i >= 0; i--) {
        const pr = battle.projectiles[i];
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.life -= dt;
        if (pr.life <= 0) { battle.projectiles.splice(i, 1); continue; }
        if (pr.from === "player") {
          for (const e of battle.enemies) {
            if (e.hp <= 0 || pr.hitIds.has(e.id)) continue;
            if (Math.hypot(e.x - pr.x, (e.y - 36) - pr.y) <= pr.radius + 28 * e.scale) {
              pr.hitIds.add(e.id);
              hurtEnemy(e, pr.dmg, pr.el, pr.line, pr.isCrit, Math.sign(pr.vx) * 14, 0);
              pr.pierce--;
              if (pr.pierce <= 0) { battle.projectiles.splice(i, 1); break; }
            }
          }
        } else {
          if (hero.z < 36 && Math.hypot(hero.x - pr.x, (hero.y - 36) - pr.y) <= pr.radius + 24) {
            hurtHero(pr.dmg, pr.el, pr.line, Math.sign(pr.vx) * 14);
            battle.projectiles.splice(i, 1);
          }
        }
      }

      // Loot pickup + magnet
      for (let i = battle.loots.length - 1; i >= 0; i--) {
        const l = battle.loots[i];
        const d = Math.hypot(hero.x - l.x, hero.y - l.y);
        if (d < 130) {
          l.x += ((hero.x - l.x) / (d || 1)) * 340 * dt;
          l.y += ((hero.y - l.y) / (d || 1)) * 340 * dt;
        }
        if (d < 34) { collectLoot(l); battle.loots.splice(i, 1); }
      }

      // FX updates
      if (battle.guardianFx) { battle.guardianFx.life -= dt; if (battle.guardianFx.life <= 0) battle.guardianFx = null; }
      if (battle.petFx) { battle.petFx.life -= dt; if (battle.petFx.life <= 0) battle.petFx = null; }
      for (let i = battle.slashFx.length - 1; i >= 0; i--) { battle.slashFx[i].life -= dt; if (battle.slashFx[i].life <= 0) battle.slashFx.splice(i, 1); }
      for (let i = battle.particles.length - 1; i >= 0; i--) {
        const pt = battle.particles[i];
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 320 * dt; pt.life -= dt;
        if (pt.life <= 0) battle.particles.splice(i, 1);
      }
      for (const m of battle.motes) {
        m.x += m.vx * dt; m.y += m.vy * dt;
        if (m.x < -10) m.x = ARENA_W + 10;
        if (m.y > ARENA_H + 10) m.y = -10;
      }
      for (let i = battle.popups.length - 1; i >= 0; i--) {
        battle.popups[i].y += battle.popups[i].vy * dt;
        battle.popups[i].life -= dt;
        if (battle.popups[i].life <= 0) battle.popups.splice(i, 1);
      }

      // Continuous Endless Streaming (NO pause between waves!)
      if (mode === "boss" || mode === "pvp") {
        if (battle.enemies.filter((e) => e.hp > 0).length === 0) finishBattle(true);
      } else {
        battle.elapsed += dt;
        const newTier = 1 + Math.floor(battle.kills / 12);
        if (newTier > battle.dangerTier) {
          battle.dangerTier = newTier;
          battle.wave = newTier;
          const wavePill = root.querySelector("#hud-wave-pill");
          if (wavePill) wavePill.textContent = `♾️ LV.${newTier} · สังหาร ${battle.kills}`;
          if (newTier % 3 === 0) applyEnv(true);
        }
        const aliveCount = battle.enemies.filter((e) => e.hp > 0).length;
        const targetAlive = Math.min(13, 4 + Math.floor(battle.dangerTier * 0.85) + (mode === "coop" ? 1 : 0));
        battle.spawnTimer -= dt;
        if (aliveCount < targetAlive && battle.spawnTimer <= 0) {
          battle.spawnTimer = Math.max(0.55, 1.65 - battle.dangerTier * 0.08);
          const coopBoost = mode === "coop" ? 1.3 : 1.0;
          const hpScale = (1 + (battle.dangerTier - 1) * 0.16) * coopBoost;
          const atkScale = 1 + (battle.dangerTier - 1) * 0.1;
          const pool = battle.dangerTier <= 1
            ? ENEMY_ROSTER.filter((e) => e.role === "mob" && e.line === "normal")
            : ENEMY_ROSTER.filter((e) => e.role === "mob");
          const tpl = pool[Math.floor(Math.random() * pool.length)];
          const ang = Math.random() * Math.PI * 2;
          const dist = Math.max(hero.visionRadius + 90, 420) + Math.random() * 140;
          const sx = Math.max(WALK_LEFT + 20, Math.min(WALK_RIGHT - 20, hero.x + Math.cos(ang) * dist));
          const sy = Math.max(WALK_TOP + 20, Math.min(WALK_BOTTOM - 20, hero.y + Math.sin(ang) * dist * 0.72));
          const vr = Math.random();
          const vKey = battle.dangerTier >= 2 && vr > 0.88 ? "elite" : vr > 0.7 ? "champion" : "normal";
          spawnEnemy(tpl, hpScale, atkScale, sx, sy, vKey);
        }
        // Periodic Boss injection inside non-stop stream!
        if (battle.kills >= battle.nextBossKill) {
          battle.nextBossKill += 32 + battle.dangerTier * 4;
          const bPool = ENEMY_ROSTER.filter((e) => e.role === "boss" || e.role === "miniboss");
          const bTpl = bPool[Math.floor(Math.random() * bPool.length)];
          const bHp = (1 + battle.dangerTier * 0.16) * (mode === "coop" ? 1.25 : 1.0);
          const bx = Math.max(WALK_LEFT + 40, Math.min(WALK_RIGHT - 40, hero.x + (hero.facing >= 0 ? 480 : -480)));
          spawnEnemy(bTpl, bHp, 1 + battle.dangerTier * 0.09, bx, hero.y, "boss");
          applyEnv(true);
          showBanner(`👑 ${bTpl.name} บุกเข้ามาแล้ว!`, true);
        }
      }
    }

    /* ---- Render 2.5D World on Canvas with HERO-CENTERED CAMERA ---- */
    const vis = getHeroVision();
    const camX = Math.max(0, Math.min(WORLD_W - ARENA_W, hero.x - ARENA_W / 2));
    const camY = Math.max(0, Math.min(WORLD_H - ARENA_H, hero.y - ARENA_H / 2));
    ctx.clearRect(0, 0, ARENA_W, ARENA_H);
    ctx.save();
    if (battle.shake > 0) {
      ctx.translate((Math.random() - 0.5) * battle.shake, (Math.random() - 0.5) * battle.shake);
      battle.shake = Math.max(0, battle.shake - dt * 28);
    }
    ctx.translate(-camX, -camY);

    // Draw mirrored seamless scrolling stage background anchored to world space!
    const bgSrc = root.querySelector("#aa-arena-bg")?.getAttribute("src") || STAGE_BGS[0];
    const bgImg = loadSimpleImg(bgSrc);
    if (bgImg?.complete && bgImg.naturalWidth > 0) {
      const tw = ARENA_W, th = ARENA_H;
      const c0 = Math.floor(camX / tw);
      const r0 = Math.floor(camY / th);
      for (let rr = r0; rr <= r0 + 1; rr++) {
        for (let cc = c0; cc <= c0 + 1; cc++) {
          ctx.save();
          const fx = Math.abs(cc) % 2 === 1;
          const fy = Math.abs(rr) % 2 === 1;
          ctx.translate(cc * tw + (fx ? tw : 0), rr * th + (fy ? th : 0));
          ctx.scale(fx ? -1 : 1, fy ? -1 : 1);
          ctx.drawImage(bgImg, 0, 0, tw, th);
          ctx.restore();
        }
      }
    }
    // Soft glowing arena boundary line (instead of flat box)
    ctx.save();
    ctx.setLineDash([18, 12]);
    ctx.strokeStyle = "rgba(250,204,21,0.42)";
    ctx.lineWidth = 4;
    ctx.strokeRect(WALK_LEFT - 14, WALK_TOP - 14, WALK_RIGHT - WALK_LEFT + 28, WALK_BOTTOM - WALK_TOP + 28);
    ctx.setLineDash([]);
    ctx.restore();

    // Telegraphs — STRICT FOG: circle checks center dist, line checks owner dist!
    for (const tg of battle.telegraphs) {
      const checkDist = tg.type === "circle"
        ? Math.hypot(tg.x - hero.x, tg.y - hero.y)
        : (tg.owner ? Math.hypot(tg.owner.x - hero.x, tg.owner.y - hero.y) : Math.hypot(tg.x - hero.x, tg.y - hero.y));
      if (checkDist > vis) continue;
      const prog = Math.min(1, 1 - tg.t / tg.maxT);
      if (tg.type === "circle") {
        ctx.save();
        ctx.fillStyle = `rgba(239,68,68,${0.12 + prog * 0.22})`;
        ctx.beginPath(); ctx.ellipse(tg.x, tg.y, tg.r, tg.r * 0.56, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#fca5a5"; ctx.lineWidth = 2.5; ctx.stroke();
        // Expanding inner danger fill ring
        ctx.strokeStyle = "rgba(254,202,202,0.85)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(tg.x, tg.y, tg.r * prog, tg.r * 0.56 * prog, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.strokeStyle = `rgba(239,68,68,${0.25 + prog * 0.35})`;
        ctx.lineWidth = 26;
        ctx.beginPath(); ctx.moveTo(tg.x, tg.y); ctx.lineTo(tg.x + tg.dx * tg.len, tg.y + tg.dy * tg.len); ctx.stroke();
        ctx.strokeStyle = "rgba(254,202,202,0.85)";
        ctx.lineWidth = 3;
        ctx.setLineDash([14, 10]);
        ctx.beginPath(); ctx.moveTo(tg.x, tg.y); ctx.lineTo(tg.x + tg.dx * tg.len, tg.y + tg.dy * tg.len); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    // Smooth dashed vision radius ring (helps player feel Archer vs Tank vision!)
    ctx.save();
    ctx.setLineDash([12, 16]);
    ctx.strokeStyle = battle.isNight ? "rgba(250,204,21,0.34)" : "rgba(255,255,255,0.14)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(hero.x, hero.y, vis, vis * 0.72, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Loots on ground (STRICT FOG: hidden outside vision radius!) — bobbing + tier glow!
    const bob = Math.sin(ts * 0.006) * 4;
    for (const l of battle.loots) {
      if (Math.hypot(l.x - hero.x, l.y - hero.y) > vis) continue;
      if (l.type === "gear" && l.gear) {
        const gi = loadSimpleImg(l.gear.img);
        const tc = TIER_COLORS[l.gear.tier] || TIER_COLORS[1];
        ctx.save();
        ctx.shadowColor = tc.border;
        ctx.shadowBlur = l.gear.tier >= 3 ? 16 : 8;
        ctx.fillStyle = tc.bg;
        ctx.beginPath(); ctx.arc(l.x, l.y - 12 + bob, 20, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = tc.border; ctx.lineWidth = 2; ctx.stroke();
        if (gi?.complete) ctx.drawImage(gi, l.x - 16, l.y - 28 + bob, 32, 32);
        ctx.restore();
      } else {
        ctx.save();
        ctx.shadowColor = l.type === "ticket" ? "#e879f9" : l.type === "coin" ? "#facc15" : "#4ade80";
        ctx.shadowBlur = 10;
        ctx.font = "22px sans-serif"; ctx.textAlign = "center";
        ctx.fillText(l.type === "coin" ? "💰" : l.type === "ticket" ? "🎟️" : "💚", l.x, l.y + bob);
        ctx.restore();
      }
    }

    // Depth-sorted actors (hero, ally, VISIBLE enemies ONLY — Strict Fog of War!)
    const drawList = [{ y: hero.y, draw: () => drawUnit(hero, 1.04) }];
    if (battle.ally && battle.ally.hp > 0) drawList.push({ y: battle.ally.y, draw: () => drawUnit(battle.ally, 0.96) });
    for (const e of battle.enemies) {
      const dist = Math.hypot(e.x - hero.x, e.y - hero.y);
      // STRICT FOG OF WAR: completely invisible (no sprite, shadow, HP bar, or effects!) outside visionRadius!
      if (dist > vis) continue;
      drawList.push({
        y: e.y,
        draw: () => {
          drawUnit(e, 1);
          if (e.hp > 0 && e.role !== "boss") {
            const bw = 48 * e.scale, bx = e.x - bw / 2, by = e.y - 90 * e.scale;
            ctx.fillStyle = "rgba(0,0,0,0.68)"; ctx.fillRect(bx, by, bw, 6);
            ctx.fillStyle = e.role === "miniboss" ? "#f97316" : "#ef4444";
            ctx.fillRect(bx, by, bw * (e.hp / Math.max(1, e.maxHp)), 6);
          }
        },
      });
    }
    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.draw();

    // Guardian Summon FX
    if (battle.guardianFx) {
      const gf = battle.guardianFx;
      ctx.save();
      ctx.globalAlpha = Math.min(1, gf.life / 0.4);
      ctx.strokeStyle = gf.color; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(hero.x, hero.y, gf.r * (1 - gf.life / gf.maxLife * 0.35), gf.r * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
      const gs = battle.guardianSheet?.framesByRow?.[4]?.[2] || battle.guardianSheet?.framesByRow?.[0]?.[0];
      if (gs) {
        ctx.save();
        ctx.translate(gf.x, gf.y);
        ctx.scale(hero.facing >= 0 ? 1.4 : -1.4, 1.4);
        ctx.drawImage(gs, -gs.width / 2, -gs.height);
        ctx.restore();
      }
      ctx.restore();
    }
    if (battle.petFx?.img?.complete) {
      ctx.drawImage(battle.petFx.img, battle.petFx.x - 28, battle.petFx.y - 52, 56, 56);
    }

    // Glowing Slash / Shockwave Ring FX (crisp ring + inner flash instead of flat blob)
    for (const fx of battle.slashFx) {
      const a = Math.max(0, fx.life / fx.maxLife);
      const rad = fx.r * (1.28 - a * 0.42);
      ctx.save();
      ctx.globalAlpha = a * 0.35;
      ctx.fillStyle = fx.color;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, rad, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = a;
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = Math.max(2, 7 * a);
      ctx.shadowColor = fx.color;
      ctx.shadowBlur = 18;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    // Impact Sparks & Particles
    for (const pt of battle.particles) {
      const a = Math.max(0, pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.shadowColor = pt.color;
      ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r * a + 0.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Projectiles with glowing motion trails (enemy projectiles obey STRICT FOG OF WAR!)
    for (const pr of battle.projectiles) {
      if (pr.from === "enemy" && Math.hypot(pr.x - hero.x, pr.y - hero.y) > vis) continue;
      ctx.save();
      ctx.strokeStyle = pr.color;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = pr.radius * 1.1;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(pr.x, pr.y);
      ctx.lineTo(pr.x - pr.vx * 0.055, pr.y - pr.vy * 0.055);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.shadowColor = pr.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = pr.color;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.radius * 0.48, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Damage popups with crisp pop-in bounce
    for (const pp of battle.popups) {
      const age = 1 - Math.max(0, pp.life / 0.75);
      const popScale = age < 0.16 ? (0.75 + age * 2.8) : 1.0;
      ctx.save();
      ctx.globalAlpha = Math.max(0, pp.life / 0.75);
      ctx.translate(pp.x, pp.y);
      ctx.scale(popScale, popScale);
      ctx.font = `900 ${pp.size}px "Segoe UI", Tahoma, sans-serif`;
      ctx.textAlign = "center";
      ctx.strokeStyle = "rgba(0,0,0,0.9)"; ctx.lineWidth = 4.5; ctx.strokeText(pp.text, 0, 0);
      ctx.fillStyle = pp.color; ctx.fillText(pp.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();

    // Screen-space atmospheric motes (soft sunlit dust / petals / frost)
    ctx.save();
    const moteColor = battle.weather?.id === "blossom" ? "#fbcfe8" : battle.weather?.id === "frost" ? "#e0f2fe" : battle.isNight ? "#fef08a" : "#ffffff";
    for (const m of battle.motes) {
      ctx.globalAlpha = m.a * (battle.isNight ? 0.6 : 0.45);
      ctx.fillStyle = moteColor;
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Dynamic spotlight veil at night & soft atmospheric vignette around screen edges
    const hx = hero.x - camX;
    const hy = hero.y - camY - 24;
    if (battle.isNight) {
      const ng = ctx.createRadialGradient(hx, hy, vis * 0.25, hx, hy, vis * 1.15);
      ng.addColorStop(0, "rgba(4,8,22,0)");
      ng.addColorStop(0.68, "rgba(4,8,22,0.34)");
      ng.addColorStop(1, "rgba(2,5,16,0.72)");
      ctx.fillStyle = ng;
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);
    } else {
      const vg = ctx.createRadialGradient(ARENA_W / 2, ARENA_H / 2, ARENA_W * 0.32, ARENA_W / 2, ARENA_H / 2, ARENA_W * 0.72);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(0,0,0,0.28)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);
    }

    // Update HTML/DOM HUD bars & cooldown masks
    root.querySelector("#hud-hp-fill").style.width = `${Math.round((hero.hp / Math.max(1, hero.maxHp)) * 100)}%`;
    root.querySelector("#hud-hp-txt").textContent = `${Math.ceil(hero.hp)}/${hero.maxHp}`;
    root.querySelector("#hud-sp-fill").style.width = `${Math.round((hero.sp / Math.max(1, hero.maxSp)) * 100)}%`;
    root.querySelector("#hud-sp-txt").textContent = `${Math.floor(hero.sp)}/${hero.maxSp}`;
    const expFill = root.querySelector("#hud-exp-fill");
    const lvTxt = root.querySelector("#hud-lv-txt");
    if (expFill) expFill.style.width = `${Math.min(100, Math.round(((profile.exp || 0) / getExpForNextLevel(profile.level || 1)) * 100))}%`;
    if (lvTxt) lvTxt.textContent = String(profile.level || 1);
    root.querySelector("#hud-run-coins").textContent = `💰 ${battle.runCoins}${battle.runTickets ? ` · 🎟️${battle.runTickets}` : ""}`;

    const setCd = (btnId, maskId, val) => {
      const btn = root.querySelector(btnId);
      const mask = root.querySelector(maskId);
      if (!btn || !mask) return;
      btn.classList.toggle("cooling", val > 0);
      mask.style.display = val > 0 ? "flex" : "none";
      mask.textContent = val > 0 ? val.toFixed(val < 1 ? 1 : 0) : "";
    };
    setCd("#btn-act-dash", "#cd-dash", hero.dashCd);
    setCd("#btn-act-jump", "#cd-jump", hero.jumpCd);
    setCd("#btn-act-stand", "#cd-stand", hero.standCd);
    setCd("#btn-act-pet", "#cd-pet", hero.petCd);

    const ring = root.querySelector("#aa-charge-ring");
    if (ring) {
      ring.style.borderColor = hero.isCharging ? (hero.chargeHold >= 0.35 ? "#fde047" : "#38bdf8") : "transparent";
      ring.style.boxShadow = hero.isCharging && hero.chargeHold >= 0.35 ? "0 0 18px #fde047" : "none";
    }

    const boss = battle.enemies.find((e) => e.hp > 0 && (e.role === "boss" || e.role === "miniboss") && Math.hypot(e.x - hero.x, e.y - hero.y) <= vis);
    const bWrap = root.querySelector("#hud-boss-wrap");
    if (bWrap) {
      if (boss) {
        bWrap.style.display = "block";
        root.querySelector("#hud-boss-name").textContent = `${LINES[boss.line].icon}${ELEMENTS[boss.element].icon} ${boss.name}`;
        root.querySelector("#hud-boss-hp-txt").textContent = `${Math.ceil(boss.hp)}/${boss.maxHp}`;
        root.querySelector("#hud-boss-fill").style.width = `${Math.round((boss.hp / Math.max(1, boss.maxHp)) * 100)}%`;
      } else {
        bWrap.style.display = "none";
      }
    }

    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);
}

export function initActionArena(targetEl) {
  root = targetEl || document.getElementById("app") || document.body;
  renderLogin();
}

initActionArena();
