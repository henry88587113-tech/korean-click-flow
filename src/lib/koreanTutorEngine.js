/**
 * koreanTutorEngine.js — 말문클릭 AI 한국어 선생님의 내장 대화 엔진
 *
 * 왜 내장 엔진인가
 *  - 외부 LLM/음성 API를 부르면 대화마다 요금이 발생하고, 해외 학습자에게는 응답 지연이 생긴다.
 *  - 이 파일은 브라우저 안에서 문장을 직접 분석해 (1) 한국어 교정 + (2) 다음 질문을 만든다.
 *    외부 API 호출 0회 · 오프라인에서도 끊김 없이 작동한다.
 *  - 실시간 엔진(Google Gemini, 무료 체험 5회)은 externalEngineAdapter() 한 곳으로 연결되어 있고
 *    (src/lib/geminiTutor.js), 답을 못 받으면 이 내장 엔진이 그대로 이어 간다.
 *
 * 이 파일이 하는 일
 *  1) 상황별 회화 시나리오 6종 (자기소개 / 카페 주문 / 길 묻기 / TOPIK 말하기 / 일상 회화 / 자유 대화)
 *  2) 학습자 한국어 교정 — 조사(은/는·이/가·을/를·와/과·(으)로), 높임말, 띄어쓰기, 자주 틀리는 철자
 *  3) 교정 결과에 맞춘 선생님의 다음 한국어 질문 + 추천 답변 칩(한국어 + 영어 뜻)
 *  4) 한국어를 못 알아들었을 때(영어 입력·짧은 대답) 이어 가는 안내
 */
import { isDateQuestion, buildDateReply } from './kstTime.js';

/* ────────────────────────────── 1. 시나리오 ────────────────────────────── */

export const TUTOR_SCENARIOS = [
  {
    id: 'intro',
    emoji: '👋',
    title: '자기소개',
    title_en: 'Introduce yourself',
    level: '초급',
    goal: '이름 · 나라 · 취미로 첫 문장 만들기',
    goal_en: 'Name, country and hobby in your first sentences',
    opener: '안녕하세요! 저는 말문클릭 한국어 선생님 민준입니다. 만나서 반가워요. 이름이 어떻게 되세요?',
    opener_en: 'Hello! I am Minjun, your Korean teacher at Malmun Click. Nice to meet you. What is your name?',
    chips: [
      { ko: '제 이름은 마리예요.', en: 'My name is Marie.' },
      { ko: '저는 마리라고 해요.', en: 'I go by Marie.' },
      { ko: '안녕하세요, 저는 마리입니다.', en: 'Hello, I am Marie.' },
    ],
  },
  {
    id: 'cafe',
    emoji: '☕',
    title: '카페 주문',
    title_en: 'Order at a cafe',
    level: '초급',
    goal: '음료 · 사이즈 · 포장까지 한 번에 주문하기',
    goal_en: 'Order a drink, size and takeout in one go',
    opener: '어서 오세요! 여기는 말문 카페예요. 뭐 드릴까요?',
    opener_en: 'Welcome! This is Malmun Cafe. What can I get for you?',
    chips: [
      { ko: '아이스 아메리카노 한 잔 주세요.', en: 'One iced americano, please.' },
      { ko: '따뜻한 라떼 주세요.', en: 'A warm latte, please.' },
      { ko: '메뉴 좀 보여 주세요.', en: 'May I see the menu, please?' },
    ],
  },
  {
    id: 'direction',
    emoji: '🧭',
    title: '길 묻기',
    title_en: 'Ask for directions',
    level: '초급~중급',
    goal: '목적지 묻고 · 방향 알아듣고 · 다시 확인하기',
    goal_en: 'Ask where to go, follow directions, check again',
    opener: '안녕하세요! 길을 찾고 계세요? 어디에 가고 싶으세요?',
    opener_en: 'Hello! Are you looking for somewhere? Where do you want to go?',
    chips: [
      { ko: '지하철역이 어디에 있어요?', en: 'Where is the subway station?' },
      { ko: '이 근처에 편의점이 있어요?', en: 'Is there a convenience store near here?' },
      { ko: '여기에서 버스 정류장까지 어떻게 가요?', en: 'How do I get to the bus stop from here?' },
    ],
  },
  {
    id: 'topik',
    emoji: '📝',
    title: 'TOPIK 말하기',
    title_en: 'TOPIK speaking',
    level: '중급~고급',
    goal: '30초 답변 · 이유와 예를 붙여 말하기',
    goal_en: '30-second answers with reasons and examples',
    opener: '안녕하세요. TOPIK 말하기 연습을 시작하겠습니다. 먼저 자기소개를 30초 동안 해 보세요.',
    opener_en: 'Hello. Let us start TOPIK speaking practice. First, introduce yourself for 30 seconds.',
    chips: [
      { ko: '안녕하세요. 저는 마리입니다. 프랑스에서 왔고 한국어를 공부하고 있습니다.', en: 'Hello. I am Marie. I am from France and I am studying Korean.' },
      { ko: '저는 대학생이고 취미는 여행입니다.', en: 'I am a university student and my hobby is traveling.' },
      { ko: '한국 회사에서 일하고 싶어서 한국어를 배웁니다.', en: 'I am learning Korean because I want to work at a Korean company.' },
    ],
  },
  {
    id: 'daily',
    emoji: '🌤️',
    title: '일상 회화',
    title_en: 'Everyday talk',
    level: '초급~중급',
    goal: '오늘 · 날씨 · 주말 이야기 이어 가기',
    goal_en: 'Keep a chat about today, weather and the weekend',
    opener: '안녕하세요! 오늘 기분이 어때요?',
    opener_en: 'Hello! How do you feel today?',
    chips: [
      { ko: '오늘 기분이 좋아요.', en: 'I feel good today.' },
      { ko: '조금 피곤해요.', en: 'I am a little tired.' },
      { ko: '날씨가 좋아서 기분이 좋아요.', en: 'I feel good because the weather is nice.' },
    ],
  },
  {
    id: 'free',
    emoji: '💬',
    title: '자유 대화',
    title_en: 'Free talk',
    level: '중급~고급',
    goal: '내 생각을 길게, 자연스럽게 말하기',
    goal_en: 'Say your thoughts in longer, natural Korean',
    opener: '안녕하세요! 오늘은 편하게 이야기해요. 요즘 무엇에 관심이 있어요?',
    opener_en: 'Hello! Let us talk freely today. What are you interested in these days?',
    chips: [
      { ko: '요즘 한국 드라마를 보고 있어요.', en: 'These days I am watching Korean dramas.' },
      { ko: '요즘 운동을 시작했어요.', en: 'I started exercising these days.' },
      { ko: '요즘 한국어 공부에 재미를 붙였어요.', en: 'These days I have fun studying Korean.' },
    ],
  },
];

export function getScenario(id) {
  return TUTOR_SCENARIOS.find((s) => s.id === id) || TUTOR_SCENARIOS[0];
}

/** 화면에 그대로 노출하는 엔진 상태 문구 (과장 없이 사실만) */
export const TUTOR_ENGINE_STATUS = {
  key: 'gemini-live+local-ko-rules-v2',
  badge: 'Gemini 실시간 대화(무료 체험 5회) + 내장 한국어 엔진',
  short: 'Gemini AI 실시간 대화',
  detail:
    '처음 5번은 Gemini(gemini-3.5-flash-lite)가 한국 사람처럼 받아치고 조사·높임말 교정과 영어 해석을 함께 줍니다. 무료 체험 5회를 다 쓰면 유료 플랜 안내가 뜨고, 연결이 잠시 실패할 때만 내장 엔진이 대신 답합니다. 음성은 성우 음성(한국어 인준 · 고음질 MP3)으로 읽고, 연결이 지연될 때만 브라우저 내장 음성으로 자동 전환합니다. 음성 요금은 들지 않습니다.',
};

/** 실시간 엔진 연결 상태 — status 를 넘기면 실제 연결 상태를 그대로 보여 준다 */
export function externalEngineSlot(status = null) {
  const connected = Boolean(status?.connected);
  const remaining = status?.trial?.remaining;
  return {
    connected,
    provider: 'Google Gemini',
    model: status?.model || 'gemini-3.5-flash-lite',
    slot: 'externalEngineAdapter',
    remaining: typeof remaining === 'number' ? remaining : null,
    steps: [
      '① 학습자 발화 + 최근 8턴 대화를 Gemini 에 보낸다',
      '② 답이 오면 { ko, en, chips, corrected, issues, tip } 로 받아 화면에 쓴다',
      '③ 체험 5회를 다 쓰거나 402/429/시간초과면 내장 엔진으로 즉시 넘어간다',
    ],
  };
}

/** 실시간 엔진(무료 체험 5회) — 브라우저에서 Firestore 설정을 읽어 Gemini 를 호출한다 */
export async function externalEngineAdapter(payload) {
  try {
    const { askGeminiTutor } = await import('./geminiTutor.js');
    return await askGeminiTutor(payload || {});
  } catch (e) {
    return { ok: false, reason: 'not_connected' };
  }
}

/* ────────────────────────── 2. 한국어 교정 엔진 ────────────────────────── */

const HANGUL_START = 0xac00;
const HANGUL_END = 0xd7a3;

