import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { ShieldCheck, ShieldAlert, Loader2, Search, FileText } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";

/**
 * 공개 진위 확인 페이지(비인증).
 * /verify/student-card/:code  → verifyStudentCard
 * /verify/certificate/:code   → verifyCertificate
 * 개인정보 과다 노출 금지: 이름 일부 마스킹, 발급 정보만 표시.
 */
export default function VerifyPage({ kind }) {
  const { code } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const fn = kind === "student-card" ? "verifyStudentCard" : "verifyCertificate";
        const res = await base44.functions.invoke(fn, { code: code || "" });
        if (active) setData(res?.data || res || null);
      } catch {
        if (active) setData({ valid: false, reason: "error" });
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [code, kind]);

  const isCert = kind === "certificate";

  const fetchDetail = async () => {
    setDetailLoading(true);
    setDetailError("");
    setDetail(null);
    try {
      const res = await base44.functions.invoke("verifyCertificate", { code: code || "", detail: true });
      const d = res?.data || res;
      if (d?.detail) setDetail(d);
      else setDetailError(
        d?.reason === "forbidden" ? "본인 수료증만 상세 성적표를 조회할 수 있습니다."
        : d?.reason === "login_required" ? "로그인이 필요합니다."
        : d?.reason === "revoked_no_detail" ? "취소된 수료증은 상세 성적표를 조회할 수 없습니다."
        : "상세 조회에 실패했습니다."
      );
    } catch {
      setDetailError("상세 조회 권한이 없거나 로그인이 필요합니다.");
    } finally {
      setDetailLoading(false);
    }
  };

  const typeLabel = kind === "student-card" ? "학생증" : "수료증";

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-white text-sm font-bold">말</span>
            <span className="text-lg font-bold text-slate-800">말문<span className="text-blue-600">클릭</span></span>
          </Link>
          <span className="text-sm font-semibold text-slate-500">진위 확인</span>
        </div>
      </header>

      <div className="mx-auto max-w-2xl px-4 py-10">
        <div className="mb-6 flex items-center gap-2 text-slate-600">
          <Search className="h-5 w-5" />
          <h1 className="text-xl font-bold text-slate-800">{typeLabel} 진위 확인</h1>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
          </div>
        ) : data?.valid ? (
          <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50">
                <ShieldCheck className="h-7 w-7 text-emerald-600" />
              </div>
              <div>
                <div className="text-lg font-bold text-emerald-700">유효한 {typeLabel}입니다</div>
                <div className="text-sm text-slate-500">코리언클릭 국제교육원 발급</div>
              </div>
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <Info label="발급 종류" value={typeLabel} />
              <Info label="수료자/소유자" value={data.holder_name_masked} />
              {data.english_name_masked && <Info label="영문 이름" value={data.english_name_masked} />}
              {data.course_name && <Info label="과정명" value={data.course_name} />}
              {data.grade && <Info label="등급" value={data.grade} />}
              {data.level_label && <Info label="레벨" value={data.level_label} />}
              {data.card_serial && <Info label="학생증 번호" value={data.card_serial} />}
              {data.certificate_number && <Info label="발급번호" value={data.certificate_number} />}
              <Info label="발급일" value={fmt(data.issued_at)} />
              {data.expires_at && <Info label="만료일" value={fmt(data.expires_at)} />}
              {data.nationality_label && <Info label="국가" value={data.nationality_label} />}
              <Info label="발급기관" value={data.issuer || "코리언클릭 국제교육원"} />
              {isCert && data.total_learning_minutes != null && <Info label="총 학습시간" value={`${data.total_learning_minutes}분`} />}
              {isCert && data.completed_games != null && <Info label="완료 게임" value={`${data.completed_games}회`} />}
              {isCert && data.completed_questions != null && <Info label="완료 문제" value={`${data.completed_questions}개`} />}
              {isCert && data.avg_accuracy != null && <Info label="평균 정확도" value={`${Number(data.avg_accuracy).toFixed(1)}%`} />}
              {isCert && data.representative_results?.level && <Info label="학습 레벨" value={data.representative_results.level} />}
            </dl>
            {isCert && data.valid && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs text-slate-500">본인 수료증은 상세 성적표를 확인할 수 있습니다.</div>
                  <Button size="sm" variant="outline" className="h-9 min-h-[40px]" disabled={detailLoading} onClick={fetchDetail}>
                    {detailLoading ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <FileText className="mr-1 h-4 w-4" />}
                    상세 성적표 보기
                  </Button>
                </div>
                {detailError && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{detailError}</p>}
                {detail && (
                  <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/40 p-4 text-sm">
                    <div className="mb-2 font-semibold text-slate-800">상세 성적표 (발급 당시 기준)</div>
                    <dl className="grid grid-cols-2 gap-2 text-xs">
                      <Info label="수료자" value={detail.holder_name} />
                      {detail.english_name && <Info label="영문 이름" value={detail.english_name} />}
                      {detail.education_period && <Info label="교육기간" value={detail.education_period} />}
                      {detail.nationality_label && <Info label="국가" value={detail.nationality_label} />}
                      {detail.representative_results_detail?.learningDays != null && <Info label="학습일" value={`${detail.representative_results_detail.learningDays}일`} />}
                      {detail.representative_results_detail?.hasLevelAssessment != null && <Info label="레벨평가" value={detail.representative_results_detail.hasLevelAssessment ? "완료" : "미완료"} />}
                      {detail.representative_results_detail?.gameTypes?.length > 0 && <Info label="학습 게임 유형" value={detail.representative_results_detail.gameTypes.join(", ")} />}
                    </dl>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-red-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50">
                <ShieldAlert className="h-7 w-7 text-red-600" />
              </div>
              <div>
                <div className="text-lg font-bold text-red-700">유효하지 않은 {typeLabel}</div>
                <div className="text-sm text-slate-500">
                  {data?.reason === "not_found" ? "해당 코드의 발급 기록을 찾을 수 없습니다."
                    : data?.reason === "integrity_error" ? "검증 코드 무결성 오류: 관리자에게 문의하세요."
                    : data?.status === "revoked" ? "이 발급본은 취소/무효 처리되었습니다."
                    : data?.status === "expired" ? "이 발급본은 만료되었습니다."
                    : data?.status === "superseded" ? "이 발급본은 재발급으로 대체되었습니다."
                    : "진위 확인에 실패했습니다. 코드를 다시 확인해 주세요."}
                </div>
              </div>
            </div>
            {data?.certificate_number && <p className="mt-4 text-xs text-slate-400">발급번호 {data.certificate_number}</p>}
          </div>
        )}

        <p className="mt-6 text-center text-xs text-slate-400">
          본 페이지는 발급본의 진위만 확인하며, 추가 개인정보는 노출되지 않습니다.
        </p>
      </div>
    </div>
  );
}

function fmt(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function Info({ label, value }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 font-medium text-slate-800">{value || "—"}</dd>
    </div>
  );
}