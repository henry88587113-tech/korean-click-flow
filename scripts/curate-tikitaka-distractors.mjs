// 🃏 2026-12-26 티키타카 오답 보기 큐레이션 — 뮤즈 P0-2
//   "무관한 상황 선택지가 섞여 주제만 보고 찍힘"
//   → 오답 보기를 질문·정답과 같은 상황/주제 안의 자연스러운 문장으로만 남기고,
//     무관한 보기는 같은 문제은행 안의 문장(정답·보기 풀)에서 같은 주제 후보로 채운다.
//     후보가 모자라면 문제를 뺀다(무관 보기를 남기지 않는다).
//
//   실행: node scripts/curate-tikitaka-distractors.mjs [--dry]
//   입력/출력: public/content/kcf-bank/tikitaka.json (+ docs/tikitaka-distractor-audit-20261226.json)
//   유료 AI 호출 0 — 문제은행 안의 문장만 재료로 쓴다.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { curateLevel, validateCuratedItem } from "../src/lib/tikitakaDistractorRules.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BANK = path.join(ROOT, "public/content/kcf-bank/tikitaka.json");
const AUDIT = path.join(ROOT, "docs/tikitaka-distractor-audit-20261226.json");
const DRY = process.argv.includes("--dry");

const bank = JSON.parse(readFileSync(BANK, "utf8"));
const audit = { generatedAt: new Date().toISOString(), rule: "tikitakaDistractorRules.js", levels: {} };
const next = {};
let totalBefore = 0;
let totalAfter = 0;

for (const level of Object.keys(bank)) {
  const rows = bank[level];
  const { rows: curated, report } = curateLevel(rows);
  // 안전망: 큐레이션 뒤에도 규칙 위반이 남아 있으면 실패로 멈춘다.
  for (const item of curated) {
    const problems = validateCuratedItem(item);
    if (problems.length) throw new Error(`[${level}] ${item.code}: ${problems.join(", ")}`);
  }
  next[level] = curated;
  totalBefore += rows.length;
  totalAfter += curated.length;
  audit.levels[level] = {
    before: rows.length,
    after: curated.length,
    kept: report.kept,
    repaired: report.repaired,
    dropped: report.dropped,
    droppedCodes: report.droppedCodes,
  };
  console.log(
    `${level}: ${rows.length} → ${curated.length} (그대로 ${report.kept} · 보기 교체 ${report.repaired} · 제외 ${report.dropped})`
  );
}
audit.totalBefore = totalBefore;
audit.totalAfter = totalAfter;
console.log(`전체: ${totalBefore} → ${totalAfter}`);

if (!DRY) {
  writeFileSync(BANK, JSON.stringify(next));
  if (!existsSync(path.dirname(AUDIT))) mkdirSync(path.dirname(AUDIT), { recursive: true });
  writeFileSync(AUDIT, JSON.stringify(audit, null, 2));
  console.log(`✅ ${path.relative(ROOT, BANK)} 갱신 · 감사 기록 ${path.relative(ROOT, AUDIT)}`);
} else {
  console.log("(--dry: 파일을 쓰지 않았습니다)");
}