export function hasBatchim(word) {
  const text = String(word || '').trim();
  if (!text) return false;
  const code = text.charCodeAt(text.length - 1);
  if (code < HANGUL_START || code > HANGUL_END) return false;
  return (code - HANGUL_START) % 28 !== 0;
}

export function containsHangul(text) {
  return /[가-힣]/.test(String(text || ''));
}

/** 교정에 쓰는 명사 목록 — 조사 오류를 안전하게 잡기 위한 화이트리스트 */
const NOUNS = new Set([
  '저', '나', '너', '우리', '제', '내', '사람', '학생', '선생님', '친구', '가족', '엄마', '아빠', '어머니', '아버지',
  '동생', '형', '누나', '오빠', '언니', '남자', '여자', '아이', '아이들', '사람들', '친구들',
  '물', '밥', '음식', '커피', '차', '주스', '맥주', '소주', '빵', '우유', '사과', '과일', '채소', '고기', '김치',
  '책', '공책', '연필', '가방', '옷', '신발', '모자', '우산', '휴대폰', '전화', '컴퓨터', '돈', '카드', '표',
  '학교', '회사', '집', '도서관', '병원', '약국', '은행', '우체국', '시장', '가게', '카페', '식당', '편의점',
  '공항', '역', '정류장', '화장실', '공원', '영화관', '교실', '방', '거리', '길', '나라', '도시',
  '한국', '서울', '부산', '제주', '미국', '중국', '일본', '프랑스', '태국', '베트남', '영국', '독일',
  '한국어', '영어', '중국어', '일본어', '언어', '문법', '단어', '숙제', '시험', '수업', '공부', '영화', '음악',
  '노래', '춤', '운동', '축구', '야구', '게임', '여행', '사진', '그림', '독서', '취미', '꿈', '일', '직업',
  '시간', '날짜', '요일', '아침', '점심', '저녁', '밤', '주말', '오늘', '내일', '어제', '날씨', '비', '눈', '바람',
  '이름', '나이', '주소', '번호', '버스', '지하철', '택시', '기차', '비행기', '고양이', '강아지', '동물',
]);

const SPELLING_FIXES = [
  { wrong: '됬', right: '됐', why: '‘되다’의 과거형은 ‘됐(되었)’이에요. / The past of 되다 is 됐.' },
  { wrong: '몇일', right: '며칠', why: '‘며칠’이 바른 표기예요. / The correct spelling is 며칠.' },
  { wrong: '왠일', right: '웬일', why: '‘웬일’이 바른 표기예요. / 웬일 is correct here.' },
  { wrong: '오랫만', right: '오랜만', why: '‘오랜만’이 바른 표기예요. / 오랜만 is correct.' },
  { wrong: '금새', right: '금세', why: '‘금세’가 바른 표기예요. / 금세 is correct.' },
  { wrong: '어떻해', right: '어떡해', why: '‘어떡해(어떻게 해)’가 맞아요. / 어떡해 is correct.' },
  { wrong: '역활', right: '역할', why: '‘역할’이 바른 표기예요. / The correct word is 역할.' },
  { wrong: '희안', right: '희한', why: '‘희한하다’가 바른 표기예요. / 희한 is correct.' },
  { wrong: '설겆이', right: '설거지', why: '‘설거지’가 바른 표기예요. / 설거지 is correct.' },
  { wrong: '똑같히', right: '똑같이', why: '‘똑같이’로 써요. / Write 똑같이.' },
  { wrong: '할께', right: '할게', why: '소리와 달리 ‘할게’로 써요. / Write 할게, not 할께.' },
  { wrong: '갈께', right: '갈게', why: '‘갈게’가 바른 표기예요. / 갈게 is correct.' },
  { wrong: '찌게', right: '찌개', why: '‘찌개’가 바른 표기예요. / 찌개 is correct.' },
  { wrong: '떡볶기', right: '떡볶이', why: '‘떡볶이’가 바른 표기예요. / 떡볶이 is correct.' },
  { wrong: '배게', right: '베개', why: '‘베개’가 바른 표기예요. / 베개 is correct.' },
  { wrong: '설래', right: '설레', why: '‘설레다’가 바른 표기예요. / The verb is 설레다.' },
  { wrong: '않되', right: '안 되', why: '‘안 되다’는 ‘안’과 ‘되다’를 띄어 써요. / Write 안 되, not 않되.' },
  { wrong: '몰르', right: '모르', why: '‘모르다’가 바른 표기예요. / The verb is 모르다.' },
  { wrong: '이써', right: '있어', why: '‘있다’의 현재형은 ‘있어요’예요. / The verb is 있다.' },
  { wrong: '업서', right: '없어', why: '‘없다’의 현재형은 ‘없어요’예요. / The verb is 없다.' },
  { wrong: '조아', right: '좋아', why: '‘좋아(요)’로 써요. / Write 좋아, not 조아.' },
  { wrong: '가르켜', right: '가르쳐', why: '‘가르치다’가 바른 표기예요. / The verb is 가르치다.' },
  { wrong: '맞췄', right: '맞혔', why: '답을 알아낼 때는 ‘맞히다’를 써요. / Use 맞히다 for answers.' },
];

const SPACING_RULES = [
  { re: /할수\s*있/g, right: '할 수 있', why: '‘-ㄹ 수 있다’는 띄어 써요. / Write it with spaces: 할 수 있어요.' },
  { re: /할수/g, right: '할 수', why: '‘할 수’는 띄어 써요. / Write 할 수 with a space.' },
  { re: /것같/g, right: '것 같', why: '‘것 같다’는 띄어 써요. / Write 것 같아요 with spaces.' },
  { re: /거같/g, right: '거 같', why: '‘거 같다’는 띄어 써요. / Write 거 같아요 with spaces.' },
  { re: /몇개/g, right: '몇 개', why: '‘몇 개’는 띄어 써요. / Write 몇 개 with a space.' },
  { re: /한번더/g, right: '한 번 더', why: '‘한 번 더’는 띄어 써요. / Write 한 번 더 with spaces.' },
  { re: /밥먹/g, right: '밥 먹', why: '‘밥 먹다’는 띄어 써요. / Write 밥 먹었어요 with a space.' },
];

const POLITE_CONVERSIONS = [
  { re: /(먹|가|와|오|보|하|자)어$/, why: '' },
];

/* ── 시제 교정 ─────────────────────────────────────────────────────────
 * '저는 어제 학교에 가요'처럼 지난 일을 현재형으로 말하면 과거형으로 고쳐 준다.
 * (뮤즈 검수 FAIL: 시제를 고쳐 줬는데도 교정 카운터가 0회이고 설명이 없었음)
 *  · 지난 일을 가리키는 말(어제·지난주·작년…)이 문장에 있고
 *  · 문장 끝이 현재형(-아요/-어요/-해요, 줄임말 가요·와요·봐요 등)일 때만 고친다.
 *  · 모르는 동사는 건드리지 않는다(잘못 고치느니 두는 편이 낫다).
 */
const PAST_TIME_MARKERS = ['어제', '어젯밤', '그저께', '지난주', '지난달', '지난해', '작년', '예전에', '아까', '방금'];

const PRESENT_TO_PAST = {
  가요: '갔어요', 와요: '왔어요', 오요: '왔어요', 봐요: '봤어요', 사요: '샀어요', 자요: '잤어요',
  마셔요: '마셨어요', 먹어요: '먹었어요', 만나요: '만났어요', 배워요: '배웠어요', 가르쳐요: '가르쳤어요',
  공부해요: '공부했어요', 일해요: '일했어요', 운동해요: '운동했어요', 요리해요: '요리했어요', 청소해요: '청소했어요',
  좋아해요: '좋아했어요', 싫어해요: '싫어했어요', 사랑해요: '사랑했어요', 시작해요: '시작했어요', 끝나요: '끝났어요',
  도착해요: '도착했어요', 출발해요: '출발했어요', 쉬어요: '쉬었어요', 걸어요: '걸었어요', 읽어요: '읽었어요',
  써요: '썼어요', 들어요: '들었어요', 놀아요: '놀았어요', 이야기해요: '이야기했어요', 전화해요: '전화했어요',
  씻어요: '씻었어요', 웃어요: '웃었어요', 울어요: '울었어요', 서요: '섰어요',
  바빠요: '바빴어요', 아파요: '아팠어요', 좋아요: '좋았어요', 많아요: '많았어요', 재미있어요: '재미있었어요',
  맛있어요: '맛있었어요', 어려워요: '어려웠어요', 쉬워요: '쉬웠어요', 더워요: '더웠어요', 추워요: '추웠어요',
  예뻐요: '예뻤어요', 커요: '컸어요', 작아요: '작았어요', 비싸요: '비쌌어요', 싸요: '쌌어요',
  해요: '했어요', 줘요: '줬어요', 받아요: '받았어요', 보내요: '보냈어요', 배달해요: '배달했어요',
};

const ALREADY_PAST = /(았|었|했|였|렸|켰|췄|났|봤|갔|왔|샀|잤|쌌|줬|썼|씻었|ㄹ 거예요|을 거예요|겠어요|니다)$/;

function toPastForm(word) {
  const token = String(word || '').replace(/[.,!?~]/g, '');
  if (!token || ALREADY_PAST.test(token)) return null;
  if (PRESENT_TO_PAST[token]) return PRESENT_TO_PAST[token];
  return null;
}

