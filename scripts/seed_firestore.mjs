#!/usr/bin/env node
/**
 * seed_firestore.mjs — 말문클릭 전용 Firebase(korean-click-flow)에 공개 콘텐츠를 넣는다.
 *
 * - 관리자 계정(admin@malmunclick.com)으로 로그인해 Firestore REST 로 문서를 쓴다.
 * - 교재 · 듣기교재 · 공지 · TV 영상 · 모의고사(문제 20문항) · 요금제
 *
 * 실행: node scripts/seed_firestore.mjs
 */
const PROJECT = 'korean-click-flow';
const API_KEY = 'AIzaSyClwPnSFcLPbn3-urvwyhShoa_hBb-QlRQ';
const ADMIN_EMAIL = process.env.MALMUNCLICK_ADMIN_EMAIL || '';
const ADMIN_PASSWORD = process.env.MALMUNCLICK_ADMIN_PASSWORD || '';

const DB = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

function fsValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(fsValue) } };
  if (typeof v === 'object') return { mapValue: { fields: toFields(v) } };
  return { stringValue: String(v) };
}

function toFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) fields[k] = fsValue(v);
  return fields;
}

async function signIn() {
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`;
  let res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, returnSecureToken: true }),
  });
  let body = await res.json();
  if (!res.ok || body.error) {
    res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, returnSecureToken: true }),
    });
    body = await res.json();
  }
  if (!res.ok || !body.idToken) {
    throw new Error(`로그인 실패: ${JSON.stringify(body).slice(0, 300)}`);
  }
  console.log(`admin ok uid=${body.localId}`);
  return { token: body.idToken, uid: body.localId };
}

async function putDoc(token, collection, id, data) {
  const url = `${DB}/${collection}/${encodeURIComponent(id)}?updateMask.fieldPaths=` +
    Object.keys(data).map((k) => encodeURIComponent(k)).join('&updateMask.fieldPaths=');
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ fields: toFields(data) }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${collection}/${id} 실패 ${res.status}: ${text.slice(0, 300)}`);
  }
  return id;
}

const NOW = new Date().toISOString();

/* ── 교재 ───────────────────────────────────────────── */
const TEXTBOOKS = [
  {
    slug: 'korean-basics-1', title: '말문클릭 한국어 기초 1', subtitle: '인사와 일상 표현',
    subject: '회화', level: 'beginner', level_label: '초급', book_type: 'webzine',
    cover_image_url: './covers/korean-basics-1.png', access_type: 'free',
    reader_url: './textbooks/korean-basics-1.html', viewer_type: 'heyzine',
    status: 'published', published_at: '2026-12-01T00:00:00.000Z', view_count: 128,
    listen_repeat_book_id: 'lr-basics',
  },
  {
    slug: 'korean-conversation-2', title: '말문클릭 한국어 회화 2', subtitle: '일상 대화와 감정 표현',
    subject: '회화', level: 'intermediate', level_label: '중급', book_type: 'webzine',
    cover_image_url: './covers/korean-conversation-2.png', access_type: 'free',
    reader_url: './textbooks/korean-conversation-2.html', viewer_type: 'heyzine',
    status: 'published', published_at: '2026-12-03T00:00:00.000Z', view_count: 96,
  },
  {
    slug: 'korean-business-3', title: '말문클릭 비즈니스 한국어', subtitle: '회의·이메일 표현',
    subject: '비즈니스', level: 'advanced', level_label: '고급', book_type: 'webzine',
    cover_image_url: './covers/korean-business-3.png', access_type: 'free',
    reader_url: './textbooks/korean-business-3.html', viewer_type: 'heyzine',
    status: 'published', published_at: '2026-12-05T00:00:00.000Z', view_count: 61,
  },
  {
    slug: 'korean-topik-listening', title: '말문클릭 듣기 집중 교재', subtitle: '받아쓰기·듣기 훈련',
    subject: '듣기', level: 'beginner', level_label: '초급', book_type: 'webzine',
    cover_image_url: './covers/korean-topik-listening.png', access_type: 'free',
    reader_url: './textbooks/korean-topik-listening.html', viewer_type: 'heyzine',
    status: 'published', published_at: '2026-12-07T00:00:00.000Z', view_count: 74,
    listen_repeat_book_id: 'lr-listening',
  },
];

