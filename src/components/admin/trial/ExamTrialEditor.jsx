import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Loader2, Save, TriangleAlert } from "lucide-react";
import { toast } from "@/components/ui/use-toast";
import { saveExamTrialSet } from "@/services/examTrialService";

function ReadyRow({ ok, label }) {
  return (
    <li className="inline-flex items-center gap-1.5">
      {ok ? (
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
      ) : (
        <TriangleAlert className="h-3.5 w-3.5 text-amber-500" />
      )}
      <span className={ok ? "text-slate-600" : "text-amber-600"}>{label}</span>
    </li>
  );
}

// 관리자: 시험별 무료 체험 공개 허용.
// 체험은 별도 문항을 입력하지 않고 '그 시험의 실제 문제지 + 정답 CSV(ExamQuestion)'를 그대로 사용하므로,
// 여기서는 공개 여부와 안내 문구만 관리한다. 기존 5문항 데이터는 서버에서 보존된다.
export default function ExamTrialEditor({ exam, trial, onSaved }) {
  const [active, setActive] = useState(false);
  const [introText, setIntroText] = useState("");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState([]);

  useEffect(() => {
    setActive(trial?.active === true);
    setIntroText(trial?.intro_text || "");
    setErrors([]);
  }, [exam?.id, trial]);

  const handleSave = async () => {
    if (!exam?.id) return;
    setSaving(true);
    setErrors([]);
    try {
      const res = await saveExamTrialSet({ examId: exam.id, active, introText });
      if (!res?.ok) {
        setErrors(res?.errors?.length ? res.errors : [{ index: null, message: res?.error }]);
        return;
      }
      toast({ title: "무료 체험 설정을 저장했습니다." });
      onSaved?.();
    } finally {
      setSaving(false);
    }
  };

  const questionCount = Number(trial?.question_count) || 0;
  const eligible = trial?.eligible === true;
  const hasPaper = trial?.has_paper === true;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="h-4 w-4 accent-blue-600"
          />
          비회원 무료 체험 공개
        </label>
        <p className="mt-1 text-xs text-slate-500">
          공개하면 소개 페이지에 무료 체험 버튼이 표시되고, 비회원이 이 시험의 실제 문제지·답안지로 전체
          문항을 1회 응시할 수 있습니다. 공개(published) 일반 시험에서만 실제로 동작합니다.
        </p>
        <div className="mt-3">
          <label className="text-xs font-semibold text-slate-600">안내 문구 (선택)</label>
          <Input
            value={introText}
            onChange={(e) => setIntroText(e.target.value)}
            placeholder="예: 실제 시험 문제지로 먼저 풀어 보고 점수를 확인해 보세요."
            className="mt-1 rounded-lg"
            maxLength={300}
          />
        </div>
      </div>

      <ul className="grid gap-1.5 rounded-xl border border-slate-200 bg-white p-4 text-xs sm:grid-cols-2">
        <ReadyRow ok={eligible} label={eligible ? "공개 일반 시험" : "공개되지 않았거나 레벨테스트"} />
        <ReadyRow
          ok={hasPaper}
          label={
            hasPaper
              ? `문제지 준비됨 (${trial?.has_webzine ? "웹진" : "PDF"})`
              : "문제지(웹진/PDF) 미등록"
          }
        />
        <ReadyRow
          ok={questionCount > 0}
          label={
            questionCount > 0
              ? `문항 ${questionCount}개 · 총점 ${Number(trial?.total_score) || 0}점`
              : "정답 CSV(문항) 미등록"
          }
        />
        <li className="inline-flex items-center gap-1.5 text-slate-500">
          <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-500">
            체험 방식
          </Badge>
          실제 문제지 + 기존 정답 CSV (별도 체험 문항 입력 없음)
        </li>
      </ul>

      <p className="text-[11px] text-slate-500">
        체험 문항·정답은 시험 관리의 문제지/정답 CSV 설정을 그대로 사용합니다. 채점 결과는 정식 응시
        기록·회원 학습 통계와 분리되며, 비회원은 같은 시험을 1회만 체험할 수 있습니다.
      </p>

      {errors.length ? (
        <ul className="space-y-1 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-600">
          {errors.map((err, i) => (
            <li key={i}>{err.message}</li>
          ))}
        </ul>
      ) : null}

      <div className="flex justify-end">
        <Button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="rounded-xl bg-blue-600 text-white hover:bg-blue-700"
        >
          {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
          체험 설정 저장
        </Button>
      </div>
    </div>
  );
}