/** 지난 일 표지 + 현재형 문장 끝 → 과거형으로 고친다. */
function fixTense(text, issues) {
  const source = String(text || '');
  if (!source) return source;
  const hasPastMarker = PAST_TIME_MARKERS.some((m) => source.includes(m));
  if (!hasPastMarker) return source;
  const tokens = source.split(' ');
  for (let i = tokens.length - 1; i >= 0; i -= 1) {
    const past = toPastForm(tokens[i]);
    if (!past || past === tokens[i]) continue;
    const before = tokens[i];
    tokens[i] = past;
    pushIssue(
      issues,
      'tense',
      before,
      past,
      '지난 일을 말할 때는 과거형을 써요. / Use the past tense when you talk about the past.',
    );
    break;
  }
  return tokens.join(' ');
}

function pushIssue(issues, kind, from, to, why) {
  const cleanFrom = String(from || '').trim();
  if (!cleanFrom || cleanFrom === to) return;
  if (issues.some((i) => i.from === cleanFrom && i.to === to)) return;
  issues.push({ kind, from: cleanFrom, to, why });
}

/**
 * 조사 교정 — 받침 유무로 은/는·이/가·을/를·와/과·(으)로를 바로잡는다.
 * 명사 화이트리스트에 있는 말에만 적용해 동사 활용형(먹은, 가는)을 건드리지 않는다.
 */
function fixParticles(text, issues) {
  const tokens = text.split(/(\s+)/);
  const out = tokens.map((token) => {
    if (!token || /^\s+$/.test(token)) return token;
    const pairs = [
      { a: '을', b: '를', kind: 'particle' },
      { a: '은', b: '는', kind: 'particle' },
      { a: '이', b: '가', kind: 'particle' },
      { a: '과', b: '와', kind: 'particle' },
    ];
    for (const pair of pairs) {
      for (const particle of [pair.a, pair.b]) {
        if (token.length <= particle.length || !token.endsWith(particle)) continue;
        const stem = token.slice(0, -particle.length);
        if (!NOUNS.has(stem)) continue;
        const correct = hasBatchim(stem) ? pair.a : pair.b;
        if (correct === particle) return token;
        const fixed = `${stem}${correct}`;
        pushIssue(
          issues,
          pair.kind,
          token,
          fixed,
          hasBatchim(stem)
            ? `‘${stem}’에는 받침이 있어서 ‘${correct}’을 써요. / Use ${correct} after a word ending with a consonant.`
            : `‘${stem}’에는 받침이 없어서 ‘${correct}’을 써요. / Use ${correct} after a word ending with a vowel.`,
        );
        return fixed;
      }
    }
    // (으)로 — 받침 ㄹ이거나 받침이 없으면 ‘로’, 그 밖의 받침이면 ‘으로’
    if (token.endsWith('으로') && token.length > 2) {
      const stem = token.slice(0, -2);
      if (NOUNS.has(stem)) {
        const jong = hasBatchim(stem) ? (stem.charCodeAt(stem.length - 1) - HANGUL_START) % 28 : 0;
        if (!hasBatchim(stem) || jong === 8) {
          const fixed = `${stem}로`;
          pushIssue(issues, 'particle', token, fixed, `‘${stem}’ 뒤에는 ‘로’를 써요. / Use 로 after a vowel or final ㄹ.`);
          return fixed;
        }
      }
    }
    if (token.endsWith('로') && token.length > 1) {
      const stem = token.slice(0, -1);
      if (NOUNS.has(stem) && hasBatchim(stem) && !stem.endsWith('ㄹ')) {
        const last = stem.charCodeAt(stem.length - 1) - HANGUL_START;
        const jong = last % 28;
        const rieul = 8;
        if (jong !== rieul) {
          const fixed = `${stem}으로`;
          pushIssue(issues, 'particle', token, fixed, `받침이 있는 ‘${stem}’ 뒤에는 ‘으로’를 써요. / Use 으로 after a consonant.`);
          return fixed;
        }
      }
    }
    return token;
  });
  return out.join('');
}

/** 반말 → 존댓말 (자주 쓰는 형태만) */
const POLITE_ENDINGS = [
  { re: /(먹|가|와|오|보|하|사|자|마시)어$/, make: (m, stem) => `${stem}어요` },
  { re: /(했|먹었|갔|왔|봤|샀|마셨)어$/, make: (m, stem) => `${stem}어요` },
  { re: /(좋|많|작|큰|예쁘|바쁘|아프)아$/, make: (m, stem) => `${stem}아요` },
  { re: /(좋|많|바쁘|아프|나쁘)다$/, make: (m, stem) => `${stem}아요` },
  { re: /이야$/, make: () => '이에요' },
  { re: /야$/, make: () => '이에요' },
  { re: /할래$/, make: () => '할래요' },
  { re: /갈래$/, make: () => '갈래요' },
  { re: /싶어$/, make: () => '싶어요' },
  { re: /없어$/, make: () => '없어요' },
  { re: /있어$/, make: () => '있어요' },
  { re: /몰라$/, make: () => '몰라요' },
  { re: /알아$/, make: () => '알아요' },
];

const FORMAL_SCENARIOS = new Set(['intro', 'cafe', 'direction', 'topik']);

/**
 * 학습자가 쓴/말한 한국어를 교정한다.
 * @param {string} input
 * @param {{scenarioId?: string}} [options]
 * @returns {{original:string, corrected:string, issues:Array, tips:Array, hasIssues:boolean, isEnglish:boolean, wordCount:number}}
 */
export function analyzeKorean(input, options = {}) {
  const scenarioId = options.scenarioId || 'daily';
  const original = String(input || '').trim().replace(/\s+/g, ' ');
  const issues = [];
  const tips = [];

  if (!original) {
    return { original: '', corrected: '', issues: [], tips: [], hasIssues: false, isEnglish: false, wordCount: 0 };
  }

  if (!containsHangul(original)) {
    return {
      original,
      corrected: '',
      issues: [],
      tips: ['한국어로 말해 볼까요? 아래 추천 문장을 따라 말하면 선생님이 바로 고쳐 드려요. / Try saying it in Korean. Tap a suggested sentence below.'],
      hasIssues: false,
      isEnglish: true,
      wordCount: original.split(/\s+/).filter(Boolean).length,
    };
  }

  let text = original;

  // 0) 명사 + 예요 → 이에요 (받침이 있을 때)
  text = text.replace(/([가-힣]{2,5})예요/g, (match, stem) => {
    if (!NOUNS.has(stem) || !hasBatchim(stem)) return match;
    const fixed = `${stem}이에요`;
    pushIssue(issues, 'spelling', match, fixed, `‘${stem}’에는 받침이 있어서 ‘이에요’를 써요. / Use 이에요 after a consonant.`);
    return fixed;
  });

  // 0-1) 목적어 조사 뒤에 띄어쓰기가 빠진 경우 (한국어를공부해요 → 한국어를 공부해요)
  text = text.replace(/([가-힣]{2,})(를|을)(?=[가-힣])/g, (match, stem, particle) => {
    if (!NOUNS.has(stem)) return match;
    pushIssue(issues, 'spacing', match, `${stem}${particle}␣`, '조사 뒤에는 띄어 써요. / Put a space after the particle.');
    return `${stem}${particle} `;
  });

  // 1) 자주 틀리는 철자
  for (const fix of SPELLING_FIXES) {
    if (!text.includes(fix.wrong)) continue;
    text = text.split(fix.wrong).join(fix.right);
    pushIssue(issues, 'spelling', fix.wrong, fix.right, fix.why);
  }

  // 2) 띄어쓰기
  for (const rule of SPACING_RULES) {
    if (rule.skip || !rule.re.test(text)) continue;
    const before = text;
    text = text.replace(rule.re, rule.right);
    if (before !== text) {
      const from = before.match(rule.re)?.[0] || '';
      pushIssue(issues, 'spacing', from, rule.right + (from.endsWith('있') ? '어요' : ''), rule.why);
    }
  }

  // 3) 조사
  text = fixParticles(text, issues);

  // 3-1) 시제 — '어제 … 가요' → '어제 … 갔어요'
  text = fixTense(text, issues);

  // 4) 높임말 — 격식 있는 상황에서 반말을 쓰면 존댓말로 바꿔 준다
  if (FORMAL_SCENARIOS.has(scenarioId) && /^나는(?=\s|$)/.test(text)) {
    text = text.replace(/^나는/, '저는');
    pushIssue(issues, 'politeness', '나는', '저는', '처음 만난 사람에게는 겸손한 말 ‘저’를 써요. / Use 저 with someone you just met.');
  }
  if (FORMAL_SCENARIOS.has(scenarioId) && !/(요|니다|까|세요|시다|죠)$/.test(text)) {
    for (const rule of POLITE_ENDINGS) {
      if (!rule.re.test(text)) continue;
      const before = text;
      text = text.replace(rule.re, (...args) => rule.make(...args));
      if (text !== before) {
        pushIssue(
          issues,
          'politeness',
          before.split(' ').slice(-1)[0],
          text.split(' ').slice(-1)[0],
          '이 상황에서는 존댓말(-요)로 말해요. / In this situation, use the polite -요 form.',
        );
      }
      break;
    }
  }

  // 5) 문장 끝 마침표 (텍스트 입력에만 해당)
  if (/[가-힣]$/.test(text)) {
    text = `${text}.`;
  }

  const wordCount = text.split(/\s+/).filter(Boolean).length;
  if (wordCount <= 2) {
    tips.push('짧은 대답도 문장으로 늘려 말해 보세요. 예) “네, 좋아요. 저는 커피를 마셔요.” / Try a full sentence, not just one word.');
  }
  if (scenarioId === 'topik' && wordCount < 10) {
    tips.push('TOPIK 말하기는 이유(왜냐하면)와 예(예를 들어)를 붙이면 점수가 올라가요. / Add a reason and an example for TOPIK.');
  }
  if (!/(그래서|하지만|그런데|왜냐하면|또한|그리고)/.test(text) && wordCount >= 6 && scenarioId !== 'cafe') {
    tips.push('연결어(그래서·하지만·그런데)를 넣으면 문장이 훨씬 자연스러워져요. / Connectors like 그래서 make you sound natural.');
  }

  return {
    original,
    corrected: text,
    issues,
    tips,
    hasIssues: issues.length > 0,
    isEnglish: false,
    wordCount,
  };
}

