import React from "react";
import { Image as UIImage } from "@/components/ui/image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, Sparkles, Check, AlertTriangle } from "lucide-react";

/**
 * V5 중복 후보 A/B 비교 카드 (READ ONLY 검수 — status 변경 없음).
 * - 하나의 (common_image_key, difficulty) 중복 그룹에 후보 A/B 2개를 나란히 표시.
 * - AI 추천(recommendation)과 관리자 선택(selection)을 표시.
 * - 선택은 부모의 로컬 state에만 반영(DB 쓰기 없음).
 * - beginner: words + aliases. intermediate: accepted_sentences. advanced: accepted_expressions + detail_score.
 */

function safeParse(str) {
  if (typeof str !== "string") return null;
  try {
    const p = JSON.parse(str);
    return p && typeof p === "object" && !Array.isArray(p) ? p : null;
  } catch {
    return null;
  }
}

function CandidateContent({ difficulty, rec }) {
  if (!rec) return <p className="text-xs text-slate-400">후보 없음</p>;
  const pub = safeParse(rec.public_payload_json) || {};
  const sec = safeParse(rec.secret_answer_payload_json) || {};
  const created = String(rec.created_date || "").slice(11, 19);
  if (difficulty === "beginner") {
    const words = Array.isArray(pub.words) ? pub.words : [];
    const aliases = (pub.aliases && typeof pub.aliases === "object") ? pub.aliases : {};
    return (
      <div className="space-y-1">
        <p className="text-[10px] text-slate-400">생성 {created}</p>
        <div className="flex flex-wrap gap-1">
          {words.map((w, i) => (
            <Badge key={i} className="bg-blue-100 text-blue-700">{w}</Badge>
          ))}
        </div>
        <div className="text-[10px] text-slate-500">
          {Object.keys(aliases).map((k) => (
            <div key={k}><b>{k}</b>: {Array.isArray(aliases[k]) ? aliases[k].join(", ") : ""}</div>
          ))}
        </div>
      </div>
    );
  }
  if (difficulty === "intermediate") {
    const sents = Array.isArray(sec.accepted_sentences) ? sec.accepted_sentences : [];
    return (
      <div className="space-y-1">
        <p className="text-[10px] text-slate-400">생성 {created}</p>
        {sents.map((s, i) => (
          <div key={i} className="rounded border border-emerald-100 bg-emerald-50/50 p-1 text-[10px]">
            <span className="font-bold text-emerald-700">{s.group || "?"}</span>
            <span className="ml-1 text-slate-700">{s.sentence}</span>
            {Array.isArray(s.aliases) && s.aliases.length > 0 && (
              <div className="text-slate-400">↳ {s.aliases.join(" / ")}</div>
            )}
          </div>
        ))}
      </div>
    );
  }
  // advanced
  const exprs = Array.isArray(sec.accepted_expressions) ? sec.accepted_expressions : [];
  return (
    <div className="space-y-1">
      <p className="text-[10px] text-slate-400">생성 {created}</p>
      {exprs.map((s, i) => (
        <div key={i} className="rounded border border-violet-100 bg-violet-50/50 p-1 text-[10px]">
          <span className="font-bold text-violet-700">{s.group || "?"}</span>
          <span className="ml-1 text-slate-700">{s.sentence}</span>
          <Badge className="ml-1 bg-violet-200 text-violet-800">ds={s.detail_score ?? 1}</Badge>
          {Array.isArray(s.aliases) && s.aliases.length > 0 && (
            <div className="text-slate-400">↳ {s.aliases.join(" / ")}</div>
          )}
        </div>
      ))}
    </div>
  );
}

export default function ImageWordV5ABCompareCard({
  groupKey, imageUrl, difficulty, candidateA, candidateB,
  recommendation, selection, onSelectA, onSelectB, aiLoading,
}) {
  const statusBadge = selection
    ? <Badge className="bg-emerald-100 text-emerald-700">{selection} 선택</Badge>
    : <Badge className="bg-amber-100 text-amber-700">미검수</Badge>;
  return (
    <div className="rounded-2xl border-2 border-violet-200 bg-white p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-bold text-slate-700">{groupKey} / <span className="text-violet-600">{difficulty}</span></span>
        {statusBadge}
      </div>
      <div className="mb-3 flex justify-center">
        <UIImage src={imageUrl} alt={groupKey} className="max-h-44 rounded-lg border border-slate-200 object-contain" fittingType="fit" />
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {/* 후보 A */}
        <div className={`rounded-lg border-2 p-2 ${selection === "A" ? "border-emerald-400 bg-emerald-50/40" : "border-slate-200"}`}>
          <div className="mb-1 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600">후보 A</span>
            <span className="text-[10px] text-slate-400">{candidateA?.id?.slice(-6)}</span>
          </div>
          <CandidateContent difficulty={difficulty} rec={candidateA} />
          <Button size="sm" variant={selection === "A" ? "default" : "outline"} className="mt-2 w-full" onClick={onSelectA} disabled={aiLoading}>
            {selection === "A" ? <Check className="mr-1 h-3 w-3" /> : null} A 선택
          </Button>
        </div>
        {/* 후보 B */}
        <div className={`rounded-lg border-2 p-2 ${selection === "B" ? "border-emerald-400 bg-emerald-50/40" : "border-slate-200"}`}>
          <div className="mb-1 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600">후보 B</span>
            <span className="text-[10px] text-slate-400">{candidateB?.id?.slice(-6)}</span>
          </div>
          <CandidateContent difficulty={difficulty} rec={candidateB} />
          <Button size="sm" variant={selection === "B" ? "default" : "outline"} className="mt-2 w-full" onClick={onSelectB} disabled={aiLoading}>
            {selection === "B" ? <Check className="mr-1 h-3 w-3" /> : null} B 선택
          </Button>
        </div>
      </div>
      {/* AI 추천 */}
      <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/60 p-2">
        <div className="flex items-center gap-1 text-xs font-bold text-amber-700">
          <Sparkles className="h-3 w-3" /> AI 추천
          {aiLoading && <Loader2 className="h-3 w-3 animate-spin" />}
        </div>
        {recommendation ? (
          <div className="mt-1 text-xs text-slate-700">
            <b>후보 {recommendation.candidate}</b> — {recommendation.reason}
          </div>
        ) : (
          <div className="mt-1 text-[10px] text-slate-400">{aiLoading ? "AI 비교 중…" : "AI 추천 미생성(일괄 생성 버튼 사용)"}</div>
        )}
      </div>
    </div>
  );
}