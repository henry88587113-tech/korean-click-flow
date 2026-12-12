import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getMyBugReport, markBugResultRead } from "@/services/bugReportService";
import { getBugStatusLabel, getBugStatusTone, shortBugId, parseImageUrls } from "@/lib/bugReportUtils";
import { BUG_CATEGORY_LABELS } from "@/lib/faqLanguages";
import { broadcastNotificationsChanged } from "@/lib/notificationEvents";
import BugImageLightbox from "@/components/student/BugImageLightbox";
import BugReportDateList from "@/components/student/BugReportDateList";

/**
 * 알림 상세 모달 내 '버그 신고 처리 결과' 영역.
 * - source_id(bug_report_id)로 본인 신고를 서버에서 다시 조회(owner 검증).
 * - 처리 결과는 Notification에 복제하지 않고 BugReport 최신 원문을 단일 원천으로 표시.
 * - 처리 결과(resolution_summary)와 관리자 답변(public_answer)을 역할 분리하여 표시.
 *   두 값이 완전히 같으면 관리자 답변만 표시(처리 결과 중복 미출력).
 * - admin_note는 서버 DTO에서 제거되어 학생에게 절대 노출되지 않는다.
 * - "나의 버그 신고에서 전체 보기" 버튼은 모달 하단 공통 버튼 1개만 유지(본문 중복 버튼 제거).
 * - 첨부 이미지 클릭 시 확대 모달(BugImageLightbox).
 * - 날짜 3종(접수일·처리 시작일·해결일)은 BugReportDateList로 표시.
 */
export default function NotificationBugReportAnswer({ bugId, onClose }) {
  const [bug, setBug] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [lightbox, setLightbox] = useState({ open: false, idx: 0 });
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    if (!bugId) {
      setError(true);
      setLoading(false);
      return () => { cancelled = true; };
    }
    setLoading(true);
    setError(false);
    getMyBugReport(bugId)
      .then((res) => {
        if (cancelled) return;
        if (!res?.ok || !res.item) { setError(true); return; }
        setBug(res.item);
        const st = res.item.status;
        if ((st === "resolved" || st === "closed") && !res.item.result_read_at) {
          markBugResultRead(bugId)
            .then(() => broadcastNotificationsChanged())
            .catch(() => {});
        } else {
          broadcastNotificationsChanged();
        }
      })
      .catch(() => { if (!cancelled) setError(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [bugId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-6">
        <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
      </div>
    );
  }

  if (error || !bug) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4">
        <p className="flex items-center gap-2 text-sm font-medium text-red-600">
          <AlertCircle className="h-4 w-4 shrink-0" />
          버그 신고 결과를 불러오지 못했습니다. 나의 버그 신고에서 다시 확인해 주세요.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-9">닫기</Button>
          <Button type="button" size="sm" onClick={() => { onClose?.(); navigate("/support?tab=bugs"); }} className="h-9">나의 버그 신고로 이동</Button>
        </div>
      </div>
    );
  }

  const images = parseImageUrls(bug.image_urls_json || (Array.isArray(bug.image_urls) ? JSON.stringify(bug.image_urls) : ""));
  const rs = (bug.resolution_summary || "").trim();
  const pa = (bug.public_answer || "").trim();
  const dupResolved = rs && pa && rs === pa;

  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-slate-50 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-slate-500">신고번호 {shortBugId(bug.id)}</span>
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${getBugStatusTone(bug.status)}`}>{getBugStatusLabel(bug.status)}</span>
          {bug.category && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{BUG_CATEGORY_LABELS[bug.category] || bug.category}</span>}
        </div>
        <p className="mt-1.5 break-words font-bold text-slate-800">{bug.title}</p>
      </div>

      {bug.status === "pending" && (
        <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700">버그 신고가 접수되었습니다.</div>
      )}
      {bug.status === "in_progress" && (
        <div className="rounded-xl bg-blue-50 p-3 text-sm text-blue-700">관리자가 문제를 확인하고 있습니다.</div>
      )}
      {bug.status === "resolved" && (
        <div className="rounded-xl bg-emerald-50 p-3">
          {rs && !dupResolved && (
            <>
              <p className="mb-1 font-bold text-emerald-700">처리 결과</p>
              <p className="whitespace-pre-wrap break-words text-sm text-slate-700">{bug.resolution_summary}</p>
            </>
          )}
          {pa && (
            <>
              <p className={rs && !dupResolved ? "mt-2 text-xs font-medium text-emerald-700" : "mb-1 font-bold text-emerald-700"}>관리자 답변</p>
              <p className="mt-0.5 max-h-[40vh] overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">{bug.public_answer}</p>
            </>
          )}
          {bug.fixed_version && <p className="mt-2 text-xs text-slate-400">반영 버전 {bug.fixed_version}</p>}
        </div>
      )}
      {bug.status === "closed" && (
        <div className="rounded-xl bg-slate-100 p-3">
          <p className="mb-1 font-bold text-slate-700">종료 결과</p>
          {bug.closed_reason && <p className="whitespace-pre-wrap break-words text-sm text-slate-700">{bug.closed_reason}</p>}
          {pa && (
            <>
              <p className="mt-2 text-xs font-medium text-slate-600">관리자 답변</p>
              <p className="mt-0.5 max-h-[40vh] overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">{bug.public_answer}</p>
            </>
          )}
        </div>
      )}

      {images.length > 0 && (
        <div>
          <p className="text-xs font-medium text-slate-500">첨부 이미지 ({images.length}) <span className="font-normal text-slate-400">(이미지 보기)</span></p>
          <div className="mt-1 flex gap-2 overflow-x-auto pb-1">
            {images.map((url, i) => (
              <button key={i} type="button" onClick={() => setLightbox({ open: true, idx: i })} className="shrink-0 cursor-pointer" aria-label={`이미지 확대 ${i + 1}`}>
                <img src={url} alt={`첨부 ${i + 1}`} className="h-20 w-20 rounded-lg border border-slate-200 object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}

      <BugReportDateList bug={bug} />

      <BugImageLightbox
        open={lightbox.open}
        onOpenChange={(o) => setLightbox((s) => ({ ...s, open: o }))}
        images={images}
        startIndex={lightbox.idx}
      />
    </div>
  );
}