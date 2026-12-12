import React from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { INITIAL_CONSONANT_AI_PILOT_ENABLED } from "./pilotConfig";
import InitialConsonantAIGameRunner from "./InitialConsonantAIGameRunner";
import { FlaskConical, ArrowLeft } from "lucide-react";

export default function InitialConsonantAIPilotPage() {
  if (!INITIAL_CONSONANT_AI_PILOT_ENABLED) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <FlaskConical className="mx-auto h-10 w-10 text-slate-400" />
          <h1 className="mt-4 text-xl font-bold text-slate-700">초성 AI 게임 파일럿 비활성</h1>
          <p className="mt-2 text-sm text-slate-500">현재 이 파일럿은 실행할 수 없습니다.</p>
          <Link to="/" className="mt-6 inline-block">
            <Button variant="outline" className="rounded-xl">
              <ArrowLeft className="mr-1 h-4 w-4" /> 홈으로
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return <InitialConsonantAIGameRunner />;
}