/** 칭찬 문구 */
export function praiseFor(issues) {
  if (!issues.length) return '와, 방금 진짜 자연스러웠어요! / Wow, that sounded so natural!';
  if (issues.length === 1) return '좋아요, 한 군데만 고치면 돼요! / Nice — just one small fix.';
  return '잘했어요! 같이 조금만 다듬어 봐요. / Good try! Let us polish it together.';
}

/* ─────────────────────────── 3. 선생님 응답 생성 ─────────────────────────── */

/**
 * 3-b. 한국인 주도형 티키타카 (#37532)
 *  · 내장 엔진의 문장은 정해져 있지만, 그대로 읽으면 "좋아요! …" 처럼 교과서처럼 들린다.
 *  · 학습자가 꺼낸 주제(음식·공부·여행·날씨…)에 맞춰 ① 짧은 리액션 ② 선생님 자신의 한마디
 *    ③ 바로 대답할 수 있는 다음 질문을 붙여, 사람이 대화를 끌고 가는 느낌을 만든다.
 *  · 존댓말(-요체)만 쓴다. TOPIK(합니다체)·역할극(카페 직원·길 안내)은 말투가 달라 그대로 둔다.
 */
const LEAD_SCENARIOS = new Set(['intro', 'daily', 'free']);

/** 교과서처럼 딱딱한 첫 마디 — 우리 리액션으로 바꾼다 */
const GENERIC_LEAD = /^(좋아요|그렇군요|재미있어요|흥미롭네요|좋은 생각이에요|그거 좋네요|네|아|와|정말요|멋져요)[!,.…~\s]*/;

const TOPIC_LEADS = [
  {
    id: 'food',
    test: /(불고기|김치|떡볶이|비빔밥|라면|치킨|고기|음식|맛있|매콤|배고|먹었|먹어|시켜)/,
    reactions: [['와, 그거 좋죠!', 'Oh, that is great!'], ['아, 진짜요?', 'Oh, really?'], ['맛있겠네요!', 'That sounds delicious!']],
    shares: [['저도 그거 좋아해서 자주 먹어요.', 'I like it too, so I eat it often.'], ['저도 지난주에 먹었는데 아직 생각나요.', 'I had it last week and still think about it.']],
    questions: [['그거 얼마였어요?', 'How much was it?'], ['어디에서 드셨어요?', 'Where did you eat it?']],
  },
  {
    id: 'drink',
    test: /(커피|라떼|아메리카노|차|음료|카페|마셔|마실)/,
    reactions: [['아, 좋은 선택이에요!', 'Oh, good choice!'], ['와, 저도 그거 좋아해요!', 'Wow, I like that too!']],
    shares: [['저는 아침마다 한 잔 마셔요.', 'I have a cup every morning.'], ['저도 그 카페에 자주 가요.', 'I often go to that cafe too.']],
    questions: [['따뜻한 걸로 드셨어요?', 'Did you have it hot?'], ['거기 커피 맛이 어땠어요?', 'How was the coffee there?']],
  },
  {
    id: 'study',
    test: /(한국어|공부|숙제|시험|문법|단어|배워|배우|어려|학원|수업)/,
    reactions: [['와, 대단해요!', 'Wow, that is great!'], ['아, 그 마음 알아요.', 'Oh, I know that feeling.'], ['정말요? 멋지네요!', 'Really? That is cool!']],
    shares: [['저도 처음엔 매일 10분씩 했어요.', 'I also did ten minutes a day at first.'], ['저는 그 부분이 제일 어려웠어요.', 'That part was the hardest for me too.']],
    questions: [['하루에 얼마나 공부하세요?', 'How long do you study a day?'], ['어떤 게 제일 어려워요?', 'Which part is hardest for you?']],
  },
  {
    id: 'work',
    test: /(회사|일해|일하고|직장|알바|출근|퇴근)/,
    reactions: [['아, 바쁘셨겠네요.', 'Oh, you must have been busy.'], ['와, 정말요?', 'Wow, really?']],
    shares: [['저도 예전에 회사에 다녔어요.', 'I worked at a company before too.'], ['저도 퇴근하면 제일 먼저 밥부터 먹어요.', 'After work I eat first thing too.']],
    questions: [['일이 많이 바쁘세요?', 'Are you very busy at work?'], ['몇 시에 퇴근하세요?', 'What time do you get off work?']],
  },
  {
    id: 'hobby',
    test: /(취미|운동|축구|야구|게임|음악|노래|드라마|영화|독서|책|사진|그림|여행|등산)/,
    reactions: [['와, 멋진 취미네요!', 'Wow, what a nice hobby!'], ['아, 저도 좋아해요!', 'Oh, I like that too!'], ['그거 재미있죠!', 'That is fun!']],
    shares: [['저도 주말에 그거 해요.', 'I do that on weekends too.'], ['저는 요즘에 그거에 빠져 있어요.', 'I am into that these days.']],
    questions: [['얼마나 자주 하세요?', 'How often do you do it?'], ['혼자 하세요, 같이 하세요?', 'Do you do it alone or with others?']],
  },
  {
    id: 'place',
    test: /(서울|부산|제주|여행|공원|바다|산|카페|집|근처|거기)/,
    reactions: [['아, 거기 좋죠!', 'Oh, that place is nice!'], ['와, 부럽네요!', 'Wow, I envy you!']],
    shares: [['저도 거기 자주 가요.', 'I go there often too.'], ['저는 지난달에 거기 갔었어요.', 'I went there last month.']],
    questions: [['거기 어땠어요?', 'How was it?'], ['거기까지 어떻게 가셨어요?', 'How did you get there?']],
  },
  {
    id: 'weather',
    test: /(날씨|비|눈|더워|더우|추워|추우|흐려|맑아|바람)/,
    reactions: [['와, 진짜요?', 'Oh, really?'], ['아, 그렇네요!', 'Oh, I see!'], ['에이, 아쉽네요!', 'Oh, what a shame!']],
    shares: [['저는 이런 날엔 산책을 해요.', 'On days like this I take a walk.'], ['저도 오늘 우산을 챙겼어요.', 'I brought an umbrella today too.']],
    questions: [['오늘 그쪽은 어때요?', 'How is it there today?'], ['내일은 어때요?', 'What about tomorrow?']],
  },
  {
    id: 'plan',
    test: /(주말|내일|오늘|계획|할 거|하려고|친구|가족|만나|약속|쉴)/,
    reactions: [['아, 좋겠네요!', 'Oh, that sounds nice!'], ['와, 재미있겠네요!', 'Wow, that sounds fun!'], ['에이, 아쉽네요!', 'Oh, what a shame!']],
    shares: [['저도 이번 주말에 친구를 만나요.', 'I am meeting a friend this weekend too.'], ['저는 주말엔 집에서 쉬어요.', 'On weekends I rest at home.']],
    questions: [['몇 시에 만나요?', 'What time are you meeting?'], ['누구랑 같이 가요?', 'Who are you going with?']],
  },
  {
    id: 'feeling',
    test: /(피곤|힘들|졸려|기분|좋아요|나빠|슬퍼|기뻐|행복|아파)/,
    reactions: [['에이, 아쉽네요!', 'Oh, that is a shame!'], ['아, 힘드셨겠어요.', 'Oh, that must have been hard.'], ['와, 저도 기분이 좋아요!', 'Wow, I feel good too!']],
    shares: [['저도 어제는 좀 피곤했어요.', 'I was a bit tired yesterday too.'], ['저는 그런 날엔 따뜻한 차를 마셔요.', 'On days like that I drink warm tea.']],
    questions: [['오늘은 좀 괜찮아요?', 'Are you feeling better today?'], ['어제는 뭐 하셨어요?', 'What did you do yesterday?']],
  },
];

function detectLeadTopic(text) {
  const value = String(text || '');
  if (!value) return null;
  return TOPIC_LEADS.find((t) => t.test.test(value)) || null;
}

/**
 * 내장 엔진 응답에 '한국인 주도형' 한 마디를 붙인다.
 * @param {{reply:{ko:string,en:string}, userText:string, turnIndex:number, scenarioId:string}} args
 */
