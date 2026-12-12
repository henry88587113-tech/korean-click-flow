import React, { useCallback, useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Image as UIImage } from "@/components/ui/image";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Check, RefreshCw, Save, AlertTriangle, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import ImageWordV5DuplicateImageCard from "./ImageWordV5DuplicateImageCard";

/**
 * V5 공용 이미지 48장(image_word_typing) 관리자 검수 패널.
 * - draft 상태 V5 QuestionBank 레코드(IMAGE_WORD_TYPING_V5_*)를 IMG_001~IMG_048별로 그룹화해 표시.
 * - 각 이미지 카드: common_image_key, 이미지, image_url, beginner/intermediate/advanced 콘텐츠 인라인 편집.
 * - beginner: words 4개 + aliases. intermediate: accepted_sentences(group/sentence/aliases). advanced: accepted_expressions(group/sentence/aliases/detail_score).
 * - [수정 저장] — QuestionBank public_payload_json / secret_answer_payload_json 갱신(draft 유지).
 * - [승인] — admin_note="v5_reviewed" 표시(여전 draft, published 전환 별도).
 * - [재분석] — beginner만 analyzeImageForWords 백엔드 호출(intermediate/advanced는 수작업).
 * - published 전환은 이 패널에서 하지 않는다(별도 승인 단계).
 * - 기존 ImageWordBatchPanel 구조를 참고하되 V5 draft 전용으로 완전 격리.
 */

const V5_BATCH_CODES = [
  "IMAGE_WORD_TYPING_V5_BEGINNER_20260809",
  "IMAGE_WORD_TYPING_V5_INTERMEDIATE_20260809",
  "IMAGE_WORD_TYPING_V5_ADVANCED_20260809",
];
const REVIEWED_NOTE = "v5_reviewed";
const UNREVIEWED_NOTE = "v5_ai_draft_unreviewed";

function parseJson(str) {
  if (typeof str !== "string") return null;
  try {
    const p = JSON.parse(str);
    return p && typeof p === "object" && !Array.isArray(p) ? p : null;
  } catch {
    return null;
  }
}

function stringify(obj) {
  try {
    return JSON.stringify(obj);
  } catch {
    return "";
  }
}

/** V5 draft 레코드를 difficulty별로 그룹화 */
function groupByImage(records) {
  const map = new Map();
  for (const r of records || []) {
    const pub = parseJson(r.public_payload_json);
    if (!pub) continue;
    const key = String(pub.common_image_key || "");
    if (!key) continue;
    if (!map.has(key)) {
      map.set(key, { key, image_url: String(pub.image_url || ""), beginner: null, intermediate: null, advanced: null, reviewed: r.admin_note === REVIEWED_NOTE });
    }
    const g = map.get(key);
    g.reviewed = g.reviewed || r.admin_note === REVIEWED_NOTE;
    if (r.difficulty === "beginner") g.beginner = r;
    else if (r.difficulty === "intermediate") g.intermediate = r;
    else if (r.difficulty === "advanced") g.advanced = r;
  }
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
}

/** V5 draft 중복(동일 common_image_key+difficulty에 2레코드) 그룹 추출 — IMG_009~024 대상 */
function buildDuplicateGroups(records) {
  const byKeyDiff = new Map();
  for (const r of records || []) {
    const pub = parseJson(r.public_payload_json);
    if (!pub) continue;
    const key = String(pub.common_image_key || "");
    if (!key) continue;
    const k = `${key}|${r.difficulty}`;
    if (!byKeyDiff.has(k)) byKeyDiff.set(k, { key, imageUrl: String(pub.image_url || ""), difficulty: r.difficulty, recs: [] });
    byKeyDiff.get(k).recs.push(r);
  }
  const dupes = [];
  for (const v of byKeyDiff.values()) {
    if (v.recs.length === 2) {
      const sorted = [...v.recs].sort((x, y) => String(x.created_date || "").localeCompare(String(y.created_date || "")));
      dupes.push({ groupKey: `${v.key}|${v.difficulty}`, key: v.key, imageUrl: v.imageUrl, difficulty: v.difficulty, candidateA: sorted[0], candidateB: sorted[1] });
    }
  }
  return dupes.sort((a, b) => a.groupKey.localeCompare(b.groupKey));
}

