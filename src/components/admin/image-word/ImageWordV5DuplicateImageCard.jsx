import React, { useState } from "react";
import { Image as UIImage } from "@/components/ui/image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Check, Sparkles, ChevronDown, ChevronUp } from "lucide-react";

/**
 * V5 중복 검수 — 1개 common_image_key 카드 (초/중/고 탭 + A/B 컴팩트).
 * - 이미지는 카드 상단 1회만 표시(난이도별 반복 없음).
 * - 후보 내용은 기본 컴팩트 요약(2~3줄 + 메타) 표시, [자세히 보기]로 펼침(beginner는 단어 4개라 항상 표시).
 * - 선택은 부모 로컬 state에만 반영(DB 쓰기 없음).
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

function summarizeCandidate(difficulty, rec) {
  if (!rec) return { summary: "후보 없음", meta: "" };
  const pub = safeParse(rec.public_payload_json) || {};
  const sec = safeParse(rec.secret_answer_payload_json) || {};
  if (difficulty === "beginner") {
    const words = Array.isArray(pub.words) ? pub.words : [];
    const aliases = (pub.aliases && typeof pub.aliases === "object") ? pub.aliases : {};
    let aliasCount = 0;
    for (const k of Object.keys(aliases)) aliasCount += Array.isArray(aliases[k]) ? aliases[k].length : 0;
    return { summary: `단어 ${words.length}개: ${words.join(", ")}`, meta: `별칭 ${aliasCount}개` };
  }
  if (difficulty === "intermediate") {
    const sents = Array.isArray(sec.accepted_sentences) ? sec.accepted_sentences : [];
    const groups = new Set(sents.map((s) => s.group).filter(Boolean));
    let aliasCount = 0;
    for (const s of sents) aliasCount += Array.isArray(s.aliases) ? s.aliases.length : 0;
    const first = sents[0]?.sentence || "(문장 없음)";
    return { summary: first, meta: `${sents.length}문장 · ${groups.size}그룹 · 별칭 ${aliasCount}` };
  }
  const exprs = Array.isArray(sec.accepted_expressions) ? sec.accepted_expressions : [];
  const groups = new Set(exprs.map((s) => s.group).filter(Boolean));
  let aliasCount = 0;
  let dsMin = 99;
  let dsMax = 0;
  for (const s of exprs) {
    aliasCount += Array.isArray(s.aliases) ? s.aliases.length : 0;
    const ds = Number(s.detail_score) || 1;
    if (ds < dsMin) dsMin = ds;
    if (ds > dsMax) dsMax = ds;
  }
  const first = exprs[0]?.sentence || "(표현 없음)";
  return { summary: first, meta: `${exprs.length}표현 · ${groups.size}그룹 · 별칭 ${aliasCount} · ds ${dsMin === 99 ? 1 : dsMin}~${dsMax}` };
}

function CandidateDetail({ difficulty, rec }) {
  if (!rec) return null;
  const sec = safeParse(rec.secret_answer_payload_json) || {};
  if (difficulty === "intermediate") {
    const sents = Array.isArray(sec.accepted_sentences) ? sec.accepted_sentences : [];
    return (
      <div className="mt-1 space-y-1 text-[10px]">
        {sents.map((s, i) => (
          <div key={i} className="rounded border border-emerald-100 bg-emerald-50/50 p-1">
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
  const exprs = Array.isArray(sec.accepted_expressions) ? sec.accepted_expressions : [];
  return (
    <div className="mt-1 space-y-1 text-[10px]">
      {exprs.map((s, i) => (
        <div key={i} className="rounded border border-violet-100 bg-violet-50/50 p-1">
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

const DIFFS = ["beginner", "intermediate", "advanced"];
const DIFF_LABEL = { beginner: "초급", intermediate: "중급", advanced: "고급" };

export default function ImageWordV5DuplicateImageCard({
  imageKey, imageUrl, groups, recommendations, selections, onSelect, aiLoading,
}) {
  const [tab, setTab] = useState("beginner");
  const [openA, setOpenA] = useState(false);
  const [openB, setOpenB] = useState(false);

  const gKey = (d) => `${imageKey}|${d}`;
  const doneCount = DIFFS.filter((d) => selections[gKey(d)]).length;
  const cur = groups[tab];
  const sel = selections[gKey(tab)];
  const rec = recommendations[gKey(tab)];

  const renderCandidate = (c) => {
    const cand = c === "A" ? cur?.candidateA : cur?.candidateB;
    const sm = summarizeCandidate(tab, cand);
    const open = c === "A" ? openA : openB;
    const setOpen = c === "A" ? setOpenA : setOpenB;
    const isSel = sel === c;
    return (
      <div className={`rounded-lg border-2 p-2 ${isSel ? "border-emerald-400 bg-emerald-50/40" : "border-slate-200"}`}>
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-600">후보 {c}</span>
          <span className="text-[10px] text-slate-400">{cand?.id?.slice(-6)}</span>
        </div>
        <p className="mt-1 line-clamp-2 text-xs text-slate-700">{sm.summary}</p>
        <p className="text-[10px] text-slate-400">{sm.meta}</p>
        {tab !== "beginner" && (
          <button type="button" onClick={() => setOpen(!open)} className="flex items-center text-[10px] text-violet-600 underline">
            {open ? <ChevronUp className="mr-0.5 h-3 w-3" /> : <ChevronDown className="mr-0.5 h-3 w-3" />}
            {open ? "접기" : "자세히 보기"}
          </button>
        )}
        {open && tab !== "beginner" && <CandidateDetail difficulty={tab} rec={cand} />}
        <Button size="sm" variant={isSel ? "default" : "outline"} className="mt-2 w-full" onClick={() => onSelect(tab, c)} disabled={aiLoading}>
          {isSel && <Check className="mr-1 h-3 w-3" />} {c} 선택
        </Button>
      </div>
    );
  };

  return (
    <div className="rounded-2xl border-2 border-violet-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold text-slate-800">{imageKey}</span>
        <div className="flex items-center gap-2">
          {DIFFS.map((d) => {
            const ok = !!selections[gKey(d)];
            return (
              <span key={d} className={`text-xs ${ok ? "text-emerald-600" : "text-amber-600"}`}>
                {DIFF_LABEL[d]} {ok ? "✅" : "⚠️"}
              </span>
            );
          })}
          <Badge className={doneCount === 3 ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}>
            완료 {doneCount}/3
          </Badge>
        </div>
      </div>
      <div className="my-3 flex justify-center">
        <UIImage src={imageUrl} alt={imageKey} className="max-h-48 rounded-lg border border-slate-200 object-contain" fittingType="fit" />
      </div>
      <div className="mb-3 inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
        {DIFFS.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setTab(d)}
            className={`rounded-md px-3 py-1 text-xs font-bold ${tab === d ? "bg-violet-600 text-white" : "text-slate-600"}`}
          >
            {DIFF_LABEL[d]}
          </button>
        ))}
      </div>
      {rec && (
        <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 p-2">
          <span className="flex items-center gap-1 text-xs font-bold text-amber-700">
            <Sparkles className="h-3 w-3" /> AI 추천: 후보 {rec.candidate}
          </span>
          <p className="mt-1 line-clamp-2 text-xs text-slate-700">{rec.reason}</p>
        </div>
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {renderCandidate("A")}
        {renderCandidate("B")}
      </div>
    </div>
  );
}