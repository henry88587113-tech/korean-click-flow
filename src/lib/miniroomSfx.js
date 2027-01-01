// 🎵 미니룸 무료 경쾌 효과음 — Web Audio API 로 그 자리에서 합성(외부 음원 파일 0 · 추가 비용 ₩0)
//
// · 사용자 첫 터치(버튼 클릭) 안에서만 AudioContext 를 만들고 켠다 → 브라우저 자동재생 정책 안전
// · 상단 🔊/🔇 버튼으로 언제든 끌 수 있다(설정은 localStorage 'kcf_miniroom_sound_v1' 에 기억)
// · 소리를 못 내는 환경(구형 브라우저·무음 모드)에서도 화면은 조용히 그대로 동작한다

const SOUND_KEY = "kcf_miniroom_sound_v1";
let ctx = null;

export function isMiniroomSoundOn() {
  try {
    const v = window.localStorage.getItem(SOUND_KEY);
    return v !== "0";
  } catch {
    return true;
  }
}

export function setMiniroomSoundOn(on) {
  try {
    window.localStorage.setItem(SOUND_KEY, on ? "1" : "0");
  } catch {
    /* noop */
  }
}

function ensureCtx() {
  if (typeof window === "undefined") return null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

function tone(c, { freq, start = 0, dur = 0.08, type = "sine", gain = 0.07, freqEnd = null }) {
  const t0 = c.currentTime + start;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
}

function noiseBurst(c, { start = 0, dur = 0.035, gain = 0.05 }) {
  const t0 = c.currentTime + start;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(g);
  g.connect(c.destination);
  src.start(t0);
}

/**
 * 효과음 재생.
 * kind: 'tap'(버튼 클릭) · 'coin'(쌀알 적립 띠링!) · 'pop'(소품 놓기 톡!) · 'clap'(응원 짝짝!)
 *       · 'levelup'(레벨업 팡파레) · 'heart'(미니미 인사) · 'wrong'(아쉬워요) · 'door'(문 열고 들어가기 휘잉)
 * force=true 면 음소거와 상관없이 한 번 울린다(음소거 해제 직후 확인음).
 */
export function playSfx(kind = "tap", force = false) {
  try {
    if (!force && !isMiniroomSoundOn()) return;
    const c = ensureCtx();
    if (!c) return;
    switch (kind) {
      case "coin":
        tone(c, { freq: 987.77, dur: 0.09, type: "triangle", gain: 0.065 });
        tone(c, { freq: 1318.51, start: 0.08, dur: 0.18, type: "triangle", gain: 0.065 });
        break;
      case "pop":
        tone(c, { freq: 430, freqEnd: 170, dur: 0.09, type: "sine", gain: 0.085 });
        break;
      case "clap":
        noiseBurst(c, { start: 0, dur: 0.03, gain: 0.05 });
        noiseBurst(c, { start: 0.09, dur: 0.03, gain: 0.05 });
        noiseBurst(c, { start: 0.18, dur: 0.04, gain: 0.06 });
        break;
      case "levelup":
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
          tone(c, { freq: f, start: i * 0.11, dur: 0.16, type: "triangle", gain: 0.065 }),
        );
        tone(c, { freq: 1318.51, start: 0.46, dur: 0.3, type: "triangle", gain: 0.055 });
        break;
      case "heart":
        tone(c, { freq: 783.99, dur: 0.07, type: "sine", gain: 0.045 });
        tone(c, { freq: 1046.5, start: 0.07, dur: 0.12, type: "sine", gain: 0.045 });
        break;
      // 🐶 v1.3.0 강아지 인사 「멍!」 — 짧은 두 번 "멍 멍" (Web Audio 합성 · 음원 파일 0)
      case "bark":
        tone(c, { freq: 520, freqEnd: 280, dur: 0.09, type: "triangle", gain: 0.075 });
        tone(c, { freq: 600, freqEnd: 300, start: 0.12, dur: 0.09, type: "triangle", gain: 0.07 });
        break;
      case "wrong":
        tone(c, { freq: 233, freqEnd: 185, dur: 0.16, type: "sine", gain: 0.055 });
        break;
      case "door":
        noiseBurst(c, { start: 0, dur: 0.2, gain: 0.03 });
        tone(c, { freq: 392, freqEnd: 784, dur: 0.2, type: "sine", gain: 0.05 });
        tone(c, { freq: 1174.66, start: 0.2, dur: 0.16, type: "triangle", gain: 0.04 });
        break;
      case "tap":
      default:
        tone(c, { freq: 660, dur: 0.045, type: "sine", gain: 0.045 });
    }
  } catch {
    /* 소리는 없어도 화면은 그대로 */
  }
}
