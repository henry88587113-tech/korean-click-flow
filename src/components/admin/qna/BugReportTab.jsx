import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Loader2, RotateCw } from "lucide-react";
import { updateBugReport } from "@/services/bugReportService";
import { BUG_CATEGORIES, BUG_SEVERITY_OPTIONS } from "@/lib/faqLanguages";
import { BUG_STATUS_FILTERS, getBugStatusLabel, getBugStatusTone, normalizeBugStatus, shortBugId } from "@/lib/bugReportUtils";
import { toast } from "sonner";
import BugImageLightbox from "@/components/student/BugImageLightbox";

const SEVERITY_COLOR = {
  low: "bg-green-100 text-green-600",
  medium: "bg-amber-100 text-amber-600",
  high: "bg-orange-100 text-orange-600",
  critical: "bg-red-100 text-red-600",
};

export default function BugReportTab({ bugs, loading, onRefresh }) {
  const [filterStatus, setFilterStatus] = useState("open");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterSeverity, setFilterSeverity] = useState("all");
  const [filterImage, setFilterImage] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);

  const visible = useMemo(() => {
    let list = bugs;
    if (filterStatus === "open") list = list.filter((x) => normalizeBugStatus(x.status) === "pending" || normalizeBugStatus(x.status) === "in_progress");
    else if (filterStatus !== "all") list = list.filter((x) => normalizeBugStatus(x.status) === filterStatus);
    if (filterCategory !== "all") list = list.filter((x) => x.category === filterCategory);
    if (filterSeverity !== "all") list = list.filter((x) => x.severity === filterSeverity);
    if (filterImage === "with") list = list.filter((x) => (x.image_urls?.length || 0) > 0);
    if (filterImage === "without") list = list.filter((x) => (x.image_urls?.length || 0) === 0);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((x) => (x.title || "").toLowerCase().includes(q) || (x.description || "").toLowerCase().includes(q) || (x.owner_email || "").toLowerCase().includes(q));
    }
    return list;
  }, [bugs, filterStatus, filterCategory, filterSeverity, filterImage, search]);

  if (loading && bugs.length === 0) {
    return <p className="py-12 text-center text-slate-400"><Loader2 className="mx-auto h-6 w-6 animate-spin" /></p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select className="h-9 rounded-md border border-slate-200 px-2 text-sm" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
          <option value="open">미처리</option>
          {BUG_STATUS_FILTERS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <select className="h-9 rounded-md border border-slate-200 px-2 text-sm" value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
          <option value="all">전체 카테고리</option>
          {BUG_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <select className="h-9 rounded-md border border-slate-200 px-2 text-sm" value={filterSeverity} onChange={(e) => setFilterSeverity(e.target.value)}>
          <option value="all">전체 심각도</option>
          {BUG_SEVERITY_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <select className="h-9 rounded-md border border-slate-200 px-2 text-sm" value={filterImage} onChange={(e) => setFilterImage(e.target.value)}>
          <option value="all">이미지 전체</option>
          <option value="with">이미지 있음</option>
          <option value="without">이미지 없음</option>
        </select>
        <Input placeholder="제목·설명·이메일 검색" value={search} onChange={(e) => setSearch(e.target.value)} className="h-9 max-w-xs" />
      </div>

      {visible.length === 0 ? (
        <p className="py-12 text-center text-slate-400">조건에 맞는 버그 신고가 없습니다.</p>
      ) : (
        <div className="space-y-2">
          {visible.map((row) => {
            const imgs = row.image_urls || [];
            const st = normalizeBugStatus(row.status);
            return (
              <button key={row.id} onClick={() => setSelected(row)} className="block w-full rounded-xl border border-slate-200 p-3 text-left hover:border-red-300">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-slate-400">신고번호 {shortBugId(row.id)}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${SEVERITY_COLOR[row.severity] || "bg-slate-100"}`}>{row.severity}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${getBugStatusTone(st)}`}>{getBugStatusLabel(st)}</span>
                  {row.follow_up_requested && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-700"><RotateCw className="h-3 w-3" />재확인 요청</span>
                  )}
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{row.category}</span>
                  {imgs.length > 0 && <span className="text-xs text-slate-400">이미지 {imgs.length}</span>}
                </div>
                <p className="mt-1.5 break-words font-bold text-slate-800">{row.title}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {row.owner_email || "-"} · {row.current_path || "-"} · {row.browser_name || "?"}/{row.operating_system || "?"} · {row.created_date ? new Date(row.created_date).toLocaleString("ko-KR") : "-"}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {selected && <BugReportAdminDialog row={selected} onClose={() => setSelected(null)} onSaved={onRefresh} />}
    </div>
  );
}

function BugReportAdminDialog({ row, onClose, onSaved }) {
  const [status, setStatus] = useState(row.raw_status || row.status);
  const [severity, setSeverity] = useState(row.severity);
  const [publicAnswer, setPublicAnswer] = useState(row.public_answer || row.admin_reply_legacy || "");
  const [resolutionSummary, setResolutionSummary] = useState(row.resolution_summary || "");
  const [fixedVersion, setFixedVersion] = useState(row.fixed_version || "");
  const [closedReason, setClosedReason] = useState(row.closed_reason || "");
  const [adminNote, setAdminNote] = useState(row.admin_note || "");
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [lightbox, setLightbox] = useState({ open: false, idx: 0 });
  const imgs = row.image_urls || [];

  const nextCanonical = normalizeBugStatus(status);

  const save = async () => {
    setValidationError("");
    if (nextCanonical === "resolved" && !publicAnswer.trim()) {
      setValidationError("해결 완료 시 공개 답변이 필요합니다.");
      return;
    }
    if (nextCanonical === "closed" && !closedReason.trim()) {
      setValidationError("종료 시 종료 사유가 필요합니다.");
      return;
    }
    setSaving(true);
    try {
      const r = await updateBugReport(row.id, {
        status,
        severity,
        public_answer: publicAnswer.trim(),
        resolution_summary: resolutionSummary.trim(),
        fixed_version: fixedVersion.trim(),
        closed_reason: closedReason.trim(),
        admin_note: adminNote.trim(),
      });
      if (!r?.ok) throw new Error(r?.error || "failed");
      toast.success("저장했습니다.");
      onSaved?.();
      onClose();
    } catch (e) {
      const code = e?.message || "";
      const msg = code === "public_answer_required" ? "해결 완료 시 공개 답변이 필요합니다."
        : code === "closed_reason_required" ? "종료 시 종료 사유가 필요합니다."
        : "저장 실패";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800">버그 신고 상세 (관리자)</h2>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100">✕</button>
        </div>
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-slate-400">신고번호 {shortBugId(row.id)}</span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${getBugStatusTone(normalizeBugStatus(row.status))}`}>{getBugStatusLabel(row.status)}</span>
            {row.follow_up_requested && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-700"><RotateCw className="h-3 w-3" />재확인 요청</span>
            )}
            {row.student_confirmed_resolved && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700">학생 해결 확인</span>}
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{row.category}</span>
          </div>
          <p className="break-words font-bold text-slate-800">{row.title}</p>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="font-medium text-slate-600">설명</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-slate-700">{row.description}</p>
          </div>
          {row.reproduction_steps && (
            <div className="rounded-xl bg-amber-50 p-3">
              <p className="font-medium text-amber-600">재현 순서</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-slate-700">{row.reproduction_steps}</p>
            </div>
          )}
          {imgs.length > 0 && (
            <div>
              <p className="font-medium text-slate-600">첨부 이미지 ({imgs.length}) <span className="text-xs font-normal text-slate-400">(이미지 보기)</span></p>
              <div className="mt-1 flex gap-2 overflow-x-auto pb-1">
                {imgs.map((url, i) => (
                  <button key={i} type="button" onClick={() => setLightbox({ open: true, idx: i })} className="shrink-0 cursor-pointer" aria-label={`이미지 확대 ${i + 1}`}>
                    <img src={url} alt={`첨부 ${i + 1}`} className="h-28 w-28 rounded-lg border border-slate-200 object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2 text-xs text-slate-500">
            <p>신고자: {row.owner_email || "-"}</p>
            <p>현재 경로: {row.current_path || "-"}</p>
            <p>게임: {row.game_type || "-"}</p>
            <p>기기: {row.device_type || "-"}</p>
            <p>브라우저: {row.browser_name || "-"}</p>
            <p>OS: {row.operating_system || "-"}</p>
            <p>앱 버전: {row.app_version || "-"}</p>
            <p>신고일: {row.created_date ? new Date(row.created_date).toLocaleString("ko-KR") : "-"}</p>
            {row.follow_up_message && <p className="col-span-2">재확인 메시지: {row.follow_up_message}</p>}
          </div>

          {row.resolved_at && (
            <p className="text-xs text-slate-400">처리일 {new Date(row.resolved_at).toLocaleString("ko-KR")} {row.resolved_by_name ? `· ${row.resolved_by_name}` : ""}</p>
          )}

          <div className="border-t border-slate-200 pt-3 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700">상태 변경
                <select className="mt-1 h-9 w-full rounded-md border px-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="pending">접수됨</option>
                  <option value="in_progress">처리 중</option>
                  <option value="resolved">해결 완료</option>
                  <option value="closed">종료</option>
                </select>
              </label>
              <label className="block text-sm font-medium text-slate-700">심각도 변경
                <select className="mt-1 h-9 w-full rounded-md border px-2 text-sm" value={severity} onChange={(e) => setSeverity(e.target.value)}>
                  {BUG_SEVERITY_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </label>
            </div>
            {(nextCanonical === "resolved" || nextCanonical === "closed") && (
              <label className="block text-sm font-medium text-slate-700">학생에게 보낼 답변 {nextCanonical === "resolved" && <span className="text-red-500">*</span>}
                <span className="block text-xs font-normal text-slate-400">학생에게 보여줄 안내 문구입니다.</span>
                <Textarea rows={3} className="mt-1" value={publicAnswer} onChange={(e) => setPublicAnswer(e.target.value)} />
              </label>
            )}
            {nextCanonical === "resolved" && (
              <>
                <label className="block text-sm font-medium text-slate-700">처리 결과 요약
                  <span className="block text-xs font-normal text-slate-400">무엇을 수정했는지 짧게 적어주세요.</span>
                  <Textarea rows={2} className="mt-1" value={resolutionSummary} onChange={(e) => setResolutionSummary(e.target.value)} />
                </label>
                <label className="block text-sm font-medium text-slate-700">반영/수정 버전
                  <Input className="mt-1" value={fixedVersion} onChange={(e) => setFixedVersion(e.target.value)} placeholder="예: v1.2.3" />
                </label>
              </>
            )}
            {nextCanonical === "closed" && (
              <label className="block text-sm font-medium text-slate-700">종료 사유 <span className="text-red-500">*</span>
                <Textarea rows={2} className="mt-1" value={closedReason} onChange={(e) => setClosedReason(e.target.value)} placeholder="중복, 재현 불가, 정책상 종료 등" />
              </label>
            )}
            <label className="block text-sm font-medium text-slate-700">관리자 내부 메모
              <span className="block text-xs font-normal text-slate-400">학생에게 공개되지 않습니다.</span>
              <Textarea rows={2} className="mt-1" value={adminNote} onChange={(e) => setAdminNote(e.target.value)} />
            </label>

            {validationError && <p className="text-xs font-medium text-red-600">{validationError}</p>}

            <div className="flex gap-2">
              <Button disabled={saving} onClick={save} className="flex-1 h-11">{saving ? "저장 중..." : "저장"}</Button>
              <Button variant="outline" onClick={onClose} className="h-11">취소</Button>
            </div>
          </div>
        </div>
        <BugImageLightbox
          open={lightbox.open}
          onOpenChange={(o) => setLightbox((s) => ({ ...s, open: o }))}
          images={imgs}
          startIndex={lightbox.idx}
        />
      </div>
    </div>
  );
}