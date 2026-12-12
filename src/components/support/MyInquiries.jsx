import React, { useState, useEffect, useCallback, useRef } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { X, Inbox } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/AuthContext";
import { getMyInquiries, markInquiryAnswerRead, markInquiryViewed } from "@/services/faqChatbotService";
import {
  INQUIRY_STATUS_LABELS,
  INQUIRY_STATUS_TONE,
  INQUIRY_CATEGORY_LABELS,
  INQUIRY_SOURCE_LABELS,
  INQUIRY_FILTER_OPTIONS,
  getLanguageLabel,
} from "@/lib/faqLanguages";
import { broadcastNotificationsChanged } from "@/lib/notificationEvents";
import { useI18n } from "@/i18n/I18nContext";

function shortId(id) {
  if (!id) return "";
  return id.length > 8 ? id.slice(-8) : id;
}

function formatDate(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("ko-KR");
}

function aiConfidenceLabel(v, t) {
  if (v == null || v === 0) return "-";
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return "-";
  if (n >= 0.8) return t("p2.support.confidenceHigh");
  if (n >= 0.5) return t("p2.support.confidenceMedium");
  return t("p2.support.confidenceLow");
}

function parseFaqIds(json) {
  if (!json) return [];
  try { const a = JSON.parse(json); return Array.isArray(a) ? a : []; } catch { return []; }
}

