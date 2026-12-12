import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useI18n } from "@/i18n/I18nContext";
import {
  fetchMyTextbookLearningState,
  markTextbookComplete,
} from "@/services/textbookLearningService";
import { formatStudySeconds, formatStudyDate } from "@/lib/textbookStudyFormat";
import TextbookBookmarkButton from "@/components/textbooks/TextbookBookmarkButton";
import useTextbookStudyTracker from "@/hooks/useTextbookStudyTracker";
import { mergeProgressWithLocal } from "@/lib/textbookLocalProgress";

/**
 * Reader 상단 학습정보 패널(로그인 학생에게만 표시).
 * - 학습 상태(학습 중/학습 완료), 누적 활성 학습시간, 마지막 학습일 표시.
 * - 담아두기(북마크) + 학습 완료 처리(확인 Dialog).
 * - 학습 세션 시작/heartbeat는 useTextbookStudyTracker가 담당한다.
 * - Heyzine iframe과 Reader 접근권한 로직은 건드리지 않는다.
 */
export default function TextbookStudyPanel({ slug, pageTracker = null }) {
  const { t } = useI18n();
  const [loaded, setLoaded] = useState(false);
  const [guest, setGuest] = useState(false);
  const [textbookId, setTextbookId] = useState("");
  const [progress, setProgress] = useState(null);
  const [bookmarked, setBookmarked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const loadState = useCallback(async () => {
    try {
      const resp = await fetchMyTextbookLearningState({ slug });
      if (resp && resp.ok && resp.authenticated) {
        setTextbookId(String(resp.textbook_id || ""));
        setBookmarked(!!resp.state?.bookmarked);
        setProgress(mergeProgressWithLocal(resp.state?.progress || null, slug));
        setGuest(false);
      } else {
        setGuest(true);
      }
    } catch {
      setGuest(true);
    } finally {
      setLoaded(true);
    }
  }, [slug]);

  useEffect(() => {
    setLoaded(false);
    setGuest(false);
    setProgress(null);
    loadState();
  }, [slug, loadState]);

  // heartbeat 로 서버에 쌓이는 학습시간을 1분마다 다시 읽어 화면에 반영한다.
  useEffect(() => {
    if (loaded === false || guest) return undefined;
    const timer = setInterval(() => {
      loadState();
    }, 30000);
    return () => clearInterval(timer);
  }, [loaded, guest, loadState]);

  // 학습 세션(시작/heartbeat/종료) — 로그인 상태 확정 후에만.
  const { saveError, retrying, retry } = useTextbookStudyTracker({
    slug,
    enabled: loaded && !guest,
  });

  const isCompleted = progress?.status === "completed";

  const handleComplete = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const resp = await markTextbookComplete({ slug });
      if (resp && resp.ok && resp.progress) {
        setProgress(mergeProgressWithLocal(resp.progress, slug));
      }
      setConfirmOpen(false);
    } catch {
      // 완료 처리 실패 시 Dialog를 닫지 않고 유지한다.
    } finally {
      setBusy(false);
    }
  };

  if (!loaded || guest) return null;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-blue-50/60 px-4 py-3 text-sm">
      {isCompleted ? (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          {t("p2.myLearning.statusCompleted")}
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700">
          <PlayCircle className="h-4 w-4" aria-hidden="true" />
          {t("p2.myLearning.statusInProgress")}
        </span>
      )}
      <span className="text-slate-600">
        {t("p2.myLearning.totalTime")}:{" "}
        <span className="font-semibold">{formatStudySeconds(progress?.total_active_seconds || 0, t)}</span>
        {progress?.has_local_seconds && <span className="ml-1 text-[11px] text-amber-600">(이 기기에 저장된 시간 포함)</span>}
      </span>
      {progress?.last_opened_at && (
        <span className="text-slate-500">
          {t("p2.myLearning.lastStudy")}: {formatStudyDate(progress.last_opened_at)}
        </span>
      )}

      {/* 읽은 페이지 — 같은 출처 뷰어에서 실제로 보인 페이지만 기록한다 */}
      {pageTracker && pageTracker.support === "pages" && Number(pageTracker.pageCount) > 0 ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
          읽은 페이지 {Math.max(Number(pageTracker.pagesRead) || 0, Number(progress?.pages_read?.length) || 0)}/
          {pageTracker.pageCount} ·{" "}
          {Math.round(
            (Math.max(Number(pageTracker.pagesRead) || 0, Number(progress?.pages_read?.length) || 0) /
              Number(pageTracker.pageCount)) *
              100
          )}
          %
          {pageTracker.currentPage ? <span className="text-slate-400">(현재 {pageTracker.currentPage}쪽)</span> : null}
        </span>
      ) : pageTracker && pageTracker.support === "external" ? (
        <span className="text-xs text-slate-500">외부 뷰어 교재 — 페이지 자동 기록 미지원(학습 시간·완료는 기록)</span>
      ) : pageTracker && pageTracker.support === "unsupported" ? (
        <span className="text-xs text-slate-500">페이지 정보 없음 — 학습 시간·완료만 기록</span>
      ) : null}

      {pageTracker?.saveError && (
        <span className="text-xs font-medium text-amber-700">페이지 기록은 이 기기에 저장 중입니다(서버 연결 시 자동 반영).</span>
      )}

      {saveError && (
        <div className="flex w-full flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
          <span>
            {saveError === "start"
              ? "학습 기록 저장을 시작하지 못했습니다."
              : "학습 기록 저장이 지연되고 있습니다."}{" "}
            계속 공부해도 되고, 다시 시도할 수 있습니다.
          </span>
          <button
            type="button"
            onClick={retry}
            disabled={retrying}
            className="ms-auto rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold text-amber-700 hover:bg-amber-100 disabled:opacity-60"
          >
            {retrying ? "다시 시도 중…" : "다시 시도"}
          </button>
        </div>
      )}

      <div className="ms-auto flex flex-wrap items-center gap-2">
        <TextbookBookmarkButton
          textbookId={textbookId}
          initialBookmarked={bookmarked}
          showLabel
          variant="labeled"
        />
        {!isCompleted && (
          <Button
            size="sm"
            onClick={() => setConfirmOpen(true)}
            className="min-h-[40px] rounded-full bg-blue-600 hover:bg-blue-700"
          >
            {t("p2.myLearning.markComplete")}
          </Button>
        )}
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("p2.myLearning.completeConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("p2.myLearning.completeConfirmDesc")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t("p2.myLearning.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                handleComplete();
              }}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {t("p2.myLearning.completeConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}