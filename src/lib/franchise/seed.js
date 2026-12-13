/**
 * seed.js — 가맹점 화면을 바로 확인할 수 있게 넣는 샘플 데이터
 *
 * · 서버(Firestore)에는 쓰지 않고 이 브라우저(localStorage)에만 넣는다.
 *   → 실제 서비스 데이터와 섞이지 않고, 지워도 다른 사람에게 영향이 없다.
 * · 모든 행에 demo:true 를 붙여 화면에서 '샘플'로 구분해 보여 준다.
 */
import { writeLocalRows, localRows, ALL_KEYS } from './store';
import { ATTENDANCE_STATUS } from './constants';

const SEED_FLAG = 'kmc.franchise.v1.seeded';

/* 결정적인 난수(새로고침해도 같은 샘플이 나오도록) */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isoAt = (d) => d.toISOString();

function addDays(base, days) {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

function mondayOf(d) {
  const x = new Date(d);
  const day = x.getDay(); // 0=일
  const diff = day === 0 ? -6 : 1 - day;
  x.setDate(x.getDate() + diff);
  x.setHours(0, 0, 0, 0);
  return x;
}

/* ───────────────────────────── 원본 자료 ───────────────────────────── */

const ACADEMY_SEEDS = [
  {
    id: 'acad_demo_kmc001',
    code: 'KMC-001',
    name: '한빛 한국어학원',
    director_name: '김민정',
    phone: '010-2245-1180',
    email: 'hanbit@example.com',
    region: '서울 강남',
    country: '대한민국',
    status: 'active',
    joined_at: '2026-09-01',
    plan: { franchise_fee: 3000000, monthly_fee: 150000, royalty_per_student: 3000 },
    classes: ['월수금 10:00', '화목 19:00', '토 10:00'],
  },
  {
    id: 'acad_demo_kmc002',
    code: 'KMC-002',
    name: '안산 다문화 한국어교실',
    director_name: '박성호',
    phone: '010-3317-9042',
    email: 'ansan-multi@example.com',
    region: '경기 안산',
    country: '대한민국',
    status: 'active',
    joined_at: '2026-10-06',
    plan: { franchise_fee: 2000000, monthly_fee: 100000, royalty_per_student: 2500 },
    classes: ['월수금 10:00', '화목 14:00'],
  },
  {
    id: 'acad_demo_kmc003',
    code: 'KMC-003',
    name: 'Hanoi Korean Center',
    director_name: 'Nguyen Thi Mai',
    phone: '+84 90 412 7788',
    email: 'hanoi.korean@example.com',
    region: '베트남 하노이',
    country: '베트남',
    status: 'active',
    joined_at: '2026-10-20',
    plan: { franchise_fee: 1500000, monthly_fee: 100000, royalty_per_student: 2000 },
    classes: ['월수금 18:00', '토 09:00'],
  },
];

const STUDENT_SEEDS = {
  'KMC-001': [
    ['Nguyen Thi Lan', '베트남', '🇻🇳', '중급', '월수금 10:00', '010-5521-3388'],
    ['Wang Xiaoming', '중국', '🇨🇳', '초급', '월수금 10:00', '010-8842-1177'],
    ['Sato Yuki', '일본', '🇯🇵', '고급', '화목 19:00', '010-2231-7745'],
    ['Anna Ivanova', '러시아', '🇷🇺', '중급', '화목 19:00', '010-9917-2284'],
    ['Aziz Karimov', '우즈베키스탄', '🇺🇿', '초급', '월수금 10:00', '010-4410-6620'],
    ['Bat-Erdene Enkhjin', '몽골', '🇲🇳', '중급', '토 10:00', '010-7735-9011'],
    ['Maria Santos', '필리핀', '🇵🇭', '초급', '토 10:00', '010-6612-4470'],
    ['Somchai Prasert', '태국', '🇹🇭', '중급', '월수금 10:00', '010-3308-5591'],
    ['Dilnoza Yusupova', '우즈베키스탄', '🇺🇿', '고급', '화목 19:00', '010-1104-7732'],
    ['Li Jing', '중국', '🇨🇳', '중급', '토 10:00', '010-5520-8814'],
    ['Tanaka Haruto', '일본', '🇯🇵', '초급', '화목 19:00', '010-8026-3390'],
    ['Putri Anjani', '인도네시아', '🇮🇩', '초급', '토 10:00', '010-4471-2205'],
  ],
  'KMC-002': [
    ['Pham Thu Ha', '베트남', '🇻🇳', '초급', '월수금 10:00', '010-2284-7710'],
    ['Chen Mei', '중국', '🇨🇳', '초급', '화목 14:00', '010-3319-6624'],
    ['Suman Gurung', '네팔', '🇳🇵', '중급', '화목 14:00', '010-7742-1186'],
    ['Jomar Reyes', '필리핀', '🇵🇭', '중급', '월수금 10:00', '010-6603-9928'],
    ['Alina Kim', '러시아(고려인)', '🇷🇺', '초급', '월수금 10:00', '010-8817-3305'],
    ['Oyuna Batbayar', '몽골', '🇲🇳', '초급', '화목 14:00', '010-9950-4417'],
    ['Fitri Handayani', '인도네시아', '🇮🇩', '중급', '월수금 10:00', '010-4408-2276'],
    ['Hana Suzuki', '일본', '🇯🇵', '중급', '화목 14:00', '010-3365-8801'],
  ],
  'KMC-003': [
    ['Tran Van Minh', '베트남', '🇻🇳', '초급', '월수금 18:00', '+84 91 220 3344'],
    ['Le Thu Trang', '베트남', '🇻🇳', '중급', '월수금 18:00', '+84 98 771 2201'],
    ['Pham Minh Anh', '베트남', '🇻🇳', '고급', '토 09:00', '+84 90 338 4410'],
    ['Do Quang Huy', '베트남', '🇻🇳', '초급', '토 09:00', '+84 93 662 1180'],
    ['Bui Ngoc Diep', '베트남', '🇻🇳', '중급', '월수금 18:00', '+84 96 550 7742'],
    ['Hoang Van Nam', '베트남', '🇻🇳', '중급', '토 09:00', '+84 97 224 6631'],
    ['Vu Thi Mai', '베트남', '🇻🇳', '초급', '월수금 18:00', '+84 92 118 3307'],
    ['Dang Thu Huong', '베트남', '🇻🇳', '고급', '토 09:00', '+84 90 774 2219'],
    ['Ngo Ba Khoa', '베트남', '🇻🇳', '초급', '토 09:00', '+84 94 331 8820'],
    ['Ly Thi Hoa', '베트남', '🇻🇳', '중급', '월수금 18:00', '+84 98 220 1145'],
  ],
};

const HOMEWORK_SEEDS = [
  {
    academy_code: 'KMC-001',
    title: '빈칸 채우기 · 초급 1회',
    game_code: 'fill_blank',
    difficulty: 'beginner',
    due_in_days: 3,
    memo: '조사 은/는, 이/가 구분에 집중하세요.',
  },
  {
    academy_code: 'KMC-001',
    title: '문장 순서 맞추기 · 중급',
    game_code: 'sentence_order',
    difficulty: 'intermediate',
    due_in_days: 5,
    memo: '문장 성분 순서를 소리 내어 읽으며 풀기.',
  },
  {
    academy_code: 'KMC-002',
    title: '단어 짝 맞추기 · 초급',
    game_code: 'word_match',
    difficulty: 'beginner',
    due_in_days: 2,
    memo: '생활 단어 20개 익히기.',
  },
  {
    academy_code: 'KMC-002',
    title: '받아쓰기 · 초급',
    game_code: 'listening_dictation',
    difficulty: 'beginner',
    due_in_days: 4,
    memo: '두 번 듣고 문장 그대로 쓰기.',
  },
  {
    academy_code: 'KMC-003',
    title: '동사 타이핑 · 초급',
    game_code: 'verb_typing',
    difficulty: 'beginner',
    due_in_days: 3,
    memo: '기본형과 -아요/어요 활용.',
  },
  {
    academy_code: 'KMC-003',
    title: '문장 변환 · 중급',
    game_code: 'sentence_transform',
    difficulty: 'intermediate',
    due_in_days: 6,
    memo: '존댓말로 바꿔 쓰기.',
  },
];

const NOTICE_SEEDS = [
  {
    title: '[본사] 12월 말문클릭 한국어 말하기 대회 — 가맹점 참가 접수',
    body:
      '안녕하세요, 말문클릭 본사입니다.\n\n12월 27일(일) 온라인으로 열리는 «말문클릭 한국어 말하기 대회»에 가맹점 원생을 초대합니다.\n\n· 참가 대상: 초급~고급 전 과정\n· 접수: 12월 20일까지 본사 담당자에게 원생 이름·급수 전달\n· 참가비: 없음 (가맹점 우대)\n· 시상: 대상 1명, 최우수상 3명, 우수상 10명\n\n원생들이 그동안 갈고닦은 한국어를 뽐낼 수 있도록 많은 참여 바랍니다.',
    pinned: true,
  },
  {
    title: '[본사] 겨울학기 게임·교재 업데이트 안내 (12/10 적용)',
    body:
      '겨울학기부터 다음 내용이 새로 적용됩니다.\n\n1) 「빈칸 채우기」 중급 문제 60문항 추가\n2) 「AI 아바타 하늘」과 자유 대화 주제 3종 추가 (카페·길찾기·TOPIK)\n3) 「방탈출」 TOPIK 코스 추가\n4) 교재 듣기 음원 2종 교체\n\n숙제로 내실 때 참고해 주세요.',
    pinned: false,
  },
];

/* ───────────────────────────── 생성 ───────────────────────────── */

function buildStudents(today) {
  const rows = [];
  for (const academy of ACADEMY_SEEDS) {
    const list = STUDENT_SEEDS[academy.code] || [];
    list.forEach(([name, country, flag, level, className, phone], i) => {
      rows.push({
        id: `stu_demo_${academy.code.replace('-', '').toLowerCase()}_${i + 1}`,
        academy_code: academy.code,
        name,
        country,
        country_flag: flag,
        level,
        class_name: className,
        phone,
        joined_at: isoDate(addDays(today, -90 + i * 3)),
        status: 'active',
        memo: '',
        demo: true,
        created_date: isoAt(addDays(today, -90 + i * 3)),
      });
    });
  }
  return rows;
}

function buildLearning(rand, today, students) {
  const rows = [];
  const base = mondayOf(today);
  const weeks = [];
  for (let i = 7; i >= 0; i -= 1) weeks.push(isoDate(addDays(base, -7 * i)));
  const levelBase = { 초급: 46, 중급: 62, 고급: 77 };
  for (const s of students) {
    const start = levelBase[s.level] || 55;
    const swing = 4 + rand() * 6;
    weeks.forEach((week, wi) => {
      const progress = (wi / 7) * (12 + rand() * 10);
      const noise = (rand() - 0.5) * 8;
      const score = Math.max(28, Math.min(99, Math.round(start + progress + noise)));
      rows.push({
        id: `lrn_demo_${s.id}_${wi}`,
        academy_code: s.academy_code,
        student_id: s.id,
        week,
        score,
        minutes: Math.round(80 + rand() * 90 + wi * 4),
        plays: Math.round(3 + rand() * 4),
        demo: true,
        created_date: isoAt(new Date(`${week}T10:00:00`)),
      });
    });
  }
  return rows;
}

function buildAttendance(rand, today, students) {
  const rows = [];
  // 최근 8수업일 중 마지막 날은 비워 둔다 → 원장이 직접 출석 체크하는 시연용
  const dates = [];
  for (let i = 15; i >= 1; i -= 2) dates.push(isoDate(addDays(today, -i)));
  dates.pop(); // 가장 최근 수업일은 미체크로 남긴다
  const statuses = Object.keys(ATTENDANCE_STATUS).filter((s) => s !== 'none');
  for (const s of students) {
    for (const date of dates) {
      const r = rand();
      let status = 'present';
      if (r > 0.94) status = 'absent';
      else if (r > 0.86) status = 'late';
      if (!statuses.includes(status)) status = 'present';
      rows.push({
        id: `att_demo_${s.id}_${date.replace(/-/g, '')}`,
        academy_code: s.academy_code,
        student_id: s.id,
        date,
        status,
        checked_at: isoAt(new Date(`${date}T10:30:00`)),
        demo: true,
        created_date: isoAt(new Date(`${date}T10:30:00`)),
      });
    }
  }
  return rows;
}

function buildHomework(rand, today) {
  const homework = [];
  const results = [];
  for (const h of HOMEWORK_SEEDS) {
    const id = `hw_demo_${h.academy_code.replace('-', '').toLowerCase()}_${h.game_code}`;
    homework.push({
      id,
      academy_code: h.academy_code,
      title: h.title,
      game_code: h.game_code,
      difficulty: h.difficulty,
      due_date: isoDate(addDays(today, h.due_in_days)),
      assigned_at: isoAt(addDays(today, -2)),
      memo: h.memo,
      demo: true,
      created_date: isoAt(addDays(today, -2)),
    });
    const students = (STUDENT_SEEDS[h.academy_code] || []).map((_, i) =>
      `stu_demo_${h.academy_code.replace('-', '').toLowerCase()}_${i + 1}`
    );
    students.forEach((sid, i) => {
      if (rand() < 0.62) {
        results.push({
          id: `hwr_demo_${id}_${i}`,
          academy_code: h.academy_code,
          homework_id: id,
          student_id: sid,
          status: 'done',
          score: Math.round(58 + rand() * 41),
          done_at: isoAt(addDays(today, -1)),
          demo: true,
          created_date: isoAt(addDays(today, -1)),
        });
      }
    });
  }
  return { homework, results };
}

function buildInvoices(today) {
  const rows = [];
  const months = [];
  for (let i = 2; i >= 0; i -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    months.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  }
  const studentCount = {};
  for (const a of ACADEMY_SEEDS) studentCount[a.code] = (STUDENT_SEEDS[a.code] || []).length;
  const currentMonth = months[months.length - 1];
  for (const a of ACADEMY_SEEDS) {
    for (const month of months) {
      const royalty = a.plan.royalty_per_student * studentCount[a.code];
      rows.push({
        id: `inv_demo_${a.code.replace('-', '').toLowerCase()}_${month.replace('-', '')}`,
        academy_code: a.code,
        month,
        base_fee: a.plan.monthly_fee,
        royalty,
        students: studentCount[a.code],
        total: a.plan.monthly_fee + royalty,
        status: month === currentMonth ? 'unpaid' : 'paid',
        due_date: `${month}-25`,
        paid_at: month === currentMonth ? '' : `${month}-22`,
        demo: true,
        created_date: isoAt(new Date(`${month}-01T09:00:00`)),
      });
    }
  }
  return rows;
}

function buildAcademies(today) {
  return ACADEMY_SEEDS.map((a) => ({
    ...a,
    demo: true,
    owner_user_id: '',
    memo: '샘플 가맹점입니다. 본사 화면에서 조건을 바꿔 보세요.',
    created_date: isoAt(new Date(`${a.joined_at}T09:00:00`)),
  }));
}

/* ───────────────────────────── 공개 API ───────────────────────────── */

export function isSeeded() {
  try {
    return localStorage.getItem(SEED_FLAG) === '1';
  } catch (e) {
    return false;
  }
}

export function hasAnyData() {
  return ALL_KEYS.some((k) => localRows(k).filter((r) => r.demo).length > 0);
}

/** 샘플 데이터를 로컬에 넣는다. force 없이 이미 넣었으면 아무 것도 하지 않는다. */
export function seedDemoData({ force = false } = {}) {
  if (!force && isSeeded()) return false;
  const rand = rng(20261213);
  const today = new Date();
  today.setHours(9, 0, 0, 0);

  const academies = buildAcademies(today);
  const students = buildStudents(today);
  const learning = buildLearning(rand, today, students);
  const attendance = buildAttendance(rand, today, students);
  const { homework, results } = buildHomework(rand, today);
  const invoices = buildInvoices(today);

  const notices = NOTICE_SEEDS.map((n, i) => ({
    id: `not_demo_${i + 1}`,
    title: n.title,
    body: n.body,
    pinned: n.pinned,
    author: '말문클릭 본사',
    demo: true,
    created_date: isoAt(addDays(today, -(i + 2) * 3)),
  }));

  const aiMissions = ACADEMY_SEEDS.flatMap((a, i) => [
    {
      id: `aim_demo_${a.code.replace('-', '').toLowerCase()}_1`,
      academy_code: a.code,
      title: 'AI 하늘과 카페에서 주문하기',
      scenario: 'cafe',
      level: '초급',
      due_date: isoDate(addDays(today, 7)),
      memo: '아메리카노 한 잔 주문하고, 사이즈와 온도를 말해 보세요.',
      demo: true,
      created_date: isoAt(addDays(today, -1)),
    },
    {
      id: `aim_demo_${a.code.replace('-', '').toLowerCase()}_2`,
      academy_code: a.code,
      title: 'AI 하늘과 오늘 하루 이야기',
      scenario: 'daily',
      level: i === 2 ? '중급' : '초급',
      due_date: isoDate(addDays(today, 10)),
      memo: '어제 한 일을 3문장으로 말해 보세요.',
      demo: true,
      created_date: isoAt(addDays(today, -1)),
    },
  ]);

  writeLocalRows('academies', academies);
  writeLocalRows('students', students);
  writeLocalRows('learning', learning);
  writeLocalRows('attendance', attendance);
  writeLocalRows('homework', homework);
  writeLocalRows('homeworkResults', results);
  writeLocalRows('invoices', invoices);
  writeLocalRows('notices', notices);
  writeLocalRows('aiMissions', aiMissions);

  try {
    localStorage.setItem(SEED_FLAG, '1');
  } catch (e) {
    /* 저장 실패 시 다음 방문에 다시 시도 */
  }
  return true;
}

/** 샘플 행만 지운다(직접 만든 자료는 남긴다). */
export function clearDemoData() {
  for (const key of ALL_KEYS) {
    const rows = localRows(key);
    const keep = rows.filter((r) => !r.demo);
    if (keep.length !== rows.length) writeLocalRows(key, keep);
  }
  try {
    // 다시 새로고침해도 샘플이 되살아나지 않도록 '이미 넣었다'로 표시해 둔다.
    localStorage.setItem(SEED_FLAG, '1');
  } catch (e) {
    /* 무시 */
  }
}
