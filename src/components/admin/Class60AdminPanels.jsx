import React, { useMemo, useState } from "react";
import {
  CLASS60_HOMEWORK_GAME_LABELS,
  summarizeClass60Reviews,
} from "@/lib/class60Flow";
import {
  SKILL_DEFS,
  TRAJECTORY_STAGES,
  computeSkillActivity,
  formatKstDateTime,
  homeworkGameLabelOf,
  skillBreakdownOfSessions,
  summarizeCohortTrajectory,
} from "@/lib/adminUnifiedHistory";

/**
 * 🎓 주 3회 × 60분 수업 관리자 분석 패널 모음 (관리자 통합 이력 탭 안 · ₩0 · 인라인 SVG)
 *   · CohortTrajectoryChart — Pre → Mid 1 → Mid 2 → Post 평균 궤적 (초급·중급 분리 · 0명 단계는 '측정 대기')
 *   · SkillActivityBars — 5가지 실력 활동 분포 (발음·읽기·말하기·어휘·타이핑·문장나열·3D)
 *   · Class60ReviewFeed — ⭐ 후기 + 🎬 게임 영상 숙제 링크 피드 (동의 완료만 / 게임 태그 필터)
 *   · StudentClass60Block — 학생 상세 안 미니 궤적 SVG + 5가지 실력 + 후기·영상 링크
 */

const SERIES = [
  { key: "avg", label: "전체", color: "#2563eb" },
  { key: "BEGINNER", label: "초급", color: "#f59e0b" },
  { key: "INTERMEDIATE", label: "중급", color: "#6366f1" },
];

function seriesValue(stage, key) {
  if (key === "avg") return stage.avg;
  const c = stage.byClass && stage.byClass[key];
  return c ? c.avg : null;
}

function buildPath(points) {
  let d = "";
  let pen = false;
  for (const p of points) {
    if (p.y == null) {
      pen = false;
      continue;
    }
    d += `${pen ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)} `;
    pen = true;
  }
  return d.trim();
}

