import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Loader2,
  PlayCircle,
  ShieldCheck,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/AuthContext";
import {
  VERB_TYPING_SAMPLE_FILE_NAME,
  VERB_TYPING_SAMPLE_ROWS,
} from "@/lib/verbTypingSampleData";
import { importVerbTypingSample } from "@/services/verbTypingSampleService";
import { toast } from "sonner";

/**
 * 동사 타이핑 한국어 초급 샘플 Import 패널.
 * - Dry Run 미리보기(생성 예정 수·중복·오류·material_code·content_hash)를 먼저 보여준다.
 * - 실제 Import 버튼은 관리자만 노출되며, 확인 모달을 거쳐 실행된다.
 * - 이 단계에서는 실제 Import를 실행하지 않는다(버튼은 동작하도록 구현만).
 */
export default function VerbTypingSampleImportPanel() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [dryRunLoading, setDryRunLoading] = useState(false);
  const [dryResult, setDryResult] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  const runDryRun = async () => {
    setDryRunLoading(true);
    setImportResult(null);
    try {
      const res = await importVerbTypingSample({
        dryRun: true,
        fileName: VERB_TYPING_SAMPLE_FILE_NAME,
        rows: VERB_TYPING_SAMPLE_ROWS,
      });
      const data = res?.data ?? res;
      if (!data?.ok) {
        toast.error(`Dry Run 실패: ${data?.error || "unknown"}`);
      }
      setDryResult(data);
    } catch (error) {
      toast.error(`Dry Run 실패: ${error?.message || "unknown"}`);
    } finally {
      setDryRunLoading(false);
    }
  };

  const runImport = async () => {
    setImporting(true);
    setImportResult(null);
    try {
      const res = await importVerbTypingSample({
        dryRun: false,
        fileName: VERB_TYPING_SAMPLE_FILE_NAME,
        rows: VERB_TYPING_SAMPLE_ROWS,
      });
      const data = res?.data ?? res;
      setImportResult(data);
      if (data?.ok) {
        toast.success(data?.skipped ? "이미 등록된 샘플(중복 skip)" : "샘플 Import 완료");
      } else {
        toast.error(`Import 실패: ${data?.error || "unknown"}`);
      }
    } catch (error) {
      toast.error(`Import 실패: ${error?.message || "unknown"}`);
    } finally {
      setImporting(false);
      setConfirmOpen(false);
    }
  };

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-800">
          <Database className="h-5 w-5 text-blue-600" />
          동사 타이핑 한국어 초급 샘플 Import
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4 text-sm text-slate-600">
          <p className="font-semibold text-slate-800">대상 샘플</p>
          <p className="mt-1">
            verb_typing · korean · beginner · base · 10문항. 기존 일반 typing 게임 데이터와 섞지 않으며, 기존 beginnerTypingPool은 수정하지 않습니다.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="rounded-xl"
            disabled={dryRunLoading}
            onClick={runDryRun}
          >
            {dryRunLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlayCircle className="mr-2 h-4 w-4" />}
            Dry Run 미리보기
          </Button>

          {isAdmin ? (
            <Button
              type="button"
              className="rounded-xl bg-blue-600 hover:bg-blue-700"
              disabled={!dryResult?.ok || dryResult?.duplicateCount > 0 || importing}
              onClick={() => setConfirmOpen(true)}
            >
              실제 Import (관리자)
            </Button>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-medium text-slate-500">
              <ShieldCheck className="h-4 w-4" /> 실제 Import는 관리자만 가능합니다
            </span>
          )}
        </div>

        {dryResult && (
          <div className="rounded-2xl border border-slate-200 p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-slate-800">Dry Run 결과</p>
              {dryResult.ok ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> 검사 통과
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                  <AlertTriangle className="h-4 w-4" /> 오류 {dryResult.errorRows || dryResult.errors?.length || 0}
                </span>
              )}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
              <Stat label="생성 예정 QuestionBank" value={dryResult.counts?.questionBank ?? "-"} />
              <Stat label="생성 예정 QuestionSet" value={dryResult.counts?.questionSet ?? "-"} />
              <Stat label="생성 예정 Batch" value={dryResult.counts?.batch ?? "-"} />
              <Stat label="중복 예상" value={dryResult.duplicateCount ?? 0} tone={dryResult.duplicateCount > 0 ? "amber" : "slate"} />
              <Stat label="오류 행 수" value={dryResult.errorRows ?? 0} tone={(dryResult.errorRows ?? 0) > 0 ? "red" : "slate"} />
              <Stat label="총 행 수" value={dryResult.totalRows ?? "-"} />
            </div>

            <dl className="mt-4 space-y-1 text-xs text-slate-600">
              <div><dt className="inline font-semibold text-slate-700">material_code: </dt><dd className="inline">{dryResult.materialCode}</dd></div>
              <div><dt className="inline font-semibold text-slate-700">content_hash: </dt><dd className="inline break-all">{dryResult.contentHash}</dd></div>
              <div><dt className="inline font-semibold text-slate-700">question_set_code: </dt><dd className="inline">{dryResult.questionSetCode}</dd></div>
              <div><dt className="inline font-semibold text-slate-700">max_score: </dt><dd className="inline">{dryResult.maxScore}</dd></div>
              <div><dt className="inline font-semibold text-slate-700">scoring_policy: </dt><dd className="inline">{dryResult.scoringPolicy}</dd></div>
            </dl>

            {dryResult.duplicateCount > 0 && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  이미 같은 material_code 또는 content_hash가 등록되어 있습니다. 실제 Import는 중복 생성하지 않고 멱등 skip 합니다({dryResult.duplicateReason}).
                </span>
              </div>
            )}

            {!dryResult.ok && Array.isArray(dryResult.errors) && dryResult.errors.length > 0 && (
              <ul className="mt-3 max-h-36 space-y-1 overflow-y-auto text-xs text-red-600">
                {dryResult.errors.slice(0, 30).map((e, i) => (
                  <li key={i}>{e.row ? `${e.row}행: ` : ""}{e.message}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {importResult && (
          <div className={`rounded-2xl border p-4 ${importResult.ok ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50"}`}>
            <p className={`text-sm font-bold ${importResult.ok ? "text-emerald-700" : "text-red-700"}`}>
              {importResult.ok ? (importResult.skipped ? "멱등 skip(중복)" : "Import 완료") : "Import 실패"}
            </p>
            {importResult.partial && (
              <p className="mt-1 text-xs text-red-600">
                부분 저장 상태 — QuestionBank {importResult.partial?.questionBankCreated ?? 0}건, QuestionSet {importResult.partial?.questionSetCreated ?? 0}건, Batch 상태 failed. 사유: {importResult.partial?.error}
              </p>
            )}
            {importResult.ok && !importResult.skipped && (
              <p className="mt-1 text-xs text-emerald-700">
                QuestionBank {importResult.summary?.questionBankCreated}건 · QuestionSet {importResult.summary?.questionSetCreated}건 · Batch {importResult.summary?.batchCode}
              </p>
            )}
          </div>
        )}

        <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>동사 타이핑 샘플 Import 확인</DialogTitle>
              <DialogDescription>
                한국어 초급 샘플 10문항을 QuestionBank·QuestionSet·QuestionMaterialBatch에 시험 등록합니다. 같은 material_code 또는 content_hash가 있으면 자동으로 중복 생성하지 않습니다. 계속하시겠습니까?
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={importing}>
                취소
              </Button>
              <Button className="bg-blue-600 hover:bg-blue-700" onClick={runImport} disabled={importing}>
                {importing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Import 실행
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}

function Stat({ label, value, tone }) {
  const text =
    tone === "red" ? "text-red-700" : tone === "amber" ? "text-amber-700" : "text-slate-800";
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 text-center">
      <p className={`text-xl font-bold ${text}`}>{value}</p>
      <p className="mt-0.5 text-xs text-slate-500">{label}</p>
    </div>
  );
}