export default function MyInquiries({ autoOpenInquiryId }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(null);
  const autoOpenedRef = useRef(false);

  const load = useCallback(async () => {
    setErr(""); setLoading(true);
    try {
      const r = await getMyInquiries();
      if (!r?.ok) throw new Error(r?.error || "failed");
      setList(r.inquiries || []);
    } catch { setErr(t("p2.support.inquiryLoadFail")); }
    finally { setLoading(false); }
  }, [t]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!autoOpenInquiryId || loading || autoOpenedRef.current) return;
    autoOpenedRef.current = true;
    const target = list.find((x) => x.id === autoOpenInquiryId);
    if (target) {
      setSelected(target);
    } else {
      toast.error(t("p2.support.inquiryNotFoundDeepLink"));
    }
  }, [autoOpenInquiryId, list, loading, t]);

  if (!user) {
    return <Card><CardContent className="py-10 text-center text-sm text-slate-500">{t("p2.support.loginRequiredMsg")}</CardContent></Card>;
  }
  if (loading) return <Card><CardContent className="py-10 text-center text-sm text-slate-400">{t("p2.support.loadingText")}</CardContent></Card>;
  if (err) return <Card><CardContent className="py-10 text-center text-sm text-red-500">{err}<div className="mt-3"><Button variant="outline" onClick={load}>{t("p2.support.retryBtn")}</Button></div></CardContent></Card>;

  const visible = filter === "all" ? list : list.filter((x) => x.status === filter);

  if (list.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <Inbox className="h-10 w-10 text-slate-300" />
          <p className="text-sm text-slate-500">{t("p2.support.inquiryEmpty")}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {INQUIRY_FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setFilter(opt.value)}
            className={`h-9 rounded-full px-3 text-xs font-medium transition ${filter === opt.value ? "bg-blue-600 text-white" : "border border-slate-200 text-slate-600 hover:bg-slate-50"}`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-400">{t("p2.support.inquiryFilterEmpty")}</p>
      ) : (
        <div className="space-y-2">
          {visible.map((x) => {
            const unread = !!x.admin_answer && !x.answer_read_at;
            return (
              <button
                key={x.id}
                onClick={() => setSelected(x)}
                className="block w-full rounded-xl border border-slate-200 bg-white p-4 text-start transition hover:border-blue-300 hover:bg-blue-50/30"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${INQUIRY_STATUS_TONE[x.status] || "bg-slate-100 text-slate-600"}`}>
                    {INQUIRY_STATUS_LABELS[x.status] || x.status}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{INQUIRY_CATEGORY_LABELS[x.category] || x.category}</span>
                  <span className="rounded-full bg-slate-50 px-2 py-0.5 text-xs text-slate-500">{INQUIRY_SOURCE_LABELS[x.source] || x.source || t("p2.support.inquiryGeneral")}</span>
                  {x.language_code && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-600">{getLanguageLabel(x.language_code)}</span>}
                  {unread && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-600">{t("p2.support.newAnswer")}</span>}
                </div>
                <p className="mt-1.5 line-clamp-2 break-words font-bold text-slate-800">{x.subject}</p>
                <p className="mt-1 line-clamp-2 break-words text-xs text-slate-500">{x.message}</p>
                <p className="mt-1.5 text-xs text-slate-400">
                  {t("p2.support.inquiryNumber")} {shortId(x.id)} · {t("p2.support.inquiryDate")} {formatDate(x.created_date)}
                  {x.answered_at && ` · ${t("p2.support.answerDate")} ${formatDate(x.answered_at)}`}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {selected && (
        <MyInquiryDetailDialog
          inquiry={selected}
          onClose={() => setSelected(null)}
          onReadMarked={(id) => {
            setList((prev) => prev.map((x) => (x.id === id ? { ...x, answer_read_at: x.answer_read_at || new Date().toISOString() } : x)));
          }}
        />
      )}
    </div>
  );
}

function MyInquiryDetailDialog({ inquiry, onClose, onReadMarked }) {
  const { t } = useI18n();
  const isChatbot = inquiry.source === "faq_chatbot";
  const hasAnswer = !!inquiry.admin_answer;
  const faqIds = parseFaqIds(inquiry.ai_matched_faq_ids_json);

  useEffect(() => {
    let cancelled = false;
    if (hasAnswer && !inquiry.answer_read_at) {
      markInquiryAnswerRead(inquiry.id)
        .then(() => {
          if (cancelled) return;
          onReadMarked?.(inquiry.id);
          broadcastNotificationsChanged();
        })
        .catch(() => {});
    } else {
      markInquiryViewed(inquiry.id).catch(() => {});
    }
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inquiry.id]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="text-base font-bold text-slate-800">{t("p2.support.inquiryDetailTitle")}</h2>
          <button onClick={onClose} aria-label={t("common.close")} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-slate-500">{t("p2.support.inquiryNumber")} {shortId(inquiry.id)}</span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${INQUIRY_STATUS_TONE[inquiry.status] || "bg-slate-100 text-slate-600"}`}>
              {INQUIRY_STATUS_LABELS[inquiry.status] || inquiry.status}
            </span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{INQUIRY_CATEGORY_LABELS[inquiry.category] || inquiry.category}</span>
            {inquiry.language_code && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-600">{getLanguageLabel(inquiry.language_code)}</span>}
          </div>
          <p className="text-xs text-slate-400">{t("p2.support.registeredDate")} {formatDate(inquiry.created_date)}{inquiry.updated_date && inquiry.updated_date !== inquiry.created_date ? ` · ${t("p2.support.modifiedDate")} ${formatDate(inquiry.updated_date)}` : ""}</p>

          <div className="rounded-xl bg-slate-50 p-3">
            <p className="font-bold text-slate-800">{inquiry.subject}</p>
            <p className="mt-2 whitespace-pre-wrap break-words text-slate-700">{inquiry.message}</p>
          </div>

          {isChatbot && (
            <div className="rounded-xl bg-purple-50 p-3">
              <p className="font-medium text-purple-600">{t("p2.support.aiAnswerLabel", { confidence: aiConfidenceLabel(inquiry.ai_confidence, t) })}</p>
              {inquiry.ai_answer ? (
                <p className="mt-1 whitespace-pre-wrap break-words text-slate-700">{inquiry.ai_answer}</p>
              ) : (
                <p className="mt-1 text-slate-400">{t("p2.support.aiNoAnswer")}</p>
              )}
              {faqIds.length > 0 && (
                <p className="mt-2 text-xs text-slate-400">{t("p2.support.linkedFaqCount", { count: faqIds.length })}</p>
              )}
            </div>
          )}

          <div className="border-t border-slate-200 pt-3">
            {hasAnswer ? (
              <div className="rounded-xl bg-emerald-50 p-3">
                <p className="mb-1 font-bold text-emerald-700">{t("p2.support.adminAnswerLabel")}</p>
                <p className="whitespace-pre-wrap break-words text-slate-700">{inquiry.admin_answer}</p>
                {inquiry.answered_at && <p className="mt-2 text-xs text-slate-400">{t("p2.support.answerDate")} {formatDate(inquiry.answered_at)}</p>}
                {inquiry.admin_answer_translated && (
                  <div className="mt-3 border-t border-emerald-200 pt-2">
                    <p className="mb-1 text-xs font-medium text-emerald-700">{t("p2.support.originalLangAnswer")}</p>
                    <p className="whitespace-pre-wrap break-words text-slate-700">{inquiry.admin_answer_translated}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-amber-50 p-3 text-center">
                <p className="text-sm text-amber-700">{t("p2.support.adminReviewing")}</p>
                <p className="mt-1 text-xs text-amber-600">{t("p2.support.adminReviewingDesc")}</p>
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-slate-200 p-3">
          <Button variant="outline" onClick={onClose} className="h-11 w-full">{t("p2.support.close")}</Button>
        </div>
      </div>
    </div>
  );
}