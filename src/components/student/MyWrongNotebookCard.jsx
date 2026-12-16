import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BookMarked, RotateCcw } from "lucide-react";
import { loadWrongNotebook } from "@/lib/wrongAnswerNotebook";

/**
 * 마이페이지 > 내 오답노트 진입 카드.
 * 게임에서 틀린 문제가 기기에 쌓이면 개수를 보여 주고, 눌러서 바로 다시 풀게 한다.
 */
export default function MyWrongNotebookCard() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    setCount(loadWrongNotebook().length);
    const refresh = () => setCount(loadWrongNotebook().length);
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  return (
    <Link
      to="/wrong-notebook"
      className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm font-medium text-slate-600 transition hover:border-amber-300 hover:bg-amber-50/40"
    >
      <span className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
          <BookMarked className="h-4 w-4" />
        </span>
        내 오답노트
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-700">
          {count}문항
        </span>
      </span>
      <span className="flex items-center gap-1 text-xs font-semibold text-amber-700">
        <RotateCcw className="h-3.5 w-3.5" /> 틀린 문제만 다시 풀기 →
      </span>
    </Link>
  );
}
