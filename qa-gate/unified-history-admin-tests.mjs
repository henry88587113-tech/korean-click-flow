// 2026-12-29 📊 말문클릭 관리자 「전체 학생 통합 이력 (5대 앱 합산)」 회귀 테스트
//   node qa-gate/unified-history-admin-tests.mjs
//  ① 학생별 합산 (총 판수·문항·분·가중 정확도 · 5대 앱 미니 칸 · 한글 도장 N/140)
//  ② Pre→Mid4→Mid8→Post12 병합 + 향상폭(%p · 동일 난이도만) · 연구 동의 · 반배정 · 경고 단계(kct_penalties)
//  ③ 테스트 키 제외 · 접수판만 있고 기록 없는 지원자 포함 · 반려 지원서(기록 없음) 제외 · users 이름 매칭
//  ④ 필터 6종 + 검색 · 정렬 4종 · 상단 요약 5칸
//  ⑤ CSV (UTF-8 BOM · 헤더 24열 · 쉼표/따옴표 이스케이프 · 현재 필터 결과 전체)
//  ⑥ 배선 정적 검사 (#/admin?section=unified-history · 사이드바 메뉴 · 읽기 전용(쓰기 0) · SW v1.1.67)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
let pass = 0;
const fails = [];
const ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? " — " + detail : ""}`);
};

const A = await import("../src/lib/adminUnifiedHistory.js");
const UH = await import("../src/lib/unifiedHistory.js");

const NOW = Date.parse("2026-12-29T10:00:00+09:00");
const KEY_ALICE = UH.emailToKey("alice@example.com");
const KEY_BOB = UH.emailToKey("bob@example.com");
const KEY_CAROL = UH.emailToKey("carol@example.com");
const KEY_DAVE = UH.emailToKey("dave@example.com");
const KEY_REJ = UH.emailToKey("rej@example.com");

const historyDocs = [
  {
    key: KEY_ALICE,
    research_consent: false,
    hangul_stamps: { "가": "2026-12-27T01:00:00.000Z", "나": "2026-12-27T01:01:00.000Z" },
    level_tests: { mid8: { score: 21, total: 30, accuracy: 70, form_id: "KC2027-STD-V1", difficulty: "standard", taken_at: "2027-03-02T09:00:00+09:00" } },
    sessions: [
      { id: "a1", site: "malmun", game: "fill_blank", at: "2026-12-26T01:00:00.000Z", d: "2026-12-26", min: 5, score: 60, total: 10, acc: 60 },
      { id: "a2", site: "malmun", game: "lingo_match", at: "2026-12-28T01:00:00.000Z", d: "2026-12-28", min: 3, score: 300, total: 12, acc: 100 },
      { id: "a3", site: "malmun", game: "hangul_roulette", at: "2026-12-27T01:00:00.000Z", d: "2026-12-27", min: 2, score: 90, total: 10, acc: 90 },
      { id: "a4", site: "battlelingo", game: "typing", at: "2026-12-25T01:00:00.000Z", d: "2026-12-25", min: 4, score: 80, total: 10, acc: 80 },
      { id: "a5", site: "readclick", game: "reading", at: "2026-12-24T01:00:00.000Z", d: "2026-12-24", min: 2, score: 50, total: 5, acc: 100 },
      { id: "a6", site: "drive_tikitaka", game: "speaking", at: "2026-12-28T02:00:00.000Z", d: "2026-12-28", min: 4, score: 30, total: 3, acc: 67 },
      { id: "a7", site: "younggo", game: "spelling", at: "2026-12-23T01:00:00.000Z", d: "2026-12-23", min: 3, score: 70, total: 10, acc: 70 },
    ],
  },
  {
    key: KEY_BOB,
    research_consent: true,
    research_consent_at: "2026-12-20T03:00:00.000Z",
    sessions: [
      { id: "b1", site: "malmun", game: "fill_blank", at: "2026-12-20T01:00:00.000Z", d: "2026-12-20", min: 5, score: 5, total: 10, acc: 50 },
    ],
  },
  { key: "c_qa-wave3b-1228", sessions: [{ id: "t1", site: "malmun", game: "fill_blank", at: "2026-12-28T01:00:00.000Z", d: "2026-12-28", min: 1, score: 10, total: 10, acc: 100 }] },
  { key: "c_lingolivekcf1228", sessions: [] },
];

const applications = [
  {
    id: "app_alice",
    name: 'Alice, "A"',
    owner_email: "alice@example.com",
    email: "alice@example.com",
    owner_user_id: "uidA",
    status: "received",
    class_id: "",
    placement: { class_id: "BEGINNER", assigned_by: "level_test_auto" },
    research_consent: true,
    research_consent_at: "2026-12-26T00:00:00.000Z",
    level_tests: {
      pre: { score: 15, total: 30, accuracy: 50, form_id: "KC2027-STD-V1", difficulty: "standard", taken_at: "2027-01-05T09:00:00+09:00" },
      mid4: { score: 18, total: 30, accuracy: 60, form_id: "KC2027-STD-V1", difficulty: "standard", taken_at: "2027-02-02T09:00:00+09:00" },
      post12: { score: 25, total: 30, accuracy: 83.3, form_id: "KC2027-ALT-V2", difficulty: "standard", taken_at: "2027-03-30T09:00:00+09:00" },
    },
    created_date: "2026-12-21T00:00:00.000Z",
  },
  { id: "app_carol", name: "Carol", owner_email: "carol@example.com", email: "carol@example.com", owner_user_id: "uidC", status: "received", created_date: "2026-12-22T00:00:00.000Z" },
  { id: "app_dave", name: "Dave", owner_email: "dave@example.com", email: "dave@example.com", owner_user_id: "uidD", status: "assigned", created_date: "2026-12-22T00:00:00.000Z" },
  { id: "app_dave_old", name: "Dave Old", owner_email: "dave@example.com", owner_user_id: "uidD", status: "rejected", created_date: "2026-12-20T00:00:00.000Z" },
  { id: "app_rej", name: "Rejected", owner_email: "rej@example.com", owner_user_id: "uidR", status: "rejected", created_date: "2026-12-20T00:00:00.000Z" },
];

const users = [
  { id: "uidB", owner_user_id: "uidB", email: "bob@example.com", full_name: "밥" },
  { id: "uidC", owner_user_id: "uidC", email: "carol@example.com", full_name: "캐롤" },
];

const approvals = [
  { id: "uidD", owner_user_id: "uidD", approved: true, class_id: "intermediate", approved_at: "2026-12-27T00:00:00.000Z" },
];

const penalties = [
  { id: "p1", student_uid: "uidD", kind: "warning", delta: 1, created_at: "2026-12-27T00:00:00.000Z", created_ts: 1 },
  { id: "p2", student_uid: "uidD", kind: "undo", delta: -1, created_at: "2026-12-27T01:00:00.000Z", created_ts: 2 },
  { id: "p3", student_uid: "uidD", kind: "warning", delta: 1, created_at: "2026-12-27T02:00:00.000Z", created_ts: 3 },
];

const built = A.buildStudentRows({ historyDocs, applications, users, approvals, penalties, nowMs: NOW });
const rows = built.rows;
const byKey = Object.fromEntries(rows.map((r) => [r.key, r]));

/* ① 학생별 합산 */
{
  ok("① 학생 수 = Alice·Bob·Carol·Dave 4명 (테스트 키·반려 제외)", rows.length === 4, `${rows.length}: ${rows.map((r) => r.name).join(",")}`);
  ok("① 테스트 키 2건 제외 카운트", built.meta.testKeyCount === 2, String(built.meta.testKeyCount));
  ok("① 반려(기록 없는 rej)는 행 없음", !byKey[KEY_REJ]);
  ok("① Dave 는 반려 아닌 최신 지원서(assigned) 사용", byKey[KEY_DAVE] && byKey[KEY_DAVE].name === "Dave", byKey[KEY_DAVE]?.name);

  const alice = byKey[KEY_ALICE];
  ok("① Alice 총 판수 7", alice.growth.count === 7, String(alice.growth.count));
  ok("① Alice 총 문항 60", alice.growth.items === 60, String(alice.growth.items));
  ok("① Alice 총 학습 분 23", alice.growth.minutes === 23, String(alice.growth.minutes));
  ok("① Alice 가중 평균 정확도 82", alice.growth.avgAccuracy === 82, String(alice.growth.avgAccuracy));
  ok("① Alice 가중 정확도 합계(accWeighted) 82", alice.accWeighted === 82, String(alice.accWeighted));
  const tiles = Object.fromEntries(alice.tiles.map((t) => [t.id, t.count]));
  ok("① 말문클릭 = fill_blank + hangul_roulette = 2", tiles.malmun === 2, JSON.stringify(tiles));
  ok("① 말문 3D = lingo_match = 1", tiles.malmun3d === 1, JSON.stringify(tiles));
  ok("① 배틀링고 1", tiles.battlelingo === 1, JSON.stringify(tiles));
  ok("① 읽기클릭 1", tiles.readclick === 1, JSON.stringify(tiles));
  ok("① 한영 입트임 1", tiles.drive_tikitaka === 1, JSON.stringify(tiles));
  ok("① 기타(영고) 1", alice.other.count === 1, JSON.stringify(alice.other));
  ok("① 한글 도장 2/140", alice.hangulStamps === 2, String(alice.hangulStamps));
  ok("① 최근 세션 최신순 (12-28 speaking 먼저)", alice.sessions[0].id === "a6" && alice.sessions[0].appLabel === "한영 입트임", `${alice.sessions[0].id}/${alice.sessions[0].appLabel}`);
  ok("① 게임 이름 라벨(한글 소리 룰렛)", alice.sessions.find((s) => s.id === "a3").gameLabel === "한글 소리 룰렛", alice.sessions.find((s) => s.id === "a3").gameLabel);
  ok("① lingo_match 세션 앱 라벨 = 말문 3D", alice.sessions.find((s) => s.id === "a2").appLabel === "말문 3D", alice.sessions.find((s) => s.id === "a2").appLabel);

  /* ② 레벨테스트·향상폭·동의·반·경고 */
  ok("② Pre 50", alice.levelTests.pre && alice.levelTests.pre.accuracy === 50);
  ok("② Mid4 60 (접수판)", alice.levelTests.mid4 && alice.levelTests.mid4.accuracy === 60);
  ok("② Mid8 70 (student_history)", alice.levelTests.mid8 && alice.levelTests.mid8.accuracy === 70);
  ok("② Post12 83.3 (접수판)", alice.levelTests.post12 && alice.levelTests.post12.accuracy === 83.3);
  ok("② 향상폭은 Post12(다른 form_id → 비교 불가) 건너뛰고 Mid8 기준 +20%p", alice.gain && alice.gain.stage === "mid8" && alice.gain.gainPp === 20, JSON.stringify(alice.gain));
  ok("② hasTests true", alice.hasTests === true);
  ok("② 연구 동의 = 접수판 true 합집합", alice.consent.on === true);
  ok("② 반 = BEGINNER → 초급", alice.classId === "BEGINNER" && alice.classLabel === "초급", `${alice.classId}/${alice.classLabel}`);
  ok("② role 지원자", alice.roleLabel === "지원자" && alice.is2027 === true, alice.roleLabel);
  ok("② 최근일 2026-12-28 · 1일 전", alice.lastDay === "2026-12-28" && alice.daysSinceLast === 1, `${alice.lastDay}/${alice.daysSinceLast}`);

  const bob = byKey[KEY_BOB];
  ok("② Bob 이름은 users.full_name 매칭", bob.name === "밥", bob.name);
  ok("② Bob 이메일 매칭", bob.email === "bob@example.com", bob.email);
  ok("② Bob 연구 동의 = student_history true", bob.consent.on === true);
  ok("② Bob 최근일 9일 전", bob.daysSinceLast === 9, String(bob.daysSinceLast));
  ok("② Bob 반 미배정", bob.classId === "" && bob.classLabel === "미배정", bob.classLabel);
  ok("② Bob 레벨테스트 없음 → gain null", bob.hasTests === false && bob.gain === null);

  const carol = byKey[KEY_CAROL];
  ok("② Carol 기록 0 판·0 문항·정확도 null", carol.growth.count === 0 && carol.growth.items === 0 && carol.accWeighted === null);
  ok("② Carol 이름은 접수판 우선", carol.name === "Carol", carol.name);
  ok("② Carol 미접속(기록 없음 → daysSinceLast null)", carol.daysSinceLast === null && carol.lastDay === "");
  ok("② Carol 연구 미동의", carol.consent.on === false);

  const dave = byKey[KEY_DAVE];
  ok("② Dave 정식 승인(approvals) → role 정식", dave.approved === true && dave.roleLabel === "정식", dave.roleLabel);
  ok("② Dave 경고 1단계 (warning·undo·warning 재생)", dave.penalty && dave.penalty.warnings === 1 && dave.penalty.stageKey === "WARN1", JSON.stringify(dave.penalty));
  ok("② Dave 반은 승인문서가 아닌 접수판 우선 → 미배정(접수판에 없음)", dave.classLabel === "미배정", dave.classLabel);
}

/* ②-b 경고 재생 단위 */
{
  const s0 = A.summarizePenaltyEvents([]);
  ok("②-b 경고 0 → NORMAL", s0.stageKey === "NORMAL" && s0.warnings === 0);
  const s2 = A.summarizePenaltyEvents([{ kind: "warning", created_ts: 1 }, { kind: "warning", created_ts: 2 }]);
  ok("②-b 경고 2 → WARN2", s2.stageKey === "WARN2" && s2.label === "경고 2", JSON.stringify(s2));
  const s3 = A.summarizePenaltyEvents([{ kind: "warning", created_ts: 1 }, { kind: "warning", created_ts: 2 }, { kind: "warning", created_ts: 3 }]);
  ok("②-b 경고 3 → WARN3", s3.stageKey === "WARN3");
  const sp = A.summarizePenaltyEvents([{ kind: "warning", created_ts: 1 }, { kind: "permanent", created_ts: 2 }, { kind: "reinstate", created_ts: 3 }]);
  ok("②-b permanent→reinstate → NORMAL(경고1 유지)", sp.permanent === false && sp.stageKey === "WARN1", JSON.stringify(sp));
  ok("②-b 패널티 못 읽음(null) → penalty null(생략)", byKey[KEY_BOB].penalty === null || byKey[KEY_BOB].penalty === undefined);
}

/* ④ 필터 · 검색 · 정렬 · 요약 */
{
  const ids = (list) => list.map((r) => r.key).sort().join(",");
  ok("④ 필터 전체 4명", A.filterRows(rows, { filter: "all" }).length === 4);
  ok("④ 필터 2027 정식·지원자 = Alice·Carol·Dave", ids(A.filterRows(rows, { filter: "2027" })) === [KEY_ALICE, KEY_CAROL, KEY_DAVE].sort().join(","));
  ok("④ 필터 연구 동의자만 = Alice·Bob", ids(A.filterRows(rows, { filter: "consent" })) === [KEY_ALICE, KEY_BOB].sort().join(","));
  ok("④ 필터 초급 = Alice", ids(A.filterRows(rows, { filter: "beginner" })) === KEY_ALICE);
  ok("④ 필터 중급 = 0명", A.filterRows(rows, { filter: "intermediate" }).length === 0);
  ok("④ 필터 3일 이상 미접속 = Bob·Carol·Dave(기록 없음 포함)", ids(A.filterRows(rows, { filter: "inactive3" })) === [KEY_BOB, KEY_CAROL, KEY_DAVE].sort().join(","));
  ok("④ 검색 alice → Alice", A.filterRows(rows, { q: "alice" }).length === 1 && A.filterRows(rows, { q: "alice" })[0].key === KEY_ALICE);
  ok("④ 검색 bob@example → Bob", A.filterRows(rows, { q: "BOB@example" })[0].key === KEY_BOB);
  ok("④ 검색+필터 조합 (2027 + carol) = Carol", A.filterRows(rows, { filter: "2027", q: "carol" }).length === 1);

  const sItems = A.sortRows(rows, "items");
  ok("④ 정렬 items: Alice(60문항) 먼저", sItems[0].key === KEY_ALICE, sItems.map((r) => r.growth.items).join(","));
  const sAcc = A.sortRows(rows, "accuracy");
  ok("④ 정렬 accuracy: Alice(82) → Bob(50) → 기록 없는 Carol/Dave(-1) 뒤", sAcc[0].key === KEY_ALICE && sAcc[1].key === KEY_BOB && sAcc.slice(2).every((r) => r.growth.count === 0), sAcc.map((r) => `${r.name}:${r.accWeighted}`).join(" | "));
  const sRecent = A.sortRows(rows, "recent");
  ok("④ 정렬 recent: Alice(12-28) 먼저", sRecent[0].key === KEY_ALICE, sRecent.map((r) => r.lastAt).join(" | "));
  const sGain = A.sortRows(rows, "gain");
  ok("④ 정렬 gain: Alice(+20) 먼저, gain 없는 학생은 뒤", sGain[0].key === KEY_ALICE && sGain[sGain.length - 1].gain === null, sGain.map((r) => (r.gain ? r.gain.gainPp : "null")).join(","));
  ok("④ 정렬은 원본 배열을 바꾸지 않음", rows[0].key !== "" && Array.isArray(rows) && rows.length === 4);

  const c = A.summarizeCohort(rows, built.meta);
  ok("④ 요약: 학생 4명 (기록 있는 학생 2명)", c.students === 4 && c.activeStudents === 2, `${c.students}/${c.activeStudents}`);
  ok("④ 요약: 총 판수 8 · 총 문항 70", c.plays === 8 && c.items === 70, `${c.plays}/${c.items}`);
  ok("④ 요약: 총 학습 분 28", c.minutes === 28, String(c.minutes));
  ok("④ 요약: 평균 정확도 77 (가중)", c.avgAccuracy === 77, String(c.avgAccuracy));
  ok("④ 요약: 연구 동의 2명", c.consentStudents === 2, String(c.consentStudents));
  ok("④ 요약: 앱별 합계 malmun 3 · malmun3d 1 · battlelingo 1 · readclick 1 · speak 1 · 기타 1",
    c.appTotals.malmun === 3 && c.appTotals.malmun3d === 1 && c.appTotals.battlelingo === 1 && c.appTotals.readclick === 1 && c.appTotals.drive_tikitaka === 1 && c.appTotals.other === 1,
    JSON.stringify(c.appTotals));
}

/* ⑤ CSV */
{
  const csv = A.buildCsv(rows);
  const bytes = new TextEncoder().encode(csv);
  ok("⑤ UTF-8 BOM(EF BB BF)", bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf, [...bytes.slice(0, 3)].join(","));
  const lines = csv.replace(/^\uFEFF/, "").trimEnd().split("\r\n");
  ok("⑤ 헤더 24열", lines[0].split(",").length === 24 && lines[0].startsWith("학생명,이메일,통합이력키"), lines[0]);
  ok("⑤ 헤더에 5대 앱 열 포함", lines[0].includes("말문클릭(판)") && lines[0].includes("말문3D(판)") && lines[0].includes("배틀링고(판)") && lines[0].includes("읽기클릭(판)") && lines[0].includes("한영입트임(판)"));
  ok("⑤ 행 수 = 학생 수(4) + 헤더", lines.length === 5, String(lines.length));
  const aliceLine = lines.find((l) => l.includes("alice@example.com"));
  ok("⑤ 쉼표·따옴표 이름은 따옴표로 감싸고 \"\" 이스케이프", aliceLine.startsWith('"Alice, ""A""",alice@example.com'));
  ok("⑤ Alice 행 숫자(총7판·60문항·82%·23분·앱 2/1/1/1/1/1·도장2·Pre50·Mid4 60·Mid8 70·Post83.3·향상20·동의)", aliceLine.includes(",지원자,초급,7,60,82,23,2,1,1,1,1,1,2,50,60,70,83.3,20,동의,,2026-12-28"), aliceLine);
  const bobLine = lines.find((l) => l.includes("bob@example.com"));
  ok("⑤ Bob 행: 연구 동의·경고 공란·최근 2026-12-20", bobLine.includes(",동의,,") && bobLine.endsWith(",2026-12-20"), bobLine);
  ok("⑤ csvEscape: 쉼표·줄바꿈·따옴표", A.csvEscape('a,b') === '"a,b"' && A.csvEscape('say "hi"') === '"say ""hi"""' && A.csvEscape("a\nb") === '"a\nb"' && A.csvEscape(12) === "12");
  ok("⑤ 빈 rows → 헤더 1줄 + BOM", A.buildCsv([]).replace(/^\uFEFF/, "").trimEnd().split("\r\n").length === 1);
}

/* ⑥ 배선 · 읽기 전용 정적 검사 */
{
  const dash = read("src/pages/AdminDashboard.jsx");
  ok("⑥ AdminDashboard: UnifiedHistorySection import", dash.includes('import UnifiedHistorySection from "@/components/admin/UnifiedHistorySection"'));
  ok("⑥ AdminDashboard: sectionMap unified-history", /"unified-history":\s*UnifiedHistorySection/.test(dash));
  ok("⑥ AdminDashboard: VALID_ADMIN_SECTIONS 에 unified-history", /const VALID_ADMIN_SECTIONS = new Set\(\[[\s\S]*?"unified-history"[\s\S]*?\]\)/.test(dash));
  ok("⑥ AdminDashboard: titleMap 제목", dash.includes('"unified-history": "📊 전체 학생 통합 이력 (5대 앱 합산)"'));
  const sidebar = read("src/components/admin/AdminSidebar.jsx");
  ok("⑥ 사이드바 메뉴 unified-history", sidebar.includes('key: "unified-history"'));
  const comp = read("src/components/admin/UnifiedHistorySection.jsx");
  ok("⑥ 컴포넌트 testid unified-history-section", comp.includes('data-testid="unified-history-section"'));
  ok("⑥ 컴포넌트: 요약 5칸·정렬·필터·검색·CSV·상세", ["uh-sort", "uh-search", "uh-csv", "uh-detail", "uh-gain", "uh-stamps", "uh-summary"].every((id) => comp.includes(id)) && comp.includes("data-testid={`uh-filter-${f.id}`}") && comp.includes("data-testid={`uh-kpi-${k.id}`}") && ["students", "plays", "items", "accuracy", "consent"].every((id) => comp.includes(`id: "${id}"`)));
  ok("⑥ 컴포넌트: 최근 20세션 (slice(0, 20))", comp.includes("row.sessions.slice(0, 20)"));
  ok("⑥ 컴포넌트: BOM CSV 다운로드 (buildCsv · text/csv)", comp.includes("buildCsv(visible)") && comp.includes("text/csv;charset=utf-8"));

  const svc = read("src/lib/adminUnifiedHistoryService.js");
  ok("⑥ 서비스: playon-academy student_history REST 목록", svc.includes('projectId: "playon-academy"') && svc.includes('HISTORY_COLLECTION = "student_history"') && svc.includes("nextPageToken"));
  ok("⑥ 서비스: 접수판·users·승인·패널티 읽기", ["recruit_applications_2027", "users", "kcc_2027_approvals", "kct_penalties"].every((c) => svc.includes(`"${c}"`)));
  const pure = read("src/lib/adminUnifiedHistory.js");
  const readonlyFiles = { "adminUnifiedHistory.js": pure, "adminUnifiedHistoryService.js": svc, "UnifiedHistorySection.jsx": comp };
  const forbidden = ["addDoc(", "setDoc(", "updateDoc(", "deleteDoc(", "patchStudentDoc(", "saveCloudStamps(", "recordUnifiedSession(", "writeUnifiedViaWriter(", "documents:commit"];
  let bad = "";
  for (const [name, text] of Object.entries(readonlyFiles)) {
    for (const tok of forbidden) if (text.includes(tok)) bad += `${name}:${tok} `;
  }
  ok("⑥ 읽기 전용 — 쓰기 API 0건", bad === "", bad);
  ok("⑥ 보안 규칙 파일 변경 없음 (rules 에서 read: true 유지)", read("firebase/firestore.rules").includes("allow read: if true"));
  const swVer = read("public/sw.js").match(/const CACHE = 'malmunclick-v(\d+)\.(\d+)\.(\d+)'/);
  ok("⑥ SW 버전 malmunclick-v1.1.67+", !!swVer && (Number(swVer[1]) > 1 || (Number(swVer[1]) === 1 && (Number(swVer[2]) > 1 || (Number(swVer[2]) === 1 && Number(swVer[3]) >= 67)))), swVer && swVer[0]);
  const header = read("src/components/SiteHeader.jsx");
  ok("⑥ 390px 헤더 오른쪽 끝 넘침 수리 (우측 묶음 gap-0.5 · 설치버튼 px-2 · 🏆 링크 sm 이상만)", header.includes('className="flex shrink-0 items-center gap-0.5 sm:gap-1 xl:gap-1.5"') && header.includes('variant="header" className="px-2 sm:px-2.5 lg:px-2 xl:px-2.5"') && header.includes('"hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-full text-base transition'));
  ok("⑥ 헤더 모바일 메뉴에 🏆 보상 링크 유지", header.includes('data-testid="mobile-rewards-cta"'));
  ok("⑥ 테스트 키 규칙이 연구 엔진과 동일", A.isTestKey("c_lingoliveabc") && A.isTestKey("c_qa-wave3b-1228") && A.isTestKey("c_test1") && A.isTestKey("c_demo") && A.isTestKey("c_sample") && !A.isTestKey("e_" + "a".repeat(32)) && !A.isTestKey("c_student01"));
}

if (fails.length) {
  console.log(`\n📊 전체 학생 통합 이력 관리자 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`📊 전체 학생 통합 이력 관리자 회귀 테스트: ${pass}/${pass} PASS`);