/** 난이도별 AI A/B 비교 프롬프트 빌더 (READ ONLY 추천용 — 학생 게임 미사용) */
function buildAIPrompt(difficulty, candA, candB) {
  const aPub = parseJson(candA.public_payload_json) || {};
  const aSec = parseJson(candA.secret_answer_payload_json) || {};
  const bPub = parseJson(candB.public_payload_json) || {};
  const bSec = parseJson(candB.secret_answer_payload_json) || {};
  if (difficulty === "beginner") {
    return `첨부 이미지를 보고 한국어 이미지 단어 찾기(초급) 문제 두 후보를 평가하라.
후보A 단어: ${JSON.stringify({ words: aPub.words, aliases: aPub.aliases })}
후보B 단어: ${JSON.stringify({ words: bPub.words, aliases: bPub.aliases })}
평가기준: 1) 실제 이미지에 명확히 보이는 단어인가 2) 정확히 4개인가 3) 너무 작거나 애매한 사물 없는가 4) 동일 개념 중복 없는가 5) 자연스러운 한국어인가 6) aliases가 다른 개념 잘못 포함 않는가.
recommended_candidate는 A 또는 B, reason은 한국어 1~2문장으로 답하라.`;
  }
  if (difficulty === "intermediate") {
    return `첨부 이미지를 보고 한국어 이미지 장면 문장(중급) 두 후보를 평가하라.
후보A accepted_sentences: ${JSON.stringify(aSec.accepted_sentences)}
후보B accepted_sentences: ${JSON.stringify(bSec.accepted_sentences)}
평가기준: 1) 이미지에서 실제 확인 가능한 문장인가 2) required_count=3 3) 최소 3개 서로 다른 의미 group 4) 어미만 다른 중복 문장 없는가 5) 자연스러운 한국어 6) 지나친 추론 없는가 7) 다양성 적절한가.
recommended_candidate는 A 또는 B, reason은 한국어 1~2문장으로 답하라.`;
  }
  return `첨부 이미지를 보고 한국어 이미지 장면 표현(고급) 두 후보를 평가하라.
후보A accepted_expressions: ${JSON.stringify(aSec.accepted_expressions)}
후보B accepted_expressions: ${JSON.stringify(bSec.accepted_expressions)}
평가기준: 1) 이미지에서 실제 확인 가능한 표현인가 2) required_count=3 3) 서로 다른 의미 group 4) 자연스러운가 5) detail_score가 구체성에 맞는가 6) 이미지에 없는 사실 만들어내지 않았는가 7) 단순/구체적 점수 차이 논리적인가.
recommended_candidate는 A 또는 B, reason은 한국어 1~2문장으로 답하라.`;
}

const AI_SCHEMA = { type: "object", properties: { recommended_candidate: { type: "string", enum: ["A", "B"] }, reason: { type: "string" } }, required: ["recommended_candidate", "reason"] };

