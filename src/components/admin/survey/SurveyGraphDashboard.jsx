import React from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const PALETTE = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6", "#6366f1"];

/** 값이 null/undefined 이면 응답 없음 */
function numOrEmpty(v) {
  return Number.isFinite(Number(v)) ? Number(v) : null;
}

/** 공통 빈 상태 */
function EmptyState({ message = "응답 없음" }) {
  return (
    <div className="flex h-64 w-full items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
      <p className="text-sm font-medium text-slate-400">{message}</p>
    </div>
  );
}

/** 차트 카드 래퍼 */
function ChartCard({ title, description, children }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <h4 className="text-sm font-bold text-slate-800">{title}</h4>
      {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
      <div className="mt-3">{children}</div>
    </div>
  );
}

/* ============================================================
 * A. 핵심 KPI 가로 막대 그래프 (모두 %, 동일 축)
 * ============================================================ */
function KpiBarChart({ summary }) {
  const data = [
    { name: "한국어 향상", value: numOrEmpty(summary.improvementPositiveRatio) },
    { name: "게임형 학습 도움", value: numOrEmpty(summary.gameContinueHelpPositiveRatio) },
    { name: "지속 사용", value: numOrEmpty(summary.continueUsagePositiveRatio) },
    { name: "유료 의향", value: numOrEmpty(summary.paidPositiveRatio) },
    { name: "배틀링고 V2 참여", value: numOrEmpty(summary.battlelingoV2PositiveRatio) },
  ];
  const hasAny = data.some((d) => d.value != null);
  if (!hasAny) return <EmptyState />;

  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} layout="vertical" margin={{ left: 20, right: 40, top: 8, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
        <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 12, fill: "#64748b" }} unit="%" />
        <YAxis type="category" dataKey="name" tick={{ fontSize: 12, fill: "#334155" }} width={110} />
        <Tooltip
          content={({ active, payload, label }) => {
            if (!active || !payload || !payload.length) return null;
            const v = payload[0].value;
            return (
              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                <p className="font-semibold text-slate-700">{label}</p>
                <p className="text-slate-500">{v == null ? "응답 없음" : `${v}%`}</p>
              </div>
            );
          }}
          cursor={{ fill: "#f1f5f9" }}
        />
        <Bar dataKey="value" name="긍정률" radius={[0, 6, 6, 0]} barSize={26}>
          {data.map((d, i) => (
            <Cell key={i} fill={d.value == null ? "#cbd5e1" : PALETTE[i % PALETTE.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/* ============================================================
 * B. 국가별 그룹 막대 — LEFT(% 0~100), RIGHT(참여자 수)
 * ============================================================ */
function CountryTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-semibold text-slate-700">{label}</p>
      {payload.map((p, i) => {
        const isCount = p.dataKey === "참여자";
        const noData = p.value == null;
        return (
          <p key={i} style={{ color: p.color || p.fill }} className="flex items-center gap-1">
            <span className="font-medium">{p.name}:</span>
            <span>{noData ? "응답 없음" : isCount ? `${p.value}명` : `${p.value}%`}</span>
          </p>
        );
      })}
    </div>
  );
}

function CountryBarChart({ countries }) {
  if (!countries || !countries.length) return <EmptyState />;
  const data = countries.slice(0, 10).map((c) => ({
    name: c.label,
    참여자: c.count,
    "한국어 향상(%)": numOrEmpty(c.improvementRatio),
    "유료 의향(%)": numOrEmpty(c.paidRatio),
    "배틀링고 V2(%)": numOrEmpty(c.battlelingoV2Ratio),
  }));
  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={data} margin={{ left: 0, right: 16, top: 8, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} interval={0} angle={-15} textAnchor="end" height={60} />
        <YAxis yAxisId="left" domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748b" }} unit="%" />
        <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: "#64748b" }} />
        <Tooltip content={<CountryTooltip />} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar yAxisId="right" dataKey="참여자" name="참여자(명)" fill="#3b82f6" radius={[4, 4, 0, 0]} />
        <Bar yAxisId="left" dataKey="한국어 향상(%)" fill="#10b981" radius={[4, 4, 0, 0]} />
        <Bar yAxisId="left" dataKey="유료 의향(%)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
        <Bar yAxisId="left" dataKey="배틀링고 V2(%)" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/* ============================================================
 * C-1. 연령별 점수 차트 — 만족도(LEFT 0~5), 추천(RIGHT 0~10)
 * ============================================================ */
function AgeScoreTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-semibold text-slate-700">{label}</p>
      {payload.map((p, i) => {
        const isSatisfaction = p.dataKey === "만족도 평균";
        const noData = p.value == null;
        return (
          <p key={i} style={{ color: p.color || p.fill }} className="flex items-center gap-1">
            <span className="font-medium">{p.name}:</span>
            <span>{noData ? "응답 없음" : isSatisfaction ? `${p.value}/5` : `${p.value}/10`}</span>
          </p>
        );
      })}
    </div>
  );
}

function AgeScoreChart({ ages }) {
  if (!ages || !ages.length) return <EmptyState />;
  const data = ages.map((a) => ({
    name: a.age,
    "만족도 평균": numOrEmpty(a.satisfaction),
    "추천점수 평균": numOrEmpty(a.nps),
  }));
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ left: 0, right: 16, top: 8, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} interval={0} angle={-12} textAnchor="end" height={50} />
        <YAxis yAxisId="left" domain={[0, 5]} tick={{ fontSize: 11, fill: "#64748b" }} unit="/5" />
        <YAxis yAxisId="right" orientation="right" domain={[0, 10]} tick={{ fontSize: 11, fill: "#64748b" }} unit="/10" />
        <Tooltip content={<AgeScoreTooltip />} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar yAxisId="left" dataKey="만족도 평균" fill="#3b82f6" radius={[4, 4, 0, 0]} />
        <Bar yAxisId="right" dataKey="추천점수 평균" fill="#14b8a6" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/* ============================================================
 * C-2. 연령별 전환 차트 — 유료 의향(%)
 * ============================================================ */
function AgeConversionChart({ ages }) {
  if (!ages || !ages.length) return <EmptyState />;
  const data = ages.map((a) => ({
    name: a.age,
    "유료 의향(%)": numOrEmpty(a.paidRatio),
  }));
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ left: 0, right: 16, top: 8, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} interval={0} angle={-12} textAnchor="end" height={50} />
        <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748b" }} unit="%" />
        <Tooltip
          content={({ active, payload, label }) => {
            if (!active || !payload || !payload.length) return null;
            const v = payload[0].value;
            return (
              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                <p className="font-semibold text-slate-700">{label}</p>
                <p className="text-slate-500">{v == null ? "응답 없음" : `${v}%`}</p>
              </div>
            );
          }}
          cursor={{ fill: "#f1f5f9" }}
        />
        <Bar dataKey="유료 의향(%)" fill="#f59e0b" radius={[4, 4, 0, 0]} barSize={30} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/* ============================================================
 * D. 한국어 수준별 — LEFT(% 0~100), RIGHT(학습 도움 1~5)
 * ============================================================ */
function LevelTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-semibold text-slate-700">{label}</p>
      {payload.map((p, i) => {
        const isHelp = p.dataKey === "학습 도움 평균";
        const noData = p.value == null;
        return (
          <p key={i} style={{ color: p.color || p.fill }} className="flex items-center gap-1">
            <span className="font-medium">{p.name}:</span>
            <span>{noData ? "응답 없음" : isHelp ? `${p.value}/5` : `${p.value}%`}</span>
          </p>
        );
      })}
    </div>
  );
}

