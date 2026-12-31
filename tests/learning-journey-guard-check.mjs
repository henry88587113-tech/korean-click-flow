/**
 * 🛡️ 학습 여정 dataFlags 방어 회귀 검사 (관제탑 runtime_errors YH9GqxgAjNd2Wp4UHod6)
 *   `[React] Cannot read properties of undefined (reading 'hasLevels')`
 *   MyKoreanJourneyCard.jsx · MemberJourneySection.jsx
 *
 * 이 환경에는 /etc/hosts 가 없어 vitest(jsdom) 가 기동되지 않으므로,
 * esbuild 로 두 컴포넌트를 번들(useLearningJourney 만 스텁으로 교체)한 뒤
 * react-dom/server 로 실제 렌더해서 크래시 0 · 빈 상태 문구 표시를 확인한다.
 *
 *   node tests/learning-journey-guard-check.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = path.join(root, ".tmp-journey-guard");
fs.mkdirSync(tmp, { recursive: true });

const stub = path.join(tmp, "stub-hook.jsx");
fs.writeFileSync(
  stub,
  `export const __state = { current: null };\n` +
    `export function useLearningJourney(){ return { data: __state.current, loading: false, error: false, refetch(){} }; }\n`
);

const entry = path.join(tmp, "entry.jsx");
fs.writeFileSync(
  entry,
  `import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { __state } from "@/hooks/useLearningJourney";
import MyKoreanJourneyCard from "@/components/student/MyKoreanJourneyCard";
import MemberJourneySection from "@/components/admin/MemberJourneySection";

const STUB = { ok: true, sessions: [], summary: {} }; // 브라우저 로컬 getLearningJourney 축약 응답
const FULL_NULL_FLAGS = {
  ok: true, exams: [], examChanges: [],
  levels: { records: [], first: null, latest: null, change: null },
  textbooks: { items: [], count: 0, totalActiveSeconds: 0 },
  listen: { books: 0, listenedSeconds: 0, uniqueSentences: 0 },
  activity: { lastStudiedAt: null, activeIn7Days: false, activeIn30Days: false, counts7Days: { exam: 0, level: 0, textbook: 0, listen: 0 } },
  recommendation: { levelLabel: null, textbooks: [] },
  dataFlags: null, levelTest: null, preAssessment: null,
};

export function run() {
  const cases = [
    { name: "MyKoreanJourneyCard · 축약 응답(dataFlags 없음)", data: STUB, ui: <MyKoreanJourneyCard sessions={[]} />, expect: "나의 한국어 학습 여정", also: "데이터 부족" },
    { name: "MyKoreanJourneyCard · dataFlags null", data: FULL_NULL_FLAGS, ui: <MyKoreanJourneyCard sessions={[]} />, expect: "나의 한국어 학습 여정", also: "데이터 부족" },
    { name: "MemberJourneySection · 축약 응답(dataFlags 없음)", data: STUB, ui: <MemberJourneySection userId="u1" />, expect: "통합 학습 분석", also: "데이터 부족" },
    { name: "MemberJourneySection · dataFlags null", data: FULL_NULL_FLAGS, ui: <MemberJourneySection userId="u1" />, expect: "통합 학습 분석", also: "데이터 부족" },
  ];
  return cases.map((c) => {
    __state.current = c.data;
    try {
      const html = renderToStaticMarkup(<MemoryRouter>{c.ui}</MemoryRouter>);
      return { name: c.name, ok: html.includes(c.expect) && html.includes(c.also), detail: (html.includes(c.expect) ? "expect ok" : "no-expect") + " / " + (html.includes(c.also) ? "also ok" : "no-also") + " :: " + html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 160) };
    } catch (e) {
      return { name: c.name, ok: false, detail: String(e && e.stack || e).slice(0, 400) };
    }
  });
}
`
);

const outfile = path.join(tmp, "bundle.cjs");
await build({
  entryPoints: [entry],
  bundle: true,
  platform: "node",
  format: "cjs",
  outfile,
  jsx: "automatic",
  resolveExtensions: [".jsx", ".js", ".ts", ".tsx", ".json"],
  loader: { ".js": "jsx", ".jsx": "jsx", ".ts": "ts", ".tsx": "tsx" },
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "silent",
  plugins: [
    {
      name: "alias-at",
      setup(b) {
        b.onResolve({ filter: /^@\/hooks\/useLearningJourney$/ }, () => ({ path: stub }));
        b.onResolve({ filter: /^@\// }, (a) => {
          const base = path.join(root, "src", a.path.slice(2));
          for (const cand of [base, base + ".jsx", base + ".js", base + ".ts", base + ".tsx", path.join(base, "index.jsx"), path.join(base, "index.js")]) {
            if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return { path: cand };
          }
          return { path: base + ".jsx" };
        });
      },
    },
  ],
});

const mod = await import("file://" + outfile);
const results = mod.run();
let pass = 0;
for (const r of results) {
  console.log((r.ok ? "PASS " : "FAIL ") + r.name + " | " + r.detail);
  if (r.ok) pass++;
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass}/${results.length} PASS — 학습 여정 dataFlags 방어`);
assert.equal(pass, results.length);