/* ── 듣기따라하기 교재 ─────────────────────────────── */
const LISTEN_BOOKS = [
  { id: 'lr-basics', title: '따라 말하기 · 기초 문장 10', description: '짧은 문장을 듣고 그대로 따라 말해 보세요.', level: 'beginner',
    steps: [
      ['안녕하세요. 만나서 반가워요.', 'Hello. Nice to meet you.'],
      ['저는 매일 아침 커피를 마셔요.', 'I drink coffee every morning.'],
      ['오늘 날씨가 정말 좋아요.', 'The weather is really nice today.'],
      ['물 한 잔 주세요.', 'Please give me a glass of water.'],
      ['저는 한국어를 공부해요.', 'I study Korean.'],
      ['가방이 책상 위에 있어요.', 'The bag is on the desk.'],
      ['주말에 영화를 봐요.', 'I watch a movie on the weekend.'],
      ['한국어 발음이 어려워요.', 'Korean pronunciation is difficult.'],
      ['내일 친구를 만나요.', 'I am meeting a friend tomorrow.'],
      ['감사합니다. 천천히 말해 주세요.', 'Thank you. Please speak slowly.'],
    ] },
  { id: 'lr-listening', title: '받아쓰기 훈련 · 듣기 문장 10', description: '듣고 받아쓰기 좋은 문장으로 구성했습니다.', level: 'beginner',
    steps: [
      ['지금 어디에 가요?', 'Where are you going now?'],
      ['이 음식은 아주 맛있어요.', 'This food is very delicious.'],
      ['오늘은 몇 시에 시작해요?', 'What time does it start today?'],
      ['커피에 설탕을 넣어요.', 'I put sugar in the coffee.'],
      ['저는 집에서 밥을 먹어요.', 'I eat at home.'],
      ['이번 주말에 무엇을 할 계획이에요?', 'What are your plans this weekend?'],
      ['지하철역까지 걸어서 십 분쯤 걸려요.', 'It takes about ten minutes on foot to the subway station.'],
      ['그 식당은 예약을 미리 해야 해요.', 'You have to reserve that restaurant in advance.'],
      ['저는 아침을 거의 먹지 않아요.', 'I rarely eat breakfast.'],
      ['방이 조용하고 밝아서 마음에 들어요.', 'I like the room because it is quiet and bright.'],
    ] },
];

/* ── 공지 ───────────────────────────────────────────── */
const NOTICES = [
  { id: 'notice-welcome', title: '말문클릭이 새로워졌습니다', is_pinned: true, view_count: 214,
    content: '말문클릭이 Firebase 기반으로 새 단계를 시작했습니다.\n\n· 13종 학습 게임(타이핑·빈칸·문장나열·티키타카·듣기·받아쓰기·동사타이핑·틀린문장·단어매칭·낱말퍼즐·문장변신·이미지단어·단어폭주)\n· 교재 4종과 듣기따라하기 교재\n· 한국어 모의고사 1회분 무료 체험\n\n로그인하면 학습 기록과 랭킹이 저장됩니다.' },
  { id: 'notice-exam-1', title: '한국어 모의고사 1회 무료 공개', is_pinned: false, view_count: 158,
    content: '20문항 · 40분 구성의 모의고사 1회분을 무료로 공개했습니다. 회원가입 없이도 1회 체험할 수 있습니다.\n\n모의고사 → 말문클릭 한국어 모의고사 1회 → 무료 체험으로 시작하세요.' },
  { id: 'notice-textbook', title: '웹진 교재 4종 업데이트', is_pinned: false, view_count: 87,
    content: '기초·회화·비즈니스·듣기 교재를 새로 올렸습니다. 교재 화면에서 바로 읽고, 문장은 소리 내어 따라 읽어 보세요.' },
  { id: 'notice-maintenance', title: '서비스 점검 안내 (12월 20일 02:00~04:00)', is_pinned: false, view_count: 44,
    content: '12월 20일 새벽 2시부터 4시까지 서버 점검이 있습니다. 점검 중에는 학습 기록 저장이 잠시 멈출 수 있습니다.' },
  { id: 'notice-tv', title: '말문클릭 TV 오픈', is_pinned: false, view_count: 63,
    content: '한국어 학습 영상을 모은 말문클릭 TV가 열렸습니다. 한글 읽기부터 문장 만들기까지 영상으로 익혀 보세요.' },
];

/* ── TV 영상 ────────────────────────────────────────── */
const VIDEOS = [
  { id: 'video-hangeul', slug: 'read-hangeul-1hour', title: '1시간에 배우는 한글 읽기', category: 'class',
    youtube_url: 'https://www.youtube.com/watch?v=uNDf0V06m0w', source: 'Talk To Me In Korean',
    description: '한글 자모부터 받침까지 1시간 과정으로 정리한 강의입니다. 처음 시작하는 학습자에게 추천합니다.', duration_seconds: 3712 },
  { id: 'video-hangeul-part1', slug: 'hangeul-part1', title: '한글 쓰기 1편 — 모음과 자음', category: 'class',
    youtube_url: 'https://www.youtube.com/watch?v=AqFGHMxWtYk', source: 'Talk To Me In Korean',
    description: '한글의 기본 모음과 자음을 하나씩 익히는 입문 영상입니다.', duration_seconds: 599 },
  { id: 'video-grammar-core', slug: 'core-grammar-beginners', title: '초급 핵심 문법 총정리', category: 'class',
    youtube_url: 'https://www.youtube.com/watch?v=MiI4QWznwCQ', source: 'Talk To Me In Korean',
    description: '초급 과정에서 꼭 필요한 문법을 한 번에 정리합니다.', duration_seconds: 6174 },
  { id: 'video-sentence', slug: 'sentence-building', title: '문장 만들기 워크숍', category: 'textbook',
    youtube_url: 'https://www.youtube.com/watch?v=v8HgG1BAdzI', source: 'Talk To Me In Korean',
    description: '배운 단어로 문장을 만드는 연습을 함께 합니다.', duration_seconds: 5010 },
  { id: 'video-greetings', slug: 'simple-greetings', title: '처음 배우는 한국어 인사', category: 'news',
    youtube_url: 'https://www.youtube.com/shorts/eRb4A1N_qgg', source: 'Talk To Me In Korean',
    description: '안녕하세요·감사합니다·반갑습니다 같은 기본 인사를 짧게 익힙니다.', duration_seconds: 34 },
];

