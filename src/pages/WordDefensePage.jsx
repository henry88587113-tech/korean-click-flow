import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";
import { recordGameComplete } from "@/lib/rewards";
import {
  WD_MAX_HEARTS,
  WD_WAVE_KILLS,
  WD_CANVAS_W as W,
  WD_CANVAS_H as H,
  buildWordDefenseQueue,
  scoreForCombo,
  speedForWave,
  spawnIntervalForWave,
  maxAliveForWave,
  speakLocaleFor,
  answerLabelFor,
  cannonFontSizeFor,
  loadBestScore,
  saveBestScore,
  loadSoundOn,
  saveSoundOn,
} from "@/lib/wordDefense";

/**
 * 👾 몬스터 단어 막기 (Word Defense) — 말문클릭 정식판 (#/games/word-defense)
 *
 * 2026-12-28 정식 탑재 — 성헌님이 폰에서 직접 해 보고 "3번 정식버전 가자" 로 고른 게임.
 *  · 몬스터가 머리에 문제를 쓰고 걸어온다 → 맨 앞 몬스터의 문제를 읽고 아래 3색 대포에서 정답을 누른다.
 *      - 시제 문항: 과거(🕰️ 파랑) · 현재(⚡ 초록) · 미래(🚀 주황)
 *      - 뜻 문항  : 한국어 뜻 3지선다 (보기는 문제마다 섞인다 · 정답은 항상 1개)
 *  · 하트 3 · 5마리 잡을 때마다 웨이브 업 · 콤보로 점수 상승 · 오답이면 정답 대포가 초록으로 번쩍 + "정답" 표시
 *  · 틀리거나 몬스터가 집에 닿으면 하트 -1 · 하트 0 → 게임 오버 → 다시 하기 · 최고 점수 기억
 *  · 시작 직후 3단계 "어떻게 하는지" 안내 카드(큰 이모지·큰 글씨) · ❓ 로 언제든 다시 보기
 *  · 소리: 브라우저 내장 비프 + speechSynthesis 읽어주기만 사용(유료 API 0원)
 *  · 화면 문구 10개 언어(p23.wordDefense.*) · 문항 내용은 한국어 학습 내용 그대로
 *  · 게임 오버 시 학습 보상(불꽃·별·XP) 자동 적립(recordGameComplete · 실패해도 게임 흐름 무관)
 */

const BASE_X = 100;
const MON_Y = 444;
const ROAD_TOP = 392;
const MON_COLORS = [
  { f: "#c4b5fd", b: "#7c3aed" },
  { f: "#f9a8d4", b: "#db2777" },
  { f: "#fda4af", b: "#e11d48" },
  { f: "#fde68a", b: "#d97706" },
  { f: "#6ee7b7", b: "#059669" },
  { f: "#93c5fd", b: "#2563eb" },
];
const FONT = '"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",system-ui,"Segoe UI",sans-serif';
const CANNON_ICONS = ["🕰️", "⚡", "🚀"];

