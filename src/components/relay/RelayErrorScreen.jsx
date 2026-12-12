import React from "react";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

const ERROR_MESSAGES = {
  relay_plan_load_failed: "릴레이 문제를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
  relay_plan_invalid: "릴레이 문제 구성이 올바르지 않습니다.",
  relay_questions_insufficient: "선택한 게임에 문제가 부족해 릴레이를 시작할 수 없습니다.",
  unauthenticated: "릴레이 게임은 로그인 후 이용할 수 있습니다.",
  wrong_sentence_intermediate_only: "맞는 문장·틀린 문장 찾기 릴레이는 중급에서 이용할 수 있습니다.",
  internal_error: "릴레이 문제를 준비하는 중 서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
  relay_game_result_invalid: "게임 결과가 올바르지 않아 릴레이를 중단했습니다.",
  relay_runner_unsupported_game: "지원하지 않는 게임이 포함되어 있습니다.",
  relay_runner_unexpected_error: "릴레이 실행 중 예기치 못한 오류가 발생했습니다.",
};

export default function RelayErrorScreen({ errorCode, shortages, onRetry, onExit }) {
  const message = ERROR_MESSAGES[errorCode] || ERROR_MESSAGES.relay_runner_unexpected_error;
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
        <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
        <h2 className="mt-4 text-xl font-bold text-slate-800">릴레이를 계속할 수 없습니다</h2>
        <p className="mt-2 break-keep text-sm text-slate-600">{message}</p>
        {Array.isArray(shortages) && shortages.length > 0 && (
          <ul className="mt-3 space-y-1 text-xs text-slate-500">
            {shortages.map((s, i) => (
              <li key={`${s.game_type}-${i}`}>
                {s.game_type}: 필요 {s.requested_count}문제 / 가능 {s.available_count}문제
              </li>
            ))}
          </ul>
        )}
        <div className="mt-6 flex justify-center gap-3">
          <Button variant="outline" onClick={onRetry}>다시 시도</Button>
          <Button variant="ghost" onClick={onExit}>설정 화면으로 돌아가기</Button>
        </div>
      </div>
    </div>
  );
}