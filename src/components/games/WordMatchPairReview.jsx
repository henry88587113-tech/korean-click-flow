import React from "react";
import { CheckCircle2, MinusCircle, XCircle } from "lucide-react";

/**
 * word_match pair별 판정 표시 공용 컴포넌트.
 * - 결과 화면(WordMatchResultScreen)과 나의 학습 오답노트(GameAnswerReview)에서 공유한다.
 * - 실제 맞힌 pair → 초록 O / 잘못 연결한 pair → 빨간 X + 실제 정답 초록 /
 *   시간 종료 미완료 pair → 주황 △ + 실제 정답 초록.
 */

export function parseWordMatchUserAnswerJson(userAnswer) {
  const empty = { pairsText: [], wrongPairsText: [], mistakes: 0 };
  if (typeof userAnswer !== "string" || !userAnswer.trim()) return empty;
  try {
    const parsed = JSON.parse(userAnswer);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return empty;
    const toPairs = (value) =>
      (Array.isArray(value) ? value : [])
        .map((pair) =>
          Array.isArray(pair) && pair.length >= 2
            ? [String(pair[0] ?? ""), String(pair[1] ?? "")]
            : null
        )
        .filter(Boolean);
    return {
      pairsText: toPairs(parsed.pairs_text),
      wrongPairsText: toPairs(parsed.wrong_pairs_text),
      mistakes: Number(parsed.mistakes) || 0,
    };
  } catch {
    return empty;
  }
}

/**
 * record(pairsText/wrongPairsText) + 정답 key({pairs: [{english, korean}]}) 기준으로
 * pair별 상태 rows를 만든다.
 */
export function buildWordMatchPairRows(record, answerKey) {
  const pairsText = Array.isArray(record?.pairsText) ? record.pairsText : [];
  const wrongPairsText = Array.isArray(record?.wrongPairsText) ? record.wrongPairsText : [];
  const correctLeftTexts = new Set(
    pairsText.map((pair) => (Array.isArray(pair) ? String(pair[0] ?? "") : "")).filter(Boolean)
  );
  const wrongByLeft = new Map();
  for (const pair of wrongPairsText) {
    const left = String(pair[0] ?? "");
    const right = String(pair[1] ?? "");
    if (!left || !right) continue;
    if (!wrongByLeft.has(left)) wrongByLeft.set(left, []);
    wrongByLeft.get(left).push(right);
  }

  const keyPairs = Array.isArray(answerKey?.pairs) ? answerKey.pairs : [];
  const rows = [];
  for (const pair of keyPairs) {
    const english = String(pair?.english ?? "");
    const korean = String(pair?.korean ?? "");
    if (correctLeftTexts.has(english)) {
      rows.push({ status: "correct", english, korean });
      for (const wrongKorean of wrongByLeft.get(english) || []) {
        rows.push({ status: "wrong", english, korean, wrongKorean });
      }
      continue;
    }
    const wrongs = wrongByLeft.get(english) || [];
    if (wrongs.length > 0) {
      for (const wrongKorean of wrongs) {
        rows.push({ status: "wrong", english, korean, wrongKorean });
      }
    } else {
      rows.push({ status: "missed", english, korean });
    }
  }
  return rows;
}

/** 나의 학습 오답노트(GameAnswer)용 어댑터 — correct_answer 요약 문자열을 정답 key로 변환한다. */
export function buildWordMatchPairRowsFromGameAnswer(answer) {
  const parsed = parseWordMatchUserAnswerJson(answer?.user_answer);
  const keyPairs = String(answer?.correct_answer || "")
    .split(" / ")
    .map((chunk) => chunk.split("↔").map((part) => part.trim()))
    .filter((parts) => parts.length >= 2 && parts[0] && parts[1])
    .map(([english, korean]) => ({ english, korean }));
  return buildWordMatchPairRows(
    { pairsText: parsed.pairsText, wrongPairsText: parsed.wrongPairsText },
    { pairs: keyPairs }
  );
}

const STATUS_META = {
  correct: { Icon: CheckCircle2, iconClass: "text-emerald-500" },
  wrong: { Icon: XCircle, iconClass: "text-red-500" },
  missed: { Icon: MinusCircle, iconClass: "text-amber-500" },
};

export default function WordMatchPairReview({ rows, className = "" }) {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  return (
    <ul className={`space-y-1.5 ${className}`}>
      {rows.map((row, index) => {
        const meta = STATUS_META[row.status] || STATUS_META.missed;
        const Icon = meta.Icon;
        return (
          <li key={index} className="space-y-0.5">
            <div className="flex flex-wrap items-start gap-x-1.5 break-keep text-xs font-medium">
              <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${meta.iconClass}`} />
              <span className="font-bold text-slate-700">{row.english}</span>
              {row.status === "wrong" ? (
                <>
                  <span className="text-slate-400">↔</span>
                  <span className="text-red-500">{row.wrongKorean}</span>
                </>
              ) : row.status === "missed" ? (
                <>
                  <span className="text-slate-400">—</span>
                  <span className="font-bold text-amber-600">미완료</span>
                </>
              ) : (
                <>
                  <span className="text-slate-400">↔</span>
                  <span className="text-slate-700">{row.korean}</span>
                </>
              )}
            </div>
            {row.status !== "correct" && (
              <p className="ml-5 break-keep text-[11px] font-medium text-emerald-600">
                정답: {row.korean} ✓
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}