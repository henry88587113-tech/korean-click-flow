import React from "react";
import { X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetClose,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { countryDisplayName } from "@/lib/profileCountry";
import {
  LEVEL_LABELS,
  PREMIUM_LABELS,
  COMPLETION_LABELS,
  GAME_TYPE_LABELS,
  formatDuration,
  formatScore,
  formatDate,
  formatDateTime,
} from "@/lib/memberUtils";
import MemberStatusSection from "@/components/admin/MemberStatusSection";
import MemberFreeEducationSection from "@/components/admin/MemberFreeEducationSection";
import MemberLearningSummarySection from "@/components/admin/MemberLearningSummarySection";
import MemberJourneySection from "@/components/admin/MemberJourneySection";
import AdminMemberHistorySection from "@/components/admin/member-history/AdminMemberHistorySection";

export default function MemberDetailSheet({ member, open, onOpenChange, onSaved }) {
  if (!member) return null;

  const { user, profile, status, sessions, recentSession, totalDuration, avgScore, completedCount } = member;
  const recentSessions = (sessions || []).slice(0, 10);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {/* 내장 닫기 버튼 숨김, 커스텀 닫기 버튼 사용 */}
      <SheetContent side="right" className="flex w-full flex-col sm:max-w-lg [&>button:first-of-type]:hidden">
        {/* 헤더: 고정, 닫기 버튼 항상 보임 */}
        <SheetHeader className="shrink-0 border-b border-slate-100 pb-4">
          <div className="flex items-center justify-between gap-2">
            <SheetTitle className="text-slate-800">회원 상세정보</SheetTitle>
            <SheetClose
              aria-label="회원 상세 닫기"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
            >
              <X className="h-5 w-5" />
            </SheetClose>
          </div>
        </SheetHeader>

        {/* 본문: 내부 스크롤 */}
        <div className="flex-1 overflow-y-auto pt-4">
          <div className="space-y-6 pb-6">
            {/* 기본정보 */}
            <section>
              <h3 className="mb-3 text-sm font-bold text-slate-700">기본정보</h3>
              <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                <DetailItem label="회원 이름" value={user?.full_name || "—"} />
                <DetailItem label="이메일" value={user?.email || "—"} />
                <DetailItem label="닉네임" value={profile?.nickname || "미설정"} />
                <DetailItem label="국가" value={countryDisplayName(profile?.country_code) || "미설정"} />
                <DetailItem label="모국어" value={profile?.native_language || "미설정"} />
                <DetailItem label="화면 언어" value={profile?.ui_language || "미설정"} />
                <DetailItem label="현재 레벨" value={status?.current_level ? LEVEL_LABELS[status.current_level] || status.current_level : "확인 전"} />
                <DetailItem label="프리미엄 상태" value={status?.premium_status ? PREMIUM_LABELS[status.premium_status] || status.premium_status : "확인 전"} />
              </dl>
            </section>

            {/* 학습 통계 */}
            <section>
              <h3 className="mb-3 text-sm font-bold text-slate-700">학습 통계</h3>
              <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                <DetailItem label="가입일" value={formatDate(user?.created_date)} />
                <DetailItem
                  label="최근 학습일"
                  value={
                    member.lastLearningAt
                      ? formatDate(member.lastLearningAt)
                      : recentSession
                        ? formatDate(recentSession.ended_at)
                        : "학습 기록 없음"
                  }
                />
                <DetailItem label="누적 학습시간" value={formatDuration(totalDuration)} />
                <DetailItem label="완료 게임 수" value={`${completedCount}개`} />
                <DetailItem label="평균 점수" value={formatScore(avgScore)} />
              </dl>
            </section>

            {/* 최근 게임 기록 */}
            <section>
              <h3 className="mb-3 text-sm font-bold text-slate-700">최근 게임 기록 (최대 10개)</h3>
              {recentSessions.length === 0 ? (
                <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-400">학습 기록 없음</p>
              ) : (
                <div className="space-y-2">
                  {recentSessions.map((s) => (
                    <div key={s.id} className="rounded-lg border border-slate-100 bg-white p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-slate-700">
                          {GAME_TYPE_LABELS[s.game_type] || s.game_type || "—"}
                        </span>
                        <Badge variant="secondary" className="text-xs">
                          {COMPLETION_LABELS[s.completion_status] || s.completion_status || "—"}
                        </Badge>
                      </div>
                      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span>난이도: {LEVEL_LABELS[s.difficulty] || s.difficulty || "—"}</span>
                        <span>점수: {s.score_percent != null ? `${Math.round(s.score_percent)}점` : "—"}</span>
                        <span>정확도: {s.accuracy_percent != null ? `${Math.round(s.accuracy_percent)}%` : "—"}</span>
                        <span>학습시간: {formatDuration(s.active_duration_seconds)}</span>
                        <span>종료일: {formatDateTime(s.ended_at)}</span>
                      </dl>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 학습 종합 (LearningSession 기준, 학생 본인 페이지와 동일) */}
            <MemberLearningSummarySection userId={member.user.id} />

            {/* 관리자 전용: 회원 1명의 전체 학습이력 상세(기간·종류 필터, 서버 검증 조회) */}
            <AdminMemberHistorySection key={`history-${member.user.id}`} userId={member.user.id} />

            {/* 관리자 회원 상세: 시험·레벨테스트·교재·듣기 통합 분석 (기존 기록 재사용) */}
            <MemberJourneySection key={`journey-${member.user.id}`} userId={member.user.id} />

            {/* 관리자 전용: 회원 레벨·이용 상태 */}
            <MemberStatusSection key={member.user.id} member={member} onSaved={onSaved} />

            {/* 관리자 전용: 무료 교육 학생 승인 */}
            <MemberFreeEducationSection key={`edu-${member.user.id}`} member={member} onSaved={onSaved} />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function DetailItem({ label, value }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-medium text-slate-700">{value}</dd>
    </div>
  );
}