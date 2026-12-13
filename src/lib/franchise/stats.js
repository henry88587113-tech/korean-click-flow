/**
 * stats.js — 가맹점 화면이 쓰는 숫자 계산(순수 함수)
 *
 * - 출석률: (출석 + 지각) / 체크된 수업 수
 * - 학습 성장: 주차별 평균 점수·학습시간
 * 이 파일은 저장소를 건드리지 않는다. 받은 행 배열만으로 계산한다.
 */

export function studentsOf(students, code) {
  return (students || []).filter((s) => s.academy_code === code && s.status !== 'withdrawn');
}

export function academyOf(academies, code) {
  return (academies || []).find((a) => a.code === code) || null;
}

export function attendanceOf(attendance, code, studentIds) {
  const set = studentIds ? new Set(studentIds) : null;
  return (attendance || []).filter(
    (r) => r.academy_code === code && (!set || set.has(r.student_id))
  );
}

export function attendanceRate(rows) {
  const checked = (rows || []).filter((r) => r.status && r.status !== 'none');
  if (!checked.length) return null;
  const present = checked.filter((r) => r.status === 'present' || r.status === 'late').length;
  return Math.round((present / checked.length) * 1000) / 10;
}

export function attendanceSummary(rows) {
  const out = { present: 0, late: 0, absent: 0, total: 0 };
  for (const r of rows || []) {
    if (!r.status || r.status === 'none') continue;
    out.total += 1;
    if (out[r.status] !== undefined) out[r.status] += 1;
  }
  return out;
}

/** 날짜별 출석 현황(오늘/선택한 날) */
export function statusOf(rows, studentId, date) {
  const hit = (rows || []).find((r) => r.student_id === studentId && r.date === date);
  return hit?.status || 'none';
}

/** 학생별 출석률 */
export function studentAttendanceRate(rows, studentId) {
  const mine = (rows || []).filter((r) => r.student_id === studentId);
  return attendanceRate(mine);
}

/* ───────────────────────────── 학습 성장 ───────────────────────────── */

export function weekLabel(week) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(week || ''));
  if (!m) return week || '';
  return `${Number(m[2])}/${Number(m[3])}`;
}

/** 주차별 평균 점수·학습시간 (오래된 주 → 최신 주) */
export function weeklySeries(learning, code, studentIds) {
  const set = studentIds ? new Set(studentIds) : null;
  const map = new Map();
  for (const r of learning || []) {
    if (r.academy_code !== code) continue;
    if (set && !set.has(r.student_id)) continue;
    const w = r.week;
    if (!w) continue;
    if (!map.has(w)) map.set(w, { week: w, label: weekLabel(w), score: 0, count: 0, minutes: 0, plays: 0 });
    const row = map.get(w);
    row.score += Number(r.score) || 0;
    row.minutes += Number(r.minutes) || 0;
    row.plays += Number(r.plays) || 0;
    row.count += 1;
  }
  return Array.from(map.values())
    .sort((a, b) => (a.week < b.week ? -1 : 1))
    .map((r) => ({
      week: r.week,
      label: r.label,
      avg: r.count ? Math.round((r.score / r.count) * 10) / 10 : 0,
      minutes: Math.round(r.minutes / Math.max(1, r.count)),
      plays: Math.round(r.plays / Math.max(1, r.count)),
    }));
}

/** 학생 한 명의 주차별 점수 */
export function studentSeries(learning, studentId) {
  return (learning || [])
    .filter((r) => r.student_id === studentId)
    .sort((a, b) => (a.week < b.week ? -1 : 1))
    .map((r) => ({ week: r.week, label: weekLabel(r.week), score: Number(r.score) || 0 }));
}

/** 급수별 평균 점수(최신 주 기준) */
export function levelAverages(learning, students, code) {
  const mine = studentsOf(students, code);
  const latestWeek = (learning || [])
    .filter((r) => r.academy_code === code)
    .reduce((max, r) => (r.week > max ? r.week : max), '');
  const byLevel = new Map();
  for (const s of mine) {
    const row = (learning || []).find(
      (r) => r.student_id === s.id && r.week === latestWeek
    );
    if (!row) continue;
    if (!byLevel.has(s.level)) byLevel.set(s.level, { level: s.level, score: 0, count: 0 });
    const b = byLevel.get(s.level);
    b.score += Number(row.score) || 0;
    b.count += 1;
  }
  return Array.from(byLevel.values()).map((b) => ({
    level: b.level,
    avg: b.count ? Math.round((b.score / b.count) * 10) / 10 : 0,
    students: b.count,
  }));
}

