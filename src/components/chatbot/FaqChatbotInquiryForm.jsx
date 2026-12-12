import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { INQUIRY_CATEGORY_LABELS } from "@/lib/faqLanguages";

const INQ_CATEGORIES = Object.entries(INQUIRY_CATEGORY_LABELS).map(([value, label]) => ({ value, label }));

/**
 * 챗봇 미해결 문의 작성 폼.
 * 마지막 질문·카테고리·검색 후보를 자동 입력, 학생이 수정 가능.
 * 비로그인 시 로그인 안내.
 */
export default function FaqChatbotInquiryForm({ t, user, chatbot, onCancel, onSubmitted }) {
  const navigate = useNavigate();
  const last = chatbot.lastSearch;
  const lastBot = chatbot.messages.filter((m) => m.kind === "faq_answer").slice(-1)[0];

  const [form, setForm] = useState({
    category: mapToInquiry(last?.category) || "other",
    subject: last?.question || "",
    message: last?.question || "",
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    setForm((f) => ({
      category: mapToInquiry(last?.category) || f.category,
      subject: last?.question || f.subject,
      message: last?.question || f.message,
    }));
  }, [last]);

  if (!user) {
    return (
      <div className="border-t border-slate-200 bg-amber-50 p-4 text-sm text-amber-800" style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}>
        <p className="mb-3">{t.loginRequired}</p>
        <div className="flex gap-2">
          <button onClick={() => navigate("/login")} className="h-10 flex-1 rounded-xl bg-blue-600 text-sm font-bold text-white">
            {t.login}
          </button>
          <button onClick={onCancel} className="h-10 rounded-xl border border-slate-200 px-4 text-sm text-slate-600">
            {t.cancel}
          </button>
        </div>
      </div>
    );
  }

  const submit = async () => {
    if (form.subject.trim().length < 2 || form.message.trim().length < 5) {
      setErr(t.subject + " / " + t.message);
      return;
    }
    setSaving(true);
    setErr("");
    const res = await chatbot.submitInquiry(form);
    setSaving(false);
    if (res?.ok) {
      onSubmitted?.();
    } else {
      setErr(res?.error === "login_required" ? t.loginRequired : t.searchError);
    }
  };

  return (
    <div className="border-t border-slate-200 bg-white p-3 space-y-2.5" style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}>
      <p className="text-xs text-slate-400">{t.privacyNotice}</p>
      <label className="block text-xs font-medium text-slate-600">
        {INQ_CATEGORIES.find((c) => c.value === form.category)?.label || "문의"}
        <select
          value={form.category}
          onChange={(e) => setForm({ ...form, category: e.target.value })}
          className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm"
        >
          {INQ_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </label>
      <input
        type="text"
        maxLength={120}
        value={form.subject}
        onChange={(e) => setForm({ ...form, subject: e.target.value })}
        placeholder={t.subject}
        className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm focus:border-blue-400 focus:outline-none"
      />
      <textarea
        rows={4}
        maxLength={3000}
        value={form.message}
        onChange={(e) => setForm({ ...form, message: e.target.value })}
        placeholder={t.message}
        className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-blue-400 focus:outline-none"
      />
      {err && <p className="text-xs text-red-500">{err}</p>}
      <div className="flex gap-2">
        <button onClick={onCancel} className="h-10 flex-1 rounded-xl border border-slate-200 text-sm text-slate-600">
          {t.cancel}
        </button>
        <button onClick={submit} disabled={saving} className="h-10 flex-[2] rounded-xl bg-blue-600 text-sm font-bold text-white disabled:opacity-50">
          {saving ? t.submitting : t.submitInquiry}
        </button>
      </div>
    </div>
  );
}

function mapToInquiry(chatbotCat) {
  const map = {
    account: "account", payment: "payment", pricing: "payment",
    game: "game", student_card: "certificate", tournament: "other",
    battlelingo: "other", general: "other", ranking: "other",
    review: "other", privacy: "other", bug: "other",
  };
  return map[chatbotCat] || "other";
}