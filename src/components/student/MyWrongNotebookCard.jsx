import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BookMarked, RotateCcw } from "lucide-react";
import { gameLabelFor, loadWrongNotebook } from "@/lib/wrongAnswerNotebook";

/**
 * 마이페이지 > 내 오답노트 진입 카드.
 * 게임에서 틀린 문제가 기기에 쌓이면 개수를 보여 주고, 눌러서 바로 다시 풀게 한다.
 * 🔑 방탈출에서 틀린 문제도 오답노트로 자동 저장되며(2026-12-18 #40086), 방탈출 개수를 함께 보여 준다.
 */
export default function MyWrongNotebookCard() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    setItems(loadWrongNotebook());
    const refresh = () => setItems(loadWrongNotebook());
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("kcf-wrong-notebook-changed", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("kcf-wrong-notebook-changed", refresh);
    };
  }, []);

  const count = items.length;
  const escapeCount = items.filter((row) => String(row?.gameType || "").startsWith("escape")).length;
  const escapeLabel = gameLabelFor("escape");

  return (
    <Link
      to="/wrong-notebook"
      data-testid="mypage-wrong-notebook-card"
      className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm font-medium text-slate-600 transition hover:border-amber-300 hover:bg-amber-50/40"
    >
      <span className="flex flex-wrap items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
          <BookMarked className="h-4 w-4" />
        </span>
        내 오답노트
        <span data-testid="mypage-wrong-notebook-count" className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-700">
          {count}문항
        </span>
        {escapeCount > 0 ? (
          <span data-testid="mypage-escape-wrong-count" className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-700">
            {escapeLabel} {escapeCount}문항
          </span>
        ) : null}
      </span>
      <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-amber-700">
        <RotateCcw className="h-3.5 w-3.5" /> 틀린 문제만 다시 풀기 →
      </span>
    </Link>
  );
}
