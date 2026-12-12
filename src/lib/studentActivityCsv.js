/**
 * 학생별 학습 활동 CSV 내보내기 (Phase 1, 클라이언트 생성).
 * - 신규 Backend 없이 브라우저에서 Blob 다운로드.
 * - 민감 정보 최소화: 이메일은 포함하되 그 외 식별자(userId 등)는 제외.
 * - 현재 필터 결과(rows)만 내보낸다.
 */
import { toDateKey } from "@/lib/achievementStats";

function csvEscape(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function stamp() {
  return toDateKey(new Date().toISOString(), "Asia/Seoul");
}

export function exportStudentActivityCsv(rows) {
  const headers = [
    "닉네임",
    "이메일",
    "최근 학습일",
    "총 세션 수",
    "총 문제 수",
    "총 학습 시간(분)",
    "평균 정확도(%)",
    "단판 횟수",
    "릴레이 횟수",
    "최다 게임",
    "최근 7일(분)",
    "최근 30일(분)",
  ];
  const lines = [headers.join(",")];
  for (const r of rows || []) {
    const cells = [
      r.nickname,
      r.email,
      r.recentLearningKey,
      r.sessionCount,
      r.totalQuestions,
      Math.round(r.totalSeconds / 60),
      r.avgAccuracy,
      r.singleCount,
      r.relayCount,
      r.topGameLabel,
      Math.round(r.time7Seconds / 60),
      Math.round(r.time30Seconds / 60),
    ].map(csvEscape);
    lines.push(cells.join(","));
  }
  const content = "\uFEFF" + lines.join("\n");
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `student-activity-${stamp()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}