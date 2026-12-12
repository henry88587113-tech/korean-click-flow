import React from "react";
import RelayErrorScreen from "@/components/relay/RelayErrorScreen";

/**
 * 개별 게임 러너 렌더링 중 예외가 발생하면 전체 화면이 흰색이 되지 않도록
 * 릴레이 오류 화면으로 전환한다.
 * 오류 스택·정답 데이터를 화면이나 console에 출력하지 않는다.
 */
export default class RelayGameErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    // 오류 스택·정답 데이터를 console에 출력하지 않는다.
  }

  render() {
    if (this.state.hasError) {
      return (
        <RelayErrorScreen
          errorCode="relay_runner_unexpected_error"
          onRetry={this.props.onRetry}
          onExit={this.props.onExit}
        />
      );
    }
    return this.props.children;
  }
}