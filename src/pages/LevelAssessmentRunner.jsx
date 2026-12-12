import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import AssessmentHeader from "@/components/level-assessment/AssessmentHeader";
import AssessmentQuestionRenderer from "@/components/level-assessment/AssessmentQuestionRenderer";
import AssessmentEmptyState from "@/components/level-assessment/AssessmentEmptyState";
import { loadAssessmentQuestions } from "@/services/levelAssessmentQuestionSource";
import {
  START_LEVEL_CODE,
  DEFAULT_QUESTIONS_PER_PROBE,
} from "@/lib/levelAssessmentConfig";

/**
 * 레벨테스트 실행 화면 구조.
 * 현재는 문제 공급자가 configured: false이므로 빈 상태만 표시.
 * 답변 저장, 단계 이동, 테스트 완료 처리는 아직 연결하지 않음.
 */
export default function LevelAssessmentRunner() {
  const navigate = useNavigate();

  const [currentProbeLevelCode] = useState(START_LEVEL_CODE);
  const [questions, setQuestions] = useState([]);
  const [configured, setConfigured] = useState(null);

  const loadQuestions = useCallback(async () => {
    const result = await loadAssessmentQuestions({
      probeLevelCode: currentProbeLevelCode,
      gameTypes: [],
      count: DEFAULT_QUESTIONS_PER_PROBE,
    });
    setConfigured(result.configured);
    setQuestions(result.questions || []);
  }, [currentProbeLevelCode]);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  const handleExit = () => {
    navigate("/level-test");
  };

  const hasQuestions = configured === true && questions.length > 0;
  const currentQuestion = hasQuestions ? questions[0] : null;

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />
      <AssessmentHeader
        currentProbeLevelCode={currentProbeLevelCode}
        currentQuestionIndex={0}
        totalQuestionsInStage={hasQuestions ? questions.length : 0}
        totalAnsweredCount={0}
        totalQuestionCount={hasQuestions ? questions.length : 0}
        onExit={handleExit}
      />

      <div className="mx-auto max-w-3xl px-4 py-6 md:py-10">
        {hasQuestions ? (
          <AssessmentQuestionRenderer question={currentQuestion} />
        ) : (
          <AssessmentEmptyState />
        )}
      </div>
    </div>
  );
}