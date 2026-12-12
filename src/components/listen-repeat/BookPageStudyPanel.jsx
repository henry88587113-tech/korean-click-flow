import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, Headphones, Layers, Play } from "lucide-react";
import {
  groupPagesBySet,
  pageLabel,
  rangeLabelFromNumbers,
} from "@/lib/listenRepeatPlaylist";

// 🎧 훈련세트 페이지 학습 패널 — 공식 듣고 따라 말하기 상세 화면과
// 일반교재 Reader의 듣기 영역이 함께 사용하는 공유 UI.
// 빠른 SET 학습(복수 SET 선택) + 원하는 PAGE 복수 선택 + 전체/개별 PAGE 학습.
// STEP 잠금은 없다(복습 자유). 문장은 이미 저장된 ListenRepeatStep.sentences만 사용한다.
export default function BookPageStudyPanel({ bookId, steps, blockedPageLimit = 0 }) {
  const [selectedPages, setSelectedPages] = useState([]);
  // 일반교재(교재 연결 듣기세트) 전용 규칙: 1~blockedPageLimit페이지(표지/목차)는
  // 음성 버튼 회색 비활성 + 학습 진입 차단. blockedPageLimit=0(듣기 전용 교재)은 기존 동작 그대로.
  const isPageBlocked = (n) => blockedPageLimit > 0 && Number(n) <= blockedPageLimit;

  const sortedSteps = useMemo(
    () => [...(steps || [])].sort((a, b) => (Number(a.step_number) || 0) - (Number(b.step_number) || 0)),
    [steps]
  );
  // 빠른 SET 학습은 관리자가 실제 SET 번호를 입력한 교재에만 표시한다(자동 SET 생성 금지).
  const hasAdminSets = useMemo(
    () => sortedSteps.some((s) => Number(s.set_number) > 0),
    [sortedSteps]
  );
  const sets = useMemo(
    () => (hasAdminSets ? groupPagesBySet(sortedSteps) : []),
    [sortedSteps, hasAdminSets]
  );
  const allNumbers = sortedSteps
    .map((s) => Number(s.step_number) || 0)
    .filter((n) => n > 0);
  const selectedSorted = useMemo(
    () => [...selectedPages].sort((a, b) => a - b).filter((n) => !isPageBlocked(n)),
    [selectedPages, blockedPageLimit]
  );
  const lastPageNumber = allNumbers.length ? allNumbers[allNumbers.length - 1] : 0;
  // 전체/선택 학습은 재생 가능한 페이지로만 구성한다(1~2페이지 데이터는 삭제하지 않음).
  const playableNumbers = allNumbers.filter((n) => !isPageBlocked(n));

  const togglePage = (n) => {
    if (isPageBlocked(n)) return;
    setSelectedPages((prev) => (prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n]));
  };
  const toggleSet = (set) => {
    const nums = set.pages
      .map((p) => Number(p.step_number) || 0)
      .filter((n) => !isPageBlocked(n));
    setSelectedPages((prev) => {
      if (nums.every((n) => prev.includes(n))) {
        return prev.filter((n) => !nums.includes(n));
      }
      return [...new Set([...prev, ...nums])];
    });
  };

  const pagesHref = (nums) =>
    `/listen-and-repeat?mode=official&bookId=${bookId}&pages=${nums.join(",")}`;

  return (
    <>
      {/* 🎧 빠른 SET 학습 — SET 버튼으로 소속 페이지 일괄 선택(복수 SET 가능) */}
      {sets.length > 0 && (
        <section className="mt-8 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
            <Headphones className="h-4 w-4 text-blue-600" aria-hidden="true" />
            빠른 세트 학습
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            SET 버튼을 누르면 소속 페이지가 선택돼요. 여러 SET을 함께 선택할 수 있어요.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
            {sets.map((set) => {
              const nums = set.pages.map((p) => Number(p.step_number) || 0);
              const selectableNums = nums.filter((n) => !isPageBlocked(n));
              const isSetAllBlocked = selectableNums.length === 0;
              const isSetSelected =
                selectableNums.length > 0 && selectableNums.every((n) => selectedPages.includes(n));
              return (
                <button
                  key={set.setNumber}
                  type="button"
                  aria-pressed={isSetSelected}
                  disabled={isSetAllBlocked}
                  aria-disabled={isSetAllBlocked || undefined}
                  onClick={() => toggleSet(set)}
                  className={
                    "flex flex-col items-center justify-center rounded-xl border px-2 py-3 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 " +
                    (isSetAllBlocked
                      ? "cursor-not-allowed border-slate-100 bg-slate-100 text-slate-300"
                      : isSetSelected
                        ? "border-blue-500 bg-blue-600 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:border-blue-300")
                  }
                >
                  <span className="text-sm font-bold">
                    SET {set.setNumber}
                    {set.setTitle ? ` · ${set.setTitle}` : ""}
                  </span>
                  <span
                    className={
                      "mt-0.5 text-xs font-medium " +
                      (isSetAllBlocked
                        ? "text-slate-300"
                        : isSetSelected
                          ? "text-blue-100"
                          : "text-slate-500")
                    }
                  >
                    {rangeLabelFromNumbers(nums)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 🎧 원하는 페이지 직접 선택 (multi-select) */}
      <section className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
          <Headphones className="h-4 w-4 text-blue-600" aria-hidden="true" />
          원하는 페이지 선택
        </h2>
        <div className="mt-3 grid grid-cols-5 gap-2">
          {sortedSteps.map((step) => {
            const n = Number(step.step_number) || 0;
            const isSelected = selectedPages.includes(n);
            const isBlocked = isPageBlocked(n);
            return (
              <button
                key={step.id}
                type="button"
                aria-pressed={isSelected}
                disabled={isBlocked}
                aria-disabled={isBlocked || undefined}
                onClick={() => togglePage(n)}
                className={
                  "rounded-xl border px-1 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 " +
                  (isBlocked
                    ? "cursor-not-allowed border-slate-100 bg-slate-100 text-slate-300"
                    : isSelected
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:border-blue-300")
                }
              >
                {isSelected && "✓ "}
                {pageLabel(step)}
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-xs font-medium text-slate-500">
          선택됨:{" "}
          {selectedSorted.length
            ? `${selectedSorted.join(", ")}페이지`
            : "없음"}
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          {selectedSorted.length ? (
            <Link
              to={pagesHref(selectedSorted)}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              ▶ 선택 페이지 학습 시작
            </Link>
          ) : (
            <span
              className="flex flex-1 cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-400"
              aria-disabled="true"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              ▶ 선택 페이지 학습 시작
            </span>
          )}
          {playableNumbers.length ? (
            <Link
              to={pagesHref(playableNumbers)}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-semibold text-blue-600 transition-colors hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              {blockedPageLimit > 0 && playableNumbers[0] > 1
                ? `▶ 전체 ${playableNumbers[0]}~${lastPageNumber}페이지 학습`
                : `▶ 전체 1~${lastPageNumber}페이지 학습`}
            </Link>
          ) : (
            <span
              className="flex flex-1 cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-400"
              aria-disabled="true"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              ▶ 전체 1~{lastPageNumber}페이지 학습
            </span>
          )}
        </div>
      </section>

      {/* 개별 페이지 학습 */}
      <ol className="mt-6 flex flex-col gap-3">
        {sortedSteps.map((step, i) => (
          <li key={step.id} className="flex flex-col items-stretch gap-3">
            <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <p className="text-xs font-bold tracking-widest text-blue-500">
                {pageLabel(step)}
              </p>
              <h2 className="mt-1 break-keep text-lg font-bold text-slate-800">
                {step.title || pageLabel(step)}
              </h2>
              <p className="mt-1 flex items-center gap-1 text-xs font-medium text-slate-500">
                <Layers className="h-3 w-3" aria-hidden="true" />
                문장 듣기 {(step.sentences || []).length}개 문장
              </p>
              {step.description && (
                <p className="mt-2 break-keep text-xs leading-relaxed text-slate-500">
                  {step.description}
                </p>
              )}
              {isPageBlocked(Number(step.step_number)) ? (
                <span
                  aria-disabled="true"
                  className="mt-4 flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-400"
                >
                  {pageLabel(step)} 학습 시작
                </span>
              ) : (
                <Link
                  to={`/listen-and-repeat?mode=official&stepId=${step.id}`}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  {pageLabel(step)} 학습 시작
                </Link>
              )}
            </div>
            {i < sortedSteps.length - 1 && (
              <ArrowDown className="mx-auto h-4 w-4 text-slate-300" aria-hidden="true" />
            )}
          </li>
        ))}
      </ol>
    </>
  );
}