export function leadTutorReply({ reply, userText = '', turnIndex = 0, scenarioId = 'intro' } = {}) {
  const base = reply || {};
  const ko = String(base.ko || '').trim();
  const en = String(base.en || '').trim();
  if (!ko) return base;
  if (!LEAD_SCENARIOS.has(scenarioId)) return base;
  if (turnIndex < 2) return base; // 첫 대답(이름·나라)은 그대로 — 인사가 먼저다

  const topic = detectLeadTopic(userText);
  if (!topic) return base;

  const generic = GENERIC_LEAD.exec(ko);
  const body = generic ? ko.slice(generic[0].length).trim() : ko;
  const [reactionKo, reactionEn] = topic.reactions[turnIndex % topic.reactions.length];
  const [shareKo, shareEn] = topic.shares[turnIndex % topic.shares.length];
  const needsQuestion = !/[?？]/.test(`${body}`);
  const [questionKo, questionEn] = topic.questions[turnIndex % topic.questions.length];

  const piecesKo = generic ? [reactionKo, shareKo, body] : [body];
  if (needsQuestion) piecesKo.push(questionKo);
  let composedKo = piecesKo.filter(Boolean).join(' ');
  // 전화에서 길면 듣기 힘들다 — 110자를 넘으면 선생님 한마디부터 덜어 낸다
  if (composedKo.length > 110 && generic) {
    composedKo = [reactionKo, body, needsQuestion ? questionKo : ''].filter(Boolean).join(' ');
  }
  if (composedKo.length > 130 && generic) {
    composedKo = [body, needsQuestion ? questionKo : ''].filter(Boolean).join(' ');
  }

  const piecesEn = generic ? [reactionEn, shareEn, en] : [en];
  if (needsQuestion) piecesEn.push(questionEn);
  const composedEn = piecesEn.filter(Boolean).join(' ');

  return {
    ...base,
    ko: composedKo,
    en: composedEn || en,
  };
}

const NAME_STOP = new Set(['학생', '사람', '한국', '중국', '일본', '미국', '프랑스', '태국', '베트남', '영국', '독일', '회사원', '선생님', '의사', '요리사', '대학생']);

function detectName(text) {
  const patterns = [
    /(?:제\s*이름은|저는|나는)\s*([가-힣]{2,6})/,
    /([가-힣]{2,6})\s*라고\s*해요/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (!m) continue;
    const name = String(m[1])
      .replace(/(이라고|라고)?(해요|합니다|입니다|이에요|예요|이야|야)$/, '')
      .trim();
    if (name.length >= 2 && name.length <= 4 && !NAME_STOP.has(name)) return name;
  }
  return null;
}

const COUNTRY_WORDS = {
  한국: ['한국', 'Korea'],
  프랑스: ['프랑스', 'France'],
  미국: ['미국', 'the US'],
  중국: ['중국', 'China'],
  일본: ['일본', 'Japan'],
  태국: ['태국', 'Thailand'],
  베트남: ['베트남', 'Vietnam'],
  영국: ['영국', 'the UK'],
  독일: ['독일', 'Germany'],
  인도: ['인도', 'India'],
  인도네시아: ['인도네시아', 'Indonesia'],
  필리핀: ['필리핀', 'the Philippines'],
  러시아: ['러시아', 'Russia'],
  브라질: ['브라질', 'Brazil'],
  스페인: ['스페인', 'Spain'],
};

const HOBBY_WORDS = {
  축구: ['축구', 'soccer'],
  야구: ['야구', 'baseball'],
  농구: ['농구', 'basketball'],
  게임: ['게임', 'games'],
  음악: ['음악', 'music'],
  노래: ['노래', 'singing'],
  드라마: ['드라마', 'dramas'],
  영화: ['영화', 'movies'],
  독서: ['독서', 'reading'],
  책: ['책 읽기', 'reading'],
  운동: ['운동', 'exercise'],
  요리: ['요리', 'cooking'],
  여행: ['여행', 'travel'],
  사진: ['사진', 'photography'],
  그림: ['그림', 'drawing'],
  춤: ['춤', 'dancing'],
  수영: ['수영', 'swimming'],
  등산: ['등산', 'hiking'],
  커피: ['커피', 'coffee'],
  강아지: ['강아지', 'dogs'],
  고양이: ['고양이', 'cats'],
};

const DRINK_WORDS = {
  아메리카노: ['아메리카노', 'americano'],
  라떼: ['라떼', 'latte'],
  커피: ['커피', 'coffee'],
  녹차: ['녹차', 'green tea'],
  차: ['차', 'tea'],
  주스: ['주스', 'juice'],
  물: ['물', 'water'],
  카푸치노: ['카푸치노', 'cappuccino'],
  모카: ['모카', 'mocha'],
  스무디: ['스무디', 'smoothie'],
  에이드: ['에이드', 'ade'],
};

function pick(list, turn) {
  if (!list || !list.length) return null;
  return list[turn % list.length];
}

function chip(ko, en) {
  return { ko, en };
}

/** 한국어 목적격 조사 자동 선택 — '축구' → '축구를', '음악' → '음악을' (2026-12-25: '(를)' 표기 제거) */
export function objectParticle(word) {
  const w = String(word || '').trim();
  if (!w) return '를';
  const code = w.charCodeAt(w.length - 1);
  const hasB = code >= HANGUL_START && code <= HANGUL_END && (code - HANGUL_START) % 28 !== 0;
  return hasB ? '을' : '를';
}

/* ── 자기소개 ── */

function respondIntro(text, turn) {
  const name = detectName(text);
  if (name && turn <= 2) {
    return {
      ko: `만나서 반가워요, ${name} 씨! 이름 발음도 좋아요. 어느 나라에서 오셨어요?`,
      en: `Nice to meet you, ${name}! Your pronunciation is good. Which country are you from?`,
      chips: [chip('저는 프랑스에서 왔어요.', 'I am from France.'), chip('미국 사람이에요.', 'I am American.'), chip('태국에서 왔어요.', 'I am from Thailand.')],
    };
  }
  const countryKey = Object.keys(COUNTRY_WORDS).find((k) => text.includes(k));
  if (countryKey) {
    const [koName, enName] = COUNTRY_WORDS[countryKey];
    return {
      ko: `${koName}에서 오셨군요! 정말 멋진 곳이에요. 지금은 한국에서 뭐 하세요? 학생이에요, 아니면 일하세요?`,
      en: `You are from ${enName}! That is wonderful. What do you do in Korea? Are you a student or do you work?`,
      chips: [chip('학생이에요. 한국어를 공부해요.', 'I am a student. I study Korean.'), chip('회사원이에요.', 'I am an office worker.'), chip('일하면서 공부해요.', 'I work and study.')],
    };
  }
  if (/(학생|공부|대학|학교)/.test(text)) {
    return {
      ko: '학생이시군요! 공부하면서 가장 재미있는 것은 뭐예요?',
      en: 'You are a student! What is the most fun part of studying?',
      chips: [chip('친구를 만나는 것이 재미있어요.', 'Meeting friends is fun.'), chip('새로운 단어를 배우는 것이 재미있어요.', 'Learning new words is fun.'), chip('아직 잘 모르겠어요.', 'I am not sure yet.')],
    };
  }
  if (/(회사|일해|직장|일하고)/.test(text)) {
    return {
      ko: '일하시면서 한국어를 배우시는군요, 대단해요! 취미는 뭐예요?',
      en: 'You work and learn Korean — that is great! What is your hobby?',
      chips: [chip('제 취미는 여행이에요.', 'My hobby is traveling.'), chip('음악 듣는 것을 좋아해요.', 'I like listening to music.'), chip('운동을 좋아해요.', 'I like exercising.')],
    };
  }
  const hobbyKey = Object.keys(HOBBY_WORDS).find((k) => text.includes(k));
  if (hobbyKey) {
    const [koHobby, enHobby] = HOBBY_WORDS[hobbyKey];
    return {
      ko: `${koHobby}${objectParticle(koHobby)} 좋아하시는군요, 멋진 취미예요! 얼마나 자주 하세요?`,
      en: `You like ${enHobby} — what a nice hobby! How often do you do it?`,
      chips: [chip('일주일에 두 번 해요.', 'I do it twice a week.'), chip('거의 매일 해요.', 'Almost every day.'), chip('주말에만 해요.', 'Only on weekends.')],
    };
  }
  if (/(한국어|공부|배우|어려|재미)/.test(text)) {
    return {
      ko: '한국어 공부, 정말 잘하고 계세요! 한국어에서 가장 어려운 것이 뭐예요?',
      en: 'You are doing well with Korean! What is the hardest part of Korean for you?',
      chips: [chip('발음이 어려워요.', 'Pronunciation is hard.'), chip('조사가 어려워요.', 'Particles are hard.'), chip('높임말이 어려워요.', 'Honorifics are hard.')],
    };
  }
  const fallback = [
    { ko: '오, 그렇구나! 한국에서 제일 좋아하는 곳은 어디예요?', en: 'Oh, I see! What is your favorite place in Korea?', chips: [chip('서울이 좋아요.', 'I like Seoul.'), chip('바다가 있는 곳이 좋아요.', 'I like places with the sea.'), chip('아직 잘 몰라요.', 'I do not know yet.')] },
    { ko: '아, 그렇구나! 한국 음식 중에서는 뭐가 제일 맛있어요?', en: 'Oh, I see! Which Korean food do you like the most?', chips: [chip('김치를 좋아해요.', 'I like kimchi.'), chip('떡볶이를 좋아해요.', 'I like tteokbokki.'), chip('매운 음식을 잘 못 먹어요.', 'I cannot eat spicy food well.')] },
    { ko: '오, 좋겠어요! 이번 주말엔 뭐 할 거예요?', en: 'Oh, that sounds fun! What are you doing this weekend?', chips: [chip('친구를 만날 거예요.', 'I will meet a friend.'), chip('집에서 쉴 거예요.', 'I will rest at home.'), chip('한국어를 공부할 거예요.', 'I will study Korean.')] },
  ];
  return pick(fallback, turn);
}

