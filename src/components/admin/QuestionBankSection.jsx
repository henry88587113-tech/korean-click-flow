import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, CheckCircle2, FileWarning, ShieldAlert } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import QuestionCsvUploadPanel from "@/components/admin/question-bank/QuestionCsvUploadPanel";
import VerbTypingCsvPreview from "@/components/admin/question-bank/VerbTypingCsvPreview";
import VerbTypingSampleImportPanel from "@/components/admin/question-bank/VerbTypingSampleImportPanel";
import VerbTypingFullCsvUploadPanel from "@/components/admin/question-bank/VerbTypingFullCsvUploadPanel";
import SentenceOrderZipUploadPanel from "@/components/admin/question-bank/SentenceOrderZipUploadPanel";
import ImageWordBatchPanel from "@/components/admin/image-word/ImageWordBatchPanel";
import ImageWordPanelErrorBoundary from "@/components/admin/image-word/ImageWordPanelErrorBoundary";
import ImageWordV5ReviewPanel from "@/components/admin/image-word/ImageWordV5ReviewPanel";
import QuestionMaterialBatchTable from "@/components/admin/question-bank/QuestionMaterialBatchTable";
import QuestionPreviewDialog from "@/components/admin/question-bank/QuestionPreviewDialog";
import QuestionManagementDialog from "@/components/admin/question-bank/QuestionManagementDialog";
import { manageQuestionMaterial } from "@/services/questionMaterialService";
import { toast } from "sonner";
import QuestionIssueManagementPanel from "@/components/admin/QuestionIssueManagementPanel";

const flow = [
  "CSV 업로드",
  "형식 검사",
  "오류 문제 격리",
  "미리보기",
  "관리자 승인",
  "게임 적용",
];

export default function QuestionBankSection() {
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionBatchCode, setActionBatchCode] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [managementBatch, setManagementBatch] = useState(null);

  const loadBatches = useCallback(async () => {
    setLoading(true);
    try {
      const result = await manageQuestionMaterial("list");
      if (!result?.ok) throw new Error(result?.error || "list_failed");
      setBatches(Array.isArray(result.batches) ? result.batches : []);
    } catch (error) {
      toast.error(`교재 목록을 불러오지 못했습니다: ${error?.message || "오류"}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  const summary = useMemo(() => ({
    active: batches.filter((batch) => batch.status === "active").length,
    draft: batches.filter((batch) => batch.status === "draft").length,
    inactive: batches.filter((batch) => ["inactive", "replaced"].includes(batch.status)).length,
    failed: batches.filter((batch) => batch.status === "failed").length,
  }), [batches]);

  const handleAction = async (operation, batchCode) => {
    setActionBatchCode(batchCode);
    try {
      const result = await manageQuestionMaterial(operation, batchCode);
      if (!result?.ok) throw new Error(result?.error || `${operation}_failed`);
      toast.success(operation === "activate" ? "교재를 승인하고 게임에 적용했습니다." : "교재를 게임 출제에서 제외했습니다.");
      await loadBatches();
    } catch (error) {
      toast.error(`처리에 실패했습니다: ${error?.message || "오류"}`);
    } finally {
      setActionBatchCode("");
    }
  };

  const handlePreview = async (batchCode) => {
    setPreviewOpen(true);
    setPreviewLoading(true);
    setPreviewData(null);
    try {
      const result = await manageQuestionMaterial("preview", batchCode);
      if (!result?.ok) throw new Error(result?.error || "preview_failed");
      setPreviewData(result);
    } catch (error) {
      toast.error(`미리보기를 불러오지 못했습니다: ${error?.message || "오류"}`);
      setPreviewOpen(false);
    } finally {
      setPreviewLoading(false);
    }
  };

  const cards = [
    { label: "활성 교재", value: summary.active, icon: CheckCircle2, tone: "text-emerald-600" },
    { label: "승인 대기", value: summary.draft, icon: BookOpen, tone: "text-amber-600" },
    { label: "비활성·교체", value: summary.inactive, icon: BookOpen, tone: "text-slate-500" },
    { label: "오류 파일", value: summary.failed, icon: FileWarning, tone: "text-red-600" },
  ];

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-800">
          <BookOpen className="h-5 w-5 text-blue-600" />
          문제은행·교재 업로드
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <QuestionIssueManagementPanel />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-4">
                <Icon className={`h-5 w-5 ${card.tone}`} />
                <p className="mt-2 text-xs font-medium text-slate-500">{card.label}</p>
                <p className="mt-1 text-2xl font-bold text-slate-800">{card.value}</p>
              </div>
            );
          })}
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
          <h3 className="text-sm font-bold text-slate-700">CSV 업로드 안전 흐름</h3>
          <ol className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {flow.map((step, index) => (
              <li key={step} className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">{index + 1}</span>
                <span className="text-xs font-medium text-slate-700">{step}</span>
                {index < flow.length - 1 && <span className="text-slate-300">→</span>}
              </li>
            ))}
          </ol>
          <div className="mt-5 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <p className="text-sm font-semibold text-red-700">오류 파일과 승인 전 초안은 게임에 절대 사용하지 않습니다.</p>
          </div>
        </div>

        <QuestionCsvUploadPanel onImported={loadBatches} />
        <VerbTypingCsvPreview />
        <VerbTypingSampleImportPanel />
        <VerbTypingFullCsvUploadPanel existingBatches={batches} />
        <SentenceOrderZipUploadPanel onImported={loadBatches} />
        <div className="notranslate" translate="no">
          <ImageWordPanelErrorBoundary>
            <ImageWordBatchPanel onImported={loadBatches} />
          </ImageWordPanelErrorBoundary>
        </div>
        <div className="notranslate" translate="no">
          <ImageWordPanelErrorBoundary>
            <ImageWordV5ReviewPanel />
          </ImageWordPanelErrorBoundary>
        </div>
        <QuestionMaterialBatchTable
          batches={batches}
          loading={loading}
          actionBatchCode={actionBatchCode}
          onRefresh={loadBatches}
          onPreview={handlePreview}
          onActivate={(batchCode) => handleAction("activate", batchCode)}
          onDeactivate={(batchCode) => handleAction("deactivate", batchCode)}
          onManage={(batch) => setManagementBatch(batch)}
        />
        <QuestionPreviewDialog
          open={previewOpen}
          onOpenChange={setPreviewOpen}
          loading={previewLoading}
          data={previewData}
        />
        <QuestionManagementDialog
          open={Boolean(managementBatch)}
          onOpenChange={(v) => { if (!v) setManagementBatch(null); }}
          batch={managementBatch}
        />
      </CardContent>
    </Card>
  );
}