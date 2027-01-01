// 2027-01-01 🧪 뮤즈 자동검수 FAIL 3건(말문클릭) 수리 회귀 테스트
//   node qa-gate/muse0101-fixes-tests.mjs
//  ① [문제 품질] 대결 Q1 문항 s036 — 본문·힌트 불일치 수리: “___ 가져다 주세요.” (음식을 우리 집까지) → 집으로
//  ② [점수·인원] 대결 완료 화면 — 방 코드·문제 수가 비지 않게 URL 코드 + 기억한 meta + 완주 index 폴백 (normalizeRoom 도 문서 ID 에서 코드 복구)
//  ③ [학습 게임] 대결 입장 화면 국기/언어 목록 — 비라틴 문자 라벨(日本·中国·ไทย·भारत·မြန်မာ·السعودية …) 제거 → 어느 기기에서나 그려지는 로마자 영문명

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as EXTRA from "../src/data/koreanEscapeQuestionsExtra.js";
import * as BASE from "../src/data/koreanEscapeQuestions.js";
import { BATTLE_FLAGS } from "../src/lib/battleFlags.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const src = (rel) => read(`src/${rel}`);
let pass = 0;
const fails = [];
const ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? " — " + detail : ""}`);
};

const allQuestions = () => {
  const out = [];
  for (const mod of [BASE, EXTRA]) {
    for (const v of Object.values(mod)) {
      if (Array.isArray(v) && v.length && v[0] && typeof v[0] === "object" && "q" in v[0]) out.push(...v);
    }
  }
  return out;
};
const ALL = allQuestions();

/* ① s036 본문·힌트·정답 일치 */
{
  const s036 = EXTRA.S2.find((q) => q.id === "s036");
  ok("① s036 이 문제 은행에 있다", !!s036);
  ok("① s036 본문이 배달 힌트에 맞는 자연스러운 문장 — “___ 가져다 주세요.” (음식을 우리 집까지)",
    s036 && s036.q.includes("“___ 가져다 주세요.”") && s036.q.includes("음식을 우리 집까지"), s036 && s036.q);
  ok("① s036 정답 집으로가 보기에 정확히 1개 · 오답 보기 3개", s036 && s036.options.filter((o) => o === s036.answer).length === 1 && s036.options.length === 4 && s036.answer === "집으로");
  ok("① s036 해설에 완성 문장(집으로 가져다 주세요.) 포함", s036 && s036.why.includes("집으로 가져다 주세요"));
  const broken = ALL.filter((q) => /“___ 가 주세요\.”/.test(q.q));
  ok("① ‘___ 가 주세요.’ 처럼 불완전한 빈칸 문장 0건 (유사 문장 함께 점검)", broken.length === 0, broken.map((q) => q.id).join(","));
  const badAnswer = ALL.filter((q) => !Array.isArray(q.options) || !q.options.includes(q.answer) || q.options.filter((o) => o === q.answer).length !== 1);
  ok("① 방탈출 전체 문항 — 정답이 보기에 정확히 1개", badAnswer.length === 0, badAnswer.slice(0, 4).map((q) => q.id).join(","));
  const s061 = EXTRA.S2.find((q) => q.id === "s061");
  ok("① s061 힌트 모순 표현 제거 — (빠르게)", s061 && s061.q.includes("(빠르게)") && !s061.q.includes("서두르지 않고"));
}

/* ② 대결 완료 화면 방 코드·문제 수 */
{
  const join = src("pages/battle/BattleJoin.jsx");
  const room = src("lib/battleRoom.js");
  ok("② BattleJoin — 방 코드는 room.code → 기억한 meta → URL 코드 순서로 폴백", /const roomCode = String\(room\?\.code \|\| roomMeta\.code \|\| code \|\| ''\)\.toUpperCase\(\)/.test(join));
  ok("② BattleJoin — 방 제목·난이도도 기억한 meta 로 폴백", join.includes("const unitTitle = room?.unit_title || roomMeta.unitTitle || ''") && join.includes("roomMeta.levelLabel"));
  ok("② BattleJoin — 문제 수는 questions 길이·question_count·기억한 total·완주 index 순서로 0 이 되지 않는다", /const roomQuestionCount = Math\.max\(/.test(join) && /const totalBeforeFinish = roomQuestionCount \|\| roomMeta\.total \|\| 0/.test(join) && /const total = totalBeforeFinish \|\| \(\(me\?\.finished_ms \|\| doneLocal\) \? Number\(me\?\.index\) \|\| 0 : 0\)/.test(join));
  ok("② BattleJoin 헤더 — {room.code} 직접 표시 제거 · roomCode·total·data-testid battle-join-meta", join.includes("data-testid=\"battle-join-meta\"") && join.includes("{roomCode} · {t('battle.lobby.count')} {total}") && !join.includes("{t('battle.lobby.code')} {room.code}"));
  ok("② BattleJoin — 한 번 확인한 방 정보를 useRef 로 기억", join.includes("const roomMetaRef = useRef({ code: '', unitTitle: '', level: '', levelLabel: '', total: 0 })") && join.includes("if (roomQuestionCount > 0) m.total = roomQuestionCount"));
  ok("② normalizeRoom — 문서에 code 가 없어도 문서 ID(battle_XXXXXX)에서 방 코드 복구", /const codeFromId = String\(raw\.__id \|\| ''\)\.replace\(\/\^battle_\/i, ''\)/.test(room) && /code: String\(raw\.code \|\| codeFromId \|\| ''\)\.toUpperCase\(\)/.test(room));
  ok("② normalizeRoom — question_count 가 없으면 questions 길이로 채움(기존 유지)", /question_count: num\(raw\.question_count, Array\.isArray\(raw\.questions\) \? raw\.questions\.length : 0\)/.test(room));
  // 완료 화면 문구에 실제 값이 들어갈 자리 확인
  ok("② 완료(완주) 카드 — me.score·me.correct·myRank 그대로(본문 정상 유지)", join.includes("t('battle.join.finishedTitle', { score: me.score })") && join.includes("t('battle.join.finishedSub', { correct: me.correct, rank: myRank || '-' })"));
}

/* ③ 대결 입장 화면 국기·언어 목록 로마자 표기 */
{
  ok("③ 국기 13개 그대로", BATTLE_FLAGS.length === 13 && BATTLE_FLAGS.every((f) => f.code && f.emoji && f.label));
  const nonLatin = BATTLE_FLAGS.filter((f) => /[^\x20-\x7E]/.test(f.label));
  ok("③ 국기 라벨 전부 로마자 영문명(비라틴 문자 0 — □ 박스 깨짐 원인 제거)", nonLatin.length === 0, nonLatin.map((f) => `${f.code}:${f.label}`).join(","));
  const byCode = Object.fromEntries(BATTLE_FLAGS.map((f) => [f.code, f.label]));
  ok("③ 핵심 라벨 — Korea · Japan · China · Thailand · India · Myanmar · Saudi Arabia",
    byCode.kr === "Korea" && byCode.jp === "Japan" && byCode.cn === "China" && byCode.th === "Thailand" && byCode.in === "India" && byCode.mm === "Myanmar" && byCode.sa === "Saudi Arabia",
    JSON.stringify(byCode));
  const join = src("pages/battle/BattleJoin.jsx");
  ok("③ BattleJoin 국기 버튼 — 국기 위·라벨 아래 2줄(48px) · 라벨 한 줄(nowrap 10.5px)이라 단어 중간 잘림 0", join.includes('className="whitespace-nowrap text-[10.5px] leading-none"') && join.includes("min-h-[48px] min-w-0 flex-col items-center justify-center") && !join.includes('<span className="min-w-0 truncate" data-no-i18n>{f.label}</span>'));
  ok("③ 국기 이모지는 기존 Twemoji 전용 글꼴(.kcf-flag) 그대로", join.includes('className="kcf-flag shrink-0 text-lg leading-none"'));
  ok("③ flagForLang·normalizeBattleFlag 동작 유지", (() => {
    const m = src("lib/battleFlags.js");
    return m.includes("export function flagForLang") && m.includes("export function normalizeBattleFlag") && m.includes("const FLAG_SET = new Set(BATTLE_FLAGS.map((f) => f.emoji))");
  })());
}

if (fails.length) {
  console.log(`\n🧪 뮤즈 FAIL 3건 수리 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`🧪 뮤즈 FAIL 3건 수리 회귀 테스트: ${pass}/${pass} PASS`);
