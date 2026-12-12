import React, { useMemo, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import {
  countryDisplayName,
  difficultyDisplayName,
  gameDisplayName,
  fmtScore,
  fmtAcc,
  fmtChange,
  changeColor,
} from "./growthUiUtils";
import GrowthStatusBadge from "./GrowthStatusBadge";

const PERIOD_FILTERS = [
  { key: "all", label: "전체 기간", minDays: 0 },
  { key: "d7", label: "학습 기간 7일+", minDays: 7 },
  { key: "d30", label: "학습 기간 30일+", minDays: 30 },
  { key: "d90", label: "학습 기간 90일+", minDays: 90 },
];

const PLAY_FILTERS = [
  { key: "all", label: "전체", min: 0 },
  { key: "p3", label: "3회 이상", min: 3 },
  { key: "p6", label: "6회 이상", min: 6 },
  { key: "p10", label: "10회 이상", min: 10 },
  { key: "p20", label: "20회 이상", min: 20 },
];

const SORTS = [
  { key: "growth_desc", label: "성장 높은 순" },
  { key: "growth_asc", label: "성장 낮은 순" },
  { key: "plays_desc", label: "학습 횟수 높은 순" },
  { key: "recent_desc", label: "최근 학습 순" },
];

function FilterSelect({ label, value, onChange, options }) {
  return (
    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-blue-400"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * 계정 분류 지정 메뉴 — 관리자가 학습자를 실제/테스트·내부로 명시 지정.
 * 분류 변경 시 데이터는 삭제되지 않으며 언제든 다시 변경 가능하다.
 */
function UserTypeMenu({ row, onReclassify, disabled }) {
  const isInternal = row.userType === "internal";
  const sourceLabel = row.userTypeSource === "tag" ? "지정" : "자동";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={
            "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition disabled:opacity-50 " +
            (isInternal
              ? "border-slate-200 bg-slate-100 text-slate-500 hover:bg-slate-200"
              : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100")
          }
        >
          {isInternal ? "테스트/내부" : "실제 학습자"}
          <span className="font-medium text-slate-400">({sourceLabel})</span>
          <span aria-hidden="true">▾</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        <DropdownMenuItem onClick={() => onReclassify(row.userId, "set", "learner")}>
          실제 학습자로 지정
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onReclassify(row.userId, "set", "internal")}>
          테스트/내부로 지정
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onReclassify(row.userId, "clear")}>
          자동 분류로 되돌리기
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * 관리자 — 학생별 성장표 (필터 + 정렬 + 계정 분류).
 * 표의 성장 수치는 서버가 계산한 '영역별 동등 가중' 전체 성장값이다.
 */
export default function GrowthStudentTable({ rows, onSelect, onReclassify, reclassifying }) {
  const [country, setCountry] = useState("all");
  const [level, setLevel] = useState("all");
  const [game, setGame] = useState("all");
  const [difficulty, setDifficulty] = useState("all");
  const [period, setPeriod] = useState("all");
  const [minPlays, setMinPlays] = useState("all");
  const [sort, setSort] = useState("growth_desc");

  const countries = useMemo(
    () => [...new Set(rows.map((r) => r.country).filter(Boolean))].sort(),
    [rows]
  );
  const levels = useMemo(
    () => [...new Set(rows.map((r) => r.level).filter(Boolean))].sort(),
    [rows]
  );
  const games = useMemo(
    () => [...new Set(rows.flatMap((r) => r.games))].sort(),
    [rows]
  );
  const difficulties = useMemo(
    () => [...new Set(rows.flatMap((r) => r.difficulties))].sort(),
    [rows]
  );

  const filtered = useMemo(() => {
    const minDays = PERIOD_FILTERS.find((p) => p.key === period)?.minDays ?? 0;
    const min = PLAY_FILTERS.find((p) => p.key === minPlays)?.min ?? 0;
    const list = rows.filter(
      (r) =>
        (country === "all" || r.country === country) &&
        (level === "all" || r.level === level) &&
        (game === "all" || r.games.includes(game)) &&
        (difficulty === "all" || r.difficulties.includes(difficulty)) &&
        (r.periodDays ?? 0) >= minDays &&
        r.totalPlays >= min
    );
    const sorted = [...list];
    switch (sort) {
      case "growth_asc":
        sorted.sort((a, b) => (a.scoreChange ?? Infinity) - (b.scoreChange ?? Infinity));
        break;
      case "plays_desc":
        sorted.sort((a, b) => b.totalPlays - a.totalPlays);
        break;
      case "recent_desc":
        sorted.sort((a, b) => (b.lastDate || "").localeCompare(a.lastDate || ""));
        break;
      default:
        sorted.sort((a, b) => (b.scoreChange ?? -Infinity) - (a.scoreChange ?? -Infinity));
    }
    return sorted;
  }, [rows, country, level, game, difficulty, period, minPlays, sort]);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-800">학생별 성장표</h3>
        <span className="text-xs text-slate-400">
          {filtered.length}명 / 총 {rows.length}명 (선택한 분석 대상 중 완료 세션 보유 학습자)
        </span>
      </div>

      {/* 필터·정렬 */}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <FilterSelect
          label="국가"
          value={country}
          onChange={setCountry}
          options={[
            { value: "all", label: "전체" },
            ...countries.map((c) => ({ value: c, label: countryDisplayName(c) })),
          ]}
        />
        <FilterSelect
          label="한국어 수준"
          value={level}
          onChange={setLevel}
          options={[
            { value: "all", label: "전체" },
            ...levels.map((l) => ({ value: l, label: difficultyDisplayName(l) })),
          ]}
        />
        <FilterSelect
          label="게임"
          value={game}
          onChange={setGame}
          options={[
            { value: "all", label: "전체" },
            ...games.map((g) => ({ value: g, label: gameDisplayName(g) })),
          ]}
        />
        <FilterSelect
          label="난이도"
          value={difficulty}
          onChange={setDifficulty}
          options={[
            { value: "all", label: "전체" },
            ...difficulties.map((d) => ({ value: d, label: difficultyDisplayName(d) })),
          ]}
        />
        <FilterSelect
          label="기간"
          value={period}
          onChange={setPeriod}
          options={PERIOD_FILTERS.map((p) => ({ value: p.key, label: p.label }))}
        />
        <FilterSelect
          label="플레이"
          value={minPlays}
          onChange={setMinPlays}
          options={PLAY_FILTERS.map((p) => ({ value: p.key, label: p.label }))}
        />
        <FilterSelect
          label="정렬"
          value={sort}
          onChange={setSort}
          options={SORTS.map((s) => ({ value: s.key, label: s.label }))}
        />
      </div>

      {/* 표 */}
      <div className="mt-4 overflow-x-auto rounded-xl border border-slate-100">
        <table className="w-full min-w-[1000px] text-sm">
          <thead>
            <tr className="bg-slate-50 text-xs text-slate-500">
              <th className="px-3 py-2.5 text-left font-semibold">학생</th>
              <th className="px-3 py-2.5 text-center font-semibold">분류</th>
              <th className="px-3 py-2.5 text-right font-semibold">총 학습</th>
              <th className="px-3 py-2.5 text-right font-semibold">학습 기간</th>
              <th className="px-3 py-2.5 text-right font-semibold">초기 점수</th>
              <th className="px-3 py-2.5 text-right font-semibold">현재 점수</th>
              <th className="px-3 py-2.5 text-right font-semibold">점수 변화</th>
              <th className="px-3 py-2.5 text-right font-semibold">초기 정확도</th>
              <th className="px-3 py-2.5 text-right font-semibold">현재 정확도</th>
              <th className="px-3 py-2.5 text-center font-semibold">성장 상태</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr
                key={r.userId}
                onClick={() => onSelect(r)}
                className="cursor-pointer border-t border-slate-100 transition hover:bg-blue-50/50"
              >
                <td className="px-3 py-2.5">
                  <p className="font-bold text-slate-800">{r.name}</p>
                  {r.country && (
                    <p className="text-xs text-slate-400">{countryDisplayName(r.country)}</p>
                  )}
                </td>
                <td className="px-3 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                  <UserTypeMenu
                    row={r}
                    onReclassify={onReclassify}
                    disabled={reclassifying === r.userId}
                  />
                </td>
                <td className="px-3 py-2.5 text-right font-semibold text-slate-700">{r.totalPlays}회</td>
                <td className="px-3 py-2.5 text-right text-slate-600">{r.periodDays ?? 0}일</td>
                <td className="px-3 py-2.5 text-right text-slate-600">{fmtScore(r.baselineScore)}</td>
                <td className="px-3 py-2.5 text-right font-bold text-slate-800">{fmtScore(r.currentScore)}</td>
                <td className={`px-3 py-2.5 text-right font-bold ${changeColor(r.scoreChange)}`}>
                  {fmtChange(r.scoreChange, "점")}
                </td>
                <td className="px-3 py-2.5 text-right text-slate-600">{fmtAcc(r.baselineAcc)}</td>
                <td className="px-3 py-2.5 text-right font-bold text-slate-800">{fmtAcc(r.currentAcc)}</td>
                <td className="px-3 py-2.5 text-center">
                  <GrowthStatusBadge status={r.status} />
                  {r.ceiling && r.status !== "insufficient" && r.status !== "observing" && (
                    <span className="mt-1 block text-[10px] font-bold text-indigo-500">
                      초기 고득점
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="flex h-32 items-center justify-center bg-slate-50/50">
            <p className="text-sm text-slate-400">조건에 맞는 학습자가 없습니다.</p>
          </div>
        )}
      </div>
      <p className="mt-3 text-xs text-slate-400">
        행을 클릭하면 개인 성장 리포트가 열립니다. 점수는 말문클릭 게임 학습 수행점수(0~100)이며,
        '분류'는 관리자가 언제든 변경할 수 있습니다(데이터는 삭제되지 않음).
      </p>
    </div>
  );
}