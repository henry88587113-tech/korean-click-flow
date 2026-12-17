import React, { useState } from "react";
import { reportQuestionIssue } from "@/lib/errorReporter";

/**
 * 🐛 1초 문항 신고 — 게임 화면에서 그 자리에서 바로 누르는 버튼.
 *
 * 왜 필요한가
 *  · 학습자가 오타·이상한 보기·복수 정답을 발견해도, 버그 신고 창을 열어 설명을 쓰게 하면
 *    대부분 그냥 넘어간다. 그래서 한 번(1초) 누르면 지금 보고 있는 문제가 그대로 접수된다.
 *  · 접수 내용: 사이트 · 게임 코드 · 화면에 보이는 문제 문장 · 주소 · 언어 · 시각
 *  · 저장 위치: 관제탑이 읽는 Firestore `bug_reports` (kind: question)
 */
function readVisibleQuestionText() {
  if (typeof document === "undefined") return "";
  const selectors = [
    "[data-question-prompt]",
    "[data-testid$='-prompt']",
    ".gq-prompt",
    ".game-stage .gq-card p",
    "main p.mt-5.break-keep",
    "main h2 + p",
  ];
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    const text = el?.textContent?.replace(/\s+/g, " ").trim();
    if (text) return text.slice(0, 300);
  }
  return "";
}

export default function QuestionQuickReport({ gameCode = "", gameName = "", className = "" }) {
  const [state, setState] = useState("idle"); // idle | sending | done | error

  const handleClick = async () => {
    if (state === "sending") return;
    setState("sending");
    const question = readVisibleQuestionText();
    const res = await reportQuestionIssue({
      site: "malmun",
      game: gameName || gameCode || "학습게임",
      question,
      note: `문항 신고${gameCode ? ` (${gameCode})` : ""}`,
    });
    setState(res?.ok ? "done" : "error");
    setTimeout(() => setState("idle"), 2600);
  };

  const label =
    state === "sending" ? "보내는 중…"
      : state === "done" ? "✅ 접수됐어요"
        : state === "error" ? "잠시 뒤 다시"
          : "🐛 문항 신고";

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={state === "sending"}
      data-testid="quick-question-report"
      title="이 문제가 이상해요? 한 번 누르면 지금 문제가 그대로 접수됩니다"
      aria-label="문항 신고"
      className={`gs-pill gs-pill--report ${className}`.trim()}
      style={{
        border: "1px solid rgba(148,163,184,.45)",
        background: state === "done" ? "rgba(16,185,129,.14)" : "rgba(255,255,255,.06)",
        color: state === "done" ? "#059669" : undefined,
        cursor: state === "sending" ? "default" : "pointer",
        fontWeight: 700,
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </button>
  );
}