/* ── 카페 ── */

function respondCafe(text, turn) {
  const drinkKey = Object.keys(DRINK_WORDS).find((k) => text.includes(k));
  const hasIce = /(아이스|ice|차갑|시원)/i.test(text);
  const hasHot = /(따뜻|핫|hot|뜨거)/i.test(text);
  const size = text.match(/(작은|보통|큰|레귤러|라지|스몰|미디엄)/);

  if (/(메뉴|뭐가|추천|무슨)/.test(text)) {
    return {
      ko: '메뉴는 아메리카노, 카페라떼, 바닐라라떼, 녹차라떼가 있어요. 어떤 걸로 드릴까요?',
      en: 'We have americano, cafe latte, vanilla latte and green tea latte. Which would you like?',
      chips: [chip('아메리카노 주세요.', 'Americano, please.'), chip('카페라떼 주세요.', 'Cafe latte, please.'), chip('녹차라떼 주세요.', 'Green tea latte, please.')],
    };
  }
  if (size) {
    const sizeKo = { 작은: '작은', 스몰: '작은', 보통: '보통', 미디엄: '보통', 레귤러: '보통', 큰: '큰', 라지: '큰' }[size[1]] || '보통';
    return {
      ko: `네, ${sizeKo} 사이즈요. 드시고 가세요, 아니면 포장해 드릴까요?`,
      en: `I will prepare a ${sizeKo === '큰' ? 'large' : sizeKo === '작은' ? 'small' : 'medium'} size. Is it for here or to go?`,
      chips: [chip('매장에서 마실게요.', 'I will drink it here.'), chip('포장해 주세요.', 'To go, please.'), chip('가지고 갈게요.', 'I will take it out.')],
    };
  }
  if (/(매장|여기서|마실|포장|가지고|테이크아웃|to go)/i.test(text)) {
    return {
      ko: '네, 알겠어요. 결제는 카드로 하실 거예요?',
      en: 'Okay. How would you like to pay?',
      chips: [chip('카드로 할게요.', 'By card, please.'), chip('현금으로 낼게요.', 'I will pay in cash.'), chip('삼성페이로 할게요.', 'With Samsung Pay.')],
    };
  }
  if (/(카드|현금|페이|결제|pay)/i.test(text)) {
    return {
      ko: '네, 결제됐어요. 주문하실 때 성함이 어떻게 되세요?',
      en: 'Payment is done. What name should I put on the order?',
      chips: [chip('마리예요.', 'It is Marie.'), chip('제 이름은 김민수예요.', 'My name is Minsu Kim.'), chip('그냥 “M”이라고 써 주세요.', 'Just write “M”, please.')],
    };
  }
  if (drinkKey) {
    const [koDrink, enDrink] = DRINK_WORDS[drinkKey];
    const temp = hasIce ? '아이스' : hasHot ? '따뜻한' : '';
    if (temp) {
      return {
        ko: `아, ${temp} ${koDrink} 한 잔이요? 좋아요. 사이즈는 작은 거, 보통, 큰 거 중에 뭘로 드릴까요?`,
        en: `One ${temp === '아이스' ? 'iced' : 'warm'} ${enDrink}? Good choice. What size — small, medium or large?`,
        chips: [chip('보통 사이즈로 주세요.', 'Medium, please.'), chip('큰 걸로 주세요.', 'Large, please.'), chip('작은 걸로 주세요.', 'Small, please.')],
      };
    }
    return {
      ko: `네, ${koDrink}요. 따뜻하게 드릴까요, 아이스로 드릴까요?`,
      en: `${enDrink}, coming up. Would you like it hot or iced?`,
      chips: [chip('아이스로 주세요.', 'Iced, please.'), chip('따뜻하게 주세요.', 'Hot, please.'), chip('아무거나 괜찮아요.', 'Either is fine.')],
    };
  }
  if (/(얼마|가격|비싸|싸)/.test(text)) {
    return {
      ko: '아메리카노는 4,500원, 라떼는 5,000원이에요. 무엇으로 주문하시겠어요?',
      en: 'Americano is 4,500 won and a latte is 5,000 won. What would you like to order?',
      chips: [chip('아메리카노 한 잔 주세요.', 'One americano, please.'), chip('라떼 두 잔 주세요.', 'Two lattes, please.'), chip('조금 더 생각해 볼게요.', 'Let me think a little more.')],
    };
  }
  const fallback = [
    { ko: '네, 따뜻한 음료랑 아이스 음료가 다 있어요. 어떤 걸 좋아하세요?', en: 'Sure! We have both hot and iced drinks. Which do you prefer?', chips: [chip('아이스 음료를 좋아해요.', 'I like iced drinks.'), chip('따뜻한 차를 좋아해요.', 'I like warm tea.'), chip('커피를 좋아해요.', 'I like coffee.')] },
    { ko: '좋아요. 디저트도 드릴까요? 케이크와 쿠키가 있어요.', en: 'Good. Would you like a dessert too? We have cake and cookies.', chips: [chip('케이크 하나 주세요.', 'One cake, please.'), chip('아니요, 괜찮아요.', 'No, thank you.'), chip('쿠키 두 개 주세요.', 'Two cookies, please.')] },
    { ko: '감사합니다! 영수증 여기 있습니다. 맛있게 드세요!', en: 'Thank you! Here is your receipt. Enjoy your drink!', chips: [chip('감사합니다.', 'Thank you.'), chip('화장실이 어디예요?', 'Where is the restroom?'), chip('와이파이 비밀번호가 뭐예요?', 'What is the Wi-Fi password?')] },
  ];
  return pick(fallback, turn);
}

/* ── 길 묻기 ── */

const PLACES = [
  { keys: ['지하철', '역', 'subway'], ko: '지하철역', en: 'subway station', dir: '여기에서 쭉 직진하세요. 두 번째 사거리에서 왼쪽으로 도세요. 은행 옆에 있어요.', dirEn: 'Go straight from here. Turn left at the second intersection. It is next to the bank.' },
  { keys: ['버스', '정류장', 'bus'], ko: '버스 정류장', en: 'bus stop', dir: '이 길로 100미터만 걸어가세요. 편의점 앞에 있어요.', dirEn: 'Walk 100 meters down this street. It is in front of the convenience store.' },
  { keys: ['편의점', 'convenience'], ko: '편의점', en: 'convenience store', dir: '바로 앞 모퉁이를 오른쪽으로 돌면 있어요.', dirEn: 'Turn right at the corner right ahead and it is there.' },
  { keys: ['병원', 'hospital'], ko: '병원', en: 'hospital', dir: '버스를 타고 세 정거장 가세요. 시청 앞에서 내리면 보여요.', dirEn: 'Take the bus three stops. Get off in front of City Hall and you will see it.' },
  { keys: ['약국', 'pharmacy'], ko: '약국', en: 'pharmacy', dir: '저기 큰 건물 뒤에 있어요. 걸어서 5분쯤 걸려요.', dirEn: 'It is behind that big building. It takes about five minutes on foot.' },
  { keys: ['화장실', 'restroom', 'toilet'], ko: '화장실', en: 'restroom', dir: '2층으로 올라가서 오른쪽으로 가세요.', dirEn: 'Go up to the second floor and turn right.' },
  { keys: ['은행', 'bank'], ko: '은행', en: 'bank', dir: '정면으로 쭉 걸어가세요. 우체국 건너편이에요.', dirEn: 'Walk straight ahead. It is across from the post office.' },
];

