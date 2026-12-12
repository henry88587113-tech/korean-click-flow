import React, { useCallback, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { hasHangul } from "@/lib/listenRepeatUtils";
import { alignTranslations } from "@/lib/listenRepeatCsv";
import {
  extractLearningUnitsFromImages,
  extractLearningUnitsFromPdf,
  cancelActiveExtraction,
} from "@/lib/listenRepeatExtract";
import { resolveSetNumber } from "@/lib/listenRepeatPlaylist";
import { parseRawSentenceLines } from "@/lib/listenRepeatRawText";
import { Textarea } from "@/components/ui/textarea";
import ListenRepeatStepInputTabs from "@/components/admin/listen-repeat/ListenRepeatStepInputTabs";
import StepRawTextPreview from "@/components/admin/listen-repeat/StepRawTextPreview";

// 🎧 훈련세트 단계(STEP) 관리 — 관리자 전용.
// 파일 선택 → 브라우저 OCR(kor) → 한국어 문장 추출 → 관리자 확인/수정 → [저장].
// OCR은 /listen-and-repeat와 동일한 브라우저 엔진을 재사용하며
// 원본 파일은 저장하지 않고 문장 배열만 DB에 저장한다.
const DEFAULT_TITLES = { 1: "기본 표현", 2: "문장 확장", 3: "응용 문장" };

export default function ListenRepeatStepEditor({ book, onSaved }) {
  // null: 로딩 중. 각 항목: { id, step_number, title, description, sentences, dirty, ocr... }
  const [steps, setSteps] = useState(null);
  const [saveError, setSaveError] = useState("");
  const [savingIdx, setSavingIdx] = useState(-1);
  const [savingAll, setSavingAll] = useState(false);
  const [saveAllMessage, setSaveAllMessage] = useState("");
  const [saveAllError, setSaveAllError] = useState("");

  const load = useCallback(async () => {
    try {
      const page = await base44.entities.ListenRepeatStep.filter(
        { book_id: book.id },
        { sort: "step_number", limit: 100 }
      );
      setSteps(
        (page.items || []).map((s) => ({
          ...s,
          sentences: Array.isArray(s.sentences) ? s.sentences : [],
          // 번역/언어는 CSV 업로드로 저장된 값을 그대로 보존한다(편집 저장 시 유실 방지).
          sentence_translations: Array.isArray(s.sentence_translations) ? s.sentence_translations : [],
          language: s.language === "en" ? "en" : "ko",
          rawText: (Array.isArray(s.sentences) ? s.sentences : []).join("\n"),
          dirty: false,
          ocrOpen: false,
          ocrWorking: false,
          ocrProgress: 0,
          ocrStage: "",
          ocrError: "",
        }))
      );
    } catch {
      setSteps([]);
    }
  }, [book.id]);

  useEffect(() => {
    load();
    return () => cancelActiveExtraction(); // 언마운트 시 OCR worker 정리
  }, [load]);

  const patchStep = (idx, patch) =>
    setSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));

  const addStep = () =>
    setSteps((prev) => {
      const next = Number(prev.reduce((m, s) => Math.max(m, Number(s.step_number) || 0), 0)) + 1;
      return [
        ...prev,
        {
          id: null,
          book_id: book.id,
          step_number: next,
          title: DEFAULT_TITLES[next] || `STEP ${next}`,
          description: "",
          sentences: [],
          rawText: "",
          set_number: "",
          set_title: "",
          active: true,
          dirty: true,
          ocrWorking: false,
          ocrProgress: 0,
          ocrStage: "",
          ocrError: "",
        },
      ];
    });

  // ── OCR: 파일 선택 → 즉시 브라우저 OCR → 추출 문장을 편집 목록에 채운다 ──
  const handleOcrFile = async (idx, file) => {
    if (!file) return;
    const isPdf = /\.pdf$/i.test(file.name || "") || file.type === "application/pdf";
    if (!isPdf && !/\.(jpe?g|png)$/i.test(file.name || "")) {
      patchStep(idx, { ocrError: "JPG, JPEG, PNG, PDF만 사용할 수 있어요." });
      return;
    }
    patchStep(idx, {
      ocrWorking: true,
      ocrProgress: 0,
      ocrStage: "이미지 읽는 중",
      ocrError: "",
    });
    try {
      const onProgress = (p, s) =>
        patchStep(idx, {
          ocrProgress: Math.round(Math.max(0, Math.min(1, p)) * 100),
          ...(s ? { ocrStage: s } : {}),
        });
      // /listen-and-repeat와 동일한 공통 범용 엔진(같은 이미지 → 같은 결과)
      const res = isPdf
        ? await extractLearningUnitsFromPdf(file, onProgress)
        : await extractLearningUnitsFromImages([file], onProgress);
      const raw = res?.rawText || "";
      if (!raw.trim() || !hasHangul(raw)) {
        throw new Error("한국어를 찾지 못했어요.");
      }
      const found = res.sentences || [];
      if (!found.length) {
        throw new Error("한국어 예문을 찾지 못했어요. 문장을 직접 추가해 주세요.");
      }
      // OCR은 초안 생성 전용 — 결과를 원문 textarea에 채운다.
      // 저장 원문은 관리자가 [저장]을 누른 최종 textarea 내용으로만 확정된다.
      patchStep(idx, { rawText: found.join("\n"), dirty: true });
    } catch (e) {
      patchStep(idx, {
        ocrError:
          e && e.code === "TOO_MANY_PAGES"
            ? "최대 2페이지까지 사용할 수 있어요."
            : e?.message || "OCR에 실패했어요.",
      });
    } finally {
      patchStep(idx, { ocrWorking: false });
    }
  };

  // ── 전체 원문 일괄 입력: [PAGE n] 블록을 페이지별 textarea에 분리 ──
  // 자동 저장 없음 — 분리 후 관리자가 확인하고 각 페이지에서 [저장]한다.
  const applyBulkPages = (pages) => {
    const applied = [];
    setSteps((prev) => {
      let next = [...prev];
      for (const { page, sentences } of pages) {
        const idx = next.findIndex((s) => Number(s.step_number) === page);
        const raw = sentences.join("\n");
        if (idx >= 0) {
          next[idx] = { ...next[idx], rawText: raw, dirty: true };
        } else {
          next = [
            ...next,
            {
              id: null,
              book_id: book.id,
              step_number: page,
              title: DEFAULT_TITLES[page] || `STEP ${page}`,
              description: "",
              sentences: [],
              rawText: raw,
              set_number: Math.ceil(page / 2),
              set_title: `SET ${Math.ceil(page / 2)}`,
              active: true,
              dirty: true,
              ocrOpen: false,
              ocrWorking: false,
              ocrProgress: 0,
              ocrStage: "",
              ocrError: "",
            },
          ];
        }
        applied.push(page);
      }
      return next;
    });
    return applied;
  };

  // ── 문장 편집(목록 ↔ 원문 textarea 동기화) ─────────────────
  const patchSentences = (idx, fn) =>
    setSteps((prev) =>
      prev.map((s, i) => {
        if (i !== idx) return s;
        const next = fn(s.sentences);
        return { ...s, sentences: next, rawText: next.join("\n"), dirty: true };
      })
    );
  // 원문 textarea 편집 — 여기서는 목록을 덮지 않고, [저장] 시 최종 확정된다.
  const setRawText = (idx, value) => patchStep(idx, { rawText: value, dirty: true });
  const setSentence = (idx, si, value) =>
    patchSentences(idx, (arr) => arr.map((s, i) => (i === si ? value : s)));
  const removeSentence = (idx, si) =>
    patchSentences(idx, (arr) => arr.filter((_, i) => i !== si));
  const moveSentence = (idx, si, dir) =>
    patchSentences(idx, (arr) => {
      const j = si + dir;
      if (j < 0 || j >= arr.length) return arr;
      const copy = [...arr];
      [copy[si], copy[j]] = [copy[j], copy[si]];
      return copy;
    });

  // ── 저장/삭제 ───────────────────────────────────────────────
  const refreshStepCount = useCallback(async () => {
    try {
      const count = await base44.entities.ListenRepeatStep.count({ book_id: book.id });
      await base44.entities.ListenRepeatBook.update(book.id, { step_count: count });
    } catch {
      // 스냅샷 갱신 실패는 무시
    }
    if (onSaved) onSaved();
  }, [book.id, onSaved]);

  const saveStep = async (idx) => {
    const step = steps[idx];
    setSavingIdx(idx);
    setSaveError("");
    // 공식 교재 원문 source of truth — 관리자가 [저장]을 누른 최종
    // textarea 내용(빈 줄 무시, 한 줄 1문장)으로 확정한다.
    const sentences = parseRawSentenceLines(
      step.rawText != null ? step.rawText : (step.sentences || []).join("\n")
    );
    const payload = {
      book_id: book.id,
      step_number: Number(step.step_number) || 1,
      title: (step.title || "").trim() || `STEP ${step.step_number}`,
      description: (step.description || "").trim(),
      set_number: Math.max(0, Math.floor(Number(step.set_number) || 0)),
      set_title: (step.set_title || "").trim(),
      sentences,
      // 번역/언어는 기존 값을 같은 인덱스로 유지한다(원문 편집만으로 번역이 지워지지 않게).
      sentence_translations: alignTranslations(step.sentence_translations, sentences.length),
      language: step.language === "en" ? "en" : "ko",
      active: step.active !== false,
      schema_version: 1,
    };
    try {
      if (step.id) {
        await base44.entities.ListenRepeatStep.update(step.id, payload);
      } else {
        await base44.entities.ListenRepeatStep.create(payload);
      }
      await load();
      await refreshStepCount();
    } catch {
      setSaveError(`STEP ${step.step_number}를 저장하지 못했어요. 다시 시도해 주세요.`);
    } finally {
      setSavingIdx(-1);
    }
  };

  // ── 전체 저장: 화면의 모든 페이지 STEP을 한 번에 저장 ──
  // sentences = textarea 한 줄 1문장(빈 줄 제거, 공백 제거, 입력 순서 유지).
  // 자동 OCR 보정/문장 추측 없음. 페이지당 문장 수는 자유(0문장만 오류).
  const handleSaveAll = async () => {
    if (savingAll || !steps.length) return;
    setSaveAllMessage("");
    setSaveAllError("");
    const emptyPages = steps
      .filter(
        (s) =>
          parseRawSentenceLines(
            s.rawText != null ? s.rawText : (s.sentences || []).join("\n")
          ).length === 0
      )
      .map((s) => `${Number(s.step_number) || "?"}페이지`);
    if (emptyPages.length) {
      setSaveAllError(
        `${emptyPages.join(", ")}에 문장이 없어요. 모든 페이지에 문장을 입력한 뒤 저장해 주세요.`
      );
      return;
    }
    setSavingAll(true);
    try {
      const updates = [];
      const creates = [];
      let total = 0;
      for (const step of steps) {
        const sentences = parseRawSentenceLines(
          step.rawText != null ? step.rawText : (step.sentences || []).join("\n")
        );
        total += sentences.length;
        const payload = {
          book_id: book.id,
          step_number: Number(step.step_number) || 1,
          title: (step.title || "").trim() || `STEP ${step.step_number}`,
          description: (step.description || "").trim(),
          set_number: Math.max(0, Math.floor(Number(step.set_number) || 0)),
          set_title: (step.set_title || "").trim(),
          sentences,
          sentence_translations: alignTranslations(step.sentence_translations, sentences.length),
          language: step.language === "en" ? "en" : "ko",
          active: step.active !== false,
          schema_version: 1,
        };
        if (step.id) updates.push({ id: step.id, ...payload });
        else creates.push(payload);
      }
      // 일괄 저장 API — 페이지마다 개별 호출을 피해 부분 저장을 최소화한다.
      for (let i = 0; i < updates.length; i += 500) {
        await base44.entities.ListenRepeatStep.bulkUpdate(updates.slice(i, i + 500));
      }
      for (let i = 0; i < creates.length; i += 500) {
        await base44.entities.ListenRepeatStep.bulkCreate(creates.slice(i, i + 500));
      }
      await load();
      await refreshStepCount();
      setSaveAllMessage(`${steps.length}개 페이지 저장 완료 · 총 ${total}문장`);
    } catch {
      setSaveAllError("전체 저장에 실패했어요. 저장되지 않은 페이지를 확인하고 다시 시도해 주세요.");
    } finally {
      setSavingAll(false);
    }
  };

  const deleteStep = async (idx) => {
    const step = steps[idx];
    if (step.id) {
      if (!window.confirm(`STEP ${step.step_number} "${step.title}"를 삭제할까요?`)) return;
      try {
        await base44.entities.ListenRepeatStep.delete(step.id);
        await load();
        await refreshStepCount();
      } catch {
        setSaveError("단계를 삭제하지 못했어요.");
      }
    } else {
      setSteps((prev) => prev.filter((_, i) => i !== idx));
    }
  };

  if (steps === null) {
    return <p className="py-4 text-sm text-slate-500">단계를 불러오는 중...</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-700">
          {book.title} · 단계 {steps.length}개
        </p>
        <Button
          variant="outline"
          size="sm"
          className="rounded-lg border-slate-200"
          onClick={addStep}
        >
          <Plus className="mr-1 h-4 w-4" />
          단계 추가
        </Button>
      </div>
      <ListenRepeatStepInputTabs
        book={book}
        steps={steps}
        onApply={applyBulkPages}
        onSaveAll={handleSaveAll}
        savingAll={savingAll}
        saveAllMessage={saveAllMessage}
        onCsvSaved={refreshStepCount}
      />
      {saveAllError && (
        <p
          className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-600"
          role="alert"
        >
          {saveAllError}
        </p>
      )}
      {saveError && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-600" role="alert">
          {saveError}
        </p>
      )}

      {steps.map((step, idx) => (
        <div
          key={step.id || `draft-${step.step_number}`}
          className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-bold text-white">
              {Number(step.step_number) || 0}페이지
            </span>
            <span className="rounded-lg bg-slate-200 px-2.5 py-1 text-xs font-bold text-slate-600">
              SET {resolveSetNumber(step)}
            </span>
            {step.id &&
              (step.dirty ? (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                  저장되지 않은 변경
                </span>
              ) : (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                  저장됨
                </span>
              ))}
          </div>

          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`step-title-${idx}`}>단계명</Label>
              <Input
                id={`step-title-${idx}`}
                value={step.title || ""}
                onChange={(e) => patchStep(idx, { title: e.target.value, dirty: true })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`step-desc-${idx}`}>설명 (선택)</Label>
              <Input
                id={`step-desc-${idx}`}
                value={step.description || ""}
                onChange={(e) => patchStep(idx, { description: e.target.value, dirty: true })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`step-set-number-${idx}`}>소속 SET 번호 (비우면 자동)</Label>
              <Input
                id={`step-set-number-${idx}`}
                type="number"
                min="0"
                value={step.set_number ?? ""}
                placeholder="비우면 2페이지 1SET 기본"
                onChange={(e) => patchStep(idx, { set_number: e.target.value, dirty: true })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`step-set-title-${idx}`}>SET 제목 (선택)</Label>
              <Input
                id={`step-set-title-${idx}`}
                value={step.set_title || ""}
                placeholder="예: 기본 표현"
                onChange={(e) => patchStep(idx, { set_title: e.target.value, dirty: true })}
              />
            </div>
          </div>

          {/* 이미지/PDF → 브라우저 OCR (보조 기능 — 기본 닫힘) */}
          <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
            <Button
              variant="ghost"
              size="sm"
              className="-ml-1 rounded-lg text-sm font-medium text-slate-600"
              onClick={() => patchStep(idx, { ocrOpen: !step.ocrOpen })}
              aria-expanded={!!step.ocrOpen}
            >
              OCR로 초안 만들기
              {step.ocrOpen ? (
                <ChevronUp className="ml-1 h-4 w-4" />
              ) : (
                <ChevronDown className="ml-1 h-4 w-4" />
              )}
            </Button>
            {step.ocrOpen && (
              <div className="mt-1">
                <div className="flex flex-wrap items-center gap-3">
                  <Label htmlFor={`step-file-${idx}`} className="cursor-pointer">
                    <span className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
                      <ImagePlus className="h-4 w-4" aria-hidden="true" />
                      이미지/PDF 선택 (OCR)
                    </span>
                  </Label>
                  <input
                    id={`step-file-${idx}`}
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      const file = (e.target.files || [])[0];
                      handleOcrFile(idx, file);
                      e.target.value = "";
                    }}
                  />
                  <span className="text-xs text-slate-400">
                    JPG, JPEG, PNG, PDF (최대 2페이지) · 원본 파일은 저장되지 않아요
                  </span>
                </div>
                {step.ocrWorking && (
                  <div className="mt-2" aria-busy="true">
                    <p className="text-xs font-semibold text-blue-700">
                      {step.ocrStage || "글자를 읽고 있어요..."}
                    </p>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-blue-100">
                      <div
                        className="h-full rounded-full bg-blue-500"
                        style={{ width: `${Math.max(4, step.ocrProgress || 0)}%` }}
                      />
                    </div>
                  </div>
                )}
                {step.ocrError && (
                  <p className="mt-2 text-xs font-medium text-red-600">{step.ocrError}</p>
                )}
              </div>
            )}
          </div>

          {/* 한국어 원문 직접 입력 — 공식 TTS의 source of truth */}
          <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor={`step-raw-${idx}`} className="text-blue-800">
                한국어 원문 직접 입력
              </Label>
              <span className="text-xs font-medium text-blue-600">
                {parseRawSentenceLines(step.rawText).length}문장
              </span>
            </div>
            <Textarea
              id={`step-raw-${idx}`}
              value={step.rawText || ""}
              onChange={(e) => setRawText(idx, e.target.value)}
              rows={Math.max(6, parseRawSentenceLines(step.rawText).length + 1)}
              className="mt-2 bg-white font-medium leading-relaxed"
              placeholder={"문장1\n문장2\n문장3\n..."}
              aria-label={`STEP ${step.step_number} 한국어 원문`}
            />
            <p className="mt-1.5 text-xs text-slate-500">
              한 줄에 한 문장씩 입력하세요. 빈 줄은 무시됩니다. [저장]을 누른 최종 내용만 공식
              교재 원문으로 확정돼요. OCR 결과는 초안일 뿐 자동 저장되지 않아요.
            </p>
            <StepRawTextPreview sentences={parseRawSentenceLines(step.rawText)} />
          </div>

          {/* 문장 목록(관리자 확인/수정) */}
          <div className="mt-3 flex flex-col gap-2">
            {(step.sentences || []).map((sentence, si) => (
              <div key={si} className="flex items-center gap-2">
                <span className="w-6 shrink-0 text-right text-xs font-medium text-slate-400">
                  {si + 1}.
                </span>
                <Input
                  value={sentence}
                  onChange={(e) => setSentence(idx, si, e.target.value)}
                  className="flex-1"
                  aria-label={`STEP ${step.step_number} 문장 ${si + 1}`}
                />
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 border-slate-200 px-2"
                  onClick={() => moveSentence(idx, si, -1)}
                  disabled={si === 0}
                  aria-label={`문장 ${si + 1} 위로`}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 border-slate-200 px-2"
                  onClick={() => moveSentence(idx, si, 1)}
                  disabled={si >= step.sentences.length - 1}
                  aria-label={`문장 ${si + 1} 아래로`}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 border-red-200 px-2 text-red-600 hover:bg-red-50"
                  onClick={() => removeSentence(idx, si)}
                  aria-label={`문장 ${si + 1} 삭제`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              className="self-start rounded-lg border-slate-200"
              onClick={() => patchSentences(idx, (arr) => [...arr, ""])}
            >
              <Plus className="mr-1 h-4 w-4" />
              문장 직접 추가
            </Button>
          </div>

          <div className="mt-4 flex items-center gap-2">
            <Button
              onClick={() => saveStep(idx)}
              disabled={savingIdx === idx}
              className="rounded-xl bg-blue-600 text-white hover:bg-blue-700"
            >
              <Save className="mr-1 h-4 w-4" />
              {savingIdx === idx ? "저장 중..." : "저장"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="rounded-lg border-red-200 text-red-600 hover:bg-red-50"
              onClick={() => deleteStep(idx)}
            >
              <Trash2 className="mr-1 h-4 w-4" />
              단계 삭제
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}