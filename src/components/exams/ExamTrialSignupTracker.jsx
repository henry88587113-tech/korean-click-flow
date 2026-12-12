import { useEffect, useRef } from "react";
import { useAuth } from "@/lib/AuthContext";
import { markExamTrialSignup } from "@/services/examTrialService";
import { clearPendingTrialSignup, readPendingTrialSignup } from "@/lib/examTrial";

// 체험 후 가입·로그인한 회원을 전환으로 1회만 집계한다.
// 개인정보(이름·이메일)는 보내지 않고, 브라우저에 남은 익명 체험 표시만 사용한다.
export default function ExamTrialSignupTracker() {
  const { user, authChecked } = useAuth();
  const doneRef = useRef(false);

  useEffect(() => {
    if (!authChecked || !user || doneRef.current) return;
    const pending = readPendingTrialSignup();
    if (!pending) return;
    doneRef.current = true;
    markExamTrialSignup(pending.examId || "")
      .then(() => clearPendingTrialSignup())
      .catch(() => {
        doneRef.current = false;
      });
  }, [authChecked, user]);

  return null;
}