function respondDirection(text, turn) {
  const place = PLACES.find((p) => p.keys.some((k) => text.toLowerCase().includes(k)));
  if (place) {
    return {
      ko: `${place.ko}요? ${place.dir} 다시 한 번 말씀드릴까요?`,
      en: `The ${place.en}? ${place.dirEn} Shall I say it again?`,
      chips: [chip('네, 다시 말해 주세요.', 'Yes, please say it again.'), chip('알겠습니다. 감사합니다.', 'I understand. Thank you.'), chip('걸어서 얼마나 걸려요?', 'How long does it take on foot?')],
    };
  }
  if (/(다시|못 알아|모르|천천히|한 번 더)/.test(text)) {
    return {
      ko: '천천히 다시 말씀드릴게요. 직진하세요. 그리고 왼쪽으로 도세요. 은행 옆입니다. 이제 아시겠어요?',
      en: 'Let me say it slowly. Go straight. Then turn left. It is next to the bank. Do you understand now?',
      chips: [chip('네, 알겠습니다.', 'Yes, I understand.'), chip('왼쪽이요?', 'Left, right?'), chip('은행이 어디예요?', 'Where is the bank?')],
    };
  }
  if (/(얼마나|몇 분|걸어|멀)/.test(text)) {
    return {
      ko: '걸어서 5분쯤 걸려요. 가까워요. 택시를 타지 않아도 돼요.',
      en: 'It takes about five minutes on foot. It is close — you do not need a taxi.',
      chips: [chip('네, 걸어갈게요.', 'I will walk.'), chip('택시를 타는 게 좋을까요?', 'Should I take a taxi?'), chip('감사합니다!', 'Thank you!')],
    };
  }
  if (/(왼쪽|오른쪽|직진|똑바로)/.test(text)) {
    return {
      ko: '네, 맞아요! 왼쪽으로 도는 것이에요. 그리고 은행을 찾으세요. 은행 옆에 지하철역이 있어요.',
      en: 'Yes, exactly! You turn left, then look for the bank. The subway station is next to it.',
      chips: [chip('네, 찾았어요!', 'Yes, I found it!'), chip('감사합니다. 안녕히 계세요.', 'Thank you. Goodbye!'), chip('길을 잃었어요.', 'I am lost.')],
    };
  }
  const fallback = [
    { ko: '네, 말씀하세요. 어디에 가고 싶으세요? 지하철역, 버스 정류장, 편의점 중에 어디예요?', en: 'Sure, tell me. Where do you want to go — subway station, bus stop or convenience store?', chips: [chip('지하철역에 가고 싶어요.', 'I want to go to the subway station.'), chip('편의점을 찾고 있어요.', 'I am looking for a convenience store.'), chip('버스 정류장이 어디예요?', 'Where is the bus stop?')] },
    { ko: '여기서 멀지 않아요. 걸어서 갈 수 있어요. 지도를 보여 드릴까요?', en: 'It is not far from here. You can walk. Shall I show you on the map?', chips: [chip('네, 보여 주세요.', 'Yes, please show me.'), chip('괜찮아요, 걸어갈게요.', 'It is okay, I will walk.'), chip('감사합니다.', 'Thank you.')] },
    { ko: '네, 조심히 가세요! 길 잃으면 다시 물어보세요.', en: 'Have a safe trip! If you get lost, ask me again. I will be here.', chips: [chip('감사합니다!', 'Thank you!'), chip('안녕히 계세요.', 'Goodbye.'), chip('또 만나요.', 'See you again.')] },
  ];
  return pick(fallback, turn);
}

/* ── TOPIK ── */

function respondTopik(text, turn, analysis) {
  const words = analysis?.wordCount || text.split(/\s+/).filter(Boolean).length;
  if (words < 6) {
    return {
      ko: '좋은 시작이에요. 조금 더 길게 말해 볼까요? “저는 ~입니다. 왜냐하면 ~기 때문입니다. 예를 들어 ~” 순서로 30초 동안 말해 보세요.',
      en: 'Good start. Let us make it longer. Try: “I am ~. Because ~. For example ~” for 30 seconds.',
      chips: [chip('저는 마리입니다. 한국어를 배우는 이유는 한국에서 일하고 싶기 때문입니다.', 'I am Marie. I am learning Korean because I want to work in Korea.'), chip('제 취미는 여행입니다. 왜냐하면 새로운 문화를 배울 수 있기 때문입니다.', 'My hobby is traveling because I can learn new cultures.'), chip('다시 천천히 말해 볼게요.', 'Let me try again slowly.')],
    };
  }
  const questions = [
    {
      ko: '네, 잘 들었습니다. 발음이 자연스러워요. 이번에는 주제를 바꿔 볼게요. “주말에 보통 무엇을 하십니까?” 이유와 함께 대답해 보세요.',
      en: 'Good, I heard you clearly. Now let us change the topic: “What do you usually do on weekends?” Answer with a reason.',
      chips: [chip('저는 보통 친구를 만납니다. 왜냐하면 함께 있으면 기분이 좋기 때문입니다.', 'I usually meet friends because I feel good with them.'), chip('주말에는 집에서 쉬고 한국어를 공부합니다.', 'On weekends I rest and study Korean.'), chip('운동을 합니다. 건강에 좋기 때문입니다.', 'I exercise because it is good for my health.')],
    },
    {
      ko: '좋아요! 이번에는 “가장 좋아하는 한국 음식과 그 이유”를 말해 보세요. 맛 · 향 · 기억을 넣으면 좋아요.',
      en: 'Good! Now tell me your favorite Korean food and why. Adding taste, smell or a memory helps.',
      chips: [chip('저는 김치찌개를 좋아합니다. 매운데 깊은 맛이 있기 때문입니다.', 'I like kimchi stew because it is spicy and deep in flavor.'), chip('떡볶이를 좋아합니다. 학교 앞에서 친구들과 먹던 기억이 있기 때문입니다.', 'I like tteokbokki because I remember eating it with friends near school.'), chip('비빔밥을 좋아합니다. 여러 가지 채소를 먹을 수 있기 때문입니다.', 'I like bibimbap because I can eat many vegetables.')],
    },
    {
      ko: '잘 말했어요. 마지막으로 “한국에서 살면서 어려웠던 일”을 말해 보세요. 그때 어떻게 해결했는지도 꼭 넣어 주세요.',
      en: 'Well said. Finally, tell me something difficult about living in Korea, and how you solved it.',
      chips: [chip('처음에는 한국어가 어려웠습니다. 그래서 매일 한 시간씩 공부했습니다.', 'Korean was hard at first, so I studied one hour every day.'), chip('길을 찾는 것이 어려웠습니다. 지도 앱을 사용해서 해결했습니다.', 'Finding my way was hard; I solved it with a map app.'), chip('음식이 매워서 힘들었습니다. 조금씩 익숙해졌습니다.', 'Spicy food was hard, but I got used to it.')],
    },
    {
      ko: '수고하셨습니다. 오늘 답변은 이유와 예가 잘 들어 있었어요. 다음에는 문장 끝을 “-습니다”로 통일하면 더 좋아요. 다시 연습해 볼까요?',
      en: 'Well done. Your answers had reasons and examples. Next time, keep sentence endings consistent with -습니다. Shall we practice again?',
      chips: [chip('네, 다시 해 볼게요.', 'Yes, let us try again.'), chip('제 답변에서 틀린 부분을 알려 주세요.', 'Please tell me what was wrong in my answer.'), chip('오늘은 여기까지 할게요.', 'Let us stop here today.')],
    },
  ];
  return pick(questions, Math.max(0, turn - 1));
}

/* ── 일상 ── */

function respondDaily(text, turn) {
  if (/(날씨|비|눈|더워|추워|맑|흐려)/.test(text)) {
    return {
      ko: '아, 오늘 날씨 얘기군요! 이런 날엔 보통 뭐 하세요?',
      en: 'You talked about the weather! What do you usually do on a day like this?',
      chips: [chip('집에서 영화를 봐요.', 'I watch movies at home.'), chip('친구와 산책을 해요.', 'I take a walk with a friend.'), chip('카페에서 책을 읽어요.', 'I read a book at a cafe.')],
    };
  }
  if (/(피곤|졸려|힘들|바빠)/.test(text)) {
    return {
      ko: '아이고, 많이 피곤하시겠어요. 어젠 몇 시에 잤어요?',
      en: 'You must be tired. Get good rest today. What time did you go to bed last night?',
      chips: [chip('열두 시에 잤어요.', 'I went to bed at twelve.'), chip('너무 늦게 잤어요.', 'I went to bed too late.'), chip('잠을 잘 못 잤어요.', 'I did not sleep well.')],
    };
  }
  if (/(주말|토요일|일요일|쉬는 날)/.test(text)) {
    return {
      ko: '오, 주말 계획이 있으시군요! 누구랑 같이 해요?',
      en: 'You have weekend plans! Who are you going with?',
      chips: [chip('혼자 할 거예요.', 'I will do it alone.'), chip('친구와 함께 할 거예요.', 'I will do it with a friend.'), chip('가족과 함께 할 거예요.', 'I will do it with my family.')],
    };
  }
  if (/(먹|음식|점심|저녁|배고|맛있)/.test(text)) {
    return {
      ko: '와, 맛있는 얘기네요! 오늘 뭐 먹었어요?',
      en: 'That sounds delicious! What did you eat today?',
      chips: [chip('김치찌개를 먹었어요.', 'I ate kimchi stew.'), chip('빵과 커피를 먹었어요.', 'I had bread and coffee.'), chip('아직 안 먹었어요.', 'I have not eaten yet.')],
    };
  }
  if (/(운동|걷|달리|헬스|요가)/.test(text)) {
    return {
      ko: '오, 운동하시는군요! 일주일에 몇 번쯤 해요?',
      en: 'You exercise — that is great! How many times a week do you exercise?',
      chips: [chip('일주일에 세 번 해요.', 'Three times a week.'), chip('매일 조금씩 해요.', 'A little every day.'), chip('요즘은 못 했어요.', 'I could not do it lately.')],
    };
  }
  if (/(좋아|행복|기뻐|즐거|신나)/.test(text)) {
    return {
      ko: '와, 기분 좋으시구나! 오늘 좋았던 일 하나만 더 얘기해 주세요.',
      en: 'You are in a good mood! Tell me one more good thing about today.',
      chips: [chip('친구에게 좋은 소식을 들었어요.', 'I heard good news from a friend.'), chip('맛있는 점심을 먹었어요.', 'I had a delicious lunch.'), chip('날씨가 좋아서 기분이 좋아요.', 'The weather is nice, so I feel good.')],
    };
  }
  const fallback = [
    { ko: '아, 그렇구나! 오늘 하루 중에 제일 기억에 남는 일은 뭐예요?', en: 'I see! What was the most memorable thing about today?', chips: [chip('친구를 만난 일이에요.', 'Meeting a friend.'), chip('맛있는 음식을 먹은 일이에요.', 'Eating good food.'), chip('특별한 일이 없었어요.', 'Nothing special happened.')] },
    { ko: '그럼 이번 주말엔 뭐 하고 싶어요?', en: 'Good. What do you want to do this weekend?', chips: [chip('여행을 가고 싶어요.', 'I want to go on a trip.'), chip('집에서 푹 쉬고 싶어요.', 'I want to rest at home.'), chip('친구를 만나고 싶어요.', 'I want to meet a friend.')] },
    { ko: '오, 재밌네요! 한국 생활에서 제일 좋은 점은 뭐예요?', en: 'Interesting! What is the best thing about living in Korea?', chips: [chip('사람들이 친절해요.', 'People are kind.'), chip('교통이 편리해요.', 'Transportation is convenient.'), chip('음식이 맛있어요.', 'The food is delicious.')] },
  ];
  return pick(fallback, turn);
}

