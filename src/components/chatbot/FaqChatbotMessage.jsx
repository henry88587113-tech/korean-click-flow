import React from "react";
import { Check, XCircle, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";

/**
 * 챗봇 메시지 버블 렌더링.
 * type: bot | user | system
 * kind: faq_answer | faq_candidates | faq_suggestion | low_confidence | empty_faq | error | resolved_ack | inquiry_sent
 */
export default function FaqChatbotMessage({
  message: m, t, rtl, onSelectCandidate, onResolved, onUnresolved, onAskAdmin, onBugReport, onAskAnother,
}) {
  const isUser = m.type === "user";
  const isSystem = m.type === "system";

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-blue-600 px-3 py-2 text-sm text-white shadow-sm">
          {m.text}
        </div>
      </div>
    );
  }

  if (isSystem) {
    return (
      <div className="text-center text-xs text-slate-400">{m.text}</div>
    );
  }

  // bot
  return (
    <div className={`flex ${rtl ? "justify-start" : "justify-start"}`} dir={rtl ? "rtl" : "ltr"}>
      <div className="max-w-[90%] space-y-2">
        <div className="whitespace-pre-wrap rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-sm text-slate-700 shadow-sm">
          {m.text}
        </div>

        {m.kind === "faq_answer" && (
          <div className="flex flex-wrap gap-1.5">
            {m.faq?.action_label && m.faq?.action_path && (
              <ActionButton href={m.faq.action_path} label={m.faq.action_label} />
            )}
            <SmallBtn onClick={onAskAnother}>{t.askAnother}</SmallBtn>
            <SmallBtn onClick={onResolved} icon={<Check className="h-3.5 w-3.5" />} tone="green">{t.resolved}</SmallBtn>
            <SmallBtn onClick={onUnresolved} icon={<XCircle className="h-3.5 w-3.5" />} tone="red">{t.unresolved}</SmallBtn>
          </div>
        )}

        {m.kind === "faq_candidates" && (
          <div className="space-y-1.5">
            {m.matches.map((faq) => (
              <button
                key={faq.id}
                onClick={() => onSelectCandidate(faq)}
                className="block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-700 transition hover:border-blue-300 hover:bg-blue-50"
              >
                {faq.question}
              </button>
            ))}
            <div className="flex flex-wrap gap-1.5 pt-1">
              <SmallBtn onClick={onAskAdmin}>{t.askAdmin}</SmallBtn>
              <SmallBtn onClick={onAskAnother}>{t.askAnother}</SmallBtn>
            </div>
          </div>
        )}

        {m.kind === "faq_suggestion" && (
          <div className="space-y-1.5">
            {m.matches.map((faq) => (
              <button
                key={faq.id}
                onClick={() => onSelectCandidate(faq)}
                className="block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-700 transition hover:border-blue-300 hover:bg-blue-50"
              >
                {faq.question}
              </button>
            ))}
          </div>
        )}

        {m.kind === "low_confidence" && (
          <div className="flex flex-wrap gap-1.5">
            <SmallBtn onClick={onAskAdmin} tone="blue">{t.askAdmin}</SmallBtn>
            <SmallBtn onClick={onAskAnother}>{t.askAnother}</SmallBtn>
            <SmallBtn onClick={onBugReport} tone="red">{t.reportBug}</SmallBtn>
          </div>
        )}

        {m.kind === "empty_faq" && (
          <div className="flex flex-wrap gap-1.5">
            <SmallBtn onClick={onAskAdmin} tone="blue">{t.askAdmin}</SmallBtn>
            <SmallBtn onClick={onBugReport} tone="red">{t.reportBug}</SmallBtn>
          </div>
        )}
      </div>
    </div>
  );
}

function SmallBtn({ children, onClick, icon, tone = "slate" }) {
  const tones = {
    slate: "border-slate-200 text-slate-600 hover:bg-slate-50",
    blue: "border-blue-300 text-blue-600 hover:bg-blue-50",
    green: "border-green-300 text-green-600 hover:bg-green-50",
    red: "border-red-300 text-red-600 hover:bg-red-50",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-9 items-center gap-1 rounded-full border px-3 text-xs font-medium ${tones[tone]}`}
    >
      {icon}
      {children}
    </button>
  );
}

function ActionButton({ href, label }) {
  const isExternal = /^https?:\/\//.test(href);
  if (isExternal) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1 rounded-full border border-blue-300 bg-blue-50 px-3 text-xs font-medium text-blue-600">
        <ExternalLink className="h-3.5 w-3.5" />{label}
      </a>
    );
  }
  return (
    <Link to={href} className="inline-flex h-9 items-center gap-1 rounded-full border border-blue-300 bg-blue-50 px-3 text-xs font-medium text-blue-600">
      <ExternalLink className="h-3.5 w-3.5" />{label}
    </Link>
  );
}