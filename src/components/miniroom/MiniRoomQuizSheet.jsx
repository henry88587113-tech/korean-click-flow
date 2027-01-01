import React, { useCallback, useEffect, useRef, useState } from "react";
import MiniRoomSheet from "./MiniRoomSheet";
import { MINIROOM_QUIZZES } from "@/data/miniroomQuiz";
import { QUIZ_DAILY_MAX } from "@/lib/miniroom";

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const pickQuestion = (lastId) => {
  const pool = MINIROOM_QUIZZES.filter((q) => q.id !== lastId);
  const src = pool.length ? pool : MINIROOM_QUIZZES;
  return src[Math.floor(Math.random() * src.length)];
};

// ⚡ 미니룸 미니 퀴즈 — 검증된 기존 문제은행 10문항 중 1문제를 풀고 맞히면 +10🍚 즉시 적립.
// 하루 최대 5번(정답 기준) · 미니룸을 나가지 않고 바로 풀어요.
export default function MiniRoomQuizSheet({ open, onClose, onCorrect, quizLeft, quizCount }) {
  const [q, setQ] = useState(null);
  const [order, setOrder] = useState([0, 1, 2, 3]);
  const [result, setResult] = useState(null); // null | 'correct' | 'wrong' | 'limit'
  const [picked, setPicked] = useState(null);
  const [reward, setReward] = useState(0);
  const [leftNow, setLeftNow] = useState(quizLeft);
  const lastIdRef = useRef(null);

  const loadNext = useCallback(() => {
    const nq = pickQuestion(lastIdRef.current);
    lastIdRef.current = nq.id;
    setQ(nq);
    setOrder(shuffle(nq.options.map((_, i) => i)));
    setPicked(null);
    setResult(null);
    setReward(0);
  }, []);

  useEffect(() => {
    if (!open) return;
    setLeftNow(quizLeft);
    loadNext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handlePick = (value) => {
    if (!q || result) return;
    setPicked(value);
    if (value === q.answer) {
      const r = onCorrect?.();
      if (r && r.ok) {
        setResult("correct");
        setReward(r.reward || 10);
        setLeftNow(Math.max(0, leftNow - 1));
      } else {
        setResult("limit");
        setLeftNow(0);
      }
    } else {
      setResult("wrong");
    }
  };

  const opts = q ? order.map((i) => q.options[i]) : [];

  return (
    <MiniRoomSheet open={open} onClose={onClose} title="⚡ 오늘의 한국어 1문제" testId="miniroom-quiz-sheet">
      {q ? (
        <div>
          <div className="flex items-center justify-between gap-2 text-[12px] font-black">
            <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-violet-800">한국어 {q.level}</span>
            <span data-testid="quiz-remaining" className="text-slate-500">
              오늘 {quizCount}/{QUIZ_DAILY_MAX} · 남은 문제 {leftNow}개
            </span>
          </div>

          <p data-testid="quiz-question" className="mt-2.5 break-keep text-[19px] font-black leading-snug text-slate-900">
            {q.q}
          </p>

          <div className="mt-3 space-y-2" data-testid="quiz-options">
            {opts.map((opt, i) => {
              const answered = result === "correct" || result === "wrong" || result === "limit";
              const isAnswer = opt === q.answer;
              const isPicked = picked === opt;
              let cls = "border-slate-200 bg-white text-slate-800 hover:border-violet-300 hover:bg-violet-50";
              if (answered) {
                if (isAnswer && result === "correct") cls = "border-emerald-500 bg-emerald-50 text-emerald-900";
                else if (isAnswer && result === "wrong") cls = "border-emerald-400 bg-emerald-50 text-emerald-900";
                else if (isPicked) cls = "border-rose-400 bg-rose-50 text-rose-800";
                else cls = "border-slate-200 bg-slate-50 text-slate-400";
              }
              return (
                <button
                  key={opt}
                  type="button"
                  data-testid={`quiz-option-${i}`}
                  disabled={answered}
                  onClick={() => handlePick(opt)}
                  className={
                    "flex min-h-[56px] w-full items-center gap-2.5 rounded-2xl border-2 px-3 py-2 text-left text-[16px] font-black transition active:scale-[0.99] " +
                    cls
                  }
                >
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/80 text-[13px] font-black text-slate-500 shadow-sm">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 break-keep">{opt}</span>
                  {answered && isAnswer ? <span aria-hidden="true">✅</span> : null}
                  {answered && isPicked && !isAnswer ? <span aria-hidden="true">❌</span> : null}
                </button>
              );
            })}
          </div>

          {/* 채점 결과 */}
          {result === "correct" && (
            <div data-testid="quiz-feedback" className="kcf-mr-shake mt-3 rounded-2xl border-2 border-emerald-300 bg-emerald-50 px-3 py-2.5">
              <p className="text-[17px] font-black text-emerald-800">🎉 정답이에요! +{reward}🍚 쌀알 적립!</p>
              <p className="mt-1 break-keep text-[12.5px] font-bold text-emerald-900/80">{q.why}</p>
            </div>
          )}
          {result === "wrong" && (
            <div data-testid="quiz-feedback" className="mt-3 rounded-2xl border-2 border-amber-300 bg-amber-50 px-3 py-2.5">
              <p className="text-[16px] font-black text-amber-900">아쉬워요! 정답은 ‘{q.answer}’예요.</p>
              <p className="mt-1 break-keep text-[12.5px] font-bold text-amber-900/80">{q.why}</p>
            </div>
          )}
          {result === "limit" && (
            <div data-testid="quiz-feedback" className="mt-3 rounded-2xl border-2 border-sky-300 bg-sky-50 px-3 py-2.5">
              <p className="text-[15px] font-black text-sky-900">오늘의 {QUIZ_DAILY_MAX}문제를 다 풀었어요! 내일 또 만나요 😊</p>
            </div>
          )}
          {!result && (
            <p className="mt-2 text-center text-[11.5px] font-bold text-slate-400">보기 하나를 누르면 바로 채점돼요!</p>
          )}

          <div className="mt-3 flex gap-2">
            {result && result !== "limit" && leftNow > 0 ? (
              <button
                type="button"
                data-testid="quiz-next"
                onClick={loadNext}
                className="min-h-[52px] flex-1 rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-3 text-[16px] font-black text-white shadow-sm active:scale-[0.98]"
              >
                다음 1문제 ▶
              </button>
            ) : result ? (
              <button
                type="button"
                data-testid="quiz-next"
                onClick={onClose}
                className="min-h-[52px] flex-1 rounded-2xl border-2 border-slate-200 bg-slate-50 px-3 text-[16px] font-black text-slate-700 active:scale-[0.98]"
              >
                {result === "limit" ? "닫기" : "오늘 완료! 닫기"}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </MiniRoomSheet>
  );
}
