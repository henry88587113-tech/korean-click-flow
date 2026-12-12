import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import VerbTypingGameRunner from "@/components/games/VerbTypingGameRunner";
import { AlertCircle, Loader2 } from "lucide-react";

const SAMPLE_BATCH_CODE = "verb_typing_korean_beginner__v1";

/**
 * 동사 타이핑 샘플 Preview (관리자 전용).
 * - AdminRoute(/preview/verb-typing-sample)에서만 접근.
 * - Import된 샘플 QuestionBank를 직접 조회(관리자 권한)하여 동일 러너로 실행.
 */
function parseQuestion(record) {
  let pub = {};
  let sec = {};
  try {
    pub = JSON.parse(record.public_payload_json || "{}");
  } catch {
    pub = {};
  }
  try {
    sec = JSON.parse(record.secret_answer_payload_json || "{}");
  } catch {
    sec = {};
  }
  return {
    question_code: record.question_code || "",
    verb_prompt: pub.verb_prompt || "",
    prompt_translation: pub.prompt_translation || "",
    verb_base: pub.verb_base || "",
    requested_form: pub.requested_form || "",
    answer_translation: pub.answer_translation || "",
    correct_answer: sec.correct_answer || "",
    accepted_answers: Array.isArray(sec.accepted_answers) ? sec.accepted_answers : [],
    source_batch_code: record.source_batch_code || "",
  };
}

export default function VerbTypingSamplePreview() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [rawQuestions, setRawQuestions] = useState([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const records = await base44.entities.QuestionBank.filter(
          { source_batch_code: SAMPLE_BATCH_CODE, game_type: "verb_typing", status: "draft" },
          "question_code",
          50
        );
        if (!alive) return;
        const parsed = (records || []).map(parseQuestion).filter((q) => q.correct_answer);
        if (parsed.length === 0) {
          setLoadError("동사 타이핑 샘플 문제를 찾을 수 없습니다. Import를 먼저 실행하세요.");
        }
        setRawQuestions(parsed);
      } catch (e) {
        if (!alive) return;
        setLoadError(e?.message || "문제 로드 실패");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const questions = useMemo(() => rawQuestions.slice(0, 10), [rawQuestions]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-4">
        <div className="max-w-md rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
          <h2 className="mt-3 text-lg font-bold text-slate-800">문제 로드 실패</h2>
          <p className="mt-2 text-sm text-slate-600">{loadError}</p>
          <Link to="/admin" className="mt-5 inline-block">
            <Button variant="outline" className="rounded-xl">관리자로 돌아가기</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <VerbTypingGameRunner
      questions={questions}
      config={{
        title: "동사 타이핑 샘플 Preview",
        resultTitle: "동사 타이핑 샘플 결과",
        subtitle: "영어 뜻을 보고 한국어 동사를 입력하세요. (예: to go → 가다)",
        backLink: "/admin",
        backLabel: "관리자로 돌아가기",
        badgeText: "동사 타이핑(base)",
        footerNote: `game_type=verb_typing · korean · beginner · base · Import된 QuestionSet 1개 / QuestionBank ${questions.length}개 사용`,
      }}
    />
  );
}