// 🎲 미니 서울 v2.3.0 — Lv.2 랜덤 변형 (암기 방지)
//   · Lv.1 문제를 마스터하면 같은 상황을 물건 이름 · 개수(한 잔/두 잔/세 잔) · 온도(아이스/따뜻한) · 가격(4,000원/5,500원/7,000원)만
//     살짝 바꿔 다시 낸다 — 한국어 문장은 100% 자연스럽게, 채점 규칙(rules)과 모범 문장(model)·보기(choices)도 바뀐 문제에 딱 맞춘다
//   · 씨앗(seed)을 주면 항상 같은 변형이 나온다(단위 테스트용) — 안 주면 가게·문제·날짜로 만든 씨앗을 쓴다(날마다 새 변형)
//   · 기존 문제 id 는 그대로 둔다(기록·저장 호환) — 변형에는 lv2:true · baseId 가 붙는다
//   · 서버 0 · ₩0 · 유료 API 0

// ── 씨앗 → 재현 가능한 난수 (mulberry32) ──────────────────────────────
export function hashString(str) {
  let h = 2166136261 >>> 0;
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function seededRng(seed) {
  let a = (typeof seed === 'number' && Number.isFinite(seed) ? seed >>> 0 : hashString(seed == null ? 'mini-seoul' : String(seed))) >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function variationSeedFor(shopId, scenarioId, dayKey) {
  return `${shopId || ''}|${scenarioId || ''}|${dayKey || ''}`;
}

const pick = (r, arr) => arr[Math.min(arr.length - 1, Math.floor(r() * arr.length))];

// ── 한국어 조사 도우미 (받침 유무) ─────────────────────────────────────
export function hasBatchim(word) {
  const w = String(word ?? '').trim();
  if (!w) return false;
  const code = w.charCodeAt(w.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return false;
  return (code - 0xac00) % 28 !== 0;
}
const endsWithRieul = (word) => {
  const w = String(word ?? '').trim();
  if (!w) return false;
  const code = w.charCodeAt(w.length - 1);
  return code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 === 8;
};
export const withTopic = (w) => `${w}${hasBatchim(w) ? '은' : '는'}`;
export const withObject = (w) => `${w}${hasBatchim(w) ? '을' : '를'}`;
export const withAnd = (w) => `${w}${hasBatchim(w) ? '과' : '와'}`;
export const withSubject = (w) => `${w}${hasBatchim(w) ? '이' : '가'}`;
// '카드로' / '현금으로' — ㄹ 받침이면 '로' (예: 서울로)
export const withDirection = (w) => `${w}${hasBatchim(w) && !endsWithRieul(w) ? '으로' : '로'}`;

const choicesOf = (model, scenario) => {
  const wrongs = (scenario && Array.isArray(scenario.choices) ? scenario.choices : [])
    .filter((c) => c && c.ok === false && c.text !== model)
    .map((c) => ({ text: c.text, ok: false }));
  return [{ text: model, ok: true }, ...wrongs];
};

// ── 변형 틀 — 문제 id 하나에 함수 하나 ────────────────────────────────
//   함수(rng, scenario) → { npc?, model, altModels, reply, rules, choices }
export const VARIATION_TEMPLATES = {
  // ☕ 서울 카페 — 음료 이름 · 아이스/따뜻한 · 한 잔/두 잔/세 잔
  'cafe-order': (r, sc) => {
    const drinks = [
      { name: '아메리카노', keys: ['아메리카노', '커피'] },
      { name: '카페라떼', keys: ['카페라떼', '라떼'] },
      { name: '바닐라라떼', keys: ['바닐라라떼', '바닐라', '라떼'] },
      { name: '초코라떼', keys: ['초코라떼', '초코', '라떼'] },
      { name: '녹차라떼', keys: ['녹차라떼', '녹차', '라떼'] },
    ];
    const drink = pick(r, drinks);
    const temp = pick(r, ['아이스', '따뜻한']);
    const qty = pick(r, ['한 잔', '두 잔', '세 잔']);
    const model = `${temp} ${drink.name} ${qty} 주세요.`;
    return {
      model,
      altModels: [`${drink.name} ${qty} 주세요.`, `${temp} ${drink.name} 주세요.`],
      reply: `네! ${temp} ${drink.name} ${qty} 준비할게요!`,
      rules: [[drink.keys, ['주세요', '주시겠어요', '할게요', '부탁', '마실게요', '먹을게요']]],
      choices: choicesOf(model, sc),
    };
  },
  // ☕ 서울 카페 — 디저트 이름 · 하나/두 개/세 개
  'cafe-dessert': (r, sc) => {
    const item = pick(r, ['케이크', '쿠키', '마카롱', '스콘', '빵']);
    const qty = pick(r, ['하나', '두 개', '세 개']);
    const model = `${item} ${qty} 주세요.`;
    return {
      model,
      altModels: [`${item} 주세요.`],
      reply: `네! 오늘 만든 ${item} ${qty} 드릴게요!`,
      rules: [[[item], ['주세요', '주시겠어요', '할게요', '먹을게요']]],
      choices: choicesOf(model, sc),
    };
  },
  // ☕ 서울 카페 — 온도 말하기
  'cafe-temp': (r, sc) => {
    const opts = [
      { model: '따뜻하게 주세요.', word: '따뜻하게' },
      { model: '뜨겁게 주세요.', word: '뜨겁게' },
      { model: '시원하게 주세요.', word: '시원하게' },
      { model: '차갑게 주세요.', word: '차갑게' },
      { model: '아이스로 주세요.', word: '차갑게' },
    ];
    const one = pick(r, opts);
    return {
      model: one.model,
      altModels: opts.map((o) => o.model).filter((m) => m !== one.model),
      reply: `네, ${one.word} 준비해 드릴게요!`,
      rules: [[['따뜻', '뜨겁', '핫', '시원', '차갑', '아이스', '얼음']]],
      choices: choicesOf(one.model, sc),
    };
  },
  // ☕ 서울 카페 — 얼음 양
  'cafe-ice': (r, sc) => {
    const opts = [
      { model: '얼음은 조금만 넣어 주세요.', word: '조금만 넣어' },
      { model: '얼음은 많이 넣어 주세요.', word: '많이 넣어' },
      { model: '얼음은 적게 넣어 주세요.', word: '적게 넣어' },
      { model: '얼음은 반만 넣어 주세요.', word: '반만 넣어' },
      { model: '얼음은 빼 주세요.', word: '빼' },
    ];
    const one = pick(r, opts);
    return {
      model: one.model,
      altModels: opts.map((o) => o.model).filter((m) => m !== one.model),
      reply: one.word === '빼' ? '네, 얼음을 빼 드릴게요!' : `네, 얼음을 ${one.word} 드릴게요!`,
      rules: [[['얼음'], ['조금', '적게', '많이', '빼', '없이', '반만', '하나']]],
      choices: choicesOf(one.model, sc),
    };
  },
  // ☕ 서울 카페 — 냅킨·물·휴지·빨대
  'cafe-napkin': (r, sc) => {
    const item = pick(r, ['냅킨', '휴지', '빨대', '물']);
    const model = `${item} 좀 주시겠어요?`;
    return {
      model,
      altModels: [`${item} 주세요.`],
      reply: item === '물' ? '네, 시원한 물 여기 있어요! 더 필요하면 말씀하세요 😊' : `네, ${item} 여기 있어요! 더 필요하면 말씀하세요 😊`,
      rules: [[[item], ['주시겠어요', '주세요', '좀', '하나']]],
      choices: choicesOf(model, sc),
    };
  },

  // 🏪 편의점 — 삼각김밥·김밥·도시락·샌드위치·주먹밥 · 한 개/두 개/세 개
  'conv-kimbap': (r, sc) => {
    const item = pick(r, ['삼각김밥', '김밥', '도시락', '샌드위치', '주먹밥']);
    const qty = pick(r, ['한 개', '두 개', '세 개']);
    const model = `${item} ${qty} 주세요.`;
    return {
      model,
      altModels: [`${item} 주세요.`],
      reply: `네, ${item} ${qty} 드릴게요!`,
      rules: [[item === '삼각김밥' ? ['삼각김밥', '김밥'] : [item], ['주세요', '주시겠어요', '할게요', '살게요', '찾아요', '사겠어요']]],
      choices: choicesOf(model, sc),
    };
  },
  // 🏪 편의점 — 마실 것 + 한 잔/두 잔 + 카드/현금
  'conv-card': (r, sc) => {
    const drinks = [
      { name: '아이스 아메리카노', keys: ['아메리카노', '아아', '커피'] },
      { name: '아이스 라떼', keys: ['라떼'] },
      { name: '따뜻한 아메리카노', keys: ['아메리카노', '커피'] },
      { name: '아이스 초코', keys: ['초코'] },
      { name: '아이스 유자차', keys: ['유자차', '유자'] },
    ];
    const drink = pick(r, drinks);
    const qty = pick(r, ['한 잔', '두 잔']);
    const pay = pick(r, [
      { name: '카드', tokens: ['카드', '체크'] },
      { name: '현금', tokens: ['현금'] },
    ]);
    const model = `${drink.name} ${qty} 주세요. ${withDirection(pay.name)} 할게요.`;
    return {
      npc: `${drink.name} ${qty}? 결제는 어떻게 하시겠어요?`,
      model,
      altModels: [`${drink.name} ${qty} 주세요. ${withDirection(pay.name)} 결제할게요.`],
      reply: `네! ${withDirection(pay.name)} 결제해 드릴게요. 감사합니다!`,
      rules: [[drink.keys, ['주세요', '주시겠어요', '할게요', '살게요']], pay.tokens],
      choices: choicesOf(model, sc),
    };
  },
  // 🏪 편의점 — 봉투 + 젓가락/숟가락/빨대
  'conv-bag': (r, sc) => {
    const item = pick(r, ['젓가락', '숟가락', '빨대']);
    const model = `봉투 하나랑 ${item} 주세요.`;
    return {
      model,
      altModels: [`봉투하고 ${item} 주세요.`],
      reply: `네, 봉투 하나랑 ${item} 챙겨 드릴게요!`,
      rules: [[['봉투', '비닐', item], ['주세요', '주시겠어요', '할게요', '챙겨']]],
      choices: choicesOf(model, sc),
    };
  },

  // 🐶 강아지샵 — 간식 하나/두 개/세 개
  'petshop-snack': (r, sc) => {
    const qty = pick(r, ['하나', '두 개', '세 개']);
    const model = `간식 ${qty} 주세요.`;
    return {
      model,
      altModels: qty === '하나' ? ['간식 한 개 주세요.', '간식 하나 주세요!'] : [],
      reply: `네! 맛있는 강아지 간식 ${qty} 드릴게요!`,
      rules: [[['간식'], ['주세요', '주시겠어요', '할게요']]],
      choices: choicesOf(model, sc),
    };
  },
  // 🐶 강아지샵 — 목욕 가격 (대답 문장 속 가격만 바뀐다)
  'petshop-wash': (r) => {
    const price = pick(r, ['만 원', '만 오천 원', '이만 원']);
    return { reply: `작은 강아지는 목욕이 ${price}이에요. 오늘 예약할까요? 🛁` };
  },

  // 🛍️ 소품가게 — 소품 이름 + 가격
  'propstore-price': (r, sc) => {
    const item = pick(r, [
      { name: '머그컵', label: '서울 머그컵' },
      { name: '키링', label: '서울 키링' },
      { name: '모자', label: '서울 모자' },
      { name: '스노우볼', label: '남산 스노우볼' },
    ]);
    const price = pick(r, ['10쌀알', '15쌀알', '20쌀알']);
    const model = `이 ${item.name} 얼마예요?`;
    return {
      model,
      altModels: ['이거 얼마예요?', '이것 얼마예요?', '이거 얼마에요?'],
      reply: `${withTopic(item.label)} ${price}이에요!`,
      rules: [[[item.name, '이거', '이것', '이 물건'], ['얼마', '가격', '값']]],
      choices: choicesOf(model, sc),
    };
  },
  // 🛍️ 소품가게 — 소품 이름 + 색상
  'propstore-color': (r, sc) => {
    const item = pick(r, ['머그컵', '키링', '모자', '스노우볼']);
    const color = pick(r, ['파란색', '분홍색', '노란색', '하늘색', '초록색']);
    const model = `이 ${item} 다른 색도 있어요?`;
    return {
      model,
      altModels: ['다른 색 있어요?', '다른 색깔도 보여 주세요.'],
      reply: `네, ${color}도 있어요. 보여 드릴게요 🎨`,
      rules: [[['색', '색깔', '컬러'], ['있어요', '다른', '보여']]],
      choices: choicesOf(model, sc),
    };
  },
  // 🛍️ 소품가게 — 소품 이름 + 재고
  'propstore-stock': (r, sc) => {
    const item = pick(r, ['키링', '머그컵', '모자', '스노우볼']);
    const model = `이 ${item} 재고 있어요?`;
    return {
      model,
      altModels: [`이 ${item} 더 있어요?`],
      reply: `네, ${item} 하나 남았어요. 얼른 드릴게요!`,
      rules: [[[item, '재고', '남은', '더'], ['있어요', '없어요', '있나요']]],
      choices: choicesOf(model, sc),
    };
  },

  // 🍢 떡볶이 식당 — 한 인분/두 인분/세 인분
  'tteok-order': (r, sc) => {
    const qty = pick(r, ['한 인분', '두 인분', '세 인분']);
    const model = `떡볶이 ${qty} 주세요.`;
    return {
      model,
      altModels: [],
      reply: `네, 떡볶이 ${qty} 금방 드릴게요!`,
      rules: [[['떡볶이'], ['주세요', '주시겠어요', '할게요']]],
      choices: choicesOf(model, sc),
    };
  },
  // 🍢 떡볶이 식당 — 어묵 하나/두 개/세 개
  'tteok-fishcake': (r, sc) => {
    const qty = pick(r, ['하나', '두 개', '세 개']);
    const model = `어묵 ${qty} 더 주세요.`;
    return {
      model,
      altModels: [`어묵 ${qty} 주세요.`],
      reply: `네, 어묵 ${qty} 더 넣어 드릴게요!`,
      rules: [[['어묵'], ['주세요', '주시겠어요', '할게요', '더']]],
      choices: choicesOf(model, sc),
    };
  },
  // 🍢 떡볶이 식당 — 계산 가격
  'tteok-pay': (r) => {
    const price = pick(r, ['7,000원', '8,000원', '9,000원']);
    return { reply: `네, ${price}이에요. 카드로 결제해 드릴게요!` };
  },

  // 🎤 K-팝 굿즈샵 — 포토카드 하나/두 개/세 개
  'kpop-photocard': (r, sc) => {
    const qty = pick(r, ['하나', '두 개', '세 개']);
    const model = `포토카드 ${qty} 주세요.`;
    return {
      model,
      altModels: [],
      reply: `네, 포토카드 ${qty} 드릴게요! 어떤 멤버로 드릴까요? 골라 보세요 📸`,
      rules: [[['포토카드'], ['주세요', '주시겠어요', '할게요']]],
      choices: choicesOf(model, sc),
    };
  },
  // 🎤 K-팝 굿즈샵 — 앨범/포토카드/응원봉 재고
  'kpop-stock': (r, sc) => {
    const item = pick(r, ['앨범', '포토카드', '응원봉']);
    const model = `이 ${item} 재고 더 있어요?`;
    return {
      model,
      altModels: [],
      reply: `창고에 ${item} 더 있어요. 잠깐만 기다려 주세요!`,
      rules: [[[item, '재고', '더'], ['있어요', '있나요']]],
      choices: choicesOf(model, sc),
    };
  },

  // 🍱 남산 돈가스 — 하나/두 개/세 개
  'dongas-order': (r, sc) => {
    const qty = pick(r, ['하나', '두 개', '세 개']);
    const model = `돈가스 ${qty} 주세요.`;
    return {
      model,
      altModels: [],
      reply: `네, 바삭한 돈가스 ${qty} 금방 튀겨 드릴게요!`,
      rules: [[['돈가스', '돈까스'], ['주세요', '주시겠어요', '할게요']]],
      choices: choicesOf(model, sc),
    };
  },
  // 🍱 남산 돈가스 — 사이드 메뉴
  'dongas-side': (r, sc) => {
    const side = pick(r, [
      { name: '우동', label: '따뜻한 우동' },
      { name: '샐러드', label: '샐러드' },
      { name: '공기밥', label: '공기밥' },
      { name: '감자튀김', label: '감자튀김' },
    ]);
    const model = `${side.name}도 하나 추가해 주세요.`;
    return {
      model,
      altModels: [`${side.name} 하나 추가해 주세요.`],
      reply: `네, ${side.label} 하나 추가해 드릴게요!`,
      rules: [[[side.name, '사이드', '메뉴'], ['추가', '주세요', '하나']]],
      choices: choicesOf(model, sc),
    };
  },
  // 🍱 남산 돈가스 — 계산 가격
  'dongas-pay': (r) => {
    const price = pick(r, ['11,000원', '12,000원', '13,000원']);
    return { reply: `네, 한 분이시니까 ${price}이에요. 카드로 하실래요?` };
  },

  // 🗝️ 타워 기념품샵 — 엽서 한 장/두 장/세 장
  'gift-postcard': (r, sc) => {
    const qty = pick(r, ['한 장', '두 장', '세 장']);
    const model = `이 엽서 ${qty} 주세요.`;
    return {
      model,
      altModels: [],
      reply: `네, 남산타워가 그려진 엽서 ${qty} 드릴게요! 마음에 드세요?`,
      rules: [[['엽서'], ['주세요', '한 장', '두 장', '세 장']]],
      choices: choicesOf(model, sc),
    };
  },
  // 🗝️ 타워 기념품샵 — 마그넷/엽서/열쇠고리 가격 (4,000원 · 5,500원 · 7,000원)
  'gift-price': (r, sc) => {
    const item = pick(r, ['마그넷', '엽서', '열쇠고리']);
    const price = pick(r, ['4,000원', '5,500원', '7,000원']);
    const model = `이 ${item} 얼마예요?`;
    return {
      model,
      altModels: ['이거 가격이 얼마예요?', '이거 얼마예요?'],
      reply: `${withTopic(`그 ${item}`)} ${price}이에요. 두 개 사면 할인돼요!`,
      rules: [[['얼마', '가격']]],
      choices: choicesOf(model, sc),
    };
  },
  // 🗝️ 타워 기념품샵 — 열쇠고리 하나/두 개/세 개
  'gift-keyring': (r, sc) => {
    const qty = pick(r, ['하나', '두 개', '세 개']);
    const model = `타워 열쇠고리 ${qty} 주세요.`;
    return {
      model,
      altModels: [],
      reply: `네, 작은 타워 열쇠고리 ${qty}요! 선물용으로도 좋아요 🗝️`,
      rules: [[['열쇠고리', '키링'], ['주세요', '하나', '두 개', '세 개']]],
      choices: choicesOf(model, sc),
    };
  },

  // 👘 궁중 한복방 — 대여 가격
  'hanbok-rent': (r) => {
    const price = pick(r, ['15,000원', '20,000원', '25,000원']);
    return { reply: `네, 한 시간에 ${price}이에요. 어떤 색으로 드릴까요?` };
  },
  // 👘 궁중 한복방 — 색상
  'hanbok-color': (r, sc) => {
    const color = pick(r, ['분홍색', '하늘색', '노란색', '초록색', '보라색']);
    const model = `${color} 한복 있어요?`;
    return {
      model,
      altModels: ['다른 색 한복 있어요?'],
      reply: `있어요! ${color} 한복이 준비돼 있어요 🎀`,
      rules: [[['색', '색깔', '컬러'], ['있어요', '없어요']]],
      choices: choicesOf(model, sc),
    };
  },
  // 👘 궁중 한복방 — 사이즈
  'hanbok-size': (r, sc) => {
    const size = pick(r, ['더 큰', '더 작은', '넉넉한', '편한']);
    const model = `${size} 사이즈 있어요?`;
    return {
      model,
      altModels: [],
      reply: `네, ${size} 사이즈도 있어요. 찾아 드릴게요!`,
      rules: [[['사이즈'], ['있어요', '주세요', '있나요']]],
      choices: choicesOf(model, sc),
    };
  },

  // 🍵 전통 찻집 — 대추차 한 잔/두 잔/세 잔
  'tea-jujube': (r, sc) => {
    const qty = pick(r, ['한 잔', '두 잔', '세 잔']);
    const model = `대추차 ${qty} 주세요.`;
    return {
      model,
      altModels: [],
      reply: `네, 달콤한 대추차 ${qty} 금방 드릴게요!`,
      rules: [[['대추차'], ['주세요', '주시겠어요', '한 잔', '두 잔', '세 잔']]],
      choices: choicesOf(model, sc),
    };
  },
  // 🍵 전통 찻집 — 따뜻하게/뜨겁게 데워 주세요
  'tea-warm': (r, sc) => {
    const opts = [
      { model: '따뜻하게 데워 주세요.', word: '따뜻하게' },
      { model: '뜨겁게 데워 주세요.', word: '뜨겁게' },
    ];
    const one = pick(r, opts);
    return {
      model: one.model,
      altModels: ['따뜻하게 데워 주세요.', '뜨겁게 데워 주세요.', '뜨거운 걸로 주세요.'].filter((m) => m !== one.model),
      reply: `네, ${one.word} 데워 드릴게요. 천천히 드세요!`,
      rules: [[['따뜻', '뜨거', '뜨겁'], ['주세요', '해', '데워']]],
      choices: choicesOf(one.model, sc),
    };
  },
  // 🍵 전통 찻집 — 몇 잔 + 가격
  'tea-pay': (r) => {
    const one = pick(r, [
      { ko: '한', price: '4,500원' },
      { ko: '두', price: '9,000원' },
      { ko: '세', price: '13,500원' },
    ]);
    return { reply: `네, ${one.ko} 잔에 ${one.price}이에요. 또 오세요!` };
  },
  // 🍵 전통 찻집 — 다과 목록
  'tea-snack': (r) => {
    const list = pick(r, [
      '약과랑 쌀엿, 말린 과일이 있어요!',
      '약과랑 강정, 식혜가 있어요!',
      '약과랑 대추, 곶감이 있어요!',
      '약과랑 쌀엿, 유자청이 있어요!',
    ]);
    return { reply: list };
  },

  // 🍯 궁중 한과방 — 약과 한 봉지/두 봉지/세 봉지
  'hangwa-yakgwa': (r, sc) => {
    const qty = pick(r, ['한 봉지', '두 봉지', '세 봉지']);
    const model = `약과 ${qty} 주세요.`;
    return {
      model,
      altModels: [],
      reply: `네, 꿀 맛 가득한 약과 ${qty}요!`,
      rules: [[['약과'], ['주세요', '한 봉지', '두 봉지', '세 봉지']]],
      choices: choicesOf(model, sc),
    };
  },
  // 🍯 궁중 한과방 — 선물세트 가격
  'hangwa-set': (r) => {
    const price = pick(r, ['15,000원', '18,000원', '20,000원']);
    return { reply: `네, 예쁜 상자에 담은 선물세트가 있어요! ${price}이에요.` };
  },
};

export const VARIATION_IDS = Object.freeze(Object.keys(VARIATION_TEMPLATES));

export function hasVariation(scenarioOrId) {
  const id = typeof scenarioOrId === 'string' ? scenarioOrId : scenarioOrId && scenarioOrId.id;
  return Boolean(id && Object.prototype.hasOwnProperty.call(VARIATION_TEMPLATES, id));
}

// Lv.2 랜덤 변형 문제 만들기 — 원본 문제(id·title·hint 등)는 그대로 두고 문장·규칙·보기만 바꾼 새 객체를 돌려준다
export function buildVariation(scenario, seed) {
  if (!scenario || !hasVariation(scenario)) return scenario;
  const rng = seededRng(seed == null ? variationSeedFor(scenario.shopId || '', scenario.id, '') : seed);
  const tpl = VARIATION_TEMPLATES[scenario.id](rng, scenario);
  return {
    ...scenario,
    ...tpl,
    id: scenario.id,
    baseId: scenario.id,
    lv2: true,
    variationSeed: String(seed == null ? '' : seed),
  };
}
