import React from "react";
import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";

// 오류 안내 문구 — ko/en. 다른 언어는 en으로 fallback(기존 i18n 정책 준수).
const M = {
  ko: {
    title: "설문 페이지를 불러오는 중 문제가 발생했습니다.",
    desc: "새로고침하거나 다시 시도해주세요. 문제가 계속되면 게임을 이용하실 수 있어요.",
    retry: "다시 시도",
    backToGames: "게임으로 돌아가기",
  },
  en: {
    title: "Something went wrong while loading the survey.",
    desc: "Please refresh and try again. You can still play games in the meantime.",
    retry: "Try again",
    backToGames: "Back to games",
  },
};

function SurveyErrorFallbackView() {
  const { lang } = useI18n();
  const t = lang === "ko" ? M.ko : M.en;
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <AlertTriangle className="mx-auto h-12 w-12 text-amber-500" />
        <h1 className="mt-4 text-xl font-bold text-slate-800">{t.title}</h1>
        <p className="mt-2 text-sm text-slate-500">{t.desc}</p>
        <div className="mt-6 flex justify-center gap-2">
          <Button onClick={() => window.location.reload()} className="rounded-xl bg-blue-600 hover:bg-blue-700">
            {t.retry}
          </Button>
          <Link to="/games">
            <Button variant="outline" className="rounded-xl">{t.backToGames}</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}

/**
 * 설문 페이지 전용 Error Boundary.
 * SurveyPage 렌더/이벤트 핸들러에서 예상치 못한 runtime exception이 발생해도
 * 흰 화면(전체 트리 크래시) 대신 안내 문구 + 재시도/게임 이동 버튼을 보여준다.
 * 범위는 설문 라우트로 한정한다(다른 페이지·게임 로직에는 영향 없음).
 */
export default class SurveyErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    // 운영 로그 확인용 — 분석 시스템이나 UI에는 개인정보를 남기지 않는다
    console.error("[SurveyErrorBoundary]", error);
  }

  render() {
    if (this.state.hasError) {
      return <SurveyErrorFallbackView />;
    }
    return this.props.children;
  }
}