/* ── 자유 대화 ── */

function respondFree(text, turn) {
  if (/(드라마|영화|netflix|넷플릭스|예능)/i.test(text)) {
    return {
      ko: '오, 무슨 드라마 보고 있어요? 이야기도 궁금해요.',
      en: 'What drama are you watching? I am curious about the story.',
      chips: [chip('로맨스 드라마를 보고 있어요.', 'I am watching a romance drama.'), chip('요즘 아주 인기 있는 드라마예요.', 'It is a very popular drama these days.'), chip('한국어 공부에 도움이 돼요.', 'It helps me study Korean.')],
    };
  }
  if (/(운동|헬스|산책|달리기)/.test(text)) {
    return {
      ko: '오, 운동 시작하셨군요! 왜 시작하게 됐어요?',
      en: 'You started exercising! What made you start?',
      chips: [chip('건강을 위해서 시작했어요.', 'I started for my health.'), chip('스트레스를 풀고 싶어서요.', 'I wanted to relieve stress.'), chip('친구가 같이 하자고 했어요.', 'A friend asked me to join.')],
    };
  }
  if (/(한국어|공부|시험|topik|토픽)/i.test(text)) {
    return {
      ko: '한국어 공부에 재미를 붙이셨다니 좋네요! 어떤 방법으로 공부해요?',
      en: 'I am glad you enjoy studying Korean! How do you study?',
      chips: [chip('매일 30분씩 공부해요.', 'I study 30 minutes every day.'), chip('드라마를 보면서 공부해요.', 'I study while watching dramas.'), chip('선생님과 대화로 연습해요.', 'I practice by talking with a teacher.')],
    };
  }
  if (/(여행|산|바다|서울|부산|제주)/.test(text)) {
    return {
      ko: '여행 이야기 좋아요! 가장 기억에 남는 여행지는 어디예요?',
      en: 'I love travel stories! Which trip do you remember the most?',
      chips: [chip('제주도가 가장 좋았어요.', 'Jeju Island was the best.'), chip('부산 바다가 기억에 남아요.', 'I remember the sea in Busan.'), chip('아직 여행을 많이 못 했어요.', 'I have not traveled much yet.')],
    };
  }
  if (/(일|회사|직장|공부하는|대학)/.test(text)) {
    return {
      ko: '바쁘신데도 한국어 공부를 계속하시네요. 왜 계속하고 싶어요?',
      en: 'You sound busy. What keeps you studying Korean anyway?',
      chips: [chip('한국에서 더 잘 살고 싶어서요.', 'I want to live better in Korea.'), chip('꿈이 있어서 꾸준히 공부해요.', 'I study steadily for my dream.'), chip('한국 친구와 이야기하고 싶어서요.', 'I want to talk with Korean friends.')],
    };
  }
  const fallback = [
    { ko: '오, 흥미롭네요! 왜 그렇게 생각해요?', en: 'Interesting! Why do you think so?', chips: [chip('재미있어서요.', 'Because it is fun.'), chip('제 생활에 도움이 돼서요.', 'Because it helps my life.'), chip('잘 모르겠지만 좋아요.', 'I am not sure, but I like it.')] },
    { ko: '조금 더 말해 주세요. 그 일이 언제 있었어요?', en: 'Tell me more. When did that happen?', chips: [chip('지난주에 있었어요.', 'It happened last week.'), chip('어제 있었어요.', 'It happened yesterday.'), chip('오래전 일이에요.', 'It was a long time ago.')] },
    { ko: '오, 좋은 생각이에요. 그걸 조금 더 길게 말해 볼까요?', en: 'Good thought. Can you say that in a longer sentence?', chips: [chip('저는 그것이 중요하다고 생각해요. 왜냐하면 삶을 풍요롭게 하기 때문이에요.', 'I think it is important because it enriches life.'), chip('제 생각에는 그것이 좋은 선택이에요.', 'In my opinion, that is a good choice.'), chip('다시 말해 볼게요.', 'Let me say it again.')] },
  ];
  return pick(fallback, turn);
}

const RESPONDERS = {
  intro: respondIntro,
  cafe: respondCafe,
  direction: respondDirection,
  topik: respondTopik,
  daily: respondDaily,
  free: respondFree,
};

/**
 * 교정 결과를 반영해 선생님의 다음 한국어 질문을 만든다.
 * @returns {{ko:string, en:string, chips:Array<{ko:string,en:string}>, praise:string, tip:string|null}}
 */
export function buildTutorTurn({ scenarioId = 'intro', turnIndex = 0, userText = '', analysis = null }) {
  const scenario = getScenario(scenarioId);

  // 오늘/내일/어제 날짜·요일·시각 질문 — LLM 실패로 내장 엔진까지 왔을 때도 정확히 답한다 (2026-12-26)
  if (isDateQuestion(userText)) {
    return {
      ko: buildDateReply(userText, 'ko'),
      en: buildDateReply(userText, 'en'),
      chips: scenario.chips,
      praise: '',
      tip: '한국 시간(Asia/Seoul) 기준 오늘이에요. / That is today in Korea time (Asia/Seoul).',
    };
  }

  if (analysis?.isEnglish) {
    return {
      ko: '한국어로 말해 볼까요? 아래 문장을 그대로 따라 말해 보세요. 제가 다시 들어 볼게요.',
      en: 'Shall we try in Korean? Say the sentence below just as it is. I will listen again.',
      chips: scenario.chips,
      praise: '영어로 말해 주셔서 고마워요! / Thanks for telling me in English!',
      tip: '한국어로 말하면 발음과 문법을 바로 고쳐 드릴 수 있어요. / In Korean, I can correct you right away.',
    };
  }

  const responder = RESPONDERS[scenario.id] || respondIntro;
  const reply = responder(analysis?.corrected || userText, turnIndex, analysis) || {
    ko: scenario.opener,
    en: scenario.opener_en,
    chips: scenario.chips,
  };

  // 한국인 주도형 티키타카 — 리액션 + 선생님 한마디 + 바로 대답할 수 있는 질문 (#37532)
  const led = leadTutorReply({
    reply,
    userText: analysis?.corrected || userText,
    turnIndex,
    scenarioId: scenario.id,
  });

  const tip = analysis?.tips?.[0] || null;

  // 메아리 교정(recast) — 어색한 문장도 혼내지 않고, 한국인이 실제로 쓰는 말로 살짝 되받아 준다.
  // 예) "아, 아이스 아메리카노 한 잔 주세요 하시는 거죠? 네, 사이즈는 뭘로 드릴까요?"
  let ko = led.ko;
  const fixed = String(analysis?.corrected || '').trim();
  if (analysis?.hasIssues && fixed && scenario.id !== 'topik' && fixed.length <= 48 && !ko.includes(fixed.replace(/\.$/, ''))) {
    const recast = `아, '${fixed.replace(/\.$/, '')}' 이렇게 말하시는 거죠? `;
    if (recast.length + ko.length <= 120) ko = recast + ko;
  }
  const en = led.en;
  return {
    ko,
    en,
    chips: reply.chips,
    praise: praiseFor(analysis?.issues || []),
    tip,
  };
}

/** 학습자 첫 화면용 인사 메시지 */
export function buildOpening(scenarioId) {
  const s = getScenario(scenarioId);
  return { ko: s.opener, en: s.opener_en, chips: s.chips };
}

/** 브라우저(과금 없음)에서 동작하는 엔진인지 — 항상 true (내장 엔진) */
export function isLocalEngineActive() {
  return true;
}

/* ───────────────── 4. 연습 기록 (브라우저 저장, 개인정보 없음) ───────────────── */

const STORE_KEY = 'malmun_ai_tutor_history_v1';

export function loadTutorHistory() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const data = raw ? JSON.parse(raw) : null;
    return {
      turns: Number(data?.turns) || 0,
      corrections: Number(data?.corrections) || 0,
      lastScenario: data?.lastScenario || null,
      lastAt: data?.lastAt || null,
    };
  } catch (e) {
    return { turns: 0, corrections: 0, lastScenario: null, lastAt: null };
  }
}

export function recordTutorTurn({ scenarioId, corrected = false }) {
  const prev = loadTutorHistory();
  const next = {
    turns: prev.turns + 1,
    corrections: prev.corrections + (corrected ? 1 : 0),
    lastScenario: scenarioId || prev.lastScenario,
    lastAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(next));
  } catch (e) {
    /* 저장 실패해도 대화는 계속된다 */
  }
  return next;
}

export function resetTutorHistory() {
  try {
    localStorage.removeItem(STORE_KEY);
  } catch (e) {
    /* noop */
  }
}