const PRICING = [
  { id: 'free', name: '무료', price_krw: 0, period: 'forever', features: ['13종 학습 게임', '교재 4종 열람', '모의고사 무료 체험', '학습 기록·랭킹'] },
  { id: 'premium', name: '프리미엄', price_krw: 9900, period: 'month', features: ['모든 교재·모의고사', '광고 없음', '상세 학습 분석'] },
];

async function main() {
  const { token, uid } = await signIn();

  for (const t of TEXTBOOKS) {
    await putDoc(token, 'textbooks', t.slug, { ...t, created_date: NOW, updated_date: NOW });
    console.log('textbook', t.slug);
  }

  for (const b of LISTEN_BOOKS) {
    await putDoc(token, 'listen_repeat_books', b.id, {
      title: b.title, description: b.description, level: b.level, step_count: b.steps.length,
      cover_image_url: './covers/korean-basics-1.png', created_date: NOW, updated_date: NOW,
    });
    for (let i = 0; i < b.steps.length; i += 1) {
      await putDoc(token, 'listen_repeat_steps', `${b.id}-${i + 1}`, {
        book_id: b.id, step_no: i + 1, korean_text: b.steps[i][0], translation: b.steps[i][1],
        created_date: NOW, updated_date: NOW,
      });
    }
    console.log('listen book', b.id, b.steps.length, 'steps');
  }

  for (const n of NOTICES) {
    await putDoc(token, 'notices', n.id, {
      title: n.title, content: n.content, is_pinned: n.is_pinned, view_count: n.view_count,
      status: 'published', image_urls: [], created_date: NOW, published_at: NOW, updated_date: NOW,
    });
    console.log('notice', n.id);
  }

  for (const v of VIDEOS) {
    const vid = new URL(v.youtube_url).pathname.replace('/', '');
    await putDoc(token, 'video_posts', v.id, {
      ...v,
      slug: v.slug,
      youtube_video_id: vid,
      thumbnail_url: `https://i.ytimg.com/vi/${new URL(v.youtube_url).pathname.split('/').pop()}/hqdefault.jpg`,
      is_published: true, view_count: 10,
      created_date: NOW, published_at: NOW, updated_date: NOW,
    });
    console.log('video', v.slug);
  }

  for (const p of PRICING) {
    await putDoc(token, 'pricing_tiers', p.id, { ...p, created_date: NOW, updated_date: NOW });
  }

  // 모의고사
  const banks = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../src/api/content/banks.json', import.meta.url), 'utf8'));
  const exam = banks.exams[0];
  await putDoc(token, 'exams', exam.id, {
    title: exam.title, description: exam.description, status: 'published', sort_order: 1,
    duration_minutes: exam.duration_minutes, question_count: exam.question_count,
    total_score: exam.total_score, round_label: exam.round_label, exam_type: exam.exam_type,
    level_code: exam.level_code, is_level_test: false, allow_retake: true,
    pdf_file_uri: './exams/mock-1.pdf', webzine_url: '', cover_image_url: './covers/korean-basics-1.png',
    trial_active: true, trial_intro_text: '회원가입 없이 실제 문제지로 1회 응시할 수 있습니다.',
    created_date: NOW, updated_date: NOW,
  });
  for (const q of exam.questions) {
    await putDoc(token, 'exam_questions', `${exam.id}-q${q.no}`, {
      exam_id: exam.id, question_number: q.no, prompt: q.prompt, options: q.options,
      correct_choice: q.answer, explanation: '', created_date: NOW, updated_date: NOW,
    });
  }
  console.log('exam', exam.id, exam.questions.length, 'questions');

  // 관리자 프로필
  await putDoc(token, 'users', uid, {
    email: ADMIN_EMAIL, full_name: '말문클릭 관리자', role: 'admin', created_date: NOW, updated_date: NOW,
  });
  await putDoc(token, 'user_profiles', uid, {
    user_id: uid, owner_user_id: uid, display_name: '말문클릭 관리자', role: 'admin',
    country_code: 'KR', created_date: NOW, updated_date: NOW,
  });

  console.log('done');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
