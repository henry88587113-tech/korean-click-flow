import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, DoorOpen, KeyRound, Lock, Sparkles, Trophy, Users } from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import EscapeGame from '@/components/escape/EscapeGame';
import { KOREAN_ESCAPE_CATEGORY_COUNTS, KOREAN_ESCAPE_TOTAL } from '@/data/koreanEscapeQuestions';
import { ESCAPE_COURSES } from '@/lib/escapeMaze';
import { MISSION_CHOICE, MISSION_ORDER, MISSION_TYPING, missionSeconds } from '@/lib/escapeMissions';
import UsageGuideButton from '@/components/help/UsageGuide';

/** HashRouter 쿼리에서 방 코드만 읽는다 (#/escape?room=ABC123) */
function readRoomCode(search) {
  try {
    const params = new URLSearchParams(search || '');
    return (params.get('room') || '').toUpperCase().slice(0, 6);
  } catch (e) {
    return '';
  }
}

export default function EscapePage() {
  const location = useLocation();
  const joinCode = readRoomCode(location.search);
  const categories = Object.entries(KOREAN_ESCAPE_CATEGORY_COUNTS);
  // 아래 '코스 안내' 카드를 누르면 위 설정 화면의 코스가 선택된다(카드가 반응하지 않던 문제 수정).
  const [courseRequest, setCourseRequest] = useState(null);
  const pickCourse = (course) => setCourseRequest({ course, nonce: Date.now() });

  return (
    <div className="min-h-screen bg-[#070d1c]">
      <SiteHeader />
      <main>
        {/* 히어로 */}
        <section className="relative overflow-hidden border-b border-white/10 bg-gradient-to-br from-slate-950 via-indigo-950 to-violet-950 pb-8 pt-8 text-white">
          <div className="pointer-events-none absolute -left-24 top-0 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -right-10 bottom-0 h-72 w-72 rounded-full bg-emerald-400/10 blur-3xl" />
          <div className="relative mx-auto max-w-6xl px-4">
            <nav className="flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-200/70">
              <span className="flex items-center gap-1">
                <Link to="/" className="hover:text-white">홈</Link>
                <span>›</span>
                <span className="text-white">한국어 미로 방탈출</span>
              </span>
              <UsageGuideButton guideId="escape" theme="dark" testId="escape-usage-guide" />
            </nav>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-bold text-emerald-200">
                <Sparkles className="h-3.5 w-3.5" /> NEW · 랜덤 문제 {KOREAN_ESCAPE_TOTAL}개
              </span>
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-indigo-100">혼자 테스트 · 친구 대결은 배틀링고</span>
              <span className="rounded-full bg-amber-400/15 px-3 py-1 text-xs font-bold text-amber-200">매 판 새 문제</span>
            </div>
            <h1 className="mt-4 break-keep text-3xl font-extrabold leading-tight md:text-4xl">
              잠긴 문을 <span className="bg-gradient-to-r from-amber-300 to-yellow-200 bg-clip-text text-transparent">한국어 문제</span>로 열어요
            </h1>
            <p className="mt-3 max-w-2xl break-keep text-sm leading-relaxed text-indigo-100/85 md:text-base">
              아바타가 미로를 걸어 잠긴 문에 닿으면 어휘·문법·조사·맞춤법·생활 한국어·TOPIK 문제가 열립니다.
              ⌨️ 한국어 타이핑 · 🧩 문장 순서 나열 · 4지선다가 골고루 섞이고, 마지막 문은 👑 보스 미션(연속 3~5문제)이에요.
              <b className="text-white"> 혼자 공부</b>할 때는 틀린 문제의 정답·해설을 <b className="text-white">[확인]</b>을 누를 때까지 천천히 보고, 끝나면 <b className="text-white">오답지</b>와 마이페이지 오답노트로 다시 복습해요.
              <b className="text-white"> 대결방(대회)</b>에서는 정답을 알려 주지 않고 1.5초 뒤 새 문제로 바뀝니다.
            </p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {categories.map(([name, count]) => (
                <span key={name} className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-indigo-100">
                  {name} <b className="text-amber-200">{count}</b>
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-6">
          <EscapeGame initialJoinCode={joinCode} courseRequest={courseRequest} />

          {/* 코스 안내 — 카드를 누르면 위 설정 화면에서 그 코스가 선택된다 */}
          <div className="mx-auto mt-6 grid max-w-4xl gap-2 sm:grid-cols-4">
            {ESCAPE_COURSES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => pickCourse(c.id)}
                aria-label={`${c.label} 코스 선택`}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left text-white transition hover:border-indigo-400/60 hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <p className="flex items-center gap-1.5 text-[12px] font-extrabold text-indigo-100">
                  {c.fog ? <Lock className="h-3.5 w-3.5 text-amber-300" /> : <Sparkles className="h-3.5 w-3.5 text-emerald-300" />}
                  {c.label} 코스
                </p>
                <p className="mt-1 break-keep break-words text-[10.5px] leading-relaxed text-white/45">{c.tagline}</p>
                <p className="mt-1 break-keep break-words text-[10px] font-semibold text-white/35">
                  문제 제한 — 4지선다 {missionSeconds(MISSION_CHOICE, c.quizSeconds)}초 · 타이핑 {missionSeconds(MISSION_TYPING, c.quizSeconds)}초 · 나열 {missionSeconds(MISSION_ORDER, c.quizSeconds)}초 ({c.levels.join('·')})
                </p>
                <p className="mt-1.5 break-keep break-words text-[10px] font-bold text-emerald-300/80">이 코스로 선택 →</p>
              </button>
            ))}
          </div>

          {/* 어떻게 하나요 */}
          <div className="mx-auto mt-6 max-w-4xl rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-white sm:p-5">
            <p className="text-sm font-extrabold text-indigo-100">처음이세요? 이렇게 하면 돼요</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <Step icon={DoorOpen} title="1. 코스를 고르고 혼자 공부(연습) 시작" body="입문 코스는 밝은 미로에 문 3개예요. 방향키(폰은 십자 버튼·스와이프)로 아바타를 움직이세요." />
              <Step icon={KeyRound} title="2. 잠긴 문에서 문제 풀기" body="문에 닿으면 한국어 문제가 열립니다. 타이핑으로 직접 쓰고, 단어 칩으로 문장을 만들고, 4지선다도 풀어요. 마지막 문은 3~5문제 연속 보스 미션! 틀리면 정답·해설을 [확인]을 누를 때까지 볼 수 있어요." />
              <Step icon={Trophy} title="3. 탈출하고 오답지로 복습" body="탈출하면 이번 판의 맞힌 문제·틀린 문제를 오답지로 다시 보고, 틀린 문제는 오답노트에 자동 저장돼 마이페이지에서도 다시 공부할 수 있어요. 친구와 2:2·3:3 팀전은 배틀링고 방탈출 대회에서 열립니다." />
            </div>
            <div className="mt-4 flex flex-col items-start justify-between gap-2 border-t border-white/10 pt-3 sm:flex-row sm:items-center">
              <p className="text-[11.5px] text-white/50">문제를 풀다 막히면 AI 선생님과 대화로 같은 표현을 연습해 보세요.</p>
              <Link to="/ai-tutor" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-[12.5px] font-extrabold text-white transition hover:bg-white/20">
                <Users className="h-4 w-4" /> AI 한국어 아바타 대화 <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>
      </main>
      <div className="bg-white">
        <SiteFooter />
      </div>
    </div>
  );
}

function Step({ icon: Icon, title, body }) {
  return (
    <div className="rounded-xl bg-white/5 p-3">
      <p className="flex items-center gap-1.5 text-[12px] font-extrabold text-white">
        <Icon className="h-4 w-4 text-emerald-300" /> {title}
      </p>
      <p className="mt-1 break-keep text-[10.5px] leading-relaxed text-white/50">{body}</p>
    </div>
  );
}
