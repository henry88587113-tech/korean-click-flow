// 2026-12-31 🛠️ 뮤즈 자동검수 FAIL 31건 — 말문클릭 13건 수리 회귀 테스트 (SW malmunclick-v1.1.84)
//   node qa-gate/muse31-kcf-tests.mjs
//
//  #1 타이핑 오답 사유 — 교체형 오답은 '글자가 누락되었습니다'가 아니라 일반 안내(부분 문자열 순서 검사)
//  #2 이미지 단어 찾기 초성 힌트 — 목표 개수(maxFindForImage)만큼만 표시
//  #3 빈칸 채우기 초급 7문항 + 즉시 퀴즈 7문항 — 맥락 단서(유일 정답)
//  #4 티키타카 초급 8문항 — 복수 정답 보기 교체
//  #5 SW v1.1.84
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const json = (rel) => JSON.parse(read(rel));

// #1 타이핑 오답 사유
const tu = read("base44/shared/typingAnswerUtils.ts");
assert.match(tu, /function isSubsequence\(shortText: string, longText: string\): boolean/);
assert.match(tu, /if \(isSubsequence\(normalizedUserAnswer, normalizedCorrectAnswer\)\) \{\s*errorType = "missing_character";\s*errorDetail = "글자가 누락되었습니다\.";/);
assert.match(tu, /errorDetail = "정답과 다른 단어·문장입니다\. 정답 문장을 다시 확인해 주세요\.";/);
assert.match(tu, /if \(isSubsequence\(normalizedCorrectAnswer, normalizedUserAnswer\)\) \{\s*errorType = "extra_character";/);

// 순수 로직 복제 시뮬레이션: 정답 "저는 아침을 먹어요"에 "먹다" → 누락 아님
function isSubsequence(shortText, longText) {
  let i = 0;
  for (let j = 0; j < longText.length && i < shortText.length; j += 1) {
    if (shortText[i] === longText[j]) i += 1;
  }
  return i === shortText.length;
}
assert.equal(isSubsequence("먹다", "저는아침을먹어요"), false, "먹다 는 교체형 오답");
assert.equal(isSubsequence("먹어", "저는아침을먹어요"), true, "먹어 는 요 한 글자 누락");
assert.equal(isSubsequence("먹어요", "저는아침을먹어요"), true, "진짜 글자 누락");
assert.equal(isSubsequence("저는아침을먹어요", "저는 아침을 먹어요!".replace(/\s+/g, "").replace(/[.!?]/g, "")), true, "같은 문장");

// #2 이미지 단어 찾기 힌트 목록 — 목표 개수만
const iw = read("src/components/games/ImageWordTypingGameRunner.jsx");
assert.match(iw, /currentWords\.slice\(0, Math\.max\(1, maxFindForImage\)\)\.map\(\(word\) => \{/);
assert.ok(!/iw-hint-list[\s\S]{0,200}currentWords\.map\(/.test(iw), "힌트 목록은 목표 개수만");

// #3 빈칸 채우기 초급 7문항
const fb = json("public/content/kcf-bank/fill_blank.json");
const b = Object.fromEntries(fb.beginner.map((q) => [q.code.split("_").pop(), q]));
const expectFb = {
  "0004": { sentence: "해가 뜨는 아침에 일어나서 얼굴을 씻어요.", key: "아침에" },
  "0088": { sentence: "불은 뜨겁고 얼음은 차가워요. 불로 손을 데면 아파요.", key: "불은 뜨겁고" },
  "0016": { sentence: "같이 놀 약속을 정하려고 친구에게 전화를 걸어요.", key: "친구에게" },
  "0073": { sentence: "일어나서 학교에 가려고 아침 여덟 시에 알람이 울려요.", key: "아침 여덟 시에" },
  "0055": { sentence: "학교 예절로, 선생님이 들어오시면 자리에서 일어나요.", key: "선생님이 들어오시면" },
  "0037": { sentence: "요리하기 전에 손을 씻어요. 음식에 세균이 들어가지 않게 하려는 거예요.", key: "요리하기 전에" },
  "0013": { sentence: "학교에 가져갈 공책에 제 이름을 써요.", key: "공책에" },
};
for (const [code, want] of Object.entries(expectFb)) {
  const q = b[code];
  assert.ok(q, `fill_blank ${code}`);
  assert.equal(q.sentence, want.sentence, `fill_blank ${code} sentence`);
  assert.equal(q.key, want.key, `fill_blank ${code} key`);
  assert.ok(q.sentence.includes(q.key));
  assert.equal(q.wrongs.length, 3);
  assert.ok(!q.wrongs.includes(q.key));
  assert.equal(new Set([q.key, ...q.wrongs]).size, 4, `fill_blank ${code} 보기 중복 없음`);
}

// 즉시 퀴즈 7문항도 같은 단서로 갱신(문장·힌트 일치)
const iq = json("public/content/kcf-bank/instant_quiz.json").questions;
const byCode = Object.fromEntries(iq.map((q) => [q.code.split("_").pop(), q]));
for (const [code, want] of Object.entries(expectFb)) {
  const q = byCode[code];
  assert.ok(q, `instant ${code}`);
  assert.equal(q.full, want.sentence, `instant ${code} full`);
  assert.ok(q.prompt.includes("___"), `instant ${code} 빈칸`);
  assert.equal(q.answer, want.key, `instant ${code} answer`);
  assert.ok(q.prompt.includes("___") && !q.prompt.replace("___", want.key).includes("___"));
  assert.equal(q.prompt.replace("___", q.answer), q.full, `instant ${code} prompt+answer == full`);
  assert.ok(q.options.length === 4 && new Set(q.options).size === 4);
  assert.equal(q.options.filter((o) => o === q.answer).length, 1);
}

// #4 티키타카 초급 8문항
const tk = json("public/content/kcf-bank/tikitaka.json");
const tkb = Object.fromEntries(tk.beginner.map((q) => [q.code, q]));
const TC = (set, no) => `tikitaka_korean_beginner_${set}_malmoonclick_korean_tikitaka_beginner_set${set}_200_${no}`;
const expectTk = {
  [TC(4, "0095")]: { options: ["일곱 시에 일어나요.", "침대에서 일어나요.", "저녁 일곱 시에 와요.", "저녁 일곱 시예요."], answer: "일곱 시에 일어나요." },
  [TC(3, "0014")]: { options: ["걸어서 십 분 걸려요.", "걸어서 가요.", "지하철역이 아주 커요.", "지하철역에서 만나요."], answer: "걸어서 십 분 걸려요." },
  [TC(3, "0094")]: { options: ["기차로 두 시간 정도 걸려요.", "고향에 자주 가요.", "고향 친구가 보고 싶어요.", "기차표를 예매했어요."], answer: "기차로 두 시간 정도 걸려요." },
  [TC(2, "0151")]: { options: ["약 이십 분 걸려요.", "주말에 세차해요.", "세차장이 집 옆에 있어요.", "세차를 자주 해요."], answer: "약 이십 분 걸려요." },
  [TC(4, "0082")]: { options: ["파란 통에 버려요.", "아침에 버려요.", "제가 버려요.", "매일 버려요."], answer: "파란 통에 버려요." },
  [TC(1, "0069")]: { options: ["전용 통에 버려요.", "저녁에 버려요.", "제가 버려요.", "손으로 버려요."], answer: "전용 통에 버려요." },
  [TC(1, "0027")]: { options: ["네, 문 앞에 있어요.", "네, 병원에 왔어요.", "네, 택배 상자는 커요.", "아니요, 택배를 보냈어요."], answer: "네, 문 앞에 있어요." },
  [TC(1, "0187")]: { options: ["오 분 후에 와요.", "2번 승강장에 와요.", "급행열차가 와요.", "승강장이 아주 넓어요."], answer: "오 분 후에 와요." },
};
for (const [code, want] of Object.entries(expectTk)) {
  const q = tkb[code];
  assert.ok(q, `tikitaka ${code}`);
  assert.deepEqual(q.options, want.options, `tikitaka ${code} options`);
  assert.equal(q.answer, want.answer, `tikitaka ${code} answer`);
  assert.equal(new Set(q.options).size, 4);
  assert.equal(q.options.filter((o) => o === q.answer).length, 1);
}

// #5 SW 버전
assert.match(read("public/sw.js"), /const CACHE = 'malmunclick-v(?:1\.(?:1\.(?:8[4-9]|9\d)|[2-9]\.\d+)|[2-9]\.\d+\.\d+)';/);

console.log("말문클릭 뮤즈 31건 수리 회귀 PASS (탭핑·힌트·빈칸7·즉시7·티키타카8·SW)");