function LevelBarChart({ levels }) {
  if (!levels || !levels.length) return <EmptyState />;
  const data = levels.map((l) => ({
    name: l.level,
    "학습 도움 평균": numOrEmpty(l.learningHelp),
    "한국어 향상(%)": numOrEmpty(l.improvementRatio),
    "지속 사용(%)": numOrEmpty(l.continueUsageRatio),
  }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ left: 0, right: 16, top: 8, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} interval={0} angle={-12} textAnchor="end" height={50} />
        <YAxis yAxisId="left" domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748b" }} unit="%" />
        <YAxis yAxisId="right" orientation="right" domain={[0, 5]} tick={{ fontSize: 11, fill: "#64748b" }} unit="/5" />
        <Tooltip content={<LevelTooltip />} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar yAxisId="right" dataKey="학습 도움 평균" fill="#3b82f6" radius={[4, 4, 0, 0]} />
        <Bar yAxisId="left" dataKey="한국어 향상(%)" fill="#10b981" radius={[4, 4, 0, 0]} />
        <Bar yAxisId="left" dataKey="지속 사용(%)" fill="#ec4899" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/* ============================================================
 * E. 가격 선호 도넛 — tooltip: 응답자 수 + 비율(%)
 * ============================================================ */
function PricePieChart({ priceOverall }) {
  if (!priceOverall || !priceOverall.length) return <EmptyState />;
  const data = priceOverall.map((p, i) => ({ ...p, fill: PALETTE[i % PALETTE.length] }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <PieChart>
        <Pie data={data} dataKey="count" nameKey="value" cx="50%" cy="50%" innerRadius={60} outerRadius={95} paddingAngle={2}>
          {data.map((d, i) => (
            <Cell key={i} fill={d.fill} />
          ))}
        </Pie>
        <Tooltip
          content={({ active, payload }) => {
            if (!active || !payload || !payload.length) return null;
            const p = payload[0].payload;
            return (
              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                <p className="font-semibold text-slate-700">{p.value}</p>
                <p className="text-slate-500">응답자 {p.count}명</p>
                <p className="text-slate-500">비율 {p.ratio}%</p>
              </div>
            );
          }}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

/* ============================================================
 * 공통 가로 막대 (향상 영역 / 선호 기능 / 유료 희망 기능)
 * ============================================================ */
function HorizontalBarChart({ items }) {
  if (!items || !items.length) return <EmptyState />;
  const data = items.map((a) => ({ name: a.value, count: a.count, ratio: a.ratio }));
  return (
    <ResponsiveContainer width="100%" height={Math.max(200, data.length * 36)}>
      <BarChart data={data} layout="vertical" margin={{ left: 30, right: 40, top: 8, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
        <XAxis type="number" tick={{ fontSize: 11, fill: "#64748b" }} allowDecimals={false} />
        <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: "#334155" }} width={120} />
        <Tooltip
          content={({ active, payload, label }) => {
            if (!active || !payload || !payload.length) return null;
            const p = payload[0].payload;
            return (
              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                <p className="font-semibold text-slate-700">{label}</p>
                <p className="text-slate-500">응답 {p.count}명 · {p.ratio}%</p>
              </div>
            );
          }}
          cursor={{ fill: "#f1f5f9" }}
        />
        <Bar dataKey="count" name="응답 수" radius={[0, 6, 6, 0]} barSize={22}>
          {data.map((_, i) => (
            <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export default function SurveyGraphDashboard({ summary, countries, ages, levels, priceOverall, improvementAreas, favoriteFeatureV2, paidFeatureWillingness }) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <h3 className="text-base font-bold text-slate-800">📊 설문 결과 그래프 대시보드</h3>
        <p className="mt-0.5 text-xs text-slate-500">모든 V2 지표는 해당 문항에 실제 응답한 사람만 분모로 사용하며, 데이터가 없으면 “응답 없음”으로 표시합니다. 단위가 다른 항목은 축을 분리해 표시합니다.</p>
      </div>

      <ChartCard title="A. 핵심 KPI 긍정률 비교" description="주요 V2 지표의 긍정률(%)을 한눈에 비교합니다. (모두 % 단위, 동일 축)">
        <KpiBarChart summary={summary} />
      </ChartCard>

      <ChartCard title="B. 국가별 비교" description="상위 10개국의 참여자 수(명, 우측 축)와 주요 긍정률(%, 좌측 축)을 비교합니다.">
        <CountryBarChart countries={countries} />
      </ChartCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="C-1. 연령별 점수" description="만족도 평균(1~5, 좌측)과 추천점수 평균(0~10, 우측) — 단위 분리.">
          <AgeScoreChart ages={ages} />
        </ChartCard>
        <ChartCard title="C-2. 연령별 전환" description="연령대별 유료 이용 의향(%)입니다.">
          <AgeConversionChart ages={ages} />
        </ChartCard>
      </div>

      <ChartCard title="D. 한국어 수준별 비교" description="향상·지속사용 긍정률(%, 좌측 0~100)과 학습 도움 평균(1~5, 우측) — 단위 분리.">
        <LevelBarChart levels={levels} />
      </ChartCard>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard title="E. 가격 선호 분포" description="전체 응답자의 월 이용료 선호 비율입니다.">
          <PricePieChart priceOverall={priceOverall} />
        </ChartCard>
        <ChartCard title="F. 향상 영역" description="말문클릭 통해 가장 향상된 영역 (복수 선택 가능).">
          <HorizontalBarChart items={improvementAreas} />
        </ChartCard>
        <ChartCard title="G. 선호 기능" description="가장 마음에 드는 기능 (단일 선택).">
          <HorizontalBarChart items={favoriteFeatureV2} />
        </ChartCard>
      </div>

      <ChartCard title="H. 유료 희망 기능" description="유료 전환 가능성이 높은 기능 (복수 선택 가능).">
        <HorizontalBarChart items={paidFeatureWillingness} />
      </ChartCard>
    </div>
  );
}