const CSS = `
.wd-root{min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;color:#1f2a44;
  background:linear-gradient(165deg,#e4f2ff 0%,#f1e9ff 50%,#fff0e0 100%) fixed;
  font-family:"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",system-ui,-apple-system,"Segoe UI",sans-serif;
  user-select:none;-webkit-user-select:none;overflow-x:hidden}
.wd-root button{font-family:inherit}
.wd-topbar{display:flex;align-items:center;gap:6px;padding:8px 10px;height:52px}
.wd-tbtn{width:42px;height:40px;border-radius:14px;background:#fff;border:2px solid #e3ebf7;font-size:20px;font-weight:800;
  display:flex;align-items:center;justify-content:center;text-decoration:none;color:#1f2a44;cursor:pointer;box-shadow:0 3px 0 #d5e0ee;padding:0}
.wd-tbtn:active{transform:translateY(2px);box-shadow:none}
.wd-ttl{flex:1;min-width:0;font-weight:900;font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 4px}
.wd-ttl small{font-weight:700;color:#5b6b8c;font-size:12px}
.wd-wrap{padding:0 12px 14px;display:flex;flex-direction:column;align-items:center;gap:8px}
.wd-hud{width:100%;max-width:520px;display:flex;gap:6px}
.wd-hud-box{flex:1;background:#fff;border-radius:14px;padding:4px 8px;display:flex;align-items:baseline;justify-content:center;gap:5px;
  box-shadow:0 3px 0 #dbe5f2;border:2px solid #e3ebf7;white-space:nowrap;min-width:0}
.wd-hud-l{font-size:11px;font-weight:700;color:#5b6b8c}
.wd-hud-v{font-size:18px;font-weight:900;font-variant-numeric:tabular-nums}
.wd-hud-box.wd-hearts{flex:1.25}
.wd-hud-box.wd-hearts .wd-hud-v{font-size:16px;letter-spacing:1px}
.wd-stage{position:relative;border-radius:24px;overflow:hidden;background:#cdefff;box-shadow:0 10px 26px rgba(31,42,68,.14),0 0 0 3px #fff;
  width:min(100%,400px,calc((100vh - 268px) * 400 / 520));width:min(100%,400px,calc((100dvh - 268px) * 400 / 520));aspect-ratio:400/520}
.wd-cv{display:block;width:100%;height:100%}
.wd-overlay{position:absolute;inset:0;background:rgba(255,255,255,.72);display:flex;align-items:center;justify-content:center;padding:16px;z-index:5}
.wd-go-card{background:#fff;border-radius:24px;padding:18px 18px 16px;text-align:center;box-shadow:0 14px 40px rgba(31,42,68,.25);width:100%;max-width:300px;
  animation:wd-pop .25s cubic-bezier(.2,1.4,.4,1)}
@keyframes wd-pop{from{transform:scale(.82);opacity:0}to{transform:scale(1);opacity:1}}
.wd-go-emoji{font-size:52px;line-height:1}
.wd-go-card h2{margin:6px 0 8px;font-size:20px}
.wd-go-card p{margin:0 0 8px;font-size:16px;color:#5b6b8c}
.wd-go-card p b{color:#1f2a44;font-size:22px}
.wd-go-best{margin:0 0 12px;font-size:13px;font-weight:800;color:#b45309}
.wd-btn{border:0;border-radius:16px;padding:13px 14px;font-size:17px;font-weight:900;cursor:pointer;color:#fff;line-height:1.2;width:100%;text-decoration:none;display:block}
.wd-btn.primary{background:linear-gradient(180deg,#4ade80,#16a34a);box-shadow:0 5px 0 #15803d}
.wd-btn.ghost{background:#eef2f7;color:#475569;box-shadow:0 5px 0 #cfd9e6}
.wd-btn:active{transform:translateY(4px);box-shadow:none}
.wd-btn + .wd-btn{margin-top:8px}
.wd-cannons{display:flex;gap:8px;width:min(100%,520px);padding:0 2px}
.wd-cannon{flex:1;min-width:0;height:84px;border-radius:20px;border:0;color:#fff;font-weight:900;display:flex;flex-direction:column;align-items:center;
  justify-content:center;gap:1px;cursor:pointer;padding:4px;line-height:1.12;word-break:keep-all;text-align:center;position:relative}
.wd-c-ico{font-size:21px;line-height:1}
.wd-c-txt{font-size:19px}
.wd-cannon.wd-c0{background:linear-gradient(180deg,#60a5fa,#2563eb);box-shadow:0 6px 0 #1d4ed8}
.wd-cannon.wd-c1{background:linear-gradient(180deg,#4ade80,#16a34a);box-shadow:0 6px 0 #15803d}
.wd-cannon.wd-c2{background:linear-gradient(180deg,#fb923c,#ea580c);box-shadow:0 6px 0 #c2410c}
.wd-cannon:active{transform:translateY(5px);box-shadow:none}
.wd-cannon.wd-off{opacity:.45}
.wd-cannon.wd-flashR{animation:wd-fr .45s}
.wd-cannon.wd-flashG{animation:wd-fg .55s 2}
@keyframes wd-fr{0%,100%{filter:none}30%{filter:brightness(1.6) saturate(.4);transform:translateX(-6px)}60%{transform:translateX(6px)}}
@keyframes wd-fg{0%,100%{filter:none;transform:none}25%,65%{filter:brightness(1.35);transform:scale(1.06)}}
.wd-c-hint{position:absolute;top:-10px;left:50%;transform:translateX(-50%);background:#16a34a;color:#fff;font-size:12px;font-weight:900;
  padding:2px 8px;border-radius:99px;border:2px solid #fff;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.2)}
.wd-modal{position:fixed;inset:0;background:rgba(18,28,56,.56);display:flex;align-items:center;justify-content:center;padding:18px;z-index:50}
.wd-guide{width:min(420px,100%);background:#fff;border-radius:28px;padding:20px 20px 18px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.32);
  animation:wd-pop .25s cubic-bezier(.2,1.4,.4,1)}
.wd-dots{display:flex;gap:8px;justify-content:center;margin-bottom:4px}
.wd-dots i{width:30px;height:8px;border-radius:99px;background:#e2e8f0;display:block;transition:.2s}
.wd-dots i.wd-on{background:#22c55e}
.wd-guide-emoji{font-size:62px;line-height:1.1;margin:4px 0 2px}
.wd-guide h2{margin:4px 0 8px;font-size:22px;letter-spacing:-.5px}
.wd-guide p{margin:0 0 16px;font-size:16px;line-height:1.55;color:#5b6b8c;word-break:keep-all}
.wd-guide-nav{display:flex;gap:10px}
.wd-guide-nav .wd-btn{flex:1;border-radius:18px;padding:14px 10px}
.wd-guide-nav .wd-btn.primary{flex:1.4}
`;

function activeMonster(g) {
  let best = null;
  for (let i = 0; i < g.monsters.length; i += 1) {
    const m = g.monsters[i];
    if (!m.dead && m.dying <= 0) {
      if (!best || m.x < best.x) best = m;
    }
  }
  return best;
}

