import React, { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Play } from "lucide-react";
import {
  memorySearchFaq,
  batchMemorySearch,
  KOREAN_TEST_QUERIES,
  ENGLISH_TEST_QUERIES,
} from "@/lib/faqMemorySearch";
import { SUPPORTED_LANGUAGES, getFaqCategoryLabel } from "@/lib/faqLanguages";

const CONFIDENCE_COLORS = {
  high: "text-emerald-700 bg-emerald-50 border-emerald-200",
  medium: "text-amber-700 bg-amber-50 border-amber-200",
  low: "text-slate-500 bg-slate-50 border-slate-200",
};

function ResultTable({ title, results }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-sm font-bold text-slate-700">{title} ({results.length}개)</p>
      <div className="mt-2 overflow-x-auto">
        <table className="min-w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="px-2 py-1.5">검색어</th>
              <th className="px-2 py-1.5">상위 FAQ</th>
              <th className="px-2 py-1.5">점수</th>
              <th className="px-2 py-1.5">2위</th>
              <th className="px-2 py-1.5">격차</th>
              <th className="px-2 py-1.5">신뢰도</th>
              <th className="px-2 py-1.5">자동답변</th>
              <th className="px-2 py-1.5">실제 일치</th>
              <th className="px-2 py-1.5">표시 후보</th>
              <th className="px-2 py-1.5">fallback</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="px-2 py-1.5 font-medium text-slate-700">{r.query}</td>
                <td className="max-w-[180px] truncate px-2 py-1.5 text-slate-500" title={r.top_faq_id || r.error || ""}>
                  {r.error === "stopword_only" ? (
                    <span className="text-amber-600">불용어</span>
                  ) : (
                    r.top_faq_id || "-"
                  )}
                </td>
                <td className="px-2 py-1.5">{r.top_score}</td>
                <td className="px-2 py-1.5 text-slate-400">{r.second_score || 0}</td>
                <td className="px-2 py-1.5 text-slate-400">{r.score_gap ?? 0}</td>
                <td className="px-2 py-1.5">
                  <span className={`rounded border px-1.5 py-0.5 ${CONFIDENCE_COLORS[r.confidence]}`}>
                    {r.confidence}
                  </span>
                </td>
                <td className="px-2 py-1.5">{r.auto_answer ? "✓" : "-"}</td>
                <td className="px-2 py-1.5">{r.actual_match_count}</td>
                <td className="px-2 py-1.5 text-slate-400">{r.displayed_candidate_count}</td>
                <td className="px-2 py-1.5 text-slate-400">{r.fallback ? r.fallback_language : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function FaqSearchTestPanel({ rows }) {
  const [languageCode, setLanguageCode] = useState("ko");
  const [query, setQuery] = useState("");
  const [result, setResult] = useState(null);
  const [batchResults, setBatchResults] = useState(null);

  const activeRows = useMemo(() => (Array.isArray(rows) ? rows : []), [rows]);

  const handleSearch = () => {
    if (query.trim().length < 1) return;
    const res = memorySearchFaq(activeRows, query, languageCode);
    setResult(res);
  };

  const handleBatchTest = () => {
    const koTests = KOREAN_TEST_QUERIES.map((q) => ({ query: q, languageCode: "ko" }));
    const enTests = ENGLISH_TEST_QUERIES.map((q) => ({ query: q, languageCode: "en" }));
    setBatchResults({
      korean: batchMemorySearch(activeRows, koTests),
      english: batchMemorySearch(activeRows, enTests),
    });
  };

  return (
    <div className="mt-4 rounded-2xl border border-purple-200 bg-purple-50/30 p-4">
      <div className="flex items-center gap-2">
        <Search className="h-4 w-4 text-purple-600" />
        <h4 className="text-sm font-bold text-slate-800">
          검색 테스트 (메모리 기반 · DB 미접근)
        </h4>
        <span className="text-xs text-slate-400">active 상태만 검색 · {activeRows.filter((r) => r.status === "active").length}행</span>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <select
          value={languageCode}
          onChange={(e) => setLanguageCode(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
        >
          {SUPPORTED_LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSearch()}
          placeholder="검색어 입력 (대상 명사 포함)"
          className="max-w-xs"
        />
        <Button onClick={handleSearch} size="sm" className="rounded-lg bg-purple-600 hover:bg-purple-700">
          <Search className="mr-1 h-3.5 w-3.5" />
          검색
        </Button>
        <Button onClick={handleBatchTest} size="sm" variant="outline" className="rounded-lg">
          <Play className="mr-1 h-3.5 w-3.5" />
          전체 테스트 실행
        </Button>
      </div>

      {result && (
        <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3 text-sm">
          {result.ok ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-md border px-2 py-0.5 text-xs font-bold ${CONFIDENCE_COLORS[result.confidence]}`}
                >
                  {result.confidence.toUpperCase()}
                </span>
                <span className="text-xs text-slate-500">점수 {result.score}</span>
                {result.second_score > 0 && (
                  <span className="text-xs text-slate-400">2위 {result.second_score}</span>
                )}
                <span className="text-xs text-slate-500">실제 일치 {result.actual_match_count}개</span>
                <span className="text-xs text-slate-400">표시 {result.displayed_candidate_count}개</span>
                {result.auto_answer && (
                  <span className="text-xs font-medium text-emerald-600">자동 답변</span>
                )}
                {result.fallback && (
                  <span className="text-xs text-amber-600">
                    fallback: {result.fallback_language}
                  </span>
                )}
              </div>
              {result.matches.length > 0 ? (
                <div className="mt-2 space-y-1.5">
                  {result.matches.map((m, i) => (
                    <div
                      key={i}
                      className={`rounded-lg border p-2 ${i === 0 ? "border-purple-200 bg-purple-50/50" : "border-slate-100"}`}
                    >
                      <p className="text-xs text-slate-400">
                        [{m.faq_group_id}] {m.language_code} · {getFaqCategoryLabel(m.category)}
                      </p>
                      <p className="text-sm font-medium text-slate-700">{m.question}</p>
                      <p className="text-xs text-slate-500">
                        점수 {m.score} · {m.match_level}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm text-slate-500">검색 결과가 없습니다.</p>
              )}
            </>
          ) : result.error === "stopword_only" ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <p className="text-sm font-medium text-amber-700">불용어 또는 대상 명사 없음</p>
              <p className="mt-1 text-xs text-amber-600">{result.message}</p>
            </div>
          ) : (
            <p className="text-sm text-red-600">{result.error}</p>
          )}
        </div>
      )}

      {batchResults && (
        <div className="mt-3 space-y-3">
          <ResultTable title="한국어 테스트 (오탐 방지 + 정상 검색)" results={batchResults.korean} />
          <ResultTable title="English Test" results={batchResults.english} />
        </div>
      )}
    </div>
  );
}