export default function ImageWordV5ReviewPanel() {
  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState([]);
  const [editing, setEditing] = useState({}); // { [key]: { beginner, intermediate, advanced } }
  const [savingKey, setSavingKey] = useState(null);
  const [duplicateGroups, setDuplicateGroups] = useState([]);
  const [recommendations, setRecommendations] = useState({});
  const [selections, setSelections] = useState({});
  const [aiLoading, setAiLoading] = useState(false);
  const [totalDraftCount, setTotalDraftCount] = useState(0);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const records = await base44.entities.QuestionBank.filter(
        { status: "draft", source_batch_code: { $in: V5_BATCH_CODES } },
        "-created_date",
        500,
        0
      );
      const grouped = groupByImage(Array.isArray(records) ? records : []);
      setGroups(grouped);
      const dupes = buildDuplicateGroups(Array.isArray(records) ? records : []);
      setDuplicateGroups(dupes);
      setTotalDraftCount(Array.isArray(records) ? records.length : 0);
      // 편집 상태 초기화
      const next = {};
      for (const g of grouped) {
        next[g.key] = {
          beginner: parseJson(g.beginner?.public_payload_json) || {},
          beginnerSecret: {},
          intermediate: parseJson(g.intermediate?.public_payload_json) || {},
          intermediateSecret: parseJson(g.intermediate?.secret_answer_payload_json) || { accepted_sentences: [] },
          advanced: parseJson(g.advanced?.public_payload_json) || {},
          advancedSecret: parseJson(g.advanced?.secret_answer_payload_json) || { accepted_expressions: [] },
        };
      }
      setEditing(next);
    } catch (e) {
      toast.error(`불러오기 실패: ${e instanceof Error ? e.message : "오류"}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const reviewedCount = useMemo(() => groups.filter((g) => g.reviewed).length, [groups]);

  const duplicateKeys = useMemo(() => new Set(duplicateGroups.map((g) => g.key)), [duplicateGroups]);
  const normalGroups = useMemo(() => groups.filter((g) => !duplicateKeys.has(g.key)), [groups, duplicateKeys]);
  const selectedCount = useMemo(() => duplicateGroups.filter((g) => selections[g.groupKey]).length, [duplicateGroups, selections]);

  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState("all");

  // 48 A/B 그룹 → 16 이미지(초/중/고) 묶기
  const duplicateImageGroups = useMemo(() => {
    const map = new Map();
    for (const g of duplicateGroups) {
      if (!map.has(g.key)) map.set(g.key, { key: g.key, imageUrl: g.imageUrl, diffs: {} });
      map.get(g.key).diffs[g.difficulty] = { candidateA: g.candidateA, candidateB: g.candidateB };
    }
    return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
  }, [duplicateGroups]);

  const imagesDone = useMemo(
    () => duplicateImageGroups.filter((img) => ["beginner", "intermediate", "advanced"].every((d) => selections[`${img.key}|${d}`])).length,
    [duplicateImageGroups, selections]
  );

  const filteredImages = useMemo(() => {
    return duplicateImageGroups.filter((img) => {
      const cnt = ["beginner", "intermediate", "advanced"].filter((d) => selections[`${img.key}|${d}`]).length;
      if (filter === "all") return true;
      if (filter === "done") return cnt === 3;
      if (filter === "unreviewed") return cnt === 0;
      if (filter === "recheck") return cnt > 0 && cnt < 3;
      return true;
    });
  }, [duplicateImageGroups, selections, filter]);

  const changeFilter = useCallback((f) => {
    setFilter(f);
    setPage(1);
  }, []);

  // AI A/B 추천 일괄 생성 (4개씩 병렬) — READ ONLY 추천, DB 쓰기 없음
  const generateAllAI = useCallback(async () => {
    if (duplicateGroups.length === 0) return;
    setAiLoading(true);
    const collected = {};
    for (let i = 0; i < duplicateGroups.length; i += 4) {
      const chunk = duplicateGroups.slice(i, i + 4);
      const results = await Promise.all(chunk.map(async (g) => {
        try {
          const prompt = buildAIPrompt(g.difficulty, g.candidateA, g.candidateB);
          const res = await base44.integrations.Core.InvokeLLM({ prompt, file_urls: [g.imageUrl], response_json_schema: AI_SCHEMA, model: "gemini_3_flash" });
          const raw = String(res?.recommended_candidate || res?.candidate || "A").toUpperCase();
          const candidate = raw.startsWith("B") ? "B" : "A";
          return { groupKey: g.groupKey, candidate, reason: String(res?.reason || "") };
        } catch (e) {
          return { groupKey: g.groupKey, candidate: null, reason: `AI 오류: ${e instanceof Error ? e.message : ""}` };
        }
      }));
      for (const r of results) if (r.candidate) collected[r.groupKey] = { candidate: r.candidate, reason: r.reason };
      setRecommendations((prev) => ({ ...prev, ...collected }));
    }
    setAiLoading(false);
    toast.success(`AI 추천 ${Object.keys(collected).length}/${duplicateGroups.length} 생성 완료`);
  }, [duplicateGroups]);

  // AI 추천으로 모든 선택 채우기 (status 변경 없음)
  const selectAllFromAI = useCallback(() => {
    const next = { ...selections };
    let filled = 0;
    for (const g of duplicateGroups) {
      const rec = recommendations[g.groupKey];
      if (rec && (rec.candidate === "A" || rec.candidate === "B")) {
        next[g.groupKey] = rec.candidate;
        filled++;
      }
    }
    setSelections(next);
    toast.success(`AI 추천으로 ${filled}개 선택 채움`);
  }, [duplicateGroups, recommendations, selections]);

  // 최종 선택 검증 (status 변경 없음, 로컬 검사만)
  const validateSelections = useCallback(() => {
    const issues = [];
    for (const g of duplicateGroups) {
      const sel = selections[g.groupKey];
      if (!sel) issues.push(`${g.groupKey}: 미선택`);
    }
    if (issues.length > 0) {
      toast.error(`검증 실패 — ${issues.length}건 미선택\n${issues.slice(0, 6).join(", ")}${issues.length > 6 ? " …" : ""}`);
    } else {
      toast.success(`검증 통과 — ${duplicateGroups.length}/${duplicateGroups.length} 선택 완료, 각 그룹 정확히 1개 선택`);
    }
  }, [duplicateGroups, selections]);

  const saveOne = useCallback(async (key) => {
    setSavingKey(key);
    try {
      const g = groups.find((x) => x.key === key);
      const ed = editing[key];
      if (!g || !ed) return;
      // beginner
      if (g.beginner) {
        await base44.entities.QuestionBank.update(g.beginner.id, {
          public_payload_json: stringify(ed.beginner),
        });
      }
      // intermediate
      if (g.intermediate) {
        await base44.entities.QuestionBank.update(g.intermediate.id, {
          public_payload_json: stringify(ed.intermediate),
          secret_answer_payload_json: stringify(ed.intermediateSecret),
        });
      }
      // advanced
      if (g.advanced) {
        await base44.entities.QuestionBank.update(g.advanced.id, {
          public_payload_json: stringify(ed.advanced),
          secret_answer_payload_json: stringify(ed.advancedSecret),
        });
      }
      toast.success(`${key} 저장 완료(draft 유지)`);
      await loadAll();
    } catch (e) {
      toast.error(`저장 실패: ${e instanceof Error ? e.message : "오류"}`);
    } finally {
      setSavingKey(null);
    }
  }, [editing, groups, loadAll]);

  const approveOne = useCallback(async (key) => {
    try {
      const g = groups.find((x) => x.key === key);
      if (!g) return;
      const ids = [g.beginner, g.intermediate, g.advanced].filter(Boolean).map((r) => r.id);
      for (const id of ids) {
        await base44.entities.QuestionBank.update(id, { admin_note: REVIEWED_NOTE });
      }
      toast.success(`${key} 검수 승인(draft 유지, published 전환 별도)`);
      await loadAll();
    } catch (e) {
      toast.error(`승인 실패: ${e instanceof Error ? e.message : "오류"}`);
    }
  }, [groups, loadAll]);

  const reanalyzeBeginner = useCallback(async (key) => {
    try {
      const g = groups.find((x) => x.key === key);
      if (!g) return;
      const res = await base44.functions.invoke("analyzeImageForWords", {
        imageUrl: g.image_url, targetCount: 4, language: "korean", difficulty: "beginner",
      });
      const data = res?.data ?? res;
      if (!data?.ok) throw new Error(data?.error || "analyze_failed");
      const words = (data.words || []).map((w) => w.canonical).filter(Boolean).slice(0, 4);
      const aliases = {};
      for (const w of data.words || []) {
        if (w.canonical && Array.isArray(w.aliases) && w.aliases.length) aliases[w.canonical] = w.aliases;
      }
      setEditing((prev) => ({
        ...prev,
        [key]: {
          ...prev[key],
          beginner: { ...prev[key].beginner, words, aliases, target_word_count: 4 },
        },
      }));
      toast.success(`${key} AI 재분석 완료(저장 필요)`);
    } catch (e) {
      toast.error(`재분석 실패: ${e instanceof Error ? e.message : "오류"}`);
    }
  }, [groups]);

  // 인라인 편집 헬퍼
  const updateBeginnerWord = (key, idx, val) => {
    setEditing((p) => {
      const ed = p[key];
      const words = [...(ed.beginner.words || [])];
      words[idx] = val;
      return { ...p, [key]: { ...ed, beginner: { ...ed.beginner, words } } };
    });
  };
  const updateIntSentence = (key, gi, si, field, val) => {
    setEditing((p) => {
      const ed = p[key];
      const arr = [...(ed.intermediateSecret.accepted_sentences || [])];
      const item = { ...(arr[gi] || {}) };
      const sents = Array.isArray(item.sentences) ? [...item.sentences] : [];
      // accepted_sentences는 flat 배열이므로 group별 묶음이 아님 — 단순 인덱스 매핑
      const flat = arr;
      const cur = { ...(flat[gi] || {}) };
      cur[field] = val;
      flat[gi] = cur;
      return { ...p, [key]: { ...ed, intermediateSecret: { ...ed.intermediateSecret, accepted_sentences: flat } } };
    });
  };
  const updateAdvExpr = (key, gi, field, val) => {
    setEditing((p) => {
      const ed = p[key];
      const flat = [...(ed.advancedSecret.accepted_expressions || [])];
      const cur = { ...(flat[gi] || {}) };
      cur[field] = field === "detail_score" ? Number(val) || 1 : val;
      flat[gi] = cur;
      return { ...p, [key]: { ...ed, advancedSecret: { ...ed.advancedSecret, accepted_expressions: flat } } };
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
        <p className="ml-3 text-sm text-slate-600">V5 draft 콘텐츠 불러오는 중…</p>
      </div>
    );
  }

  return (
    <Card className="notranslate border-violet-200" translate="no">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Badge className="bg-violet-100 text-violet-700">V5</Badge>
            이미지 게임 V5 검수 (공용 48장)
          </span>
          <span className="text-sm font-medium text-slate-600">
            승인 {reviewedCount}/{groups.length}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border-2 border-violet-200 bg-violet-50 p-3">
            <p className="text-xs font-medium text-violet-600">V5 Draft 총</p>
            <p className="mt-1 text-2xl font-bold text-violet-800">{totalDraftCount}</p>
          </div>
          <div className="rounded-xl border-2 border-amber-200 bg-amber-50 p-3">
            <p className="text-xs font-medium text-amber-600">중복 A/B 그룹</p>
            <p className="mt-1 text-2xl font-bold text-amber-800">{duplicateGroups.length}</p>
          </div>
          <div className="rounded-xl border-2 border-emerald-200 bg-emerald-50 p-3">
            <p className="text-xs font-medium text-emerald-600">정상 비중복</p>
            <p className="mt-1 text-2xl font-bold text-emerald-800">{normalGroups.length * 3}</p>
          </div>
          <div className="rounded-xl border-2 border-blue-200 bg-blue-50 p-3">
            <p className="text-xs font-medium text-blue-600">선택 진행률</p>
            <p className="mt-1 text-2xl font-bold text-blue-800">{selectedCount}/{duplicateGroups.length}</p>
          </div>
        </div>
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          모든 V5 콘텐츠는 <b>draft</b> 상태입니다. 학생 게임 출제 대상이 아닙니다. 검수 완료 후 별도 승인 단계에서만 published로 전환됩니다.
        </div>
        {duplicateImageGroups.length > 0 && (() => {
          const totalPages = Math.max(1, Math.ceil(filteredImages.length / 4));
          const safePage = Math.min(page, totalPages);
          const paged = filteredImages.slice((safePage - 1) * 4, safePage * 4);
          return (
            <div className="space-y-3">
              <div className="sticky top-2 z-30 rounded-lg border-2 border-violet-300 bg-white/95 p-3 shadow-sm backdrop-blur">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1 text-sm font-bold text-violet-800">
                    <Sparkles className="h-4 w-4" /> V5 A/B 검수
                  </span>
                  <div className="flex items-center gap-3 text-xs font-medium text-slate-600">
                    <span>이미지 완료 <b className="text-violet-700">{imagesDone}</b>/{duplicateImageGroups.length}</span>
                    <span>선택 완료 <b className="text-violet-700">{selectedCount}</b>/{duplicateGroups.length}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={generateAllAI} disabled={aiLoading}>
                      {aiLoading ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Sparkles className="mr-1 h-3 w-3" />} AI 추천 일괄 생성
                    </Button>
                    <Button size="sm" variant="outline" onClick={selectAllFromAI} disabled={aiLoading || Object.keys(recommendations).length === 0}>AI 추천 모두 선택</Button>
                    <Button size="sm" variant="outline" onClick={validateSelections}>최종 선택 검증</Button>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {[
                    { k: "all", label: "전체" },
                    { k: "unreviewed", label: "미검수만 보기" },
                    { k: "recheck", label: "재검토 필요만 보기" },
                    { k: "done", label: "선택 완료만 보기" },
                  ].map((f) => (
                    <button key={f.k} type="button" onClick={() => changeFilter(f.k)} className={`rounded-full px-3 py-1 text-xs font-medium ${filter === f.k ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-600"}`}>{f.label}</button>
                  ))}
                </div>
              </div>
              {paged.length === 0 ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">해당 필터의 항목이 없습니다.</div>
              ) : (
                <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                  {paged.map((img) => (
                    <ImageWordV5DuplicateImageCard
                      key={img.key}
                      imageKey={img.key}
                      imageUrl={img.imageUrl}
                      groups={img.diffs}
                      recommendations={recommendations}
                      selections={selections}
                      onSelect={(d, c) => setSelections((p) => ({ ...p, [`${img.key}|${d}`]: c }))}
                      aiLoading={aiLoading}
                    />
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button size="sm" variant="outline" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>이전</Button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                  <button key={n} type="button" onClick={() => setPage(n)} className={`h-8 w-8 rounded-md text-xs font-bold ${n === safePage ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-600"}`}>{n}</button>
                ))}
                <Button size="sm" variant="outline" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)}>다음</Button>
                <span className="ml-2 text-xs text-slate-500">페이지 {safePage}/{totalPages}</span>
              </div>
            </div>
          );
        })()}
        {normalGroups.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
            정상(비중복) V5 draft 데이터가 없습니다.
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs font-bold text-slate-500">정상 V5 draft (IMG_001~008, IMG_025~048) — 기존 검수</p>
            {normalGroups.map((g) => {
              const ed = editing[g.key];
              if (!ed) return null;
              return (
                <div key={g.key} className="rounded-2xl border-2 border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-start gap-4">
                    <div className="w-40 shrink-0">
                      <UIImage src={g.image_url} alt={g.key} className="w-full rounded-lg border border-slate-200 object-contain" fittingType="fit" />
                      <p className="mt-1 text-xs font-bold text-slate-700">{g.key}</p>
                      <p className="text-[10px] text-slate-400 break-all">{g.image_url}</p>
                      {g.reviewed ? (
                        <Badge className="mt-1 bg-emerald-100 text-emerald-700">검수완료</Badge>
                      ) : (
                        <Badge className="mt-1 bg-amber-100 text-amber-700">미검수</Badge>
                      )}
                    </div>
                    <div className="flex-1 space-y-3">
                      {/* BEGINNER */}
                      <div className="rounded-lg border border-blue-100 bg-blue-50/50 p-3">
                        <p className="text-xs font-bold text-blue-700">BEGINNER · 단어 4개</p>
                        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {(ed.beginner.words || []).map((w, i) => (
                            <Input key={i} value={w || ""} onChange={(e) => updateBeginnerWord(g.key, i, e.target.value)} className="h-8 text-sm" />
                          ))}
                        </div>
                      </div>
                      {/* INTERMEDIATE */}
                      <div className="rounded-lg border border-emerald-100 bg-emerald-50/50 p-3">
                        <p className="text-xs font-bold text-emerald-700">INTERMEDIATE · accepted_sentences</p>
                        <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">
                          {(ed.intermediateSecret.accepted_sentences || []).map((s, i) => (
                            <div key={i} className="flex gap-1">
                              <Input value={s.group || ""} onChange={(e) => updateIntSentence(g.key, i, "group", e.target.value)} className="h-7 w-28 text-xs" placeholder="GROUP_*" />
                              <Input value={s.sentence || ""} onChange={(e) => updateIntSentence(g.key, i, "sentence", e.target.value)} className="h-7 flex-1 text-xs" />
                            </div>
                          ))}
                        </div>
                      </div>
                      {/* ADVANCED */}
                      <div className="rounded-lg border border-violet-100 bg-violet-50/50 p-3">
                        <p className="text-xs font-bold text-violet-700">ADVANCED · accepted_expressions + detail_score</p>
                        <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">
                          {(ed.advancedSecret.accepted_expressions || []).map((s, i) => (
                            <div key={i} className="flex gap-1">
                              <Input value={s.group || ""} onChange={(e) => updateAdvExpr(g.key, i, "group", e.target.value)} className="h-7 w-28 text-xs" placeholder="GROUP_*" />
                              <Input value={s.sentence || ""} onChange={(e) => updateAdvExpr(g.key, i, "sentence", e.target.value)} className="h-7 flex-1 text-xs" />
                              <Input type="number" min={1} max={3} value={s.detail_score ?? 1} onChange={(e) => updateAdvExpr(g.key, i, "detail_score", e.target.value)} className="h-7 w-14 text-xs" />
                            </div>
                          ))}
                        </div>
                      </div>
                      {/* 액션 */}
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" onClick={() => saveOne(g.key)} disabled={savingKey === g.key} className="rounded-lg bg-blue-600 hover:bg-blue-700">
                          {savingKey === g.key ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Save className="mr-1 h-3 w-3" />} 수정 저장
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => approveOne(g.key)} className="rounded-lg">
                          <Check className="mr-1 h-3 w-3" /> 승인
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => reanalyzeBeginner(g.key)} className="rounded-lg">
                          <RefreshCw className="mr-1 h-3 w-3" /> 재분석(beginner)
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}