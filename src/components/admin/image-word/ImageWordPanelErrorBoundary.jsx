import React from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * 이미지 단어 찾기 일괄 제작 패널 전용 에러 경계.
 * 링크 검사·AI 분석·검수 카드 렌더 중 예외가 발생해도 /admin 전체가 죽지 않도록 격리한다.
 */
export default class ImageWordPanelErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "", retryCount: 0 };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || "unknown" };
  }

  componentDidCatch(error, info) {
    // 운영 콘솔 확인용. 데이터 전송/로깅 API 호출은 수행하지 않는다.
    // eslint-disable-next-line no-console
    console.error("[ImageWordPanelErrorBoundary]", error, info);
  }

  handleReset = () => {
    this.setState((state) => ({ hasError: false, message: "", retryCount: state.retryCount + 1 }));
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="notranslate rounded-2xl border border-amber-200 bg-amber-50 p-6" translate="no">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-amber-800">이미지 단어 찾기 패널에서 오류가 발생했습니다.</h3>
              <p className="text-xs text-amber-700">
                링크 검사·AI 분석·검수 카드 렌더 중 예외가 발생해 이 패널만 안전하게 중단했습니다. 관리자 대시보드 다른 섹션은 정상 이용할 수 있습니다.
              </p>
              {this.state.message && (
                <p className="break-all text-[11px] text-amber-600">사유: {this.state.message}</p>
              )}
              <div className="flex gap-2">
                <Button type="button" size="sm" onClick={this.handleReset} className="rounded-lg bg-amber-600 hover:bg-amber-700">
                  패널 다시 로드
                </Button>
              </div>
            </div>
          </div>
        </div>
      );
    }
    return <React.Fragment key={this.state.retryCount}>{this.props.children}</React.Fragment>;
  }
}