/** Pre → Mid 1 → Mid 2 → Post 평균 궤적 SVG */
export function CohortTrajectoryChart({ rows = [] }) {
  const traj = useMemo(() => summarizeCohortTrajectory(rows), [rows]);
  const W = 340;
  const H = 178;
  const left = 30;
  const right = 12;
  const top = 20;
  const base = 118;
  const xOf = (i) => left + (i * (W - left - right)) / (TRAJECTORY_STAGES.length - 1);
  const yOf = (acc) => top + (1 - Math.max(0, Math.min(100, acc)) / 100) * (base - top);
  const showSplit = traj.hasClassSplit;

  return (
    <section data-testid="uh-trajectory-card" className="rounded-2xl border border-slate-200 bg-white p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <div>
          <h3 className="text-sm font-extrabold text-slate-800">📈 반 전체 성장 궤적 — Pre → Mid 1 → Mid 2 → Post</h3>
          <p className="text-[11px] font-semibold text-slate-500">KC2027-STD-V1 평균 정확도(%) · 응시 0명인 단계는 솔직하게 &ldquo;측정 대기&rdquo;</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] font-bold text-slate-500">
          {SERIES.filter((s) => s.key === "avg" || showSplit).map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1">
              <i className="inline-block h-2 w-3 rounded-full" style={{ backgroundColor: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      </div>

      {!traj.hasAny ? (
        <p data-testid="uh-trajectory-empty" className="mt-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-5 text-center text-xs font-bold text-slate-500">
          아직 레벨테스트 기록이 없어요 — 모든 단계가 <b>측정 대기</b> 상태입니다.
        </p>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto mt-1 block w-full max-w-[440px]" role="img" aria-label="Pre·Mid 1·Mid 2·Post 평균 정확도 궤적" data-testid="uh-trajectory-svg">
          {[100, 50, 0].map((g) => (
            <g key={g}>
              <line x1={left} x2={W - right} y1={yOf(g)} y2={yOf(g)} stroke="#e2e8f0" strokeWidth="1" strokeDasharray={g === 0 ? "" : "3 3"} />
              <text x={left - 5} y={yOf(g) + 3.5} textAnchor="end" fontSize="9" fill="#94a3b8">{g}%</text>
            </g>
          ))}

          {/* 초급 · 중급 보조선 (데이터 있을 때만) */}
          {showSplit && ["BEGINNER", "INTERMEDIATE"].map((ck) => {
            const color = SERIES.find((s) => s.key === ck).color;
            const pts = traj.stages.map((st, i) => ({ x: xOf(i), y: seriesValue(st, ck) == null ? null : yOf(seriesValue(st, ck)) }));
            const d = buildPath(pts);
            return (
              <g key={ck} data-testid={`uh-trajectory-${ck}`}>
                <path d={d} fill="none" stroke={color} strokeWidth="1.8" strokeDasharray="5 3" strokeLinecap="round" opacity="0.85" />
                {pts.map((p, i) => (p.y == null ? null : <circle key={i} cx={p.x} cy={p.y} r="3" fill={color} stroke="#fff" strokeWidth="1" />))}
              </g>
            );
          })}

          {/* 전체 선 */}
          {(() => {
            const pts = traj.stages.map((st, i) => ({ x: xOf(i), y: st.avg == null ? null : yOf(st.avg), v: st.avg }));
            const lastIdx = traj.stages.length - 1;
            return (
              <g data-testid="uh-trajectory-all">
                <path d={buildPath(pts)} fill="none" stroke="#2563eb" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                {pts.map((p, i) => (p.y == null ? null : (
                  <g key={i}>
                    <circle cx={p.x} cy={p.y} r="4.2" fill="#2563eb" stroke="#fff" strokeWidth="1.5" />
                    <text
                      x={i === 0 ? p.x + 7 : i === lastIdx ? p.x + 5 : p.x}
                      y={p.y - 8}
                      textAnchor={i === 0 ? "start" : i === lastIdx ? "end" : "middle"}
                      fontSize="10"
                      fontWeight="800"
                      fill="#1d4ed8"
                    >{p.v}%</text>
                  </g>
                )))}
              </g>
            );
          })()}

          {/* 단계 라벨 + 명수 / 측정 대기 (양끝은 가장자리 정렬로 잘림 방지) */}
          {traj.stages.map((st, i) => {
            const lastIdx = traj.stages.length - 1;
            const lx = i === 0 ? left : i === lastIdx ? W - 2 : xOf(i);
            const anchor = i === 0 ? "start" : i === lastIdx ? "end" : "middle";
            return (
              <g key={st.id} data-testid={`uh-trajectory-stage-${st.id}`} data-waiting={st.waiting ? "1" : "0"}>
                <text x={lx} y={base + 16} textAnchor={anchor} fontSize="10.5" fontWeight="800" fill="#334155">{st.label}</text>
                <text x={lx} y={base + 30} textAnchor={anchor} fontSize="9" fontWeight="700" fill={st.waiting ? "#f59e0b" : "#64748b"}>
                  {st.waiting ? "측정 대기" : `n=${st.n} · 초${st.byClass.BEGINNER.n}/중${st.byClass.INTERMEDIATE.n}`}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </section>
  );
}

/** 5가지 실력 활동 분포 막대 (발음 · 읽기 · 말하기 · 어휘·타이핑 · 문장나열·3D) */
export function SkillActivityBars({ rows = [] }) {
  const act = useMemo(() => computeSkillActivity(rows), [rows]);
  const colors = ["#0891b2", "#5b5bd6", "#e11d48", "#d97706", "#059669"];
  return (
    <section data-testid="uh-skill-card" className="rounded-2xl border border-slate-200 bg-white p-3.5">
      <h3 className="text-sm font-extrabold text-slate-800">🎯 5가지 핵심 실력 활동 분포</h3>
      <p className="text-[11px] font-semibold text-slate-500">
        전체 학생 통합 기록의 판 수 기준 · 합계 <b className="text-slate-700">{act.total.toLocaleString("ko-KR")}</b>판
      </p>
      {act.total === 0 ? (
        <p data-testid="uh-skill-empty" className="mt-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-center text-xs font-bold text-slate-500">
          아직 실력별 활동 기록이 없어요.
        </p>
      ) : (
        <ul className="mt-2.5 space-y-2" data-testid="uh-skill-bars">
          {act.items.map((it, i) => (
            <li key={it.id} data-testid={`uh-skill-${it.id}`} data-count={it.count}>
              <div className="flex items-center justify-between gap-2 text-[12px] font-extrabold text-slate-700">
                <span className="flex items-center gap-1.5"><span aria-hidden="true">{it.emoji}</span>{it.label}</span>
                <span className="tabular-nums text-slate-500">{it.count.toLocaleString("ko-KR")}판 · {it.pct}%</span>
              </div>
              <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full" style={{ width: `${it.pct}%`, backgroundColor: colors[i % colors.length], minWidth: it.count > 0 ? "6px" : "0" }} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[10.5px] font-semibold text-slate-400">
        단계별 왜 좋은지 — {SKILL_DEFS.map((s) => `${s.emoji} ${s.label}`).join(" · ")}
      </p>
    </section>
  );
}

/** ⭐ 후기 + 🎬 게임 영상 숙제 링크 피드 (동의 완료만 / 게임 태그 필터) */
export function Class60ReviewFeed({ reviews = [], nowMs = Date.now(), unavailable = false }) {
  const [consentOnly, setConsentOnly] = useState(false);
  const [gameTag, setGameTag] = useState("all");
  const hasData = Array.isArray(reviews) && reviews.length > 0;
  const summary = useMemo(() => summarizeClass60Reviews(reviews || [], { nowMs }), [reviews, nowMs]);
  const list = useMemo(() => {
    let arr = summary.recent || [];
    if (consentOnly) arr = arr.filter((r) => r.videoUrl && r.snsConsent);
    if (gameTag !== "all") arr = arr.filter((r) => r.videoUrl && r.videoGameTag === gameTag);
    return arr;
  }, [summary, consentOnly, gameTag]);
  const videoConsentTotal = useMemo(
    () => summarizeClass60Reviews(reviews || [], { nowMs }).snsConsentCount,
    [reviews, nowMs]
  );

  return (
    <section data-testid="class60-admin-feed" className="rounded-2xl border-2 border-emerald-200 bg-white p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-slate-800">⭐ 60분 수업 후기 · 🎬 게임 영상 숙제 피드</h3>
          <p className="text-[11px] font-semibold text-slate-500">
            kc2027_session_reviews · 읽기 전용 · 학생이 누른 별점·후기·영상 링크(동의 시 🟢)
          </p>
        </div>
        <span data-testid="class60-admin-sns-total" className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10.5px] font-extrabold text-emerald-700">
          📢 SNS 동의 {videoConsentTotal}건
        </span>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4" data-testid="class60-admin-stats">
        {[
          ["후기", summary.total],
          ["참여 학생", summary.students],
          ["이번 주 세션", summary.weeklySessions],
          ["이번 주 3회 완주", summary.weeklyDone3],
          ["평균 만족도", summary.avgSatisfaction == null ? "—" : `${summary.avgSatisfaction}/5`],
          ["평균 난이도", summary.avgDifficulty == null ? "—" : `${summary.avgDifficulty}/5`],
          ["익명 후기 동의", summary.consentCount],
          ["🎬 영상 링크", summary.videoLinkCount],
          ["📢 SNS 동의", summary.snsConsentCount],
          ["🔒 비공개", summary.videoPrivateCount],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg bg-slate-50 px-2 py-1.5 text-center">
            <div className="text-[10px] font-bold text-slate-500">{label}</div>
            <div className="text-sm font-extrabold tabular-nums text-slate-800">{value}</div>
          </div>
        ))}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="class60-feed-consent-only"
          aria-pressed={consentOnly ? "true" : "false"}
          onClick={() => setConsentOnly((v) => !v)}
          className={`min-h-[34px] rounded-full border px-3 text-[11.5px] font-extrabold transition ${
            consentOnly ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          📢 SNS 동의
        </button>
        <select
          aria-label="게임 태그 필터"
          data-testid="class60-feed-tag"
          value={gameTag}
          onChange={(e) => setGameTag(e.target.value)}
          className="h-9 rounded-xl border border-slate-200 bg-white px-2 text-[12px] font-bold text-slate-700 outline-none focus:ring-2 focus:ring-emerald-400"
        >
          <option value="all">모든 게임</option>
          {Object.keys(CLASS60_HOMEWORK_GAME_LABELS).map((tag) => (
            <option key={tag} value={tag}>{homeworkGameLabelOf(tag)}</option>
          ))}
        </select>
        <span className="text-[11px] font-bold text-slate-500">표시 {list.length}건</span>
      </div>

      {unavailable ? (
        <p data-testid="class60-admin-unavailable" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-4 text-center text-xs font-bold text-amber-800">
          후기 컬렉션을 불러오지 못했어요. [새로고침]을 눌러 주세요.
        </p>
      ) : !hasData ? (
        <p data-testid="class60-admin-empty" className="mt-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-5 text-center text-xs font-bold text-slate-500">
          아직 60분 수업 후기가 없어요. 학생이 마이페이지에서 별점을 누르고 저장하면 여기에 바로 나타나요.
        </p>
      ) : list.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-center text-xs font-bold text-slate-500">
          조건에 맞는 후기·영상 링크가 없어요. 필터를 바꿔 보세요.
        </p>
      ) : (
        <ul className="mt-2.5 space-y-2" data-testid="class60-admin-list">
          {list.map((r) => (
            <li key={r.id} data-testid="class60-admin-item" data-consent={r.snsConsent ? "1" : "0"} data-sns={r.snsConsent ? "1" : "0"} data-game={r.videoGameTag || ""} className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-extrabold text-slate-700">
                <span className="text-slate-800">{r.name}</span>
                <span className="rounded-full border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-600">{r.classId === "INTERMEDIATE" ? "중급" : "초급"}</span>
                <span className="rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] text-indigo-700">Day {r.day}</span>
                <span aria-hidden="true">{"⭐".repeat(Math.max(0, Math.min(5, r.satisfaction)))}</span>
                <span className="text-slate-500">난이도 {r.difficulty}/5</span>
                {r.consent ? <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-700">익명 후기 동의</span> : null}
                <span className="ml-auto text-[10px] font-bold tabular-nums text-slate-400">{formatKstDateTime(r.updatedAt)}</span>
              </div>
              <p className="mt-1 break-keep text-[12px] font-semibold text-slate-700">{r.text || "(한 줄 후기 없음)"}</p>
              {r.videoUrl ? (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <a href={r.videoUrl} target="_blank" rel="noopener noreferrer" data-testid="class60-admin-video-link" className="inline-flex max-w-full items-center gap-1 truncate rounded-lg bg-sky-600 px-2.5 py-1.5 text-[11.5px] font-extrabold text-white hover:bg-sky-700">
                    🎬 영상 링크 열기 ↗
                  </a>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10.5px] font-extrabold text-slate-600 ring-1 ring-slate-200">
                    {homeworkGameLabelOf(r.videoGameTag) || "게임 태그 없음"}
                  </span>
                  {r.snsConsent ? (
                    <span data-testid="class60-admin-sns-badge" data-sns="1" className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10.5px] font-extrabold text-white">📢 SNS 동의</span>
                  ) : (
                    <span data-testid="class60-admin-sns-badge" data-sns="0" className="rounded-full bg-slate-200 px-2 py-0.5 text-[10.5px] font-extrabold text-slate-600">🔒 비공개</span>
                  )}
                </div>
              ) : (
                <p className="mt-1 text-[10.5px] font-bold text-slate-400">🎬 영상 숙제 링크 없음</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** 학생 상세 안 — 미니 궤적 SVG + 5가지 실력 + 받은 별점·영상 링크 */
export function StudentClass60Block({ row }) {
  const c60 = row && row.class60 ? row.class60 : { sessions: 0, reviews: [] };
  const skills = useMemo(() => skillBreakdownOfSessions(row.sessions || []), [row]);
  const stages = TRAJECTORY_STAGES;
  const W = 320;
  const H = 96;
  const left = 26;
  const right = 10;
  const top = 12;
  const base = 58;
  const xOf = (i) => left + (i * (W - left - right)) / (stages.length - 1);
  const yOf = (acc) => top + (1 - Math.max(0, Math.min(100, acc)) / 100) * (base - top);
  const pts = stages.map((st, i) => {
    const t = row.levelTests && row.levelTests[st.id];
    const acc = t ? Number(t.accuracy) : NaN;
    return { x: xOf(i), y: Number.isFinite(acc) ? yOf(acc) : null, v: Number.isFinite(acc) ? acc : null, label: st.label };
  });
  const hasPts = pts.some((p) => p.y != null);

  return (
    <section data-testid="uh-student-class60" className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
      <h4 className="text-xs font-extrabold text-slate-700">🎓 60분 수업 · 5가지 실력 · ⭐ 별점 후기</h4>

      <div className="mt-2 grid gap-3 md:grid-cols-2">
        {/* 미니 궤적 */}
        <div className="rounded-lg bg-slate-50 p-2">
          <p className="text-[11px] font-extrabold text-slate-600">Pre → Mid 1 → Mid 2 → Post</p>
          {hasPts ? (
            <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 block w-full" role="img" aria-label="이 학생 궤적" data-testid="uh-student-chart">
              <line x1={left} x2={W - right} y1={yOf(0)} y2={yOf(0)} stroke="#e2e8f0" strokeWidth="1" />
              <line x1={left} x2={W - right} y1={yOf(100)} y2={yOf(100)} stroke="#e2e8f0" strokeWidth="1" strokeDasharray="3 3" />
              <path d={buildPath(pts)} fill="none" stroke="#2563eb" strokeWidth="2.4" strokeLinecap="round" />
              {pts.map((p, i) => (
                <g key={i}>
                  {p.y != null ? (
                    <>
                      <circle cx={p.x} cy={p.y} r="3.6" fill="#2563eb" stroke="#fff" strokeWidth="1.4" />
                      <text x={p.x} y={p.y - 7} textAnchor="middle" fontSize="9" fontWeight="800" fill="#1d4ed8">{Math.round(p.v * 10) / 10}%</text>
                    </>
                  ) : null}
                  <text x={p.x} y={base + 16} textAnchor="middle" fontSize="9" fontWeight="700" fill="#64748b">{p.label}</text>
                </g>
              ))}
            </svg>
          ) : (
            <p className="mt-2 text-[11px] font-bold text-slate-400">레벨테스트 기록이 없어요.</p>
          )}
        </div>

        {/* 5가지 실력 */}
        <div className="rounded-lg bg-slate-50 p-2">
          <p className="text-[11px] font-extrabold text-slate-600">5가지 실력 활동 (판 수)</p>
          <ul className="mt-1.5 space-y-1" data-testid="uh-student-skills">
            {SKILL_DEFS.map((d) => (
              <li key={d.id} className="flex items-center justify-between text-[11.5px] font-extrabold text-slate-700">
                <span>{d.emoji} {d.label}</span>
                <span className="tabular-nums text-slate-600">{skills[d.id] || 0}판</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* 별점 후기 · 영상 숙제 링크 */}
      <div className="mt-2">
        <p className="text-[11px] font-extrabold text-slate-600">
          ⭐ 60분 수업 후기 {c60.sessions}개{c60.avgSatisfaction != null ? ` · 평균 만족 ${c60.avgSatisfaction}/5 · 난이도 ${c60.avgDifficulty}/5` : ""}
        </p>
        {c60.reviews && c60.reviews.length ? (
          <ul className="mt-1.5 space-y-1.5" data-testid="uh-student-reviews">
            {c60.reviews.slice(0, 8).map((r) => (
              <li key={r.id} className="rounded-lg bg-slate-50 px-2 py-1.5 text-[11.5px] font-semibold text-slate-700 ring-1 ring-slate-100">
                <div className="flex flex-wrap items-center gap-1.5 font-extrabold">
                  <span className="rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] text-indigo-700">Day {r.day}</span>
                  <span aria-hidden="true">{"⭐".repeat(Math.max(0, Math.min(5, r.satisfaction)))}</span>
                  <span className="text-slate-500">난이도 {r.difficulty}/5</span>
                  {r.shareConsent ? <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-700">익명 후기 동의</span> : null}
                  <span className="ml-auto text-[10px] font-bold tabular-nums text-slate-400">{formatKstDateTime(r.updatedAt)}</span>
                </div>
                <p className="mt-0.5 break-keep">{r.text || "(한 줄 후기 없음)"}</p>
                {r.videoUrl ? (
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <a href={r.videoUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center rounded-lg bg-sky-600 px-2 py-1 text-[11px] font-extrabold text-white hover:bg-sky-700">
                      🎬 영상 열기 ↗
                    </a>
                    <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-extrabold text-slate-600 ring-1 ring-slate-200">
                      {homeworkGameLabelOf(r.videoGameTag) || "게임"}
                    </span>
                    {r.snsConsent
                      ? <span data-testid="class60-admin-sns-badge" data-sns="1" className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">📢 SNS 동의</span>
                      : <span data-testid="class60-admin-sns-badge" data-sns="0" className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-600">🔒 비공개</span>}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-[11px] font-semibold text-slate-400">아직 60분 수업 후기가 없어요.</p>
        )}
      </div>
    </section>
  );
}
