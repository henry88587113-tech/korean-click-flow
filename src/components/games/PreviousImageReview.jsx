import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Image as UIImage } from "@/components/ui/image";
import { ArrowLeft, ChevronLeft, ChevronRight, X, Check } from "lucide-react";

// =============================================================================
// 이미지 단어 찾기(image_word_typing) 전용 읽기 전용 "이전 이미지 보기".
// =============================================================================
// - 이미지 1장 = 1개 큰 문제. 과거에 완료한 이미지(레코드)만 탐색 가능.
// - 현재 imageIndex(진행 중인 이미지)는 변경하지 않는다.
// - 새 단어 입력·확인·판정·점수·answerRecord 변경 모두 불가 (보기 전용).
// - "현재 이미지로 돌아가기" 버튼으로 모달을 닫고 현재 진행 중인 이미지에 그대로 복귀.
// =============================================================================

export default function PreviousImageReview({ open, records, currentIndex, onClose }) {
  // 완료된 이미지 레코드만 표시 대상(현재 진행 중인 이미지는 아직 레코드가 없음).
  const completed = Array.isArray(records) ? records : [];
  const [viewIndex, setViewIndex] = useState(0);

  useEffect(() => {
    if (open && completed.length > 0) {
      // 가장 최근에 완료한 이미지를 기본으로 표시.
      setViewIndex(Math.max(0, completed.length - 1));
    }
  }, [open, completed.length]);

  if (!open) return null;

  if (completed.length === 0) {
    return (
      <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
        <div className="w-full max-w-lg rounded-3xl bg-white p-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-blue-600">이전 이미지 보기 · 읽기 전용</p>
              <h2 className="text-xl font-black text-slate-800">과거 이미지 확인</h2>
            </div>
            <button type="button" onClick={onClose} className="rounded-full p-2 hover:bg-slate-100" aria-label="닫기">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="py-10 text-center text-sm text-slate-500">확인할 과거 이미지가 없습니다.</div>
        </div>
      </div>
    );
  }

  const safeViewIndex = Math.min(Math.max(0, viewIndex), completed.length - 1);
  const record = completed[safeViewIndex];
  const foundWords = Array.isArray(record?.foundWords) ? record.foundWords : [];
  const canPrev = safeViewIndex > 0;
  const canNext = safeViewIndex < completed.length - 1;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg rounded-3xl bg-white p-5 shadow-2xl">
        {/* 헤더 */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-blue-600">
              이전 이미지 보기 ({safeViewIndex + 1}/{completed.length}) · 읽기 전용
            </p>
            <h2 className="text-xl font-black text-slate-800">과거 이미지 확인</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-2 hover:bg-slate-100" aria-label="닫기">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 이미지 (읽기 전용) */}
        {record?.image_url ? (
          <div className="mt-4">
            <UIImage
              src={record.image_url}
              alt="과거 이미지"
              className="mx-auto max-h-56 w-full rounded-2xl object-contain"
              fittingType="fit"
            />
          </div>
        ) : null}

        {/* 입력했던 단어 목록 (읽기 전용) */}
        <div className="mt-4 rounded-2xl bg-slate-50 p-4">
          <p className="text-xs font-bold text-slate-500">입력한 단어</p>
          {foundWords.length === 0 ? (
            <p className="mt-2 text-sm text-slate-400">이 이미지에서 입력한 단어가 없습니다.</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {foundWords.map((word, i) => (
                <span
                  key={`prev-word-${word}-${i}`}
                  className="inline-flex min-w-14 items-center justify-center gap-1 rounded-full border border-emerald-200 bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700"
                >
                  <Check className="h-3 w-3" />
                  {word}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 안내 — 입력/확인 불가 */}
        <p className="mt-3 text-center text-xs text-slate-400">과거 이미지는 읽기 전용입니다. 새 단어를 입력하거나 점수를 추가할 수 없습니다.</p>

        {/* 네비게이션 */}
        <div className="mt-5 flex items-center justify-between gap-2">
          <Button type="button" variant="outline" disabled={!canPrev} onClick={() => setViewIndex((v) => Math.max(0, v - 1))} className="rounded-xl">
            <ChevronLeft className="mr-1 h-4 w-4" /> 이전
          </Button>
          <Button type="button" onClick={onClose} className="rounded-xl bg-blue-600 px-6 hover:bg-blue-700">
            <ArrowLeft className="mr-1 h-4 w-4" /> 현재 이미지로 돌아가기
          </Button>
          <Button type="button" variant="outline" disabled={!canNext} onClick={() => setViewIndex((v) => Math.min(completed.length - 1, v + 1))} className="rounded-xl">
            다음 <ChevronRight className="ml-1 h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}