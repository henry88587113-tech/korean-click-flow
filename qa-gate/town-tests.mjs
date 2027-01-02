// 2027-01-01 🏘️ 코리언클릭 타운 2단계 (v1.1.97 → v1.1.98 → v1.1.99 → v1.2.0 → v1.2.1 깐깐 채점) 회귀 테스트
//   node qa-gate/town-tests.mjs
//
//  ① 파스텔 픽셀 에셋 — town-map.png(3:4) + inside-cafe/bank/conv/hospital.png(4:3) · public/miniroom 3MB 미만
//  ② 마을 포털 6곳 — 🏠 내 미니룸 · 🏦 쌀알 은행 · ☕ 서울 카페 · 🏪 편의점 · 🏥 병원 · 🏫 학교 (좌표·반경·문·간판·출구)
//  ③ 롤플레잉 상황 데이터 — 카페·편의점·병원 각 3종 · 정답 보기 정확히 1개 · 모델 문장은 채점 통과
//  ④ 한국어 채점 judgeReply — v1.2.1 깐깐 개편(rules + 모범 문장 일치율 75% + confidence 0.55 · unclear 무차감) · 정답/오답/빈칸/공백·문장부호 무시/대체 정상 답
//  ⑤ 쌀알 🍚 로직 — 성공 +15(잔액·누적 점수) · 아쉬움 -5(0 아래로 안 내려감) · 기록 townLog 최근 12줄 · 저장/복원
//  ⑥ 이동·포털 판정 — clampTownPos · stepToward · portalDistance(가로 0.75 보정) · nearestPortal · combineVector
//  ⑦ 배선 — App /town 라우트 · 내 방 현관문 포털 + 조이스틱 · 마을 지도·입장 버튼·은행·학교·롤플레잉 · SW v1.1.98 · fabVisibility
//  ⑨ v1.1.98 — 걷기 스프라이트·발밑 그림자·원근 크기·깊이 정렬·충돌 보정·문 전환(상세 검증은 qa-gate/walk-motion-tests.mjs)
//  ⑧ 안전 원칙 — 도토리/🌰/acorn 0 · 금지어 0 · 결제 UI 0 · 서버/유료 API 0 · 개인정보 0 · 비현금 안내 1줄 · 기존 miniroom 100% 보존

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  TOWN_ASSET_BASE,
  TOWN_BOUNDS,
  TOWN_BUILDINGS,
  TOWN_HINT_TEXT,
  TOWN_MAP,
  TOWN_PENALTY_RICE,
  TOWN_PORTALS,
  TOWN_PORTAL_MAP,
  TOWN_REWARD_RICE,
  TOWN_SAFETY_LINE,
  TOWN_SPAWN,
} from "../src/data/townData.js";
import {
  MINIROOM_CHAR_MAP,
  MINIROOM_PROP_MAP,
  MINIROOM_WELCOME_OWNED,
  MINIROOM_WELCOME_PLACED,
} from "../src/data/miniroomData.js";
import * as MR from "../src/lib/miniroom.js";
import * as T from "../src/lib/town.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const src = (rel) => read(`src/${rel}`);
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
let pass = 0;
const fails = [];
const ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? " — " + detail : ""}`);
};

const pngSize = (file) => {
  const b = fs.readFileSync(file);
  if (b.length < 24 || b[0] !== 0x89 || b[1] !== 0x50 || b[2] !== 0x4e || b[3] !== 0x47) return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), bytes: b.length };
};

/* ① 파스텔 픽셀 에셋 */
{
  const dir = "public/miniroom";
  const files = fs.existsSync(path.join(ROOT, dir)) ? fs.readdirSync(path.join(ROOT, dir)) : [];
  const want = ["town-map.png", "inside-cafe.png", "inside-bank.png", "inside-conv.png", "inside-hospital.png"];
  ok("① 마을 지도 + 건물 실내 4장 모두 존재", want.every((f) => files.includes(f)), want.filter((f) => !files.includes(f)).join(","));
  const map = pngSize(path.join(ROOT, dir, "town-map.png"));
  ok("① town-map.png PNG · 3:4 비율(768×1024)", Boolean(map) && map.w === TOWN_MAP.w && map.h === TOWN_MAP.h && TOWN_MAP.w * 4 === TOWN_MAP.h * 3, map && `${map.w}×${map.h}`);
  for (const n of ["cafe", "bank", "conv", "hospital"]) {
    const s = pngSize(path.join(ROOT, dir, `inside-${n}.png`));
    ok(`① inside-${n}.png PNG · 4:3(800×600)`, Boolean(s) && s.w === 800 && s.h === 600, s && `${s.w}×${s.h}`);
  }
  const total = files.filter((f) => f.endsWith(".png")).reduce((a, f) => a + fs.statSync(path.join(ROOT, dir, f)).size, 0);
  ok("① public/miniroom 전체 PNG 3MB 미만(정적 에셋 · 추가 비용 ₩0)", total > 0 && total < 3 * 1024 * 1024, `${Math.round(total / 1024)}KB`);
  ok("① 기존 11장(빈 방·미니미 2·소품 8) 그대로 보존", ["room-empty.png", "char-hanbok.png", "char-hoodie.png", ...Object.values(MINIROOM_PROP_MAP).map((p) => p.img)].every((f) => files.includes(f)));
  ok("① TOWN_ASSET_BASE = ./miniroom/", TOWN_ASSET_BASE === "./miniroom/");
  ok("① 건물 실내 이미지 경로 — bank/cafe/conv/hospital", ["bank", "cafe", "conv", "hospital"].every((id) => TOWN_BUILDINGS[id].interior === `inside-${id}.png` && files.includes(TOWN_BUILDINGS[id].interior)));
}

/* ② 마을 포털 8곳 (v1.3.0 강아지샵·소품가게 추가) */
{
  ok("② 포털 8곳", TOWN_PORTALS.length === 8, String(TOWN_PORTALS.length));
  ok("② 포털 id — home·bank·cafe·conv·hospital·school·petshop·propstore", TOWN_PORTALS.map((p) => p.id).join(",") === "home,bank,cafe,conv,hospital,school,petshop,propstore");
  ok("② 포털 id 중복 0", new Set(TOWN_PORTALS.map((p) => p.id)).size === 8);
  ok("② 포털 이름 — 내 미니룸·쌀알 은행·서울 카페·편의점·병원·학교·강아지샵·소품가게", ["내 미니룸", "쌀알 은행", "서울 카페", "편의점", "병원", "학교", "강아지샵", "소품가게"].every((n, i) => TOWN_PORTALS[i].name === n));
  ok("② 포털마다 이모지·설명·배지·문·출구", TOWN_PORTALS.every((p) => p.emoji && p.name && p.sub && p.badge && p.door && p.exit && p.r > 0));
  const inBounds = (x, y) => x >= 0 && x <= 100 && y >= 0 && y <= 100;
  ok("② 포털 좌표·배지·문·출구 모두 지도 0~100% 안", TOWN_PORTALS.every((p) => inBounds(p.x, p.y) && inBounds(p.badge.x, p.badge.y) && inBounds(p.door.x, p.door.y) && p.door.w > 0 && p.door.h > 0 && inBounds(p.exit.x, p.exit.y)));
  ok("② 모든 포털 트리거 좌표가 걷기 범위(TOWN_BOUNDS) 안", TOWN_PORTALS.every((p) => p.x >= TOWN_BOUNDS.minX && p.x <= TOWN_BOUNDS.maxX && p.y >= TOWN_BOUNDS.minY && p.y <= TOWN_BOUNDS.maxY));
  ok("② 스폰(내 미니룸 문 앞)은 어느 포털 반경 밖 — 바로 입장 버튼이 켜지지 않는다", T.nearestPortal(TOWN_SPAWN.x, TOWN_SPAWN.y) === null && T.clampTownPos(TOWN_SPAWN.x, TOWN_SPAWN.y).x === TOWN_SPAWN.x);
  ok("② 건물 출구에 서면 그 건물 반경 밖(나오자마자 다시 입장되지 않음)", TOWN_PORTALS.every((p) => T.nearestPortal(p.exit.x, p.exit.y) === null), TOWN_PORTALS.filter((p) => T.nearestPortal(p.exit.x, p.exit.y)).map((p) => p.id).join(","));
  ok("② 각 포털 문 앞 좌표에 서면 그 포털이 잡힌다", TOWN_PORTALS.every((p) => (T.nearestPortal(p.x, p.y) || {}).id === p.id));
  ok("② TOWN_PORTAL_MAP 조회", TOWN_PORTAL_MAP.bank.name === "쌀알 은행" && TOWN_PORTAL_MAP.home.route === undefined);
  ok("② 첫 입장 한 줄 힌트 문구 그대로", TOWN_HINT_TEXT === "조이스틱·터치로 걷고, 문 앞에서 [입장]을 눌러요!");
  ok("② 보상·차감 상수 +15 / -5", TOWN_REWARD_RICE === 15 && TOWN_PENALTY_RICE === 5);
}

/* ③ 롤플레잉 상황 데이터 */
{
  for (const id of ["cafe", "conv", "hospital"]) {
    const b = TOWN_BUILDINGS[id];
    ok(`③ ${id} 상황 6~8종(v1.3.2 확장) · NPC 이름·이모지·첫 인사`, Array.isArray(b.scenarios) && b.scenarios.length >= 6 && b.scenarios.length <= 8 && b.npcName && b.npcEmoji && b.greet);
    ok(`③ ${id} 상황 id 중복 0`, new Set(b.scenarios.map((s) => s.id)).size === b.scenarios.length);
    for (const sc of b.scenarios) {
      ok(`③ ${id}/${sc.id} 제목·힌트·NPC 대사·모델 문장·응답`, Boolean(sc.title && sc.hint && sc.npc && sc.model && sc.reply));
      ok(`③ ${id}/${sc.id} 채점 규칙 있음`, Array.isArray(sc.rules) && sc.rules.length >= 1 && sc.rules.every((r) => Array.isArray(r) && r.length >= 1 && r.every((g) => Array.isArray(g) && g.length >= 1)));
      ok(`③ ${id}/${sc.id} 보기 3개 · 정답 보기 정확히 1개`, Array.isArray(sc.choices) && sc.choices.length === 3 && sc.choices.filter((c) => c.ok).length === 1);
      ok(`③ ${id}/${sc.id} 모델 문장은 채점 통과`, T.judgeReply(sc, sc.model).ok === true, sc.model);
      for (const c of sc.choices) {
        const j = T.judgeReply(sc, c.text);
        ok(`③ ${id}/${sc.id} 보기 판정 일치 — ${c.text}`, j.ok === Boolean(c.ok), `ok=${j.ok}`);
      }
    }
  }
  const school = TOWN_BUILDINGS.school;
  ok("③ 학교 직통 링크 4개 — 한글 소리 룰렛·짝꿍 동사 룰렛·입트임 드릴·읽기클릭", Array.isArray(school.links) && school.links.length === 4 && school.links.map((l) => l.id).join(",") === "hangul,verb,drill,read");
  ok("③ 학교 링크 주소 — /games/hangul-roulette · /games/verb-roulette · /games/pattern-drill", school.links[0].to === "/games/hangul-roulette" && school.links[1].to === "/games/verb-roulette" && school.links[2].to === "/games/pattern-drill");
  ok("③ 읽기클릭은 새 창 외부 링크(무료 PWA)", /^https:\/\/henry88587113-tech\.github\.io\/read-click\//.test(school.links[3].href || ""));
  ok("③ 은행 실내 데이터 — 출석·레벨·쌀알·기록", TOWN_BUILDINGS.bank.interior === "inside-bank.png" && TOWN_BUILDINGS.bank.desc.includes("출석") && TOWN_BUILDINGS.bank.desc.includes("레벨") && TOWN_BUILDINGS.bank.desc.includes("쌀알"));
}

/* ④ 한국어 채점 judgeReply — v1.2.1 깐깐 채점 (rules 핵심 표현 + 모범 문장 글자 일치율 >= 75% + 마이크 confidence >= 0.55) */
{
  const cafe = TOWN_BUILDINGS.cafe.scenarios;
  const conv = TOWN_BUILDINGS.conv.scenarios;
  const hos = TOWN_BUILDINGS.hospital.scenarios;
  ok("④ normalizeKorean — 소문자·공백·문장부호 제거", T.normalizeKorean("  아이스  아메리카노!! ") === "아이스아메리카노");
  ok("④ 기준 상수 — 일치율 75% · 신뢰도 0.55", T.TOWN_PASS_SCORE === 75 && T.TOWN_MIN_CONFIDENCE === 0.55);
  ok("④ levenshtein 편집거리 — 같은 말 0 · 빈 문자열 길이 · 다른 글자 수", T.levenshtein("가나다", "가나다") === 0 && T.levenshtein("", "abc") === 3 && T.levenshtein("가나다", "가라마") === 2);
  ok("④ textSimilarity — 같은 말 100% · 완전히 다른 말 0~낮음", T.textSimilarity("아이스 아메리카노 한 잔 주세요.", "아이스 아메리카노 한 잔 주세요") === 100 && T.textSimilarity("가나다", "xyz") === 0 && T.textSimilarity("아이스 아메리카노 한 잔 주세요", "음 아메리카노 뭐지 그냥 주세요 랄랄라") < 75);

  // ★ v1.2.1 브리프 필수 검증 케이스
  const okOrder = T.judgeReply(cafe[0], "아이스 아메리카노 한 잔 주세요");
  ok("④ [v1.2.1] '아이스 아메리카노 한 잔 주세요' → ok:true · score>=95", okOrder.ok === true && okOrder.reason === "ok" && okOrder.score >= 95 && okOrder.rulesOk === true, JSON.stringify(okOrder));
  const sloppy = T.judgeReply(cafe[0], "음 아메리카노 뭐지 그냥 주세요 랄랄라");
  ok("④ [v1.2.1] 키워드만 끼워 넣은 엉뚱한 문장 → ok:false · reason wrong · score<75 (-5🍚)", sloppy.ok === false && sloppy.reason === "wrong" && sloppy.rulesOk === true && sloppy.score < 75, JSON.stringify(sloppy));
  const shortOrder = T.judgeReply(cafe[0], "아메리카노 주세요");
  ok("④ [v1.2.1] '아메리카노 주세요' (너무 짧음·누락) → rules는 맞지만 일치율 < 75 → ok:false · score<75", shortOrder.ok === false && shortOrder.rulesOk === true && shortOrder.score < 75 && shortOrder.score === T.textSimilarity("아메리카노 주세요", cafe[0].model), JSON.stringify(shortOrder));
  const hereAlt = T.judgeReply(cafe[2], "여기서 마실게요");
  ok("④ [v1.2.1] '여기서 마실게요' (포장·매장 대체 정답) → ok:true · score>=95", hereAlt.ok === true && hereAlt.score >= 95, JSON.stringify(hereAlt));
  ok("④ [v1.2.1] '매장에서 먹을게요' 대체 정답도 ok:true", T.judgeReply(cafe[2], "매장에서 먹을게요").ok === true);
  const confLow = T.judgeReply(cafe[0], "아이스 아메리카노 한 잔 주세요", { confidence: 0.3 });
  ok("④ [v1.2.1] confidence 0.3 → ok:false · reason 'unclear' · confidencePct 30 · score 100", confLow.ok === false && confLow.reason === "unclear" && confLow.confidencePct === 30 && confLow.score >= 95, JSON.stringify(confLow));
  const confNone = T.judgeReply(cafe[0], "아이스 아메리카노 한 잔 주세요", { confidence: undefined });
  ok("④ [v1.2.1] confidence undefined (미지원 기기) → 신뢰도 검사 생략 · 정상 통과 · confidencePct 없음", confNone.ok === true && confNone.confidencePct === undefined, JSON.stringify(confNone));
  ok("④ [v1.2.1] confidence 0 (미제공) → 생략하고 정상 통과", T.judgeReply(cafe[0], "아이스 아메리카노 한 잔 주세요", { confidence: 0 }).ok === true && T.judgeReply(cafe[0], "아이스 아메리카노 한 잔 주세요", 0).confidencePct === undefined);
  ok("④ [v1.2.1] confidence 0.55 이상 통과 · 0.54 미만 unclear · 숫자로 바로 넘겨도 동일", T.judgeReply(cafe[0], "아이스 아메리카노 한 잔 주세요", { confidence: 0.55 }).ok === true && T.judgeReply(cafe[0], "아이스 아메리카노 한 잔 주세요", { confidence: 0.54 }).reason === "unclear" && T.judgeReply(cafe[0], "아이스 아메리카노 한 잔 주세요", 0.8).confidencePct === 80);
  ok("④ [v1.2.1] 오답은 confidence가 낮아도 wrong(-5🍚) — unclear는 내용은 맞고 신뢰도만 낮은 경우", T.judgeReply(cafe[0], "오늘 날씨가 좋아요", { confidence: 0.2 }).reason === "wrong");

  // 기존 규칙 + 깐깐 개편 후 정상/오답
  ok("④ 카페 주문 — 모범 문장 그대로는 통과 · 살짝 줄인 '아이스 아메리카노 주세요'도 85% 통과", T.judgeReply(cafe[0], "아이스 아메리카노 한 잔 주세요.").ok && T.judgeReply(cafe[0], "아이스 아메리카노 주세요").score === 85 && T.judgeReply(cafe[0], "아이스 아메리카노 주세요").ok);
  ok("④ 카페 주문 — 모범 문장과 다른 짧은 주문('커피 한 잔 주세요!'·'라떼 할게요')은 일치율 75% 미만으로 아쉬움", !T.judgeReply(cafe[0], "커피 한 잔 주세요!").ok && T.judgeReply(cafe[0], "커피 한 잔 주세요!").score < 75 && !T.judgeReply(cafe[0], "라떼 할게요").ok);
  ok("④ 카페 주문 — 오답", !T.judgeReply(cafe[0], "오늘 날씨가 좋아요.").ok && !T.judgeReply(cafe[0], "아메리카노").ok);
  ok("④ 카페 사이즈 — 큰 사이즈/작게/작은 사이즈로/보통 사이즈로 모두 통과 · '보통이요'는 너무 짧아 아쉬움", T.judgeReply(cafe[1], "큰 사이즈로 주세요").ok && T.judgeReply(cafe[1], "작게 주세요").ok && T.judgeReply(cafe[1], "작은 사이즈로 주세요").ok && T.judgeReply(cafe[1], "보통 사이즈로 주세요").ok && !T.judgeReply(cafe[1], "보통이요").ok);
  ok("④ 카페 사이즈 — 키워드만 끼워 넣은 엉뚱한 문장은 아쉬움", !T.judgeReply(cafe[1], "음 큰 사이즈로 뭐지 그냥 주세요 랄랄라").ok && T.judgeReply(cafe[1], "음 큰 사이즈로 뭐지 그냥 주세요 랄랄라").score < 75);
  ok("④ 카페 포장·매장 — 포장해 주세요/여기서 마실게요 모두 통과 · 상관없는 말은 아쉬움", T.judgeReply(cafe[2], "포장해 주세요.").ok && T.judgeReply(cafe[2], "여기서 마실게요.").ok && !T.judgeReply(cafe[2], "지하철역이 멀어요.").ok && !T.judgeReply(cafe[2], "포장 뭐지 그냥 주세요 랄랄라").ok);
  ok("④ 편의점 삼각김밥 — 모범 문장 통과 · 개수 없는 '삼각김밥 있어요?'는 일치율 56%로 아쉬움 · 오답", T.judgeReply(conv[0], "삼각김밥 두 개 주세요").ok && !T.judgeReply(conv[0], "삼각김밥 있어요?").ok && T.judgeReply(conv[0], "삼각김밥 있어요?").score < 75 && !T.judgeReply(conv[0], "물건이 비싸요").ok);
  ok("④ 편의점 라면 위치 — 모범 문장·'라면 어디에 있어요?' 통과 · '라면 어디 있어요'는 70%로 아쉬움 · 오답", T.judgeReply(conv[1], "컵라면은 어디에 있어요?").ok && T.judgeReply(conv[1], "라면 어디에 있어요?").ok && !T.judgeReply(conv[1], "라면 어디 있어요").ok && !T.judgeReply(conv[1], "라면을 매일 끓여요").ok);
  ok("④ 편의점 아아·카드 — 주문+결제를 다 갖춘 모범 문장만 통과 · 한쪽만 말하면 아쉬움", T.judgeReply(conv[2], "아이스 아메리카노 한 잔 주세요. 카드로 할게요.").ok && !T.judgeReply(conv[2], "아이스 아메리카노 한 잔 주세요").ok && !T.judgeReply(conv[2], "아아 한 잔 주세요").ok && !T.judgeReply(conv[2], "카드로 할게요").ok && !T.judgeReply(conv[2], "오늘은 집에 가요").ok);
  ok("④ 병원 증상 3종 — 배가 아파요 / 머리가 아파요 / 열이 나요·열이 있어요·열이 높아요", T.judgeReply(hos[0], "배가 아파요").ok && T.judgeReply(hos[1], "머리 아파요").ok && T.judgeReply(hos[2], "열이 나요").ok && T.judgeReply(hos[2], "열이 있어요").ok && T.judgeReply(hos[2], "열이 높아요").ok);
  ok("④ 병원 오답 — 배가 고파요 · 머리가 길어요 · 밥을 먹었어요", !T.judgeReply(hos[0], "배가 고파요").ok && !T.judgeReply(hos[1], "머리가 길어요").ok && !T.judgeReply(hos[2], "밥을 먹었어요").ok);
  ok("④ 빈 말·공백은 empty(차감 없이 다시 말하기 안내) · score 0", T.judgeReply(hos[0], "   ").reason === "empty" && T.judgeReply(hos[0], "").reason === "empty" && T.judgeReply(hos[0], "").score === 0 && T.judgeReply(null, "배가 아파요").ok === false);
  ok("④ 잘못된 rules 도 방어", T.judgeReply({ rules: null }, "배가 아파요").ok === false);
  ok("④ 반환값 — 모든 판정에 score(0~100 정수) 포함 · confidencePct는 있을 때만", [okOrder, sloppy, shortOrder, hereAlt, confLow, confNone].every((j) => Number.isInteger(j.score) && j.score >= 0 && j.score <= 100) && confLow.confidencePct === 30 && confNone.confidencePct === undefined);
  ok("④ altModels — 정반대·동의 정상 답이 있는 상황(사이즈·포장/매장·열)에만 설정", Array.isArray(cafe[1].altModels) && Array.isArray(cafe[2].altModels) && Array.isArray(hos[2].altModels) && cafe[1].altModels.includes("작게 주세요.") && cafe[2].altModels.includes("여기서 마실게요.") && cafe[2].altModels.includes("매장에서 먹을게요.") && !cafe[0].altModels);
}

/* ⑤ 쌀알 🍚 로직 — 기존 kcf_miniroom_v1 상태와 연동 */
{
  const s0 = MR.defaultState();
  ok("⑤ 기본 상태에 townLog [] 추가 · 기존 값 그대로(쌀알 30·웰컴 3개)", Array.isArray(s0.townLog) && s0.townLog.length === 0 && s0.rice === 30 && s0.lifetime === 30 && s0.owned.length === MINIROOM_WELCOME_OWNED.length && s0.placed.length === MINIROOM_WELCOME_PLACED.length);
  const r1 = MR.rewardTownRoleplay(s0, "☕", "서울 카페", "음료 주문하기 성공");
  ok("⑤ 성공 +15🍚 — 잔액 45 · 누적 지식 점수 45", r1.ok && r1.amount === 15 && r1.state.rice === 45 && r1.state.lifetime === 45);
  ok("⑤ 성공 기록 — gain · 15 · ☕ 서울 카페 · 라벨", r1.state.townLog.length === 1 && r1.state.townLog[0].kind === "gain" && r1.state.townLog[0].amount === 15 && r1.state.townLog[0].emoji === "☕" && r1.state.townLog[0].place === "서울 카페" && r1.state.townLog[0].label === "음료 주문하기 성공");
  ok("⑤ 원본 상태 불변", s0.rice === 30 && s0.townLog.length === 0);
  const p1 = MR.penalizeTownRoleplay(r1.state, "🏪", "편의점", "다시 도전");
  ok("⑤ 아쉬움 -5🍚 — 잔액 40 · 누적 지식 점수는 그대로 45", p1.ok && p1.amount === 5 && p1.state.rice === 40 && p1.state.lifetime === 45);
  ok("⑤ 차감 기록 — spend · 5 · 최신이 맨 앞", p1.state.townLog.length === 2 && p1.state.townLog[0].kind === "spend" && p1.state.townLog[0].amount === 5 && p1.state.townLog[1].kind === "gain");
  const low = { ...s0, rice: 3 };
  const pLow = MR.penalizeTownRoleplay(low, "🏥", "병원", "다시 도전");
  ok("⑤ 쌀알 3🍚 일 때 아쉬움 — 3만 차감되고 0 (음수 없음)", pLow.amount === 3 && pLow.state.rice === 0 && pLow.state.townLog[0].amount === 3);
  const zero = { ...s0, rice: 0 };
  const pZero = MR.penalizeTownRoleplay(zero, "🏥", "병원", "다시 도전");
  ok("⑤ 쌀알 0🍚 일 때 아쉬움 — 차감 0 · 잔액 0 유지(음수 방지)", pZero.amount === 0 && pZero.state.rice === 0);
  let logState = s0;
  for (let i = 0; i < 20; i += 1) logState = MR.rewardTownRoleplay(logState, "☕", "서울 카페", `연습 ${i}`).state;
  ok("⑤ 기록은 최근 12줄만 유지", logState.townLog.length === MR.TOWN_LOG_MAX && MR.TOWN_LOG_MAX === 12 && logState.townLog[0].label === "연습 19");
  ok("⑤ 레벨 연동 — 누적 90 + 15 = 105 → Lv.2 도전자", MR.levelFor(90).level === 1 && MR.levelFor(90 + TOWN_REWARD_RICE).level === 2);
  const broken = MR.normalizeState({ rice: 10, lifetime: 10, townLog: [{ kind: "x", amount: -9, emoji: 5, place: "가".repeat(80), label: "나".repeat(80), t: "abc" }, null, "bad", ...Array.from({ length: 30 }, (_, i) => ({ kind: "gain", amount: 15, place: "p", label: `l${i}`, t: i }))] });
  ok("⑤ normalizeState — townLog 정리(12줄 · 음수 0 · 문자열 제한)", broken.townLog.length === 12 && broken.townLog.every((e) => e.amount >= 0 && e.kind === "gain" || e.kind === "spend") && broken.townLog[0].place.length <= 30 && broken.townLog[0].label.length <= 40);
  ok("⑤ normalizeState(null) — townLog 빈 배열", Array.isArray(MR.normalizeState(null).townLog) && MR.normalizeState(null).townLog.length === 0);
  const mem = new Map();
  const fakeStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
  MR.saveMiniroomState(r1.state, fakeStorage);
  const loaded = MR.loadMiniroomState(fakeStorage);
  ok("⑤ kcf_miniroom_v1 저장 → 복원 라운드트립(쌀알·기록 그대로)", loaded.rice === 45 && loaded.townLog.length === 1 && loaded.townLog[0].place === "서울 카페" && loaded.message === s0.message);
  ok("⑤ 타운 기록만 추가 — 기존 필드(퀴즈·방명록·응원·말풍선) 손대지 않음", MR.rewardTownRoleplay(MR.answerQuiz(s0, "2027-01-01").state, "☕", "서울 카페", "x").state.quizCount === 1 && MR.rewardTownRoleplay(MR.addCheer(s0, "me").state, "☕", "서울 카페", "x").state.cheers.me === 1);
}

/* ⑥ 이동·포털 판정 순수 로직 */
{
  ok("⑥ clampTownPos — 범위 밖을 가장자리로", T.clampTownPos(-50, 500).x === TOWN_BOUNDS.minX && T.clampTownPos(-50, 500).y === TOWN_BOUNDS.maxY && T.clampTownPos(999, -999).x === TOWN_BOUNDS.maxX && T.clampTownPos(999, -999).y === TOWN_BOUNDS.minY);
  ok("⑥ clampTownPos — NaN/문자도 안전한 좌표로", Number.isFinite(T.clampTownPos(NaN, "abc").x) && Number.isFinite(T.clampTownPos(undefined, undefined).y));
  ok("⑥ portalDistance — 가로는 0.75배(3:4 지도 비율)로 보정", Math.abs(T.portalDistance({ x: 50, y: 50 }, 60, 50) - 7.5) < 0.001 && T.portalDistance({ x: 50, y: 50 }, 50, 50) === 0);
  ok("⑥ nearestPortal — 반경 밖이면 null · 안이면 그 포털", T.nearestPortal(50, 47) === null && T.nearestPortal(50, 47, [{ id: "x", x: 50, y: 50, r: 5 }]).id === "x");
  ok("⑥ nearestPortal — 두 포털 반경이 겹치면 더 가까운 쪽", T.nearestPortal(31, 64, [{ id: "a", x: 26, y: 64, r: 12 }, { id: "b", x: 34, y: 64, r: 12 }]).id === "b");
  const st1 = T.stepToward({ x: 0, y: 0 }, { x: 10, y: 0 }, 4);
  ok("⑥ stepToward — 한 프레임에 step 만큼 다가감", Math.abs(st1.x - 4) < 0.001 && st1.arrived === false);
  const st2 = T.stepToward({ x: 9, y: 0 }, { x: 10, y: 0 }, 4);
  ok("⑥ stepToward — 남은 거리보다 크면 도착", st2.arrived === true && st2.x === 10);
  ok("⑥ stepToward — 제자리 목표도 도착 처리", T.stepToward({ x: 5, y: 5 }, { x: 5, y: 5 }, 1).arrived === true);
  ok("⑥ combineVector — 조이스틱 우선 · 방향키는 길이 1로 정규화", T.combineVector({ x: 0.5, y: 0 }, { x: 0, y: -1 }).x === 0.5 && Math.abs(T.combineVector({ x: 0, y: 0 }, { x: 1, y: 1 }).x - Math.SQRT1_2) < 0.001 && T.combineVector({}, {}).x === 0);
  ok("⑥ TOWN_SPEED 양수 · 지도 비율 상수", T.TOWN_SPEED > 0 && Math.abs(T.TOWN_ASPECT - 0.75) < 1e-9);
  ok("⑥ 캐릭터 2종(한복·후드티) 타운에서도 그대로 사용", Boolean(MINIROOM_CHAR_MAP["char-hanbok"] && MINIROOM_CHAR_MAP["char-hoodie"]));
}

/* ⑦ 배선 — 라우트 · 내 방 현관문 · 조이스틱 · 마을 · 은행 · 학교 · 롤플레잉 · SW */
{
  const APP = src("App.jsx");
  ok("⑦ App — TownPage lazy import + /town 라우트", APP.includes("const TownPage = lazy(() => import('@/pages/TownPage'));") && APP.includes('path="/town" element={<TownPage />}'));
  ok("⑦ App — 기존 /miniroom · /miniroom/:roomId 라우트 그대로", APP.includes('path="/miniroom" element={<MiniRoomPage />}') && APP.includes('path="/miniroom/:roomId" element={<MiniRoomPage />}'));

  const PAGE = src("pages/MiniRoomPage.jsx");
  const STAGE = src("components/miniroom/MiniRoomStage.jsx");
  ok("⑦ 내 방 — MiniRoomStage 에 walkControls={isOwn} · portal={townDoor}", PAGE.includes("walkControls={isOwn}") && PAGE.includes("portal={townDoor}"));
  ok("⑦ 내 방 — 현관문 포털 좌표·반경·라벨 「마을로 나가기」 · testId miniroom-door", PAGE.includes("label: \"마을로 나가기\"") && PAGE.includes("testId: \"miniroom-door\"") && PAGE.includes("x: 84") && PAGE.includes("r: 11"));
  ok("⑦ 내 방 — 문으로 나가면 navigate('/town') + v1.1.98 문 전환 상태(fromDoor)", PAGE.includes("const goTown = () => {") && PAGE.includes('navigate("/town", { state: { fromDoor: "miniroom" } })'));
  ok("⑦ 내 방 — 조이스틱 안내 줄 + 미니 서울 바로가기 링크", PAGE.includes('data-testid="miniroom-walk-hint"') && PAGE.includes('data-testid="miniroom-town-link"') && PAGE.includes('to="/town"') && PAGE.includes("미니 서울 (Mini Seoul)"));
  ok("⑦ 내 방 — 기존 힌트·기능 100% 보존", PAGE.includes("바닥을 톡 치면 미니미가 걸어가요! · 소품은 끌어다 놓기 👣") && PAGE.includes('data-testid="miniroom-rice-count"') && PAGE.includes('data-testid="miniroom-counter"') && PAGE.includes('data-testid="miniroom-level-gauge"') && PAGE.includes('data-testid="miniroom-btn-shop"') && PAGE.includes("현금·상품권으로 전환되지 않아요"));
  ok("⑦ 내 방 — 조이스틱·문 펄스 CSS 키프레임 + reduced-motion 포함", PAGE.includes("@keyframes kcfMrPrompt") && PAGE.includes("@keyframes kcfMrDoorGlow") && PAGE.includes(".kcf-mr-prompt, .kcf-mr-door-glow"));

  ok("⑦ MiniRoomStage — 조이스틱·방향키 걷기 루프 + 포털 판정", STAGE.includes("WalkJoystick") && STAGE.includes("useWalkKeys") && STAGE.includes("readKeyVector") && STAGE.includes("MINIROOM_DOOR_SPEED") && STAGE.includes("clampToFloor(from.x + vx * MINIROOM_DOOR_SPEED * dt"));
  ok("⑦ MiniRoomStage — 현관문 버튼(문 직접 터치 즉시 이동) + 문 앞 펄스 버튼", STAGE.includes('data-testid={portal.testId || "miniroom-door"}') && STAGE.includes("portal.onEnter?.()") && STAGE.includes('data-testid="miniroom-door-prompt"') && STAGE.includes("portal.label || \"마을로 나가기\""));
  ok("⑦ MiniRoomStage — 기존 걷기·터치 이동·산책·소품 모션 유지(v1.1.98 스프라이트 걷기)", STAGE.includes("walkTo(spot)") && STAGE.includes("clampToFloor(p.x, p.y)") && STAGE.includes("requestAnimationFrame(step)") && STAGE.includes("kcf-mr-walk") && STAGE.includes("applySpriteFrame") && STAGE.includes("dirFromVector") && STAGE.includes("walkColAt") && STAGE.includes("miniroomWalkTarget()") && STAGE.includes("kcf-mr-steam") && STAGE.includes("kcf-mr-zzz") && STAGE.includes("kcf-mr-glow"));

  const JOY = src("components/town/WalkJoystick.jsx");
  ok("⑦ WalkJoystick — 가상 조이스틱 testid · 포인터 이벤트 · touch-action none", JOY.includes('data-testid="walk-joystick"') && JOY.includes("onPointerDown") && JOY.includes("onPointerMove") && JOY.includes("onPointerUp") && JOY.includes('touchAction: "none"'));
  ok("⑦ WalkJoystick — PC 방향키 ↑↓←→ + WASD", ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w:", "s:", "a:", "d:", "W:", "S:", "A:", "D:"].every((k) => JOY.includes(k)) && JOY.includes("e.preventDefault()") && JOY.includes('el.tagName === "INPUT"'));
  ok("⑦ WalkJoystick — 손을 떼면 0,0(걷기 멈춤) · 대각선 정규화", JOY.includes("emit(0, 0)") && JOY.includes("Math.hypot(x, y)") && JOY.includes("x / len"));

  const TOWN = src("pages/TownPage.jsx");
  ok("⑦ TownPage — 핵심 testid (페이지·무대·지도·조이스틱·미니미·입장 버튼·힌트)", ["town-page", "town-stage", "town-map-bg", "town-character", "town-enter-btn", "town-hint", "town-hint-close", "town-rice-count", "town-sound-toggle", "town-home-link", "town-inside", "town-inside-exit", "town-inside-rice"].every((id) => TOWN.includes(`data-testid="${id}"`)));
  ok("⑦ TownPage — 6곳 포털 간판(town-badge-) + 문 터치 영역(town-portal-) + 클릭 입장", TOWN.includes("data-testid={`town-badge-${p.id}`}") && TOWN.includes("data-testid={`town-portal-${p.id}`}") && TOWN.includes("enterPortal(p)") && TOWN.includes("enterPortal(nearPortal)"));
  ok("⑦ TownPage — 내 미니룸 포털 → navigate('/miniroom') + v1.1.98 문 전환 상태(fromDoor)", TOWN.includes('if (portal.id === "home")') && TOWN.includes('navigate("/miniroom", { state: { fromDoor: "town" } })'));
  ok("⑦ TownPage — 첫 입장 한 줄 힌트 + 닫기(localStorage 기억)", TOWN.includes("{TOWN_HINT_TEXT}") && TOWN.includes("TOWN_HINT_KEY") && TOWN.includes("window.localStorage.setItem(TOWN_HINT_KEY"));
  ok("⑦ TownPage — 조이스틱 + 바닥 톡 이동 + 문 앞 반경 판정 + 걷기 연출(v1.1.98 스프라이트·충돌·원근)", TOWN.includes("<WalkJoystick onChange={onJoystick}") && TOWN.includes("onPointerDown={onStageDown}") && TOWN.includes("data-townbg") && TOWN.includes("nearestPortal(posRef.current.x, posRef.current.y, portalsRef.current)") && TOWN.includes("resolveTownMove(posRef.current") && TOWN.includes("stepToward(posRef.current") && TOWN.includes("kcf-mr-walk") && TOWN.includes("applySpriteFrame") && TOWN.includes("townCharWidthPct") && TOWN.includes("townZFor") && TOWN.includes('data-testid="town-puff"'));
  ok("⑦ TownPage — 기존 미니룸 상태 로드·저장 연동 + 롤플레잉 보상(차감 없음 · v2.3.0 시도별 보상)", TOWN.includes("loadMiniroomState()") && TOWN.includes("saveMiniroomState(state)") && TOWN.includes("rewardTownRoleplay(stateRef.current") && !TOWN.includes("penalizeTownRoleplay") && TOWN.includes("const handleFail = (building, label) => {") && TOWN.includes("celebrateMiniroomQuiz()") && TOWN.includes("celebrateMiniroomLevelUp()"));
  ok("⑦ TownPage — 🏦 은행 패널(출석·레벨 게이지·쌀알·연속 출석·최근 기록)", TOWN.includes('data-testid="town-bank"') && TOWN.includes('data-testid="town-bank-attend"') && TOWN.includes('data-testid="town-bank-level"') && TOWN.includes('data-testid="town-bank-rice"') && TOWN.includes('data-testid="town-bank-streak"') && TOWN.includes('data-testid="town-bank-log"') && TOWN.includes("town-bank-log-empty") && TOWN.includes("role=\"progressbar\""));
  ok("⑦ TownPage — 🏫 학교 직통 링크(Link + 새 창 a)", TOWN.includes("data-testid={`town-school-link-${l.id}`}") && TOWN.includes('target="_blank"') && TOWN.includes("inside.links.map"));
  ok("⑦ TownPage — 실내 진입·나오기(출구 좌표로 복귀) · reduced-motion 존중", TOWN.includes("setMode(\"inside\")") && TOWN.includes("const exitInside = () => {") && TOWN.includes("p && p.exit") && TOWN.includes("@media (prefers-reduced-motion: reduce)") && TOWN.includes("kcf-town-pulse"));

  const RP = src("components/town/TownRoleplay.jsx");
  ok("⑦ TownRoleplay — 핵심 testid (마이크·0.7배속·텍스트 입력·보기·결과)", ["town-roleplay", "town-npc-line", "town-model", "town-mic-btn", "town-listen-btn", "town-slow-btn", "town-text-input", "town-text-submit", "town-result", "town-retry-btn", "town-next-btn", "town-slow-hint-btn", "town-rule-line", "town-npc-listen", "town-roleplay-note"].every((id) => RP.includes(`data-testid="${id}"`)));
  ok("⑦ TownRoleplay — 보기 3개(town-choice-i) · 상황 칩 3개(town-scenario-i)", RP.includes("data-testid={`town-choice-${i}`}") && RP.includes("data-testid={`town-scenario-${i}`}") && RP.includes("scenarios.map"));
  ok("⑦ TownRoleplay — Web Speech API(ko-KR) 마이크 + speechSynthesis 듣기/0.7배속", RP.includes("window.SpeechRecognition || window.webkitSpeechRecognition") && RP.includes('rec.lang = "ko-KR"') && RP.includes("speakKorean(sc.model, 0.7)") && RP.includes("speakKorean(npcLine, 1)") && RP.includes("micSupported()"));
  ok("⑦ TownRoleplay — 마이크 미지원·권한 거부·무음이면 텍스트·보기 폴백 안내", RP.includes("마이크 권한이 꺼져 있어요") && RP.includes("잘 안 들렸어요") && RP.includes("이 기기에서는 마이크를 쓸 수 없어요"));
  ok("⑦ TownRoleplay — 채점 결과 data-ok/data-amount · v2.3.0 보상 문구(성공 +N🍚 · 오답 0🍚 · 무서운 -N🍚 없음)", RP.includes('data-testid="town-result"') && RP.includes("data-ok={result.ok ? \"1\" : \"0\"}") && RP.includes("data-amount={result.amount}") && RP.includes("result.amount > 0 ? `+${result.amount}🍚` : \"0🍚\"") && !RP.includes("`-${result.amount}🍚`") && !RP.includes("TOWN_PENALTY_RICE"));
  ok("⑦ TownRoleplay — judgeReply 채점 사용(+confidence 전달) · 빈 입력은 차감 없이 안내", RP.includes("judgeReply(sc, value, confidence === undefined || confidence === null ? undefined : { confidence })") && RP.includes("j.reason === \"empty\"") && RP.includes("한 글자라도 말하거나 써 주세요!"));

  const F = await import("../src/lib/fabVisibility.js");
  ok("⑦ fabVisibility — /town·/miniroom 모두 우하단 플로팅 버튼 숨김", F.shouldHideFabs("/town") === true && F.shouldHideFabs("/miniroom") === true && F.shouldHideFabs("/") === false);

  const SW = read("public/sw.js");
  ok("⑦ SW 캐시 malmunclick-v2.x (v2.0.0+ · 현재 v2.1.0)", /const CACHE = 'malmunclick-v2\.\d+\.\d+';/.test(SW));
  ok("⑦ SW 변경 주석 — v1.1.99 풀블리드 오버레이 · 1줄 반투명 상단 바 · 버튼 접기", SW.includes("(v1.1.99)") && SW.includes("풀블리드") && SW.includes("버튼 접기") && SW.includes("full-cafe.jpg"));
  ok("⑦ SW 변경 주석 — v1.1.97 코리언클릭 타운 2단계 · 현관문 포털 · 조이스틱 · 6곳 포털", SW.includes("(v1.1.97)") && SW.includes("코리언클릭 타운") && SW.includes("현관문 포털") && SW.includes("가상 조이스틱") && SW.includes("+15🍚"));
  ok("⑦ SW 변경 주석 — v1.1.98 스프라이트 걷기 · 접지 그림자 · 원근 · 깊이 정렬 · 문 전환", SW.includes("(v1.1.98)") && SW.includes("걷기 스프라이트") && SW.includes("접지 그림자") && SW.includes("문 전환"));
  ok("⑦ SW — 이전 버전 캐시(v1.1.96) 주석 보존", SW.includes("(v1.1.96)") && SW.includes("미니미 산책"));
}

/* ⑨ v1.1.99 풀블리드 오버레이 개편 — 실내 4곳(서울 카페·쌀알 은행·편의점·병원) 여백 0% + 반투명 플로팅 UI */
{
  const dir = "public/miniroom";
  const jpgSize = (n) => {
    const b = fs.readFileSync(path.join(ROOT, dir, n));
    if (b.length < 24 || b[0] !== 0xff || b[1] !== 0xd8) return null;
    // JPEG SOF0/SOF2 마커에서 가로·세로를 읽는다
    let i = 2;
    while (i < b.length - 9) {
      if (b[i] !== 0xff) break;
      const m = b[i + 1];
      const len = b.readUInt16BE(i + 2);
      if (m === 0xc0 || m === 0xc1 || m === 0xc2) {
        return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7), bytes: b.length };
      }
      i += 2 + len;
    }
    return null;
  };
  for (const id of ["cafe", "bank", "conv", "hospital"]) {
    const f = `full-${id}.jpg`;
    ok(`⑨ ${f} 존재 · 9:16(720×1280) JPEG`, exists(`${dir}/${f}`) && (() => { const s = jpgSize(f); return Boolean(s) && s.w === 720 && s.h === 1280 && s.w * 16 === s.h * 9; })());
    const s = exists(`${dir}/${f}`) ? jpgSize(f) : null;
    ok(`⑨ ${f} 가볍게(150~350KB · 모바일 로딩)`, Boolean(s) && s.bytes >= 150 * 1024 && s.bytes <= 350 * 1024, s ? `${Math.round(s.bytes / 1024)}KB` : "없음");
    ok(`⑨ ${id} — TOWN_BUILDINGS.full = ${f} · 기존 interior(4:3)도 그대로`, TOWN_BUILDINGS[id].full === f && TOWN_BUILDINGS[id].interior === `inside-${id}.png`);
  }
  ok("⑨ 내 미니룸은 풀블리드 배경 없음(기존 화면 그대로) · 학교는 v1.3.2 교실 교실(full-school.jpg)", !TOWN_BUILDINGS.home.full && TOWN_BUILDINGS.school.full === "full-school.jpg");
  ok("⑨ 은행 NPC 인사 — 은행원 이름·첫 인사", Boolean(TOWN_BUILDINGS.bank.npcName && TOWN_BUILDINGS.bank.greet));
  const TOWN = src("pages/TownPage.jsx");
  ok("⑨ TownPage — 풀블리드 배경: fixed inset-0 · flex 세로 · h-[100dvh] · w-full · bg-cover · bg-center", TOWN.includes('data-fullbleed="1"') && TOWN.includes("fixed inset-0 z-[45] flex h-[100dvh] w-full flex-col overflow-hidden") && TOWN.includes('backgroundSize: "cover"') && TOWN.includes('backgroundPosition: "center"') && TOWN.includes("backgroundImage: `url(${TOWN_ASSET_BASE}${fullInside.full})`"));
  ok("⑨ TownPage — 실내 들어가면 기존 헤더 숨김(1줄 반투명 상단 바만) — ← 마을로 | 건물명 | 🍚 쌀알", TOWN.includes("{!fullInside ? (") && TOWN.includes("← 마을로") && TOWN.includes("{fullInside.name}") && TOWN.includes('data-testid="town-inside-rice">{rice}'));
  ok("⑨ TownPage — 은행 풀블리드 오버레이: 은행원 인사·듣기(v1.3.2 내 통장 탭) + 버튼 접기/펼치기", TOWN.includes('data-testid="town-bank-greet"') && TOWN.includes('data-testid="town-bank-listen"') && TOWN.includes('data-testid="town-overlay-collapse"') && TOWN.includes("버튼 접기") && TOWN.includes("버튼 펼치기") && TOWN.includes("speakKorean(fullInside.greet, 1)"));
  ok("⑨ TownPage — 미세 하단 스크림 + 문 전환·걷기·문앞 입장·조이스틱 등 기존 기능 유지", TOWN.includes("bg-gradient-to-t from-slate-900/30") && TOWN.includes("const runDoorFx = (outFx, switchScene, inFx) => {") && TOWN.includes("<WalkJoystick onChange={onJoystick}"));
  const RP = src("components/town/TownRoleplay.jsx");
  ok("⑨ TownRoleplay — 다크 틸 반투명 말풍선 rgba(38,62,72,0.88) · 이름 골드 · 본문 화이트", RP.includes("bg-[rgba(38,62,72,0.88)]") && RP.includes("text-amber-300") && RP.includes("text-white"));
  ok("⑨ TownRoleplay — 원형 듣기 버튼(rounded-full · 58px) + 버튼 접기/펼치기 토글", RP.includes("grid h-[58px] w-[58px] shrink-0 place-items-center rounded-full") && RP.includes('data-testid="town-overlay-collapse"') && RP.includes("collapsed ? \"버튼 펼치기\" : \"버튼 접기\""));
  ok("⑨ TownRoleplay — 하단 유리 카드(반투명 backdrop-blur) + 굵은 골드 🎤 말해 보기 + v2.3.0 보상 미리보기 알약(town-reward-pill)", RP.includes("bg-white/85") && RP.includes("backdrop-blur-md") && RP.includes("🎤 말해 보기") && RP.includes("from-amber-400 via-amber-300 to-amber-400") && RP.includes('data-testid="town-reward-pill"') && RP.includes("rewardPreview(baseRec, { dayKey: today, isLv2: lv2On })"));
  ok("⑨ TownRoleplay — 직접 쓰기·보기 폴백 접힘/펼침(마이크 실패 시 자동 펼침) 보존", RP.includes('data-testid="town-fallback-toggle"') && RP.includes("if (note) setShowFallback(true);") && RP.includes('data-testid="town-text-input"') && RP.includes("data-testid={`town-choice-${i}`}"));
  ok("⑨ TownRoleplay — 접으면 말풍선·하단 UI 모두 숨김(그림만 크게)", RP.includes("{!collapsed ? (") && RP.includes("collapsed ? (\n          <div className=\"flex justify-end\">{collapseBtn}</div>"));
}

/* ⑩ v1.2.0 수리 — 결과 카드 겹침(슬림 1층) · 병원 의사 선생님 · 은행 중복 안내 1줄 · #/recruit → #/recruit-2027 */
{
  const APP = src("App.jsx");
  const TOWN = src("pages/TownPage.jsx");
  const RP = src("components/town/TownRoleplay.jsx");
  const SW = read("public/sw.js");
  const HTML = read("index.html");

  // ① 병원 NPC 호칭
  ok("⑩ 병원 NPC — '의사 선생님'(청진기 흰 가운 그림과 일치)", TOWN_BUILDINGS.hospital.npcName === "의사 선생님");
  ok("⑩ '간호사 선생님' 잔존 0 (townData)", !src("data/townData.js").includes("간호사 선생님"));

  // ② 결과 상태 슬림 1층 카드 — 칩·예문 카드는 결과와 함께 렌더되지 않는다
  const resIdx = RP.indexOf("{result ? (");
  const normalIdx = RP.indexOf('data-testid="town-scenario-scroll"');
  ok("⑩ TownRoleplay — 결과 분기({result ? ( )가 칩·예문 카드보다 먼저", resIdx > 0 && normalIdx > resIdx);
  ok("⑩ TownRoleplay — 결과 상태: 다음 상황·다시 연습·지금 N쌀알·내가 말한 것", RP.includes("➡️ 다음 상황") && RP.includes("🔁 다시 연습") && RP.includes("🍚 지금 {result.rice}쌀알") && RP.includes("내가 말한 것: “{result.said}”"));
  ok("⑩ TownRoleplay — 결과 상태 하단 스크림 축소(h-[32%])", RP.includes('(result ? "h-[32%]" : "h-[50%]")'));
  ok("⑩ TownRoleplay — 하단 패널 max-h 72dvh", RP.includes("max-h-[72dvh]"));
  const resultBranch = RP.slice(resIdx, normalIdx);
  ok("⑩ TownRoleplay — 결과 분기 안에 칩(town-scenario)·예문 카드(town-model) 없음", resultBranch.length > 0 && !resultBranch.includes("town-scenario-") && !resultBranch.includes('data-testid="town-model"'));
  ok("⑩ TownRoleplay — 결과 상태에서도 오답이면 다시 말하기·힌트·0.7배속 듣기 유지", resultBranch.includes("🎤 다시 말하기") && resultBranch.includes("힌트: “{sc.model}” 처럼 말해 보세요") && resultBranch.includes("🐢 0.7배속으로 듣기"));

  // ③ 상단 1줄 바 fixed 고정 · 짧은 화면 컴팩트
  ok("⑩ TownPage — 상단 1줄 바 z-[70] + safe-area 패딩 (v1.3.2: fixed → 흐름(relative) 로 위로 잘리지 않게)", TOWN.includes("kcf-full-top relative z-[70] flex shrink-0 items-center gap-2 px-3 pb-2") && TOWN.includes('paddingTop: "calc(12px + env(safe-area-inset-top, 0px))"') && TOWN.includes("flex h-[100dvh] w-full flex-col overflow-hidden"));
  ok("⑩ TownPage — 짧은 화면 컴팩트 미디어 쿼리(@media (max-height: 720px))", TOWN.includes("@media (max-height: 720px)") && TOWN.includes(".kcf-rp-chips > button") && TOWN.includes(".kcf-rp-model ") && TOWN.includes(".kcf-rp-mic"));
  ok("⑩ TownRoleplay — NPC 말풍선 top offset(기본 60) · v1.3.2 safeTop 옵션", RP.includes("topOffset = 60") && RP.includes("safeTop = true") && RP.includes("top: safeTop ? `calc(${topOffset}px + env(safe-area-inset-top, 0px))` : `${topOffset}px`"));

  // ④ 은행 중복 비현금 안내 제거 — 풀블리드 은행 카드에는 TOWN_SAFETY_LINE 1줄만
  const fullPart = TOWN.slice(TOWN.indexOf('data-fullbleed="1"'));
  ok("⑩ 은행 풀블리드 — RICE_SAFETY_LINE 제거(중복 안내 0)", fullPart.length > 0 && !fullPart.includes("{RICE_SAFETY_LINE}"));
  ok("⑩ 은행·학교 풀블리드 — TOWN_SAFETY_LINE 2줄(내 통장 · 학습 게임 탭 각 1줄, 중복 안내 0)", (fullPart.match(/\{TOWN_SAFETY_LINE\}/g) || []).length === 2);
  ok("⑩ TownPage — 풀블리드 은행 출석 도장 안내 문구 유지", fullPart.includes("출석 도장은 내 방 [📖 적립 방법]에서 찍어요"));

  // ⑤ #/recruit → #/recruit-2027 자동 리다이렉트
  ok("⑩ App — /recruit → /recruit-2027 라우트 + replace 이동", APP.includes('path="/recruit" element={<RecruitLegacyRedirect />}') && APP.includes("pathname: '/recruit-2027'") && APP.includes("replace />"));
  ok("⑩ App — 리다이렉트가 쿼리·해시를 그대로 유지", APP.includes("const RecruitLegacyRedirect = () => {") && APP.includes("search: loc.search") && APP.includes("hash: loc.hash"));

  // ⑥ SW v1.2.0 + viewport
  ok("⑩ SW 캐시 malmunclick-v2.x (v2.0.0+ · 현재 v2.1.0) · v1.2.0 변경 주석 보존", /const CACHE = 'malmunclick-v2\.\d+\.\d+';/.test(SW) && SW.includes("(v1.2.0)") && SW.includes("결과 카드 겹침"));
  ok("⑩ index.html viewport — interactive-widget=resizes-content", HTML.includes("interactive-widget=resizes-content"));
}

/* ⑪ v1.2.1 — 🎯 타운 발음 채점 깐깐하게 개편 (₩0 · 유료 API 0 · Firestore 규칙 변경 0) */
{
  const RP = src("components/town/TownRoleplay.jsx");
  const SW = read("public/sw.js");
  const LIB = src("lib/town.js");

  // ① 채점 로직 — 편집거리 기반 일치율 + confidence + unclear
  ok("⑪ lib/town — Levenshtein 편집거리·textSimilarity·기준 상수 내보냄", LIB.includes("export function levenshtein(") && LIB.includes("export function textSimilarity(") && LIB.includes("export const TOWN_PASS_SCORE = 75;") && LIB.includes("export const TOWN_MIN_CONFIDENCE = 0.55;"));
  ok("⑪ lib/town — score(0~100 정수 %)·confidencePct(있을 때만) 반환", LIB.includes("score = Math.max(0, Math.min(100, score));") && LIB.includes("const confidencePct = hasConf ? Math.round(Math.max(0, Math.min(1, conf)) * 100) : undefined;") && LIB.includes("const withConf = hasConf ? { confidencePct } : {};"));
  ok("⑪ lib/town — 통과 기준: rulesOk && score >= TOWN_PASS_SCORE · confidence는 >0 숫자일 때만 검사", LIB.includes("if (!rulesOk || score < TOWN_PASS_SCORE) return { ...base, ok: false, reason: 'wrong' };") && LIB.includes("if (hasConf && conf < TOWN_MIN_CONFIDENCE) return { ...base, ok: false, reason: 'unclear' };") && LIB.includes("conf > 0"));
  ok("⑪ lib/town — altModels·choices 정답 문장도 비교 후보에 포함(최고 일치율)", LIB.includes("Array.isArray(scenario.altModels)") && LIB.includes("scenario.choices.forEach((c) => c && c.ok && addCand(c.text))") && LIB.includes("if (pct > score) score = pct;"));

  // ② UI — 표시·배지·안내 문구
  ok("⑪ TownRoleplay — TOWN_PASS_SCORE·TOWN_MIN_CONFIDENCE 가져와 채점·표시에 사용", RP.includes("TOWN_MIN_CONFIDENCE, TOWN_PASS_SCORE") && RP.includes("{ confidence }") && RP.includes("score: j.score ?? 0") && RP.includes("confidencePct: j.confidencePct"));
  ok("⑪ TownRoleplay — 결과 카드 안 작은 일치율 배지(town-score-badge) + data-reason/data-score", RP.includes('data-testid="town-score-badge"') && RP.includes("data-reason={resultReason}") && RP.includes("data-score={result.score ?? 0}"));
  ok("⑪ TownRoleplay — 정답 배지 '일치율 N%' · 아쉬움 배지 '일치율 N% · 기준 75%' · 흐릿함 배지 '조금 더 또박또박 말해 보세요!'", RP.includes("`일치율 ${result.score ?? 0}%`") && RP.includes("`일치율 ${result.score ?? 0}% · 기준 ${TOWN_PASS_SCORE}%`") && RP.includes('"조금 더 또박또박 말해 보세요!"'));
  ok("⑪ TownRoleplay — 흐릿함(unclear)은 신뢰도 % 안내 · 차감 없음(amount 0) · 다시 말하기", RP.includes("인식 신뢰도 {result.confidencePct}% · 기준 {Math.round(TOWN_MIN_CONFIDENCE * 100)}%") && RP.includes("reason: \"unclear\", amount: 0, rice") && RP.includes("아직 잘 안 들렸어요! 차감 없이 다시 말해 봐요"));
  ok("⑪ TownRoleplay — unclear에서는 onFail(차감)을 호출하지 않는다", (() => {
    const i = RP.indexOf('else if (j.reason === "unclear")');
    const k = RP.indexOf("} else {", i);
    return i > 0 && k > i && !RP.slice(i, k).includes("onFail");
  })());
  ok("⑪ TownRoleplay — 정답은 onSuccess(시도별 보상 10/6/3🍚) · 오답은 onFail(차감 0🍚)", RP.includes("onSuccess?.(building, `${sc.title} 성공`, out.reward.amount") && RP.includes("onFail?.(building, `${sc.title} 다시 도전`)") && RP.includes("reason: \"wrong\", amount: r.amount"));
  ok("⑪ TownRoleplay — 마이크 res.confidence를 숫자(>0)일 때만 꺼내 submit에 전달", RP.includes("typeof alt.confidence === \"number\"") && RP.includes("alt.confidence > 0 ? alt.confidence : undefined") && RP.includes("submitRef.current?.(said, conf)"));
  ok("⑪ TownRoleplay — 규칙 줄 솔직 안내(v2.3.0): 일치율 75% 이상이면 성공! · 틀려도 쌀알은 줄지 않아요", RP.includes("일치율 {TOWN_PASS_SCORE}% 이상이면 성공! · 틀려도 쌀알은 줄지 않아요"));
  ok("⑪ TownRoleplay — v1.2.0 슬림 1층 결과 카드 구조 유지(배지·data 속성만 추가)", RP.includes('data-testid="town-result"') && RP.includes("kcf-rp-result rounded-[20px] border-2 px-3 py-2.5") && RP.includes("max-h-[72dvh]") && RP.includes('(result ? "h-[32%]" : "h-[50%]")'));

  // ③ SW v1.2.1
  ok("⑪ SW — 캐시 malmunclick-v2.x (v2.0.0+ · 현재 v2.1.0) + v1.2.1 변경 주석(깐깐·일치율·unclear·score) 보존", /const CACHE = 'malmunclick-v2\.\d+\.\d+';/.test(SW) && SW.includes("(v1.2.1)") && SW.includes("깐깐") && SW.includes("일치율") && SW.includes("unclear") && SW.includes("score") && SW.includes("malmunclick-v1.2.1"));
  ok("⑪ SW — 이전 버전(v1.2.0) 주석 보존", SW.includes("(v1.2.0)") && SW.includes("결과 카드 겹침"));
}

/* ⑧ 안전 원칙 — 금지어 0 · 결제 UI 0 · 서버 0 · 개인정보 0 · 비현금 안내 */
{
  const files = {
    "pages/TownPage.jsx": src("pages/TownPage.jsx"),
    "pages/MiniRoomPage.jsx": src("pages/MiniRoomPage.jsx"),
    "components/town/TownRoleplay.jsx": src("components/town/TownRoleplay.jsx"),
    "components/town/WalkJoystick.jsx": src("components/town/WalkJoystick.jsx"),
    "components/miniroom/MiniRoomStage.jsx": src("components/miniroom/MiniRoomStage.jsx"),
    "data/townData.js": src("data/townData.js"),
    "lib/town.js": src("lib/town.js"),
    "lib/miniroom.js": src("lib/miniroom.js"),
  };
  const entries = Object.entries(files);
  const stale = entries.filter(([, v]) => /도토리|🌰|acorn/i.test(v)).map(([k]) => k);
  ok("⑧ 도토리/🌰/acorn 잔존 0 (타운·미니룸 코드 전체)", stale.length === 0, stale.join(","));
  const banned = entries.filter(([, v]) => /e스포츠|국가공인|취업\s*보장|누구나\s*무료|과금\s*0원/.test(v)).map(([k]) => k);
  ok("⑧ 금지어 0 (e스포츠·국가공인·취업 보장·누구나 무료·과금 0원)", banned.length === 0, banned.join(","));
  const joined = Object.values(files).join("\n");
  ok("⑧ 현금 결제·구독·환전 UI 0", !/stripe|checkout|결제하기|구독하기|충전하기|환전하기/i.test(joined) && !/priceKRW|원 결제/.test(joined));
  ok("⑧ 서버 호출 0 — Firestore·유료 API·fetch 없음(기존 localStorage 체험 모드)", !/firebase|firestore|setDoc\(|addDoc\(|getDocs\(|collection\(|generativelanguage|openai|gemini|fetch\(/i.test(joined));
  ok("⑧ 이메일·전화번호 하드코딩 0", !/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(joined) && !/010-\d{4}-\d{4}/.test(joined));
  ok("⑧ 비현금 안내 1줄 — TOWN_SAFETY_LINE 정확히", TOWN_SAFETY_LINE === "쌀알 🍚은 방 꾸미기·체험 전용 무료 포인트이며 현금·상품권으로 전환되지 않아요");
  ok("⑧ 타운 페이지가 비현금 안내 + 기존 RICE_SAFETY_LINE 표시", src("pages/TownPage.jsx").includes("{TOWN_SAFETY_LINE}") && src("pages/TownPage.jsx").includes("{RICE_SAFETY_LINE}") && src("data/townData.js").includes("현금·상품권으로 전환되지 않아요"));
  ok("⑧ TownPage·TownRoleplay — 유료 API·광고·외부 스크립트 0 (Link·a 만 사용)", !/<script|adsbygoogle|gtag\(/i.test(files["pages/TownPage.jsx"] + files["components/town/TownRoleplay.jsx"]));
  ok("⑧ 미니룸 비현금 안내·기존 기능 문자열 그대로", files["pages/MiniRoomPage.jsx"].includes("쌀알 🍚은 방 꾸미기·뱃지 전용 무료 포인트") && files["pages/MiniRoomPage.jsx"].includes("TODAY") && files["pages/MiniRoomPage.jsx"].includes("TOTAL"));
}

if (fails.length) {
  console.log(`\n🏘️ 코리언클릭 타운 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`🏘️ 코리언클릭 타운 회귀 테스트: ${pass}/${pass} PASS`);
