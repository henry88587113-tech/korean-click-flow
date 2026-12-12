import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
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
import { FileUp, SaveAll, ShieldAlert } from "lucide-react";
import {
  parseListenRepeatCsv,
  buildListenRepeatCsvPayload,
  computeReplaceDeletes,
  buildListenRepeatBackupCsv,
} from "@/lib/listenRepeatCsv";

// 🎧 듣기 원문 CSV 일괄 업로드 — 관리자 전용.
// PC에서 CSV 직접 선택(OneDrive/Drive/Dropbox 연동 없음). 선택 즉시 저장하지 않고
// 검증 → 미리보기 → [전체 저장] 3단계로만 DB에 반영한다.
//
// 저장 모드는 2가지(기본값 = 기존 PAGE 유지):
//  - 기존 PAGE 유지: CSV에 있는 PAGE는 upsert(같은 step_number는 교체, 없는 PAGE는 생성),
//    CSV에 없는 기존 PAGE는 건드리지 않는다(기존 동작 그대로).
//  - 전체 PAGE 교체: CSV에 없는 기존 PAGE를 이 book_id 범위 안에서만 삭제한다.
//    안전 절차: ① 삭제될 PAGE를 미리보기로 표시 ② 승인 다이얼로그에서 대상 교재 확인
//    ③ 어떤 쓰기보다 먼저 현재 STEP 전체를 백업 CSV로 내려받기 ④ upsert(생성/교체)를 먼저
//    실행하고 삭제는 마지막에 실행 — 삭제가 실패해도 기존 데이터가 남아 손실이 없다.
export default function ListenRepeatCsvUpload({ book, onSaved }) {
  const [preview, setPreview] = useState(null); // { fileName, pages }
  const [errors, setErrors] = useState([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [existingSteps, setExistingSteps] = useState([]);
  const [replaceMode, setReplaceMode] = useState(false); // 기본값: 기존 PAGE 유지
  const [confirmOpen, setConfirmOpen] = useState(false);
  const inputRef = useRef(null);

  const loadExisting = useCallback(async () => {
    try {
      const page = await base44.entities.ListenRepeatStep.filter(
        { book_id: book.id },
        { sort: "step_number", limit: 200 }
      );
      const items = page.items || [];
      setExistingSteps(items);
      return items; // 저장 직전 최신 목록을 local variable로 사용(stale 방지)
    } catch {
      setExistingSteps([]);
      return [];
    }
  }, [book.id]);

  useEffect(() => {
    loadExisting();
    return () => {
      setPreview(null);
      setErrors([]);
      setMessage("");
      setConfirmOpen(false);
    };
  }, [loadExisting]);

  const handleFile = async (file) => {
    if (!file) return;
    setMessage("");
    setPreview(null);
    setErrors([]);
    try {
      const text = await file.text();
      const result = parseListenRepeatCsv(text);
      if (!result.ok) {
        setErrors(result.errors || [{ row: 0, message: "CSV를 읽지 못했어요." }]);
        return;
      }
      if (!result.pages.length) {
        setErrors([{ row: 0, message: "저장 가능한 행이 없어요. CSV 내용을 확인해 주세요." }]);
        return;
      }
      setPreview({ fileName: file.name, pages: result.pages });
    } catch {
      setErrors([{ row: 0, message: "CSV 파일을 읽지 못했어요. 다시 시도해 주세요." }]);
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const totalPages = preview ? preview.pages.length : 0;
  const totalSentences = preview
    ? preview.pages.reduce((sum, p) => sum + p.sentences.length, 0)
    : 0;

  // 교체 모드 미리보기: 삭제될 기존 PAGE 목록(최신 existingSteps 기준 추정치)
  const deletingPreview = useMemo(() => {
    if (!preview || !replaceMode) return [];
    return computeReplaceDeletes(existingSteps, preview.pages);
  }, [preview, replaceMode, existingSteps]);
  const deletingSentences = deletingPreview.reduce((sum, p) => sum + p.sentence_count, 0);

  const downloadBackupCsv = (steps) => {
    const csv = buildListenRepeatBackupCsv(steps);
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `listen-repeat-backup-${book.id}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "")}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // 전체 저장 실행. replace=true일 때만 삭제가 수행되며, 삭제는 항상 마지막에 실행된다.
  const executeSaveAll = async (replace) => {
    if (!preview || saving) return;
    setSaving(true);
    setMessage("");
    try {
      // [전체 저장] 직전에 DB 최신 STEP 목록을 다시 받아 local variable로 사용한다.
      // setState 직후의 stale existingSteps를 쓰면 같은 PAGE가 중복 생성될 수 있다.
      const freshSteps = await loadExisting();

      // 교체 모드: 어떤 쓰기/삭제보다 먼저 현재 상태를 백업 CSV로 내려보낸다(복구 수단).
      if (replace && deletingPreview.length > 0) {
        downloadBackupCsv(freshSteps);
      }

      const updates = [];
      const creates = [];
      for (const page of preview.pages) {
        const existing = freshSteps.find(
          (s) => Number(s.step_number) === page.page
        );
        const payload = buildListenRepeatCsvPayload(page, existing);
        if (existing && existing.id) {
          updates.push({ id: existing.id, ...payload });
        } else {
          payload.book_id = book.id;
          creates.push(payload);
        }
      }
      for (let i = 0; i < updates.length; i += 500) {
        await base44.entities.ListenRepeatStep.bulkUpdate(updates.slice(i, i + 500));
      }
      for (let i = 0; i < creates.length; i += 500) {
        await base44.entities.ListenRepeatStep.bulkCreate(creates.slice(i, i + 500));
      }

      // 삭제는 upsert 전부 성공한 뒤에만 실행 — 실패해도 데이터 손실이 없다(기존 PAGE 유지).
      let deleteFail = false;
      if (replace) {
        const stale = computeReplaceDeletes(freshSteps, preview.pages);
        const staleNumbers = stale.map((s) => s.step_number);
        try {
          for (let i = 0; i < staleNumbers.length; i += 200) {
            await base44.entities.ListenRepeatStep.deleteMany({
              book_id: book.id,
              step_number: { $in: staleNumbers.slice(i, i + 200) },
            });
          }
        } catch {
          deleteFail = true;
        }
      }

      setPreview(null);
      if (deleteFail) {
        setMessage(
          `${totalPages}개 PAGE · ${totalSentences}문장 저장 완료. 다만 기존 PAGE 삭제가 실패해 기존 PAGE가 그대로 남아 있어요(데이터 손실 없음).`
        );
      } else {
        setMessage(`${totalPages}개 PAGE · ${totalSentences}문장 저장 완료`);
      }
      if (onSaved) await onSaved();
    } catch {
      setMessage("전체 저장에 실패했어요. 다시 시도해 주세요.");
    } finally {
      setSaving(false);
      setConfirmOpen(false);
    }
  };

  const handleSaveAll = () => {
    if (!preview || saving) return;
    // 유지 모드는 기존 방식 그대로. 교체 모드는 승인 다이얼로그를 거쳐야 실행된다.
    if (replaceMode) {
      setConfirmOpen(true);
      return;
    }
    executeSaveAll(false);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* 저장 모드 선택 — 기본값: 기존 PAGE 유지 */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-xs font-bold text-slate-600">저장 모드</p>
        <div className="mt-2 flex flex-col gap-2">
          <label
            htmlFor={`listen-mode-keep-${book.id}`}
            className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <input
              id={`listen-mode-keep-${book.id}`}
              type="radio"
              name={`listen-mode-${book.id}`}
              className="mt-0.5 accent-blue-600"
              checked={!replaceMode}
              onChange={() => setReplaceMode(false)}
            />
            <span>
              <span className="font-semibold text-slate-700">기존 PAGE 유지 (권장)</span>
              <span className="ml-1 text-slate-500">
                CSV에 없는 기존 PAGE는 그대로 남겨요.
              </span>
            </span>
          </label>
          <label
            htmlFor={`listen-mode-replace-${book.id}`}
            className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <input
              id={`listen-mode-replace-${book.id}`}
              type="radio"
              name={`listen-mode-${book.id}`}
              className="mt-0.5 accent-red-600"
              checked={replaceMode}
              onChange={() => setReplaceMode(true)}
            />
            <span>
              <span className="font-semibold text-red-700">전체 PAGE 교체</span>
              <span className="ml-1 text-slate-500">
                CSV에 없는 기존 PAGE는 이 교재 범위 안에서만 삭제돼요. 저장 전 승인이 필요해요.
              </span>
            </span>
          </label>
        </div>
      </div>

      {/* 파일 선택 — PC에서 직접 선택(외부 클라우드 연동 없음) */}
      <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor={`listen-csv-${book.id}`}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
          >
            <FileUp className="h-4 w-4" aria-hidden="true" />
            CSV 파일 업로드
          </label>
          <input
            ref={inputRef}
            id={`listen-csv-${book.id}`}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => handleFile((e.target.files || [])[0])}
          />
          <span className="text-xs text-slate-500">
            형식: 페이지번호, 페이지제목, SET번호, SET제목, 문장번호, 한국어문장
            (페이지제목·SET·번역 열은 선택)
            <br />
            번역 열: 말문클릭은 <span className="font-semibold">영어뜻</span>, 영고는{" "}
            <span className="font-semibold">한국어뜻</span> — 없으면 기존 파일 그대로 업로드돼요.
          </span>
        </div>
      </div>

      {/* 검증 오류 — 행 번호 표시, 오류가 있으면 전체 저장 금지 */}
      {errors.length > 0 && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4" role="alert">
          <p className="text-sm font-bold text-red-700">
            오류 {errors.length}건 — 수정 후 다시 업로드해 주세요. (전체 저장 불가)
          </p>
          <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs font-medium text-red-600">
            {errors.slice(0, 50).map((e, i) => (
              <li key={i}>
                {e.row ? `${e.row}행: ` : ""}
                {e.message}
              </li>
            ))}
            {errors.length > 50 && <li>…외 {errors.length - 50}건</li>}
          </ul>
        </div>
      )}

      {/* 전체 PAGE 교체 경고 — 삭제될 기존 PAGE를 저장 전에 표시 */}
      {preview && errors.length === 0 && replaceMode && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4" role="alert">
          <p className="flex items-center gap-1.5 text-sm font-bold text-amber-800">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            전체 PAGE 교체 — 저장 시 삭제될 기존 PAGE
          </p>
          {deletingPreview.length === 0 ? (
            <p className="mt-2 text-xs font-medium text-amber-700">
              삭제될 기존 PAGE가 없어요. 모든 기존 PAGE가 CSV로 교체돼요.
            </p>
          ) : (
            <>
              <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs font-medium text-amber-800">
                {deletingPreview.map((p) => (
                  <li key={p.id}>
                    PAGE {p.page}
                    {p.title ? ` · ${p.title}` : ""} · {p.sentence_count}문장
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs font-semibold text-amber-700">
                삭제 예정: {deletingPreview.length} PAGE · {deletingSentences}문장
              </p>
            </>
          )}
          <p className="mt-1 text-xs text-amber-700">
            저장 시 삭제 전에 현재 PAGE 전체가 백업 CSV로 자동 내려받아지고, 승인 다이얼로그에서
            최종 확인해요.
          </p>
        </div>
      )}

      {/* 미리보기 — PAGE별 요약 + 총계 + 전체 저장 */}
      {preview && errors.length === 0 && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-emerald-800">
              미리보기 · {preview.fileName}
            </p>
            <Button
              size="sm"
              onClick={handleSaveAll}
              disabled={saving}
              className={
                "rounded-lg text-white " +
                (replaceMode
                  ? "bg-red-600 hover:bg-red-700"
                  : "bg-emerald-600 hover:bg-emerald-700")
              }
            >
              <SaveAll className="mr-1 h-4 w-4" />
              {saving ? "저장 중..." : "전체 저장"}
            </Button>
          </div>
          <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto text-sm text-slate-700">
            {preview.pages.map((page) => (
              <li key={page.page}>
                PAGE {page.page}
                {page.pageTitle ? ` · ${page.pageTitle}` : ""} · {page.sentences.length}문장
                {page.translation_language
                  ? ` · 번역 ${page.sentences.filter((s) => s.translation).length}문장`
                  : ""}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs font-semibold text-emerald-700">
            총: {totalPages} PAGE · {totalSentences}문장
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {replaceMode
              ? "전체 PAGE 교체 모드: CSV에 없는 기존 PAGE는 삭제돼요. 삭제 전 백업과 승인이 진행돼요."
              : "CSV에 있는 PAGE는 저장 시 내용이 교체되고, CSV에 없는 기존 PAGE는 그대로 유지돼요."}
          </p>
        </div>
      )}

      {message && (
        <p
          className={
            "rounded-lg px-3 py-2 text-sm font-medium " +
            (message.includes("실패")
              ? "bg-red-50 text-red-600"
              : "bg-emerald-50 text-emerald-700")
          }
          role="status"
        >
          {message}
        </p>
      )}

      {/* 전체 PAGE 교체 최종 승인 — 대상 교재를 확인하고 명시적으로 승인해야 실행 */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>전체 PAGE 교체를 승인하시겠어요?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>
                  대상 교재:{" "}
                  <span className="font-bold text-slate-700">{book.title}</span>
                </p>
                <p>
                  저장: {totalPages} PAGE · {totalSentences}문장
                  {deletingPreview.length > 0 && (
                    <>
                      <br />
                      삭제: {deletingPreview.length} PAGE · {deletingSentences}문장
                    </>
                  )}
                </p>
                {deletingPreview.length > 0 && (
                  <ul className="max-h-32 overflow-y-auto rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
                    {deletingPreview.map((p) => (
                      <li key={p.id}>
                        PAGE {p.page}
                        {p.title ? ` · ${p.title}` : ""} · {p.sentence_count}문장
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-xs">
                  저장 전 현재 PAGE 전체가 백업 CSV로 자동 내려받아집니다. 삭제는 이 교재의
                  PAGE만 대상이며, 다른 교재와 학습이력에는 영향이 없습니다.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>취소</AlertDialogCancel>
            <AlertDialogAction
              disabled={saving}
              onClick={(e) => {
                e.preventDefault();
                executeSaveAll(true);
              }}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {saving ? "저장 중..." : "승인하고 저장"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}