/** 성장폭이 큰 학생 Top N (첫 주 대비 마지막 주) */
export function topImprovers(learning, students, code, limit = 5) {
  const rows = [];
  for (const s of studentsOf(students, code)) {
    const series = studentSeries(learning, s.id);
    if (series.length < 2) continue;
    const first = series[0].score;
    const last = series[series.length - 1].score;
    rows.push({ student: s, first, last, delta: last - first });
  }
  return rows.sort((a, b) => b.delta - a.delta).slice(0, limit);
}

/* ───────────────────────────── 숙제 ───────────────────────────── */

export function homeworkOf(homework, code) {
  return (homework || [])
    .filter((h) => h.academy_code === code)
    .sort((a, b) => String(b.created_date || '').localeCompare(String(a.created_date || '')));
}

export function resultsOf(results, homeworkId) {
  return (results || []).filter((r) => r.homework_id === homeworkId && r.status === 'done');
}

/** 숙제별 완료/미완료 학생 명단 */
export function homeworkStatus(homework, results, students) {
  const all = studentsOf(students, homework.academy_code);
  const mine = homework.target_class ? all.filter((s) => s.class_name === homework.target_class) : all;
  const doneIds = new Set(resultsOf(results, homework.id).map((r) => r.student_id));
  const done = mine.filter((s) => doneIds.has(s.id));
  const pending = mine.filter((s) => !doneIds.has(s.id));
  const rate = mine.length ? Math.round((done.length / mine.length) * 100) : 0;
  const due = homework.due_date ? new Date(`${homework.due_date}T23:59:59`) : null;
  const overdue = !!(due && due.getTime() < Date.now());
  return { done, pending, rate, total: mine.length, overdue };
}

/* ───────────────────────────── 정산 ───────────────────────────── */

export function invoicesOf(invoices, code) {
  return (invoices || [])
    .filter((i) => i.academy_code === code)
    .sort((a, b) => String(b.month || '').localeCompare(String(a.month || '')));
}

export function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** 이번 달 청구 예상액 = 월 관리비 + 학생당 로열티 × 재원생 수 */
export function expectedMonthly(academy, students) {
  if (!academy) return 0;
  const count = studentsOf(students, academy.code).length;
  const plan = academy.plan || {};
  return (Number(plan.monthly_fee) || 0) + (Number(plan.royalty_per_student) || 0) * count;
}

export function hqTotals(academies, students, applications, invoices) {
  const activeAcademies = (academies || []).filter((a) => a.status === 'active');
  const codes = new Set(activeAcademies.map((a) => a.code));
  const activeStudents = (students || []).filter((s) => codes.has(s.academy_code) && s.status !== 'withdrawn');
  const pending = (applications || []).filter((a) => a.status === 'pending');
  const month = currentMonth();
  const monthInvoices = (invoices || []).filter((i) => i.month === month);
  const billed = monthInvoices.reduce((sum, i) => sum + (Number(i.total) || 0), 0);
  const paid = monthInvoices
    .filter((i) => i.status === 'paid')
    .reduce((sum, i) => sum + (Number(i.total) || 0), 0);
  const unpaid = monthInvoices
    .filter((i) => i.status !== 'paid')
    .reduce((sum, i) => sum + (Number(i.total) || 0), 0);
  return {
    academies: activeAcademies.length,
    allAcademies: (academies || []).length,
    students: activeStudents.length,
    pendingApplications: pending.length,
    month,
    billed,
    paid,
    unpaid,
    unpaidCount: monthInvoices.filter((i) => i.status !== 'paid').length,
  };
}

/** 최근 6개월 정산 합계 */
export function monthlyRevenue(invoices, monthsBack = 6) {
  const map = new Map();
  for (const i of invoices || []) {
    const m = i.month;
    if (!m) continue;
    if (!map.has(m)) map.set(m, { month: m, total: 0, paid: 0, unpaid: 0 });
    const row = map.get(m);
    const amount = Number(i.total) || 0;
    row.total += amount;
    if (i.status === 'paid') row.paid += amount;
    else row.unpaid += amount;
  }
  return Array.from(map.values())
    .sort((a, b) => (a.month < b.month ? -1 : 1))
    .slice(-monthsBack)
    .map((r) => ({ ...r, label: `${Number(r.month.slice(5, 7))}월` }));
}