export default function WordDefensePage() {
  const { t, lang } = useI18n();
  const tRef = useRef(t);
  tRef.current = t;
  const tr = (key, vars) => tRef.current(key, vars);

  const canvasRef = useRef(null);
  const btnRefs = useRef([]);
  const apiRef = useRef(null);

  const [guideOpen, setGuideOpen] = useState(true);
  const [guideStep, setGuideStep] = useState(0);
  const [hud, setHud] = useState({ score: 0, combo: 0, hearts: WD_MAX_HEARTS, wave: 1, best: 0 });
  const [activeUi, setActiveUi] = useState(null);
  const [hintSlot, setHintSlot] = useState(null);
  const [over, setOver] = useState(null);
  const [soundOn, setSoundOn] = useState(true);

  // ───────────────────────────── 게임 엔진(캔버스·루프·상태) ─────────────────────────────
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return undefined;
    const ctx = cv.getContext("2d");

    const g = {
      phase: "guide", // guide | playing | over
      returnPhase: "guide",
      started: false,
      score: 0,
      combo: 0,
      hearts: WD_MAX_HEARTS,
      wave: 1,
      waveKills: 0,
      killsTotal: 0,
      correctCount: 0,
      wrongCount: 0,
      best: loadBestScore(),
      monsters: [],
      beams: [],
      parts: [],
      floats: [],
      banner: null,
      spawnT: 1.2,
      shake: 0,
      hurtFlash: 0,
      monCount: 0,
      queue: [],
      activeId: null,
      lastTs: 0,
      raf: 0,
      hintTimer: 0,
    };
    const sound = { on: loadSoundOn(), ac: null };

    setSoundOn(sound.on);
    setHud({ score: 0, combo: 0, hearts: WD_MAX_HEARTS, wave: 1, best: g.best });

    // ── 소리(무료: WebAudio 비프 + speechSynthesis) ──
    function initAudio() {
      if (!sound.ac) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) sound.ac = new AC();
        } catch (e) {
          /* 소리 불가 환경 — 게임은 그대로 진행 */
        }
      }
      if (sound.ac && sound.ac.state === "suspended") {
        try {
          sound.ac.resume();
        } catch (e) {
          /* 무시 */
        }
      }
    }
    function beep(freq, dur, type, vol, delay) {
      if (!sound.on || !sound.ac) return;
      const d = dur || 0.08;
      const v = vol || 0.07;
      const de = delay || 0;
      try {
        const t0 = sound.ac.currentTime + de;
        const o = sound.ac.createOscillator();
        const gain = sound.ac.createGain();
        o.type = type || "triangle";
        o.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(v, t0 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
        o.connect(gain);
        gain.connect(sound.ac.destination);
        o.start(t0);
        o.stop(t0 + d + 0.03);
      } catch (e) {
        /* 무시 */
      }
    }
    function sayIn(text, lc) {
      if (!sound.on || typeof window === "undefined" || !("speechSynthesis" in window)) return;
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lc;
        u.rate = 0.92;
        window.speechSynthesis.speak(u);
      } catch (e) {
        /* 무시 */
      }
    }

    // ── 캔버스 ──
    let dpr = 1;
    function fitCanvas() {
      dpr = Math.min(window.devicePixelRatio || 1, 3);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    fitCanvas();

    // ── 문제 ──
    function nextQuestion() {
      if (g.queue.length === 0) g.queue = buildWordDefenseQueue();
      return g.queue.pop();
    }
    const tenseLabels = () => [tr("p23.wordDefense.tensePast"), tr("p23.wordDefense.tensePresent"), tr("p23.wordDefense.tenseFuture")];

    // ── HUD / 버튼 반영 ──
    function syncHud() {
      setHud({ score: g.score, combo: g.combo, hearts: g.hearts, wave: g.wave, best: g.best });
    }
    function syncButtonsOff() {
      const off = !activeUiRef.current || g.phase !== "playing";
      for (let i = 0; i < 3; i += 1) {
        const b = btnRefs.current[i];
        if (b) b.classList.toggle("wd-off", off);
      }
    }
    const activeUiRef = { current: null };
    function setActive(value) {
      activeUiRef.current = value;
      setActiveUi(value);
      for (let i = 0; i < 3; i += 1) {
        const b = btnRefs.current[i];
        if (b) b.classList.toggle("wd-off", !value || g.phase !== "playing");
      }
    }
    function clearHint() {
      setHintSlot(null);
      for (let i = 0; i < 3; i += 1) {
        const b = btnRefs.current[i];
        if (b) b.classList.remove("wd-flashG");
      }
    }
    function syncActive() {
      const a = activeMonster(g);
      const id = a ? a.id : null;
      if (id === g.activeId) return;
      g.activeId = id;
      clearHint();
      if (a) {
        setActive({
          id: a.id,
          kind: a.q.kind,
          prompt: a.q.prompt,
          ans: a.q.ans,
          choices: a.q.choices || null,
        });
      } else {
        setActive(null);
      }
    }
    function flashBtn(idx, cls) {
      const el = btnRefs.current[idx];
      if (!el) return;
      el.classList.remove("wd-flashR", "wd-flashG");
      void el.offsetWidth;
      el.classList.add(cls);
      window.setTimeout(() => {
        if (el && el.classList.contains(cls)) el.classList.remove(cls);
      }, 900);
    }

    // ── 게임 흐름 ──
    function freshGame() {
      initAudio();
      g.score = 0;
      g.combo = 0;
      g.hearts = WD_MAX_HEARTS;
      g.wave = 1;
      g.waveKills = 0;
      g.killsTotal = 0;
      g.correctCount = 0;
      g.wrongCount = 0;
      g.monsters = [];
      g.beams = [];
      g.parts = [];
      g.floats = [];
      g.banner = null;
      g.spawnT = 1.2;
      g.shake = 0;
      g.hurtFlash = 0;
      g.monCount = 0;
      g.queue = [];
      g.activeId = null;
      g.started = true;
      g.phase = "playing";
      window.clearTimeout(g.hintTimer);
      setOver(null);
      setHintSlot(null);
      setActive(null);
      syncHud();
    }
    function spawnMonster() {
      const q = nextQuestion();
      g.monsters.push({
        id: ++g.monCount,
        x: W + 36,
        y: MON_Y,
        q,
        speed: speedForWave(g.wave) * (0.92 + Math.random() * 0.16),
        dying: 0,
        dead: false,
        color: MON_COLORS[(g.monCount - 1) % MON_COLORS.length],
        seed: Math.random() * 6.28,
      });
    }
    function burst(x, y, color, n) {
      for (let i = 0; i < n; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const sp = 50 + Math.random() * 230;
        g.parts.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 70,
          life: 0.5 + Math.random() * 0.4,
          max: 0.9,
          color,
          size: 2 + Math.random() * 4,
        });
      }
    }
    function addFloat(x, y, txt, color, size) {
      g.floats.push({
        x: Math.max(60, Math.min(W - 60, x)),
        y,
        txt,
        color: color || "#16a34a",
        size: size || 18,
        life: 1.0,
        max: 1.0,
      });
    }
    function setBanner(txt) {
      g.banner = { txt, life: 1.7, max: 1.7 };
    }
    function waveUp() {
      g.wave += 1;
      g.waveKills = 0;
      setBanner("🌊 " + tr("p23.wordDefense.waveUp", { n: g.wave }));
      beep(523, 0.1);
      beep(659, 0.1, "triangle", 0.07, 0.09);
      beep(784, 0.2, "triangle", 0.08, 0.18);
      syncHud();
    }
    function gameOver() {
      g.phase = "over";
      g.activeId = null;
      if (g.score > g.best) {
        g.best = g.score;
        saveBestScore(g.best);
      }
      setActive(null);
      clearHint();
      setOver({ score: g.score, wave: g.wave, best: g.best, newBest: g.score >= g.best && g.score > 0 });
      beep(220, 0.25, "sawtooth", 0.06);
      beep(165, 0.35, "sawtooth", 0.06, 0.18);
      syncHud();
      // 🏆 학습 보상 자동 적립(이 기기 · 로그인/비로그인 모두 · 실패해도 게임 흐름과 무관)
      try {
        const answered = g.correctCount + g.wrongCount;
        const accuracy = answered > 0 ? Math.round((g.correctCount / answered) * 100) : 0;
        recordGameComplete({ gameType: "word_defense", accuracy });
      } catch (e) {
        /* 보상 적립 실패는 무시 */
      }
    }

    function onCannon(i) {
      if (g.phase !== "playing") return;
      initAudio();
      const a = activeMonster(g);
      if (!a) return;
      if (i === a.q.ans) correct(a, i);
      else wrong(a, i);
    }
    function correct(m, slot) {
      m.dying = 0.34;
      g.beams.push({ slot, x: m.x, y: m.y, t: 0.24 });
      const pts = scoreForCombo(g.combo);
      g.score += pts;
      g.combo += 1;
      g.killsTotal += 1;
      g.waveKills += 1;
      g.correctCount += 1;
      addFloat(m.x, m.y - 40, "+" + pts, "#16a34a", 20);
      addFloat(m.x, m.y - 70, tr("p23.wordDefense.correct"), "#2563eb", 15);
      burst(m.x, m.y, m.color.b, 18);
      burst(m.x, m.y, "#fde047", 8);
      beep(660, 0.08);
      beep(990, 0.12, "triangle", 0.08, 0.06);
      flashBtn(slot, "wd-flashG");
      sayIn(m.q.prompt, speakLocaleFor(m.q.kind));
      g.activeId = null;
      setActive(null);
      syncHud();
      if (g.waveKills >= WD_WAVE_KILLS) waveUp();
    }
    function wrong(m, slot) {
      g.hearts -= 1;
      g.combo = 0;
      g.wrongCount += 1;
      g.hurtFlash = 1;
      g.shake = 9;
      m.speed *= 1.32;
      flashBtn(slot, "wd-flashR");
      // 오답 정답 힌트 — 맞는 대포를 초록으로 번쩍이고 "정답" 표시를 1.6초 동안 보여 준다
      window.clearTimeout(g.hintTimer);
      setHintSlot(m.q.ans);
      flashBtn(m.q.ans, "wd-flashG");
      g.hintTimer = window.setTimeout(() => clearHint(), 1600);
      const ansLbl = answerLabelFor(m.q, tenseLabels());
      addFloat(m.x, m.y - 40, tr("p23.wordDefense.wrongPrefix") + " " + ansLbl, "#dc2626", 14);
      beep(200, 0.22, "sawtooth", 0.06);
      syncHud();
      if (g.hearts <= 0) gameOver();
    }
    function monsterReached(m) {
      m.dead = true;
      g.hearts -= 1;
      g.combo = 0;
      g.wrongCount += 1;
      g.hurtFlash = 1;
      g.shake = 10;
      addFloat(BASE_X + 20, 360, tr("p23.wordDefense.reached"), "#dc2626", 14);
      beep(150, 0.25, "sawtooth", 0.06);
      g.activeId = null;
      setActive(null);
      syncHud();
      if (g.hearts <= 0) gameOver();
    }

    // ── 업데이트 ──
    function step(dt) {
      g.spawnT -= dt;
      let alive = 0;
      for (let i = 0; i < g.monsters.length; i += 1) {
        const m = g.monsters[i];
        if (!m.dead && m.dying <= 0) alive += 1;
      }
      if (g.spawnT <= 0) {
        if (alive < maxAliveForWave(g.wave)) {
          spawnMonster();
          g.spawnT = spawnIntervalForWave(g.wave);
        } else {
          g.spawnT = 0.5;
        }
      }
      for (let i = 0; i < g.monsters.length; i += 1) {
        const m = g.monsters[i];
        if (m.dead) continue;
        if (m.dying > 0) {
          m.dying -= dt;
          if (m.dying <= 0) m.dead = true;
          continue;
        }
        m.x -= m.speed * dt;
        if (m.x <= BASE_X + 18) monsterReached(m);
      }
      if (g.monsters.some((o) => o.dead)) g.monsters = g.monsters.filter((o) => !o.dead);
      syncActive();
    }
    function visualStep(dt) {
      for (let i = g.beams.length - 1; i >= 0; i -= 1) {
        g.beams[i].t -= dt;
        if (g.beams[i].t <= 0) g.beams.splice(i, 1);
      }
      for (let i = g.parts.length - 1; i >= 0; i -= 1) {
        const p = g.parts[i];
        p.life -= dt;
        if (p.life <= 0) {
          g.parts.splice(i, 1);
          continue;
        }
        p.vy += 860 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (let i = g.floats.length - 1; i >= 0; i -= 1) {
        const f = g.floats[i];
        f.life -= dt;
        if (f.life <= 0) {
          g.floats.splice(i, 1);
          continue;
        }
        f.y -= 34 * dt;
      }
      if (g.banner) {
        g.banner.life -= dt;
        if (g.banner.life <= 0) g.banner = null;
      }
      if (g.shake > 0) g.shake = Math.max(0, g.shake - dt * 36);
      if (g.hurtFlash > 0) g.hurtFlash = Math.max(0, g.hurtFlash - dt * 2.2);
    }

    // ── 그리기 (샘플의 밝고 직관적인 그림 그대로) ──
    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
    function wrapLines(text, maxW) {
      const words = String(text || "").split(" ");
      const lines = [];
      let cur = "";
      for (let i = 0; i < words.length; i += 1) {
        const test = cur ? cur + " " + words[i] : words[i];
        if (!cur || ctx.measureText(test).width <= maxW) cur = test;
        else {
          lines.push(cur);
          cur = words[i];
        }
      }
      if (cur) lines.push(cur);
      return lines;
    }
    function drawSky(ts) {
      const grd = ctx.createLinearGradient(0, 0, 0, ROAD_TOP);
      grd.addColorStop(0, "#a5e4ff");
      grd.addColorStop(1, "#fff7d6");
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, W, ROAD_TOP + 2);
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.arc(338, 64, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(253,224,71,.35)";
      ctx.beginPath();
      ctx.arc(338, 64, 44, 0, Math.PI * 2);
      ctx.fill();
      const cloud = (cx, cy, s) => {
        ctx.fillStyle = "rgba(255,255,255,.9)";
        ctx.beginPath();
        ctx.arc(cx, cy, 16 * s, 0, Math.PI * 2);
        ctx.arc(cx + 20 * s, cy - 8 * s, 20 * s, 0, Math.PI * 2);
        ctx.arc(cx + 42 * s, cy, 15 * s, 0, Math.PI * 2);
        ctx.arc(cx + 20 * s, cy + 6 * s, 17 * s, 0, Math.PI * 2);
        ctx.fill();
      };
      cloud(60 + ((ts / 90) % 520) - 100, 84, 1);
      cloud(250 + ((ts / 140) % 520) - 100, 130, 0.75);
      ctx.fillStyle = "#a7e3a0";
      ctx.beginPath();
      ctx.ellipse(90, ROAD_TOP + 10, 170, 70, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = "#86d68b";
      ctx.beginPath();
      ctx.ellipse(320, ROAD_TOP + 14, 150, 56, 0, Math.PI, 0);
      ctx.fill();
      const g2 = ctx.createLinearGradient(0, ROAD_TOP - 30, 0, ROAD_TOP + 4);
      g2.addColorStop(0, "#86efac");
      g2.addColorStop(1, "#4ade80");
      ctx.fillStyle = g2;
      ctx.fillRect(0, ROAD_TOP - 26, W, 30);
      const g3 = ctx.createLinearGradient(0, ROAD_TOP, 0, H);
      g3.addColorStop(0, "#cbd5e1");
      g3.addColorStop(1, "#94a3b8");
      ctx.fillStyle = g3;
      ctx.fillRect(0, ROAD_TOP, W, H - ROAD_TOP);
      ctx.strokeStyle = "rgba(255,255,255,.75)";
      ctx.lineWidth = 4;
      ctx.setLineDash([18, 16]);
      ctx.beginPath();
      ctx.moveTo(0, ROAD_TOP + 70);
      ctx.lineTo(W, ROAD_TOP + 70);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(0,0,0,.08)";
      ctx.fillRect(0, ROAD_TOP, W, 5);
    }
    function drawBase() {
      const x = 10;
      const y = 300;
      const w = 84;
      const h = 180;
      ctx.fillStyle = "#fff7ed";
      ctx.strokeStyle = "#c2410c";
      ctx.lineWidth = 3;
      roundRect(x, y + 40, w, h - 40, 10);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 8, y + 44);
      ctx.lineTo(x + w / 2, y - 6);
      ctx.lineTo(x + w + 8, y + 44);
      ctx.closePath();
      ctx.fillStyle = "#fb7185";
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#7dd3fc";
      roundRect(x + 14, y + 62, 22, 22, 4);
      ctx.fill();
      ctx.stroke();
      roundRect(x + 48, y + 62, 22, 22, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#a16207";
      roundRect(x + 28, y + 124, 28, 56, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.arc(x + 50, y + 154, 3, 0, 7);
      ctx.fill();
      for (let i = 0; i < WD_MAX_HEARTS; i += 1) {
        ctx.globalAlpha = i < g.hearts ? 1 : 0.25;
        ctx.font = "16px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("❤️", x + w / 2 - 26 + i * 26, y + 20);
      }
      ctx.globalAlpha = 1;
    }
    function drawMonster(m, isActive, ts) {
      const bob = Math.sin(ts / 230 + m.seed) * 2.5;
      const cy = m.y + bob;
      const R = 30;
      const sc = m.dying > 0 ? Math.max(0.05, m.dying / 0.34) : 1;
      ctx.save();
      ctx.translate(m.x, cy);
      ctx.scale(sc, sc);
      ctx.fillStyle = m.color.b;
      ctx.beginPath();
      ctx.moveTo(-18, -22);
      ctx.lineTo(-24, -40);
      ctx.lineTo(-6, -28);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(18, -22);
      ctx.lineTo(24, -40);
      ctx.lineTo(6, -28);
      ctx.closePath();
      ctx.fill();
      const grd = ctx.createRadialGradient(-10, -12, 4, 0, 0, R * 1.1);
      grd.addColorStop(0, m.color.f);
      grd.addColorStop(1, m.color.b);
      ctx.beginPath();
      ctx.ellipse(0, 0, R, R * 0.94, 0, 0, Math.PI * 2);
      ctx.fillStyle = grd;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0,0,0,.18)";
      ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(-11, -6, 8.5, 0, Math.PI * 2);
      ctx.arc(11, -6, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1f2a44";
      ctx.beginPath();
      ctx.arc(-13, -6, 4, 0, Math.PI * 2);
      ctx.arc(9, -6, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#1f2a44";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 10, 9, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      if (!isActive && m.dying <= 0) {
        ctx.fillStyle = "rgba(255,255,255,.9)";
        ctx.font = "900 22px " + FONT;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("?", 0, 14);
      }
      ctx.restore();
      if (m.dying > 0) return;
      if (isActive) {
        ctx.font = "800 15px " + FONT;
        const lines = wrapLines(m.q.prompt, 292);
        let lw = 0;
        for (let i = 0; i < lines.length; i += 1) lw = Math.max(lw, ctx.measureText(lines[i]).width);
        const bw = Math.min(W - 12, lw + 26);
        const lh = 19;
        const bh = lines.length * lh + 14;
        const bx = Math.max(6, Math.min(m.x - bw / 2, W - bw - 6));
        const by = Math.max(60, m.y - 30 - bh - 16);
        ctx.save();
        ctx.shadowColor = "rgba(245,158,11,.55)";
        ctx.shadowBlur = 12;
        roundRect(bx, by, bw, bh, 14);
        ctx.fillStyle = "#fffbeb";
        ctx.fill();
        ctx.restore();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#f59e0b";
        roundRect(bx, by, bw, bh, 14);
        ctx.stroke();
        const tipx = Math.max(bx + 18, Math.min(m.x, bx + bw - 18));
        ctx.beginPath();
        ctx.moveTo(tipx - 9, by + bh - 1);
        ctx.lineTo(tipx + 9, by + bh - 1);
        ctx.lineTo(tipx, by + bh + 12);
        ctx.closePath();
        ctx.fillStyle = "#fffbeb";
        ctx.fill();
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(tipx - 9, by + bh - 1);
        ctx.lineTo(tipx, by + bh + 12);
        ctx.lineTo(tipx + 9, by + bh - 1);
        ctx.stroke();
        ctx.fillStyle = "#1f2a44";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (let k = 0; k < lines.length; k += 1) ctx.fillText(lines[k], bx + bw / 2, by + 10 + lh * k + lh / 2 - 1);
        ctx.font = "18px sans-serif";
        ctx.fillText("👇", tipx, by - 13 + Math.sin(ts / 140) * 3);
      }
    }
    function draw(ts) {
      ctx.save();
      if (g.shake > 0) ctx.translate((Math.random() - 0.5) * g.shake, (Math.random() - 0.5) * g.shake);
      drawSky(ts);
      drawBase();
      const list = g.monsters.slice().sort((a, b) => b.x - a.x);
      const act = activeMonster(g);
      for (let i = 0; i < list.length; i += 1) drawMonster(list[i], list[i] === act, ts);
      for (let b = 0; b < g.beams.length; b += 1) {
        const bm = g.beams[b];
        const sx = ((bm.slot + 0.5) * W) / 3;
        const a = Math.max(0, bm.t / 0.24);
        ctx.globalAlpha = a;
        ctx.lineCap = "round";
        ctx.strokeStyle = "rgba(253,224,71,.95)";
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(sx, H - 36);
        ctx.lineTo(bm.x, bm.y);
        ctx.stroke();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(sx, H - 36);
        ctx.lineTo(bm.x, bm.y);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      for (let k = 0; k < g.parts.length; k += 1) {
        const p = g.parts[k];
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life / (p.max * 0.6)));
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (act && g.phase === "playing") {
        ctx.font = "900 17px " + FONT;
        const tl = wrapLines(act.q.prompt, W - 70);
        const th = 28 * tl.length + 14;
        roundRect(10, 8, W - 20, th, 16);
        ctx.fillStyle = "rgba(255,255,255,.94)";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#fbbf24";
        ctx.stroke();
        ctx.fillStyle = "#b45309";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.font = "16px sans-serif";
        ctx.fillText("❓", 20, 8 + th / 2);
        ctx.fillStyle = "#1f2a44";
        ctx.textAlign = "center";
        ctx.font = "900 17px " + FONT;
        for (let q = 0; q < tl.length; q += 1) ctx.fillText(tl[q], W / 2 + 8, 8 + 7 + 14 + q * 28);
      }
      for (let m = 0; m < g.floats.length; m += 1) {
        const f = g.floats[m];
        ctx.globalAlpha = Math.max(0, Math.min(1, f.life / (f.max * 0.45)));
        ctx.font = "900 " + f.size + "px " + FONT;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 4;
        ctx.strokeStyle = "rgba(255,255,255,.92)";
        ctx.strokeText(f.txt, f.x, f.y);
        ctx.fillStyle = f.color;
        ctx.fillText(f.txt, f.x, f.y);
      }
      ctx.globalAlpha = 1;
      if (g.banner) {
        const ba = Math.max(0, Math.min(1, g.banner.life / (g.banner.max * 0.35)));
        ctx.globalAlpha = ba;
        ctx.font = "900 22px " + FONT;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const bw2 = Math.min(W - 20, ctx.measureText(g.banner.txt).width + 40);
        roundRect(W / 2 - bw2 / 2, H * 0.34 - 26, bw2, 52, 26);
        ctx.fillStyle = "rgba(255,255,255,.96)";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#3b82f6";
        ctx.stroke();
        ctx.fillStyle = "#1d4ed8";
        ctx.fillText(g.banner.txt, W / 2, H * 0.34);
        ctx.globalAlpha = 1;
      }
      if (g.hurtFlash > 0) {
        ctx.fillStyle = "rgba(239,68,68," + g.hurtFlash * 0.22 + ")";
        ctx.fillRect(0, 0, W, H);
      }
      ctx.restore();
    }

    function frame(ts) {
      if (!g.lastTs) g.lastTs = ts;
      let dt = (ts - g.lastTs) / 1000;
      g.lastTs = ts;
      if (dt > 0.05) dt = 0.05;
      if (g.phase === "playing") step(dt);
      visualStep(dt);
      draw(ts);
      g.raf = window.requestAnimationFrame(frame);
    }

    // ── 안내 카드 ──
    function openGuide() {
      if (g.phase !== "guide") g.returnPhase = g.phase;
      g.phase = "guide";
      setGuideStep(0);
      setGuideOpen(true);
      syncButtonsOff();
    }
    function closeGuide() {
      setGuideOpen(false);
      if (!g.started) {
        freshGame();
      } else {
        g.phase = g.returnPhase || "playing";
        syncButtonsOff();
        syncActive();
      }
    }
    function toggleSound() {
      sound.on = !sound.on;
      saveSoundOn(sound.on);
      setSoundOn(sound.on);
      if (!sound.on && typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
        } catch (e) {
          /* 무시 */
        }
      }
      if (sound.on) {
        initAudio();
        beep(660, 0.08);
      }
    }
    function installApp() {
      try {
        if (window.InstallUX && typeof window.InstallUX.start === "function") window.InstallUX.start();
      } catch (e) {
        /* 설치 안내 불가 시 아무 일 없음 */
      }
    }

    apiRef.current = { onCannon, freshGame, openGuide, closeGuide, toggleSound, installApp };

    // 테스트/검증용 읽기 훅
    window.__WD = {
      get phase() {
        return g.phase;
      },
      get score() {
        return g.score;
      },
      get combo() {
        return g.combo;
      },
      get hearts() {
        return g.hearts;
      },
      get wave() {
        return g.wave;
      },
      get best() {
        return g.best;
      },
      get soundOn() {
        return sound.on;
      },
      get active() {
        const a = activeMonster(g);
        return a ? { id: a.id, prompt: a.q.prompt, kind: a.q.kind, ans: a.q.ans, choices: a.q.choices || null, x: a.x } : null;
      },
      onCannon,
    };

    g.raf = window.requestAnimationFrame(frame);
    // 첫 프레임 뒤 버튼 비활성 표시
    window.setTimeout(() => syncButtonsOff(), 0);

    return () => {
      window.cancelAnimationFrame(g.raf);
      window.clearTimeout(g.hintTimer);
      try {
        delete window.__WD;
      } catch (e) {
        window.__WD = undefined;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
        } catch (e) {
          /* 무시 */
        }
      }
    };
  }, []);

  // ───────────────────────────── 화면 조각 ─────────────────────────────
  const guideSteps = [
    { e: "👾", title: tr("p23.wordDefense.guide1Title"), desc: tr("p23.wordDefense.guide1Desc") },
    { e: "🔫", title: tr("p23.wordDefense.guide2Title"), desc: tr("p23.wordDefense.guide2Desc") },
    { e: "❤️", title: tr("p23.wordDefense.guide3Title"), desc: tr("p23.wordDefense.guide3Desc") },
  ];
  const gs = guideSteps[Math.min(guideStep, 2)] || guideSteps[0];

  const buttonsDisabled = !activeUi || guideOpen || !!over;
  const tenseLabels = [tr("p23.wordDefense.tensePast"), tr("p23.wordDefense.tensePresent"), tr("p23.wordDefense.tenseFuture")];
  let cannonLabels = tenseLabels;
  let cannonIcons = CANNON_ICONS;
  let cannonFonts = ["", "", ""];
  if (activeUi && activeUi.kind === "meaning") {
    cannonLabels = activeUi.choices;
    cannonIcons = null;
    cannonFonts = activeUi.choices.map((c) => cannonFontSizeFor(c));
  }

  const heartsTxt = [0, 1, 2].map((i) => (i < hud.hearts ? "❤️" : "🖤")).join("");

  return (
    <div className="wd-root" data-testid="wd-root" dir="ltr" lang={lang}>
      <style>{CSS}</style>
      <header className="wd-topbar">
        <Link to="/games" className="wd-tbtn" aria-label={tr("p23.wordDefense.homeAria")} data-testid="wd-home-link">
          🏠
        </Link>
        <div className="wd-ttl">
          👾 {tr("p23.wordDefense.title")} <small>{tr("p23.wordDefense.sub")}</small>
        </div>
        <button type="button" className="wd-tbtn" onClick={() => apiRef.current && apiRef.current.installApp()} aria-label={tr("p23.wordDefense.installAria")} data-testid="wd-install-btn">
          📲
        </button>
        <button
          type="button"
          className="wd-tbtn"
          onClick={() => apiRef.current && apiRef.current.toggleSound()}
          aria-label={soundOn ? tr("p23.wordDefense.soundOnAria") : tr("p23.wordDefense.soundOffAria")}
          aria-pressed={soundOn}
          data-testid="wd-sound-btn"
        >
          {soundOn ? "🔊" : "🔇"}
        </button>
        <button type="button" className="wd-tbtn" onClick={() => apiRef.current && apiRef.current.openGuide()} aria-label={tr("p23.wordDefense.helpAria")} data-testid="wd-help-btn">
          ❓
        </button>
      </header>

      <main className="wd-wrap">
        <div className="wd-hud" data-testid="wd-hud">
          <div className="wd-hud-box">
            <span className="wd-hud-l">{tr("p23.wordDefense.score")}</span>
            <span className="wd-hud-v" data-testid="wd-score">{hud.score}</span>
          </div>
          <div className="wd-hud-box">
            <span className="wd-hud-l">{tr("p23.wordDefense.combo")}</span>
            <span className="wd-hud-v" data-testid="wd-combo">{hud.combo}</span>
          </div>
          <div className="wd-hud-box wd-hearts">
            <span className="wd-hud-v" data-testid="wd-hearts" aria-label={tr("p23.wordDefense.heartsAria", { n: hud.hearts })}>{heartsTxt}</span>
          </div>
          <div className="wd-hud-box">
            <span className="wd-hud-l">{tr("p23.wordDefense.wave")}</span>
            <span className="wd-hud-v" data-testid="wd-wave">{hud.wave}</span>
          </div>
        </div>

        <div className="wd-stage" data-testid="wd-stage">
          <canvas ref={canvasRef} className="wd-cv" />
          {over && (
            <div className="wd-overlay" data-testid="wd-gameover">
              <div className="wd-go-card">
                <div className="wd-go-emoji">💔</div>
                <h2>{tr("p23.wordDefense.overTitle")}</h2>
                <p>
                  {tr("p23.wordDefense.score")} <b data-testid="wd-go-score">{over.score}</b> · {tr("p23.wordDefense.wave")} <b data-testid="wd-go-wave">{over.wave}</b>
                </p>
                <p className="wd-go-best" data-testid="wd-best">
                  {over.newBest ? "🏆 " + tr("p23.wordDefense.newBest") + " " : tr("p23.wordDefense.best") + " "}
                  {over.best}
                </p>
                <button type="button" className="wd-btn primary" onClick={() => apiRef.current && apiRef.current.freshGame()} data-testid="wd-again-btn">
                  {tr("p23.wordDefense.again")} 🔄
                </button>
                <Link to="/games" className="wd-btn ghost" data-testid="wd-togames-btn">
                  {tr("p23.wordDefense.toGames")}
                </Link>
              </div>
            </div>
          )}
        </div>

        <div className="wd-cannons" data-testid="wd-cannons">
          {[0, 1, 2].map((i) => (
            <button
              key={i}
              type="button"
              ref={(el) => {
                btnRefs.current[i] = el;
              }}
              className={`wd-cannon wd-c${i}`}
              data-i={i}
              data-testid={`wd-cannon-${i}`}
              aria-label={cannonLabels[i]}
              aria-disabled={buttonsDisabled}
              onClick={() => apiRef.current && apiRef.current.onCannon(i)}
            >
              {hintSlot === i && (
                <span className="wd-c-hint" data-testid={`wd-hint-${i}`}>
                  ✓ {tr("p23.wordDefense.hintLabel")}
                </span>
              )}
              {cannonIcons && <span className="wd-c-ico">{cannonIcons[i]}</span>}
              <span className="wd-c-txt" style={cannonFonts[i] ? { fontSize: cannonFonts[i] } : undefined}>
                {cannonLabels[i]}
              </span>
            </button>
          ))}
        </div>
      </main>

      {guideOpen && (
        <div className="wd-modal" role="dialog" aria-modal="true" aria-label={tr("p23.wordDefense.title")} data-testid="wd-guide">
          <div className="wd-guide">
            <div className="wd-dots" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <i key={i} className={i <= guideStep ? "wd-on" : ""} />
              ))}
            </div>
            <div className="wd-guide-emoji" data-testid="wd-guide-emoji">{gs.e}</div>
            <h2 data-testid="wd-guide-title">{gs.title}</h2>
            <p data-testid="wd-guide-desc">{gs.desc}</p>
            <div className="wd-guide-nav">
              <button
                type="button"
                className="wd-btn ghost"
                style={guideStep === 0 ? { visibility: "hidden" } : undefined}
                onClick={() => setGuideStep((s) => Math.max(0, s - 1))}
                data-testid="wd-guide-prev"
              >
                ◀ {tr("p23.wordDefense.prev")}
              </button>
              <button
                type="button"
                className="wd-btn primary"
                onClick={() => {
                  if (guideStep < 2) setGuideStep((s) => s + 1);
                  else if (apiRef.current) apiRef.current.closeGuide();
                }}
                data-testid="wd-guide-next"
              >
                {guideStep === 2 ? tr("p23.wordDefense.start") : tr("p23.wordDefense.next") + " ▶"}
              </button>
            </div>
            <div style={{ marginTop: 8, fontSize: 12, fontWeight: 700, color: "#94a3b8" }} data-testid="wd-guide-step">
              {guideStep + 1} / 3
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
