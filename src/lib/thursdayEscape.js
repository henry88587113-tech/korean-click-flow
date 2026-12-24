/**
 * thursdayEscape.js — 🚪 목요일 저녁 Zoom 수업용 '초급반 / 중급반 방탈출' (순수 로직 · 0원)
 *
 *  · 고정 슬롯: 초급반 방(목 20:00~21:00) · 중급반 방(목 21:00~22:00)
 *  · [🚀 방탈출 시작] → 그 주 학생들이 주 3회 코스·오답노트에서 푼 문항을 '오답 우선'으로 최대 5문항 자동 추출
 *      ① 오답(learning_logs 의 wrong 기록) → ② 이번 주 오늘의 15분 코스 문항(같은 seed 로 재현) → ③ 같은 레벨 문제은행 보충
 *  · 방 코드는 '주(월요일 날짜)+슬롯'으로 정해지는 6자리 코드(같은 주에는 같은 방) → 링크 모양 ?room=CODE&lang=ko
 *  · 학생 화면: 4지선다·타이핑·문장 나열을 섞어 5문항 · 강사 16:9 중계 화면 링크 별도
 *  · Firestore 문서: escape_rooms/thu_{CODE} (방) · escape_rooms/thu_rec_{weekStart}_{slot}_{pid} (출석·점수 기록)
 *
 * 이 파일은 Firestore·브라우저에 의존하지 않는다(테스트에서 그대로 import).
 */
import {
  addDays,
  buildTodayCourse,
  hashSeed,
  isOrderCorrect,
  isTypingCorrect,
  kstDay,
  kstWeekDates,
  mulberry32,
  normalizeAnswerText,
  normalizeSchedule,
} from "./autoStudy.js";

export const ESCAPE_SET_MAX = 5;
export const ESCAPE_ROOM_COLLECTION = "escape_rooms";
export const ESCAPE_ROOM_ENTITY = "ThursdayEscapeRoom";
export const ESCAPE_RECORD_ENTITY = "ThursdayEscapeRecord";
export const ESCAPE_ROOM_PREFIX = "thu_";
export const ESCAPE_RECORD_PREFIX = "thu_rec_";
export const ESCAPE_SCORE_PER_CORRECT = 100;

export const THURSDAY_SLOTS = [
  {
    id: "beginner",
    level: "beginner",
    emoji: "🌱",
    course: "초급",
    startHour: 20,
    endHour: 21,
    timeLabel: "20:00–21:00",
    titleKey: "p16.thuEscape.slotBeginner",
    timeKey: "p16.thuEscape.slotTimeBeginner",
  },
  {
    id: "intermediate",
    level: "intermediate",
    emoji: "🚀",
    course: "중급",
    startHour: 21,
    endHour: 22,
    timeLabel: "21:00–22:00",
    titleKey: "p16.thuEscape.slotIntermediate",
    timeKey: "p16.thuEscape.slotTimeIntermediate",
  },
];

export function slotById(id) {
  return THURSDAY_SLOTS.find((s) => s.id === id) || THURSDAY_SLOTS[0];
}

/* ───────────── 주(월~일)·코드 ───────────── */

/** 이번 주 월요일 (YYYY-MM-DD, KST) */
export function kstWeekStart(nowMs = Date.now()) {
  return kstWeekDates(nowMs)[0];
}

