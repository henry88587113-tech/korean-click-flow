import React from "react";
import { AlertTriangle } from "lucide-react";

export default class ImageWordTypingErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("ImageWordTyping runtime error", error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-7 text-center shadow-sm">
          <AlertTriangle className="mx-auto h-10 w-10 text-red-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-800">게임 화면을 다시 불러와 주세요</h1>
          <p className="mt-3 text-sm text-slate-600">
            입력 처리 중 화면 오류가 발생했습니다. 학습 데이터는 저장되기 전 상태입니다.
          </p>
          <button
            type="button"
            className="mt-6 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
            onClick={() => window.location.reload()}
          >
            다시 불러오기
          </button>
        </div>
      </div>
    );
  }
}
