import React from "react";
import { Type, AlignLeft, ListOrdered, ImageIcon, Volume2 } from "lucide-react";

/**
 * game_type에 따라 5가지 문제 유형을 표시할 공통 구조.
 * 현재는 실제 문제가 없으므로 각 유형의 자리만 준비.
 * 입력창과 제출 버튼은 question이 있을 때만 활성화.
 */
export default function AssessmentQuestionRenderer({ question }) {
  // 문제가 없으면 아무것도 렌더링하지 않음 (빈 상태는 상위에서 처리)
  if (!question) {
    return null;
  }

  const gameType = question.game_type;

  return (
    <div className="space-y-4">
      {/* 공통: 문제 표시 */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex items-center gap-2">
          <GameTypeIcon gameType={gameType} />
          <span className="text-sm font-semibold text-slate-700">
            {GAME_TYPE_LABELS[gameType] || gameType}
          </span>
        </div>
        <p className="text-base font-medium text-slate-800">
          {question.prompt}
        </p>
        {question.pronunciation && (
          <p className="mt-1 text-sm text-slate-400">
            {question.pronunciation}
            {question.pronunciation_symbol && ` [${question.pronunciation_symbol}]`}
          </p>
        )}
      </div>

      {/* 유형별 문제 영역 */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        {gameType === "typing" && <TypingArea />}
        {gameType === "fill_blank" && <FillBlankArea question={question} />}
        {gameType === "sentence_order" && <SentenceOrderArea question={question} />}
        {gameType === "image_click" && <ImageClickArea question={question} />}
        {gameType === "listening" && <ListeningArea question={question} />}
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────
// 유형별 하위 컴포넌트
// ──────────────────────────────────────────────

function TypingArea() {
  return (
    <div className="space-y-3">
      <input
        type="text"
        disabled
        placeholder="텍스트 입력"
        className="h-12 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 text-base text-slate-700 placeholder:text-slate-400 disabled:opacity-60"
      />
    </div>
  );
}

function FillBlankArea({ question }) {
  const hasOptions = Array.isArray(question.options) && question.options.length > 0;
  return (
    <div className="space-y-3">
      {hasOptions ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {question.options.map((opt, idx) => (
            <button
              key={idx}
              disabled
              className="h-12 rounded-lg border border-slate-200 bg-slate-50 px-4 text-left text-sm text-slate-600 disabled:opacity-60"
            >
              {opt}
            </button>
          ))}
        </div>
      ) : (
        <input
          type="text"
          disabled
          placeholder="정답 입력"
          className="h-12 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 text-base text-slate-700 placeholder:text-slate-400 disabled:opacity-60"
        />
      )}
    </div>
  );
}

function SentenceOrderArea({ question }) {
  const parts = Array.isArray(question.sentence_parts) ? question.sentence_parts : [];
  return (
    <div className="flex flex-wrap gap-2">
      {parts.map((part, idx) => (
        <button
          key={idx}
          disabled
          className="min-h-[44px] rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-600 disabled:opacity-60"
        >
          {part}
        </button>
      ))}
    </div>
  );
}

function ImageClickArea({ question }) {
  const images = Array.isArray(question.image_urls) ? question.image_urls : [];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {images.map((url, idx) => (
        <div
          key={idx}
          className="flex aspect-square items-center justify-center rounded-lg border border-slate-200 bg-slate-50"
        >
          <ImageIcon className="h-8 w-8 text-slate-300" />
        </div>
      ))}
    </div>
  );
}

function ListeningArea({ question }) {
  return (
    <div className="space-y-3">
      <button
        disabled
        className="flex h-14 w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 text-sm font-medium text-slate-500 disabled:opacity-60"
      >
        <Volume2 className="h-5 w-5" />
        음성 재생
      </button>
      {Array.isArray(question.options) && question.options.length > 0 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {question.options.map((opt, idx) => (
            <button
              key={idx}
              disabled
              className="h-12 rounded-lg border border-slate-200 bg-slate-50 px-4 text-left text-sm text-slate-600 disabled:opacity-60"
            >
              {opt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ──────────────────────────────────────────────
// 헬퍼
// ──────────────────────────────────────────────

const GAME_TYPE_LABELS = {
  typing: "타이핑",
  fill_blank: "빈칸 채우기",
  sentence_order: "문장 배열",
  image_click: "이미지 선택",
  listening: "듣기",
};

function GameTypeIcon({ gameType }) {
  const iconClass = "h-4 w-4 text-blue-600";
  switch (gameType) {
    case "typing":
      return <Type className={iconClass} />;
    case "fill_blank":
      return <AlignLeft className={iconClass} />;
    case "sentence_order":
      return <ListOrdered className={iconClass} />;
    case "image_click":
      return <ImageIcon className={iconClass} />;
    case "listening":
      return <Volume2 className={iconClass} />;
    default:
      return null;
  }
}