import React, { useEffect, useMemo, useState } from "react";
import { Loader2, Bug, Image as ImageIcon, MessageSquare } from "lucide-react";
import { useMyBugReports } from "@/hooks/useMyBugReports";
import { getMyBugReport } from "@/services/bugReportService";
import { BUG_CATEGORY_LABELS } from "@/lib/faqLanguages";
import { BUG_STATUS_FILTERS, getBugStatusLabel, getBugStatusTone, normalizeBugStatus, shortBugId, parseImageUrls } from "@/lib/bugReportUtils";
import BugReportDetail from "@/components/student/BugReportDetail";
import { useI18n } from "@/i18n/I18nContext";

export default function MyBugReports({ autoOpenReportId = "", onOpenWrite }) {
  const { t } = useI18n();
  const { items, loading, error, refetch } = useMyBugReports();
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(false);

  const visible = useMemo(() => {
    let list = items;
    if (filter !== "all") list = list.filter((x) => normalizeBugStatus(x.status) === filter);
    return list;
  }, [items, filter]);

  const openDetail = async (id) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailError(false);
    try {
      const res = await getMyBugReport(id);
      if (!res?.ok || !res.item) { setDetailError(true); return; }
      setSelected(res.item);
    } catch {
      setDetailError(true);
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (!autoOpenReportId) return;
    openDetail(autoOpenReportId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenReportId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {BUG_STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setFilter(f.value)}
              className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
                filter === f.value ? "bg-blue-600 text-white" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onOpenWrite}
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-red-500 px-4 text-sm font-bold text-white hover:bg-red-600"
        >
          <Bug className="h-4 w-4" />{t("bugReport.writeButton")}
        </button>
      </div>

      {loading ? (
        <div className="flex flex-col items-center py-12"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
      ) : error ? (
        <p className="py-12 text-center text-sm text-red-500">{t("bugReport.loadFail")}</p>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
          <Bug className="h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-medium text-slate-500">{t("bugReport.empty")}</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {visible.map((row) => {
            const imgs = parseImageUrls(row.image_urls_json || (Array.isArray(row.image_urls) ? JSON.stringify(row.image_urls) : ""));
            const hasAnswer = !!(row.public_answer || row.resolution_summary || row.closed_reason);
            const st = normalizeBugStatus(row.status);
            return (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={() => openDetail(row.id)}
                  className="w-full rounded-2xl border border-slate-200 bg-white p-4 text-start transition hover:border-red-300"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-slate-400">{t("bugReport.reportNumber")} {shortBugId(row.id)}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${getBugStatusTone(st)}`}>{getBugStatusLabel(st)}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{BUG_CATEGORY_LABELS[row.category] || row.category}</span>
                    {imgs.length > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-xs text-slate-400"><ImageIcon className="h-3 w-3" />{imgs.length}</span>
                    )}
                    {hasAnswer && (
                      <span className="inline-flex items-center gap-0.5 text-xs text-emerald-600"><MessageSquare className="h-3 w-3" />{t("bugReport.hasAnswer")}</span>
                    )}
                  </div>
                  <p className="mt-1.5 break-words font-bold text-slate-800">{row.title}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {t("bugReport.reportDate")} {row.created_date ? new Date(row.created_date).toLocaleString("ko-KR") : "-"}
                    {row.updated_date && row.updated_date !== row.created_date ? ` · ${t("bugReport.modified")} ${new Date(row.updated_date).toLocaleString("ko-KR")}` : ""}
                  </p>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <BugReportDetail
        open={detailOpen}
        onOpenChange={(o) => { setDetailOpen(o); if (!o) { setSelected(null); setDetailError(false); refetch(); } }}
        bug={selected}
        loading={detailLoading}
        error={detailError}
        onResolvedAction={() => refetch()}
      />
    </div>
  );
}