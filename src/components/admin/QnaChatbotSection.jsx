import React, { useState, useMemo } from "react";
import {
  MessageSquare,
  Bot,
  Bug,
  BookOpen,
  Upload,
  Languages,
  BarChart3,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAdminQna } from "@/hooks/useAdminQna";
import QnaSummaryCards from "@/components/admin/qna/QnaSummaryCards";
import InquiryTab from "@/components/admin/qna/InquiryTab";
import AiUnresolvedTab from "@/components/admin/qna/AiUnresolvedTab";
import BugReportTab from "@/components/admin/qna/BugReportTab";
import FaqManagementTab from "@/components/admin/qna/FaqManagementTab";
import FaqCsvUploadTab from "@/components/admin/qna/FaqCsvUploadTab";
import TranslationTab from "@/components/admin/qna/TranslationTab";
import QnaStatsTab from "@/components/admin/qna/QnaStatsTab";

const TABS = [
  { key: "inquiries", label: "문의함", icon: MessageSquare },
  { key: "ai-unresolved", label: "AI 미해결", icon: Bot },
  { key: "bugs", label: "버그 신고", icon: Bug },
  { key: "faq", label: "FAQ 지식관리", icon: BookOpen },
  { key: "csv", label: "CSV 업로드", icon: Upload },
  { key: "translation", label: "번역 관리", icon: Languages },
  { key: "stats", label: "통계", icon: BarChart3 },
];

export default function QnaChatbotSection() {
  const [activeTab, setActiveTab] = useState("inquiries");
  const qna = useAdminQna();

  const badgeMap = useMemo(() => ({
    inquiries: qna.summary?.unansweredInquiries || 0,
    "ai-unresolved": qna.summary?.aiUnresolved || 0,
    bugs: qna.summary?.pendingBugs || 0,
  }), [qna.summary]);
  const recheckBadge = useMemo(() => qna.summary?.bugRecheck || 0, [qna.summary]);

  const renderTab = () => {
    switch (activeTab) {
      case "inquiries":
        return <InquiryTab inquiries={qna.inquiries} loading={qna.loading} onRefresh={qna.refetch} />;
      case "ai-unresolved":
        return <AiUnresolvedTab inquiries={qna.inquiries} loading={qna.loading} onRefresh={qna.refetch} />;
      case "bugs":
        return <BugReportTab bugs={qna.bugs} loading={qna.loading} onRefresh={qna.refetch} />;
      case "faq":
        return <FaqManagementTab faqs={qna.faqs} loading={qna.loading} onRefresh={qna.refetch} />;
      case "csv":
        return <FaqCsvUploadTab onImported={qna.refetch} />;
      case "translation":
        return <TranslationTab faqs={qna.faqs} loading={qna.loading} />;
      case "stats":
        return <QnaStatsTab summary={qna.summary} breakdown={qna.breakdown} loading={qna.loading} />;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-4">
      <QnaSummaryCards summary={qna.summary} loading={qna.loading} />
      <div className="flex items-center justify-between">
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            const badge = badgeMap[tab.key] || 0;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold whitespace-nowrap transition ${
                  isActive
                    ? "bg-blue-600 text-white shadow-sm"
                    : "border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
                {badge > 0 && (
                  <span className={`ml-0.5 rounded-full px-1.5 py-0.5 text-xs font-bold ${isActive ? "bg-white/20 text-white" : "bg-red-100 text-red-600"}`}>
                    {badge}
                  </span>
                )}
                {tab.key === "bugs" && recheckBadge > 0 && (
                  <span className={`ml-0.5 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-bold ${isActive ? "bg-white/20 text-white" : "bg-amber-100 text-amber-700"}`} title="재확인 요청">
                    <RefreshCw className="h-3 w-3" />{recheckBadge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <Button variant="outline" size="sm" onClick={qna.refetch} className="ml-2 shrink-0">
          <RefreshCw className="mr-1 h-4 w-4" />
          새로고침
        </Button>
      </div>
      {renderTab()}
    </div>
  );
}