import React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Trash2, X, CheckCircle2, AlertCircle, Loader2, Target } from "lucide-react";
import SafeRemoteImage from "./SafeRemoteImage";

const CATEGORIES = ["사람", "사물", "음식", "동물", "장소", "행동", "상태"];

export default function ImageCandidateCard({
  item,
  index,
  settings,
  onUpdateItem,
  onCandidateUpdate,
  onToggleCandidate,
  onAddCandidate,
  onRemoveCandidate,
  onAddAlias,
  onRemoveAlias,
  onToggleReview,
  targetCount,
  autoTargetCount,
  onAutoSelect,
  cleanupStatus,
}) {
  const safeItem = item || {};
  const candidates = Array.isArray(safeItem.candidates) ? safeItem.candidates : [];
  const selectedCount = candidates.filter((c) => c?.selected && c?.word).length;
  const targetN = autoTargetCount ? selectedCount : Math.max(0, Number(targetCount) || 0);
  const countStatus = selectedCount === targetN ? "match" : selectedCount < targetN ? "insufficient" : "over";
  const countTone = countStatus === "match" ? "bg-emerald-50 text-emerald-700" : countStatus === "insufficient" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700";
  const statusBadge =
    safeItem.status === "analyzing"
      ? { label: "분석 중", tone: "bg-blue-50 text-blue-700", Icon: Loader2 }
      : safeItem.status === "success"
      ? { label: "분석 완료", tone: "bg-emerald-50 text-emerald-700", Icon: CheckCircle2 }
      : safeItem.status === "failed"
      ? { label: "분석 실패", tone: "bg-red-50 text-red-700", Icon: AlertCircle }
      : { label: "대기", tone: "bg-slate-100 text-slate-500", Icon: AlertCircle };
  const BadgeIcon = statusBadge.Icon;

  return (
    <div className="notranslate rounded-2xl border border-slate-200 bg-white p-4" translate="no">
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="flex h-40 w-full shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 sm:w-48">
          <SafeRemoteImage
            src={safeItem.url}
            alt={safeItem.url || "이미지 문제"}
            fallbackClassName="h-8 w-8 text-slate-300"
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${statusBadge.tone}`}>
              <BadgeIcon className={`h-3.5 w-3.5 ${safeItem.status === "analyzing" ? "animate-spin" : ""}`} />
              {statusBadge.label}
            </span>
            <span className="text-xs text-slate-400">#{index + 1}</span>
          </div>
          <p className="mt-2 break-all text-xs text-slate-500">{safeItem.url || ""}</p>
          {safeItem.error && <p className="mt-1 text-xs font-medium text-red-600">실패 사유: {String(safeItem.error)}</p>}
          {cleanupStatus && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700">자동 정리 완료</span>
              {cleanupStatus.selectedCount === targetN && (
                <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">정답 {targetN}개 일치</span>
              )}
              {cleanupStatus.reviewNeeded && (
                <span className="inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">검토 필요 · {(cleanupStatus.reviewReasons || []).join(", ")}</span>
              )}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div>
              <Label className="text-xs text-slate-500">이미지 카테고리</Label>
              <select
                value={safeItem.category || settings?.category || "사물"}
                onChange={(e) => onUpdateItem(index, { category: e.target.value })}
                className="mt-1 h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className={`rounded-lg px-3 py-2 text-xs ${countTone}`}>
              <span>최종 정답 수: <b>{selectedCount}</b> / 목표 {targetN}</span>
              <span className="ml-2 font-medium">
                {countStatus === "match" ? "· 일치" : countStatus === "insufficient" ? "· 부족" : "· 초과"}
              </span>
            </div>
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
              <Checkbox checked={!!safeItem.reviewCompleted} onCheckedChange={(v) => onToggleReview(index, v)} />
              <span className="text-sm font-medium text-slate-700">검수 완료</span>
            </label>
          </div>

          {safeItem.status === "success" && (
            <div className="mt-4 space-y-2">
              {candidates.map((c, ci) => (
                <div key={`${c?.word || "candidate"}-${ci}`} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <div className="flex items-start gap-2">
                    <Checkbox checked={!!c.selected} onCheckedChange={(v) => onToggleCandidate(index, ci, v)} className="mt-1" />
                    <Input
                      value={c?.word || ""}
                      onChange={(e) => onCandidateUpdate(index, ci, { word: e.target.value })}
                      placeholder="단어"
                      className="h-8 flex-1 bg-white text-sm"
                    />
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      (c?.confidence ?? 100) <= 40 ? "bg-red-50 text-red-600" : (c?.confidence ?? 100) < 70 ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600"
                    }`} title="AI 신뢰도">
                      {c.confidence ?? 100}
                    </span>
                    <select
                      value={c?.category || "사물"}
                      onChange={(e) => onCandidateUpdate(index, ci, { category: e.target.value })}
                      className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-sm"
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                    <Button type="button" variant="ghost" size="icon" onClick={() => onRemoveCandidate(index, ci)} className="h-8 w-8 text-red-500">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-7">
                    <span className="text-[11px] font-medium text-slate-500">별칭:</span>
                    {(Array.isArray(c?.aliases) ? c.aliases : []).map((a, ai) => (
                      <span key={ai} className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-xs text-slate-600 ring-1 ring-slate-200">
                        {a}
                        <button type="button" onClick={() => onRemoveAlias(index, ci, ai)} className="text-slate-400 hover:text-red-500">
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                    <AddAlias onAdd={(alias) => onAddAlias(index, ci, alias)} />
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => onAddCandidate(index)} className="rounded-lg">
                  <Plus className="mr-1.5 h-4 w-4" /> 새 단어 추가
                </Button>
                <Button type="button" variant="secondary" size="sm" onClick={() => onAutoSelect(index)} className="rounded-lg">
                  <Target className="mr-1.5 h-4 w-4" /> 목표 개수 맞춤
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function AddAlias({ onAdd }) {
  const [value, setValue] = React.useState("");
  const submit = () => {
    const v = value.trim();
    if (!v) return;
    onAdd(v);
    setValue("");
  };
  return (
    <span className="inline-flex items-center gap-1">
      <Input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } }}
        placeholder="별칭 추가"
        className="h-7 w-28 bg-white text-xs"
      />
      <Button type="button" variant="ghost" size="sm" onClick={submit} className="h-7 px-2 text-xs">추가</Button>
    </span>
  );
}