/** 월요일부터 7일 */
export function kstWeekRange(weekStart) {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

/** "12/21 ~ 12/27" 라벨 */
export function weekRangeLabel(weekStart) {
  const end = addDays(weekStart, 6);
  const f = (k) => `${Number(k.slice(5, 7))}/${Number(k.slice(8, 10))}`;
  return `${f(weekStart)} ~ ${f(end)}`;
}

const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // O/0, I/1, L 제외

/** 주+슬롯으로 정해지는 고정 방 코드 6자리 (TH + 4자) */
export function makeThursdayRoomCode(weekStart, slotId) {
  const h = hashSeed(`thu-room|${weekStart}|${slotId}`);
  let n = h >>> 0;
  let out = "TH";
  for (let i = 0; i < 4; i += 1) {
    out += CODE_CHARS[n % CODE_CHARS.length];
    n = Math.floor(n / CODE_CHARS.length) + (h % 97);
  }
  return out;
}

export function normalizeThursdayCode(code) {
  return String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

export function roomDocId(code) {
  return `${ESCAPE_ROOM_PREFIX}${normalizeThursdayCode(code)}`;
}

export function recordDocId(weekStart, slotId, pid) {
  const safePid = String(pid || "p").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) || "p";
  return `${ESCAPE_RECORD_PREFIX}${weekStart}_${slotId}_${safePid}`;
}

/** 다음(또는 진행 중인) 목요일 — 오늘이 목요일이고 22시 전이면 오늘 */
export function nextThursdayKey(nowMs = Date.now()) {
  const kst = new Date(nowMs + 9 * 3600 * 1000);
  const dow = kst.getUTCDay(); // 0=일
  const hour = kst.getUTCHours();
  const today = kstDay(nowMs);
  if (dow === 4 && hour < 22) return today;
  const ahead = (4 - dow + 7) % 7;
  return addDays(today, ahead === 0 ? 7 : ahead);
}

/* ───────────── 문제 변환 ───────────── */

function shuffled(list, rnd) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function fillBlankSentence(sentence, answer) {
  const s = String(sentence || "").trim();
  const a = String(answer || "").trim();
  if (!a) return s;
  const i = s.indexOf(a);
  return i < 0 ? s : `${s.slice(0, i)}___${s.slice(i + a.length)}`;
}

/**
 * 공통 문항(오토코스 문항·오답 기록) → 방탈출 문항(choice | typing | order)
 * 반환 전 정답 1개 검증. 만들 수 없으면 null.
 */
export function toEscapeQuestion(q, source, rnd, sourceIndex = 0) {
  if (!q) return null;
  const base = { source, sourceIndex };
  const type = String(q.type || "");

  // 4지선다 오답 기록 (choice / fill_blank / listening / wrong_sentence …)
  if (Array.isArray(q.options) && q.options.length >= 2 && q.answer) {
    const opts = shuffled(uniqStrings(q.options.map((o) => String(o))), rnd);
    const answer = String(q.answer);
    if (opts.length < 2) return null;
    if (opts.filter((o) => normalizeAnswerText(o) === normalizeAnswerText(answer)).length !== 1) return null;
    const prompt = String(q.prompt || q.sentence || "").trim() || String(q.meaning || "").trim() || "?";
    return {
      ...base,
      id: `thu:${source}:${q.id || prompt}:${answer}`,
      type: "choice",
      prompt,
      options: opts,
      answer,
      meaning: String(q.meaning || ""),
      hint: String(q.hint || ""),
    };
  }
  // 문장 나열
  if (Array.isArray(q.correctOrder) && q.correctOrder.length >= 3 && q.answer) {
    const correct = q.correctOrder.map((t) => String(t));
    let tokens = shuffled(correct, rnd);
    if (tokens.join("|") === correct.join("|")) tokens = [...tokens.slice(1), tokens[0]];
    return {
      ...base,
      id: `thu:${source}:${q.id || q.answer}`,
      type: "order",
      prompt: String(q.meaning || "").trim() || "",
      tokens,
      correctOrder: correct,
      answer: String(q.answer),
      acceptedAnswers: Array.isArray(q.acceptedAnswers) ? q.acceptedAnswers : (Array.isArray(q.accepted_answers) ? q.accepted_answers : []),
      meaning: String(q.meaning || ""),
    };
  }
  // 문장 나열 토큰만 있는 오답 기록(tokens + answer)
  if (Array.isArray(q.tokens) && q.answer && q.tokens.length >= 3) {
    const tokens = shuffled(q.tokens.map((t) => String(t)), rnd);
    if (normalizeAnswerText(tokens.join(" ")) !== normalizeAnswerText(tokens.slice().reverse().join(" "))) {
      return {
        ...base,
        id: `thu:${source}:${q.id || q.answer}`,
        type: "order",
        prompt: String(q.meaning || "").trim() || "",
        tokens,
        answer: String(q.answer),
        acceptedAnswers: Array.isArray(q.accepted) ? q.accepted : [],
        meaning: String(q.meaning || ""),
      };
    }
  }
  // 타이핑 (그림 낱말 · 동사 시제 · 단어)
  if (q.answer && (type === "verb_tense" || type === "image_word" || type === "typing" || type === "word")) {
    return {
      ...base,
      id: `thu:${source}:${q.id || q.answer}`,
      type: "typing",
      prompt: String(q.prompt || "").trim(),
      answer: String(q.answer),
      accepted: Array.isArray(q.accepted) ? q.accepted.map((a) => String(a)) : [String(q.answer)],
      imageUrl: q.imageUrl ? String(q.imageUrl) : "",
      hintWords: Array.isArray(q.hintWords) ? q.hintWords.map((w) => String(w)) : [],
      hint: String(q.hint || ""),
      meaning: String(q.meaning || ""),
    };
  }
  return null;
}

function uniqStrings(list) {
  const seen = new Set();
  const out = [];
  for (const s of list || []) {
    const key = normalizeAnswerText(s);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

function questionKey(q) {
  return `${normalizeAnswerText(q.prompt)}|${normalizeAnswerText(q.answer)}`;
}

function wrongRecordToSource(item) {
  // learning_logs.entries[].wrong[] 에 저장되는 모양
  // { id, type, prompt, answer, options?, tokens?, meaning?, hint?, imageUrl?, accepted?, hintWords? }
  if (!item || !item.answer) return null;
  return { ...item, id: item.id || `wrong:${item.type || "q"}:${item.prompt || ""}:${item.answer}` };
}

/**
 * 이번 주 학생들의 오답·코스 문항에서 최대 5문항 추출 (오답 우선)
 * @param {object} args { level, weekDates, students:[{uid,name,schedule,log:{entries}}], banks, seed }
 * @returns {{ questions:Array, sources:{wrong,course,bank}, matchedStudents:number, totalStudents:number, weekDates:Array }}
 */
export function extractThursdayQuestions({ level = "beginner", weekDates = [], students = [], banks = {}, seed = 0 } = {}) {
  const lvl = level === "intermediate" ? "intermediate" : "beginner";
  const rnd = mulberry32(hashSeed(`thu-set|${seed}|${lvl}`));
  const wk = new Set(weekDates || []);

  const withEntries = (students || []).map((s) => {
    const entries = Array.isArray(s.log?.entries) ? s.log.entries : (Array.isArray(s.entries) ? s.entries : []);
    const weekEntries = entries.filter((e) => e && wk.has(e.date));
    const sched = s.schedule ? normalizeSchedule(s.schedule) : null;
    return { ...s, entries, weekEntries, scheduleLevel: sched ? sched.level : "" };
  });
  const matched = withEntries.filter((s) => s.scheduleLevel === lvl && s.weekEntries.length > 0);
  const base = matched.length ? matched : withEntries.filter((s) => s.weekEntries.length > 0);

  const out = [];
  const used = new Set();
  const push = (q) => {
    if (!q || out.length >= ESCAPE_SET_MAX) return false;
    const k = questionKey(q);
    if (used.has(k)) return false;
    used.add(k);
    out.push(q);
    return true;
  };

  // ① 오답 우선 — 이번 주 학생들이 틀린 문항(많이 틀린 것 먼저, 최신 먼저)
  const wrongMap = new Map();
  base.forEach((s) => {
    s.weekEntries.forEach((e) => {
      const wrongs = Array.isArray(e.wrong) ? e.wrong : [];
      wrongs.forEach((w) => {
        const item = wrongRecordToSource(w);
        if (!item) return;
        const key = String(item.id || `${item.prompt}|${item.answer}`);
        const prev = wrongMap.get(key);
        if (prev) {
          prev.count += 1;
          if (String(e.at || "") > String(prev.at || "")) prev.at = String(e.at || "");
        } else {
          wrongMap.set(key, { count: 1, at: String(e.at || ""), item });
        }
      });
    });
  });
  const wrongCandidates = [...wrongMap.values()]
    .sort((a, b) => b.count - a.count || String(b.at).localeCompare(String(a.at)));
  let wrongCount = 0;
  for (const c of wrongCandidates) {
    if (out.length >= ESCAPE_SET_MAX) break;
    const q = toEscapeQuestion(c.item, "wrong", rnd);
    if (q && push(q)) wrongCount += 1;
  }

  // ② 이번 주 오늘의 15분 코스 문항 — 같은 날·레벨·학생이면 같은 코스(결정적 재현)
  const coursePool = [];
  base.forEach((s) => {
    const dates = [...new Set(s.weekEntries.filter((e) => e.source === "course").map((e) => e.date))].sort();
    dates.forEach((dateKey) => {
      try {
        const course = buildTodayCourse({
          level: lvl,
          dateKey,
          uid: s.uid || "",
          banks: {
            imageWords: banks.iwBeginner || [],
            transforms: banks.stBeginner || [],
            transformsIntermediate: banks.stIntermediate || [],
            orderRows: banks.soBeginner || [],
            orderRowsIntermediate: banks.soIntermediate || [],
          },
        });
        (course.steps || []).forEach((st) => {
          (st.questions || []).forEach((q) => coursePool.push({ q, dateKey, uid: s.uid || "" }));
        });
      } catch (e) { /* 한 학생 코스 재현 실패는 건너뛴다 */ }
    });
  });
  // 같은 문항이 여러 학생에게 나왔으면 한 번만 — 학생 순서는 결정적 셔플
  const courseShuffled = shuffled(coursePool, rnd);
  let courseCount = 0;
  for (const entry of courseShuffled) {
    if (out.length >= ESCAPE_SET_MAX) break;
    const q = toEscapeQuestion(entry.q, "course", rnd);
    if (q && push(q)) courseCount += 1;
  }

  // ③ 부족하면 같은 레벨 문제은행에서 보충 (fill_blank · sentence_order · verb_typing · wrong_sentence)
  let bankCount = 0;
  if (out.length < ESCAPE_SET_MAX) {
    const pickLvl = (bank, intKey, begKey) => {
      if (!bank) return [];
      if (lvl === "intermediate") {
        const int = bank[intKey] || [];
        return int.length >= 8 ? int : [...int, ...(bank[begKey] || [])];
      }
      return bank[begKey] || [];
    };
    const fillRows = shuffled(pickLvl(banks.fb, "intermediate", "beginner"), rnd).slice(0, 20);
    const orderRows = shuffled(pickLvl(banks.so, "intermediate", "beginner"), rnd).slice(0, 20);
    const verbRows = shuffled(pickLvl(banks.vb, "intermediate", "beginner"), rnd).slice(0, 20);
    const wsRows = shuffled(pickLvl(banks.ws, "intermediate", "beginner"), rnd).slice(0, 20);
    const bankPool = [];
    fillRows.forEach((r, i) => {
      if (r && r.sentence && r.key && Array.isArray(r.wrongs) && r.wrongs.length >= 3 && String(r.sentence).includes(String(r.key))) {
        bankPool.push({ kind: i, q: { id: `bank:fb:${r.code || r.sentence}`, type: "choice", prompt: fillBlankSentence(r.sentence, r.key), options: [r.key, ...r.wrongs.slice(0, 3)], answer: r.key, meaning: r.meaning || "", hint: r.hint || "" } });
      }
    });
    orderRows.forEach((r, i) => {
      if (r && r.answer && Array.isArray(r.correctOrder) && r.correctOrder.length >= 3) {
        bankPool.push({ kind: i + 0.1, q: { id: `bank:so:${r.code || r.answer}`, type: "sentence_order", correctOrder: r.correctOrder, answer: r.answer, accepted_answers: r.accepted_answers || [], meaning: r.meaning || "" } });
      }
    });
    verbRows.forEach((r, i) => {
      if (r && r.verb_prompt && r.answer) {
        bankPool.push({ kind: i + 0.2, q: { id: `bank:vb:${r.code || r.answer}`, type: "typing", prompt: r.verb_prompt, answer: r.answer, accepted: r.accepted || [], meaning: r.meaning || r.answer } });
      }
    });
    wsRows.forEach((r, i) => {
      if (r && r.instruction && r.corrected_sentence && Array.isArray(r.options) && r.options.length === 4) {
        bankPool.push({ kind: i + 0.3, q: { id: `bank:ws:${r.code || r.corrected_sentence}`, type: "choice", prompt: r.instruction, options: r.options, answer: r.corrected_sentence, meaning: r.translation || "" } });
      }
    });
    // 종류가 골고루 섞이게: kind 값을 rnd 로 흔들어 정렬
    const mixed = shuffled(bankPool, rnd).sort((a, b) => (a.kind % 3) - (b.kind % 3) || 0);
    for (const entry of mixed) {
      if (out.length >= ESCAPE_SET_MAX) break;
      const q = toEscapeQuestion(entry.q, "bank", rnd);
      if (q && push(q)) bankCount += 1;
    }
  }

  return {
    questions: out,
    sources: { wrong: wrongCount, course: courseCount, bank: bankCount },
    matchedStudents: matched.length,
    totalStudents: withEntries.length,
    weekDates: [...wk],
  };
}

/* ───────────── 채점 ───────────── */

export function gradeThursdayQuestion(q, response) {
  if (!q || response == null) return false;
  if (q.type === "choice") {
    return normalizeAnswerText(response) !== "" && normalizeAnswerText(response) === normalizeAnswerText(q.answer);
  }
  if (q.type === "typing") {
    return isTypingCorrect(response, Array.isArray(q.accepted) && q.accepted.length ? q.accepted : [q.answer]);
  }
  if (q.type === "order") {
    return isOrderCorrect(Array.isArray(response) ? response : [], {
      answer: q.answer,
      acceptedAnswers: Array.isArray(q.acceptedAnswers) ? q.acceptedAnswers : [],
    });
  }
  return false;
}

export function scoreForCorrect(correct) {
  return Math.max(0, Math.round(Number(correct) || 0)) * ESCAPE_SCORE_PER_CORRECT;
}

/* ───────────── 저장 모양 정규화 ───────────── */

export function normalizeThursdayRoom(raw, id = "") {
  if (!raw || typeof raw !== "object") return null;
  const code = normalizeThursdayCode(raw.code || String(id || "").replace(/^thu_/i, ""));
  const playersRaw = raw.players && typeof raw.players === "object" ? raw.players : {};
  const players = {};
  Object.keys(playersRaw).forEach((pid) => {
    const p = playersRaw[pid] || {};
    players[pid] = {
      pid,
      name: String(p.name || "").slice(0, 24) || "Guest",
      uid: String(p.uid || ""),
      joinedAt: Number(p.joinedAt) || 0,
      score: Number(p.score) || 0,
      correct: Number(p.correct) || 0,
      answered: Number(p.answered) || 0,
      total: Number(p.total) || ESCAPE_SET_MAX,
      progress: Number(p.progress) || 0,
      lastCorrect: typeof p.lastCorrect === "boolean" ? p.lastCorrect : null,
      finishedAt: Number(p.finishedAt) || 0,
      durationMs: Number(p.durationMs) || 0,
    };
  });
  return {
    id: id || roomDocId(code),
    code,
    entity: ESCAPE_ROOM_ENTITY,
    weekStart: String(raw.weekStart || ""),
    slot: raw.slot === "intermediate" ? "intermediate" : "beginner",
    course: String(raw.course || (raw.slot === "intermediate" ? "중급" : "초급")),
    title: String(raw.title || ""),
    status: raw.status === "ended" ? "ended" : raw.status === "live" ? "live" : "ready",
    round: Number(raw.round) || 0,
    createdAt: Number(raw.createdAt) || 0,
    startedAt: Number(raw.startedAt) || 0,
    endedAt: Number(raw.endedAt) || 0,
    createdBy: String(raw.createdBy || ""),
    questions: Array.isArray(raw.questions) ? raw.questions : [],
    sources: raw.sources && typeof raw.sources === "object" ? raw.sources : { wrong: 0, course: 0, bank: 0 },
    studentCount: Number(raw.studentCount) || 0,
    players,
  };
}

export function normalizeThursdayRecord(raw, id = "") {
  if (!raw || typeof raw !== "object") return null;
  return {
    id,
    entity: ESCAPE_RECORD_ENTITY,
    weekStart: String(raw.weekStart || ""),
    slot: raw.slot === "intermediate" ? "intermediate" : "beginner",
    roomCode: String(raw.roomCode || ""),
    pid: String(raw.pid || ""),
    name: String(raw.name || "").slice(0, 24) || "Guest",
    uid: String(raw.uid || ""),
    joinedAt: Number(raw.joinedAt) || 0,
    finishedAt: Number(raw.finishedAt) || 0,
    correct: Number(raw.correct) || 0,
    total: Number(raw.total) || ESCAPE_SET_MAX,
    score: Number(raw.score) || 0,
    durationMs: Number(raw.durationMs) || 0,
    attempts: Number(raw.attempts) || 1,
  };
}

/**
 * 열공 랭킹 정렬 — 점수 높은 순 → 맞힌 수 → 먼저 끝낸 시간 → 이름
 * players: 방의 players map (또는 배열)
 */
export function rankThursdayPlayers(players) {
  const list = Array.isArray(players) ? players : Object.values(players || {});
  return [...list].sort((a, b) => {
    const d = (Number(b.score) || 0) - (Number(a.score) || 0);
    if (d !== 0) return d;
    const c = (Number(b.correct) || 0) - (Number(a.correct) || 0);
    if (c !== 0) return c;
    const aDone = Number(a.finishedAt) || Number.MAX_SAFE_INTEGER;
    const bDone = Number(b.finishedAt) || Number.MAX_SAFE_INTEGER;
    if (aDone !== bDone) return aDone - bDone;
    return String(a.name || "").localeCompare(String(b.name || ""));
  });
}

export { kstDay };
