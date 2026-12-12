import React from "react";
import { AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * 관리자 메뉴 컨텐츠 렌더 오류 경계.
 * 메뉴별 컴포넌트에서 예외가 발생해도 오른쪽 영역이 빈 화면으로 남지 않도록
 * 실제 오류 메시지와 다시 시도 버튼을 표시한다.
 */
export default class AdminSectionBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // 콘솔에서 원인 확인용 (사용자 데이터 미포함)
    console.error("[AdminSection] render error", error, info?.componentStack);
  }

  handleRetry = () => {
    this.setState({ error: null });
    if (typeof this.props.onRetry === "function") this.props.onRetry();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50 px-6 py-12 text-center">
        <AlertCircle className="h-9 w-9 text-red-400" />
        <p className="mt-3 text-sm font-semibold text-red-700">
          이 화면을 표시하는 중 오류가 발생했습니다.
        </p>
        <p className="mt-1 max-w-lg break-words text-xs text-red-500">
          {String(error?.message || error)}
        </p>
        <Button onClick={this.handleRetry} variant="outline" className="mt-4 h-10 rounded-xl px-5">
          <RotateCcw className="mr-2 h-4 w-4" />
          다시 시도
        </Button>
      </div>
    );
  }
}