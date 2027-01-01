// 🏙️ 미니 서울 (Mini Seoul) (v1.3.1 · 2027-01-02) — ZEP 스타일 픽셀 마을 정적 데이터
//   · v1.3.1 🔧 8곳 문 진입 수리 — 문 터치 박스 확대(건물 본체) · TOWN_PORTAL_Z 2500 · TOWN_DOOR_LEAK_Z 2490 · p.leak(실제 문 위치) · p.front(걸어서 서는 문 앞) · 강아지샵·소품가게 트리거/출구 재조정
//
// · 아트 에셋: public/miniroom/town-map.png (마을 지도 1장) · inside-*.png (건물 실내 4장) · full-*.jpg (9:16 풀블리드 실내 6장) · town-shop-*.png (강아지샵·소품가게 미니 건물 2장) — images CLI 1회 제작 정적 파일 · 추가 비용 ₩0
// · 기존 A안 싸이월드 레트로 파스텔 픽셀 감성 그대로 · 공개 데이터에 개인정보 0
// · 쌀알 🍚 은 방 꾸미기·체험 전용 무료 포인트 (현금·상품권 전환 불가 · 결제 UI 0)
// · 좌표는 모두 마을 지도(768×1024) 기준 % — 화면 비율 3:4 그대로 맞춘다.

export const TOWN_ASSET_BASE = './miniroom/';
export const TOWN_MAP = { img: 'town-map.png', w: 768, h: 1024 };
export const TOWN_SPAWN = { x: 45, y: 92 }; // 내 미니룸 현관 앞 광장 (문 바로 앞)
export const TOWN_BOUNDS = { minX: 5, maxX: 95, minY: 6, maxY: 96 };
export const TOWN_HINT_TEXT = '조이스틱·터치로 걷고, 문 앞에서 [입장]을 눌러요!';
export const TOWN_HINT_KEY = 'kcf_town_hint_v1';
export const TOWN_SAFETY_LINE = '쌀알 🍚은 방 꾸미기·체험 전용 무료 포인트이며 현금·상품권으로 전환되지 않아요';

// 🚪 v1.3.1 문 터치 영역·발광 힌트 겹침(z-index) — 문 버튼은 어떤 건물·소품 이미지 위, 간판 배지(z-[3000]) 아래
//   · town-portal-*  : TOWN_PORTAL_Z(2500) — 미니 건물(townZFor(baseY) 최대 1096)·캐릭터·강아지·오클루더 위
//   · town-door-leak-*: TOWN_DOOR_LEAK_Z(2490) — 문 버튼 바로 아래, 건물 이미지 위(발광 힌트가 건물에 가리지 않는다)
export const TOWN_PORTAL_Z = 2500;
export const TOWN_DOOR_LEAK_Z = 2490;

// 마을 포털 8곳 — 문 앞(반경 r 안)에 오면 [입장] 버튼이 펄스로 켜지고, 건물·문·간판을 눌러도 바로 입장!
//   · x, y   : 문 앞 트리거 좌표 (지도 % · 보행 가능 구역 바로 앞)
//   · r      : 입장 반경 (지도 % · 가로는 0.75 배로 보정해 잰다)
//   · badge  : 건물 위에 뜨는 이름 간판 핀 (지도 %)
//   · door   : 건물 본체 터치 영역 — 가운데 좌표와 너비·높이 (지도 %, v1.3.1에서 8곳 모두 건물을 넉넉히 덮게 확대)
//   · leak   : 그림에 그려진 실제 문 위치의 따뜻한 발광 힌트 (가운데 x · y · 너비 %)
//   · front  : 실제로 걸어가 서는 문 앞 좌표 (지도 % · 충돌 블록 밖 · 여기서 nearestPortal === 이 포털)
//   · doorH  : 그림에 그려진 실제 문 높이(지도 높이 %) — v1.1.98 캐릭터 키가 문 높이의 ~75~90% 가 되게 맞춘다
//   · exit   : 건물에서 나오면 서는 자리 (지도 % · 충돌 블록 밖 · 어느 포털 반경 밖)
export const TOWN_PORTALS = [
  {
    id: 'home', emoji: '🏠', name: '내 미니룸', sub: '내 방으로 돌아가기',
    x: 45, y: 84, r: 7, doorH: 6.2, badge: { x: 50, y: 66 }, door: { x: 49, y: 76.3, w: 32, h: 19 }, leak: { x: 42.5, y: 75, w: 6.5 }, front: { x: 45, y: 87 }, exit: { x: 45, y: 92 },
  },
  {
    id: 'bank', emoji: '🏦', name: '쌀알 은행', sub: '출석·레벨·쌀알·기록 보기',
    x: 76, y: 65, r: 8, doorH: 5.4, badge: { x: 82, y: 47 }, door: { x: 81, y: 57.9, w: 26, h: 18.5 }, leak: { x: 76.5, y: 60, w: 6.5 }, front: { x: 77, y: 70.5 }, exit: { x: 72, y: 76 },
  },
  {
    id: 'cafe', emoji: '☕', name: '서울 카페', sub: '마이크로 한국어 주문 · 성공 +15🍚',
    x: 26, y: 66, r: 8, doorH: 7.0, badge: { x: 19, y: 47 }, door: { x: 20, y: 57.5, w: 25, h: 17.5 }, leak: { x: 28, y: 60, w: 6.5 }, front: { x: 26, y: 67 }, exit: { x: 24.5, y: 75 },
  },
  {
    id: 'conv', emoji: '🏪', name: '편의점', sub: '삼각김밥·라면·아아 주문 · 성공 +15🍚',
    x: 26, y: 42, r: 8, doorH: 5.4, badge: { x: 19, y: 25 }, door: { x: 19.8, y: 33.6, w: 25, h: 17.5 }, leak: { x: 24.7, y: 36, w: 5.5 }, front: { x: 26, y: 44.5 }, exit: { x: 37, y: 45.5 },
  },
  {
    id: 'hospital', emoji: '🏥', name: '병원', sub: '증상 말하기 · 성공 +15🍚',
    x: 74, y: 43, r: 8, doorH: 4.4, badge: { x: 82, y: 24 }, door: { x: 81.5, y: 34, w: 26, h: 18.5 }, leak: { x: 74, y: 38, w: 6 }, front: { x: 75, y: 47 }, exit: { x: 64.5, y: 47 },
  },
  {
    id: 'school', emoji: '🏫', name: '학교', sub: '말문클릭 학습 게임 바로 가기',
    x: 47, y: 30, r: 8, doorH: 4.8, badge: { x: 50, y: 8.5 }, door: { x: 50, y: 20, w: 29, h: 19.5 }, leak: { x: 47.5, y: 24.5, w: 6.5 }, front: { x: 47, y: 35 }, exit: { x: 48, y: 41 },
  },
  // 🐶 v1.3.0 강아지샵 — 마을 아래 왼쪽 빈 터(지도 크림색 자리)에 미니 건물(town-shop-petshop.png)
  //   v1.3.1 — 트리거를 지붕 위(11.5, 85.3)에서 실제 문 앞(15.7, 95.0 · 반경 8)으로 내리고, 오른쪽 앞(21.4+, 86~96)으로 걸어오면 바로 [입장]이 켜진다
  //   · 출구는 문 앞 오른쪽(27, 95.5) — 강아지샵 반경 밖 · 충돌 밖 · 강아지샵 이미지(z 1096)보다 앞(캐릭터가 가려지지 않는다)
  {
    id: 'petshop', emoji: '🐶', name: '강아지샵', sub: '말티즈·치와와 입양 · 간식 · 동행',
    x: 15.7, y: 95.0, r: 8, doorH: 3.8, badge: { x: 11.5, y: 83.5 }, door: { x: 12, y: 93.1, w: 17.2, h: 13.6 }, leak: { x: 15.7, y: 91.5, w: 4.5 }, front: { x: 22.5, y: 95 }, exit: { x: 27, y: 95.5 },
  },
  // 🛍️ v1.3.0 소품가게 — 마을 위 오른쪽 빈 터(지도 크림색 자리)에 미니 건물(town-shop-propstore.png)
  //   v1.3.1 — 소품가게는 왼쪽 벽면이 문 쪽이고, 건물 아래(16.5~19.4)는 벚꽃 나무·병원 블록에 막힌 주머니라 왼쪽 앞 통로(x≤75.7 · y 6~16.25)로만 걸어온다
  //   · 트리거를 왼쪽 문 앞(79, 12.5 · 반경 7)으로 옮겨 왼쪽 통로로 다가오면 바로 [입장]이 켜진다 · 출구(70, 10)는 반경 밖 · 충돌 밖
  {
    id: 'propstore', emoji: '🛍️', name: '소품가게', sub: '서울 소품 사고팔기 · 강아지 모자',
    x: 79, y: 12.5, r: 7, doorH: 5.6, badge: { x: 77.5, y: 17.4 }, door: { x: 87, y: 8.4, w: 21.2, h: 15.4 }, leak: { x: 82.2, y: 5.5, w: 4.5 }, front: { x: 75, y: 12.5 }, exit: { x: 70, y: 10 },
  },
];

// 🏪 v1.3.0 마을 지도 위에 그대로 얹는 미니 건물 2장 — town-map.png 의 빈 터(크림색)에 놓는다
//   · box : 지도(768×1024) 기준 위치 % (가로는 무대 가로 %)
//   · baseY : 발밑(지도 높이 %) — 캐릭터·강아지가 이보다 위로 가면 건물이 앞을 가린다(z-index = 발끝 y)
export const TOWN_SHOPS = [
  { id: 'petshop', img: 'town-shop-petshop.png', box: { left: 3.5, top: 86.4, w: 17, h: 13.4 }, baseY: 99.6 },
  { id: 'propstore', img: 'town-shop-propstore.png', box: { left: 76.5, top: 0.8, w: 21, h: 15.2 }, baseY: 16.0 },
];

export const TOWN_PORTAL_MAP = Object.fromEntries(TOWN_PORTALS.map((p) => [p.id, p]));

// 🎭 v1.1.98 앞·뒤 가림(깊이 정렬)용 마을 앞쪽 소품 — town-map.png 에서 그대로 떠낸 정적 PNG(추가 비용 ₩0)
//   · box    : 지도(768×1024) 기준 위치 % — 원본 지도와 같은 자리에 겹쳐 둔다
//   · baseY  : 이 소품의 발밑(지도 높이 %) — 캐릭터가 이보다 위(y가 작음)면 소품이 캐릭터를 가린다
//   · town-map.png 위에 같은 그림을 한 겹 더 얹는 방식이라 이음새가 보이지 않는다.
export const TOWN_OCCLUDERS = [
  { id: 'fountain', img: 'town-fg-fountain.png', box: { left: 40, top: 41, w: 22, h: 14 }, baseY: 53.6 },
  { id: 'tree-home', img: 'town-fg-tree.png', box: { left: 68, top: 78, w: 22, h: 14 }, baseY: 91.2 },
];

// 🎤 성공 +15🍚 · 아쉬움 -5🍚 (쌀알은 0 아래로 내려가지 않는다)
export const TOWN_REWARD_RICE = 15;
export const TOWN_PENALTY_RICE = 5;

// 건물 8곳 — 실내 배경 · NPC · 롤플레잉 상황 · 학교 직통 링크
//   · v1.1.99 풀블리드 9:16 배경(full-*.jpg) — 실내에 들어가면 화면 가득(여백 0%) 차고, 그 위에 반투명 플로팅 UI가 뜬다.
//     (기존 inside-*.png 4:3 실내 이미지와 interior 필드는 그대로 보존 · 학교는 기존 화면 그대로)
export const TOWN_BUILDINGS = {
  home: {
    id: 'home', emoji: '🏠', name: '내 미니룸', interior: null,
    route: '/miniroom', desc: '내 방으로 돌아가요',
  },
  bank: {
    id: 'bank', emoji: '🏦', name: '쌀알 은행', interior: 'inside-bank.png', full: 'full-bank.jpg', tone: 'emerald',
    npcName: '은행원 수진', npcEmoji: '🧑‍💼',
    greet: '어서 오세요! 오늘의 쌀알 통장을 확인해 드릴게요.',
    desc: '오늘 출석·지식 레벨·보유 쌀알·최근 적립/차감 기록을 볼 수 있어요.',
  },
  cafe: {
    id: 'cafe', emoji: '☕', name: '서울 카페', interior: 'inside-cafe.png', full: 'full-cafe.jpg', tone: 'amber',
    npcName: '바리스타 민지', npcEmoji: '🧑‍🍳',
    greet: '어서 오세요! 오늘도 한국어로 주문해 볼까요?',
    scenarios: [
      {
        id: 'cafe-order', title: '음료 주문',
        hint: '마시고 싶은 음료를 말해요',
        npc: '어서 오세요! 무엇을 주문하시겠어요?',
        model: '아이스 아메리카노 한 잔 주세요.',
        reply: '네! 시원한 아이스 아메리카노 한 잔 준비할게요!',
        rules: [[['아메리카노', '커피', '라떼', '주스', '차', '음료'], ['주세요', '주시겠어요', '할게요', '부탁', '마실게요', '먹을게요']]],
        choices: [
          { text: '오늘 날씨가 정말 좋아요.', ok: false },
          { text: '아이스 아메리카노 한 잔 주세요.', ok: true },
          { text: '여기는 어디예요?', ok: false },
        ],
      },
      {
        id: 'cafe-size', title: '사이즈 말하기',
        hint: '크게·작게 등 원하는 크기를 말해요',
        npc: '사이즈는 크게, 작게 어떻게 해 드릴까요?',
        model: '큰 사이즈로 주세요.',
        // v1.2.1 — 크게/작게/보통은 서로 반대되는 정상 답이라 각각의 완전한 문장도 정답으로 인정한다
        altModels: ['작게 주세요.', '작은 사이즈로 주세요.', '보통 사이즈로 주세요.', '보통으로 주세요.', '크게 주세요.'],
        reply: '네, 큰 사이즈로 드릴게요!',
        rules: [[['큰', '크게', '작은', '작게', '보통', '레귤러', '톨', '그란데', '벤티', '기본']]],
        choices: [
          { text: '어제 비가 많이 왔어요.', ok: false },
          { text: '큰 사이즈로 주세요.', ok: true },
          { text: '사이즈가 없어요.', ok: false },
        ],
      },
      {
        id: 'cafe-here', title: '포장·매장',
        hint: '가져갈지, 여기서 마실지 말해요',
        npc: '드시고 가세요? 아니면 포장해 드릴까요?',
        model: '포장해 주세요.',
        // v1.2.1 — 포장 vs 매장(여기서 마시기)은 정반대 정상 답이라 각각의 완전한 문장도 정답으로 인정한다
        altModels: ['여기서 마실게요.', '여기서 먹을게요.', '매장에서 마실게요.', '매장에서 먹을게요.', '여기서 먹고 갈게요.', '매장에서 먹고 갈게요.', '테이크아웃 해 주세요.', '테이크아웃 할게요.', '가지고 갈게요.'],
        reply: '네! 포장해 드릴게요. 조심히 들고 가세요!',
        rules: [
          [['포장', '테이크아웃', '가지고', '들고']],
          [['여기서', '매장', '먹고', '마시고', '마실게요', '먹을게요', '그냥']],
        ],
        choices: [
          { text: '포장해 주세요.', ok: true },
          { text: '지하철역이 멀어요.', ok: false },
          { text: '커피가 너무 뜨거워요.', ok: false },
        ],
      },
    ],
  },
  conv: {
    id: 'conv', emoji: '🏪', name: '편의점', interior: 'inside-conv.png', full: 'full-conv.jpg', tone: 'sky',
    npcName: '편의점 점원', npcEmoji: '🧑‍💼',
    greet: '어서 오세요! 천천히 구경하세요.',
    scenarios: [
      {
        id: 'conv-kimbap', title: '삼각김밥 사기',
        hint: '사고 싶은 것과 개수를 말해요',
        npc: '어서 오세요! 무엇을 찾으세요?',
        model: '삼각김밥 두 개 주세요.',
        reply: '네, 삼각김밥 두 개 드릴게요!',
        rules: [[['삼각김밥', '김밥'], ['주세요', '주시겠어요', '할게요', '살게요', '있어요', '찾아요', '사겠어요']]],
        choices: [
          { text: '삼각김밥 두 개 주세요.', ok: true },
          { text: '오늘 날씨가 좋아요.', ok: false },
          { text: '물건이 비싸요.', ok: false },
        ],
      },
      {
        id: 'conv-ramen', title: '라면 위치 묻기',
        hint: '찾는 물건을 말하고 어디 있는지 물어봐요',
        npc: '찾는 물건이 있으세요?',
        model: '컵라면은 어디에 있어요?',
        reply: '컵라면은 저쪽 과자 코너 옆에 있어요!',
        rules: [[['라면'], ['어디', '주세요', '있어요', '찾아요', '할게요']]],
        choices: [
          { text: '저는 학생이 아니에요.', ok: false },
          { text: '컵라면은 어디에 있어요?', ok: true },
          { text: '라면을 매일 끓여요.', ok: false },
        ],
      },
      {
        id: 'conv-card', title: '아아·카드 계산',
        hint: '마실 것을 주문하고 결제 방법을 말해요',
        npc: '아이스 아메리카노 한 잔? 결제는 어떻게 하시겠어요?',
        model: '아이스 아메리카노 한 잔 주세요. 카드로 할게요.',
        reply: '네! 카드로 결제해 드릴게요. 감사합니다!',
        rules: [
          [['아메리카노', '아아', '커피'], ['주세요', '할게요', '살게요']],
          [['카드', '현금', '체크', '결제']],
        ],
        choices: [
          { text: '여기서 기다릴게요.', ok: false },
          { text: '오늘은 집에 가요.', ok: false },
          { text: '아이스 아메리카노 한 잔 주세요. 카드로 할게요.', ok: true },
        ],
      },
    ],
  },
  hospital: {
    id: 'hospital', emoji: '🏥', name: '병원', interior: 'inside-hospital.png', full: 'full-hospital.jpg', tone: 'emerald',
    npcName: '의사 선생님', npcEmoji: '👩‍⚕️',
    greet: '어서 오세요. 어디가 불편하세요?',
    scenarios: [
      {
        id: 'hospital-stomach', title: '배가 아파요',
        hint: '아픈 곳과 아프다고 말해요',
        npc: '어디가 아파서 오셨어요?',
        model: '배가 아파요.',
        reply: '배가 아프시군요. 여기 앉아서 잠깐 쉬세요.',
        rules: [[['배'], ['아파', '아프', '아픈', '통증', '아팠']]],
        choices: [
          { text: '어제 축구를 했어요.', ok: false },
          { text: '배가 아파요.', ok: true },
          { text: '물을 많이 마셨어요.', ok: false },
        ],
      },
      {
        id: 'hospital-head', title: '머리가 아파요',
        hint: '아픈 곳과 아프다고 말해요',
        npc: '어디가 아파서 오셨어요?',
        model: '머리가 아파요.',
        reply: '머리가 아프시군요. 열도 재어 볼게요.',
        rules: [[['머리'], ['아파', '아프', '아픈', '통증', '아팠']]],
        choices: [
          { text: '머리가 아파요.', ok: true },
          { text: '머리가 길어요.', ok: false },
          { text: '밥을 먹었어요.', ok: false },
        ],
      },
      {
        id: 'hospital-fever', title: '열이 나요',
        hint: '열이 난다고 말해요',
        npc: '어디가 아파서 오셨어요?',
        model: '열이 나요.',
        // v1.2.1 — 규칙에 허용된 같은 뜻의 정상 문장도 인정한다
        altModels: ['열이 있어요.', '열이 높아요.', '열이 납니다.'],
        reply: '열이 나시는군요. 시원하게 누워서 쉬세요.',
        rules: [[['열'], ['나요', '나', '납니다', '있어요', '높아']]],
        choices: [
          { text: '밥을 먹었어요.', ok: false },
          { text: '머리가 길어요.', ok: false },
          { text: '열이 나요.', ok: true },
        ],
      },
    ],
  },
  school: {
    id: 'school', emoji: '🏫', name: '학교', interior: null, tone: 'sky',
    desc: '말문클릭 학습 게임으로 바로 달려가요!',
    links: [
      { id: 'hangul', emoji: '🎰', title: '한글 소리 룰렛', sub: '가나다 소리를 맞혀요', to: '/games/hangul-roulette' },
      { id: 'verb', emoji: '🔄', title: '일상 짝꿍 동사 룰렛', sub: '동사 100쌍을 돌려요', to: '/games/verb-roulette' },
      { id: 'drill', emoji: '🗣️', title: '4단계 자동 입트임 드릴', sub: '동사 하나로 문장이 술술', to: '/games/pattern-drill' },
      { id: 'read', emoji: '📖', title: '읽기클릭', sub: '레벨별 읽기 훈련 (새 창)', href: 'https://henry88587113-tech.github.io/read-click/?t=ko' },
    ],
  },
  // 🐶 v1.3.0 강아지샵 — 한국어 미션 3종(+15/-5🍚 · v1.2.1 75% 일치율 채점) + 🍚 쌀알로 입양·간식·동행
  petshop: {
    id: 'petshop', emoji: '🐶', name: '강아지샵', interior: null, full: 'full-petshop.jpg', tone: 'rose', shop: 'petshop',
    npcName: '강아지샵 점주 보미', npcEmoji: '🧑‍🍳',
    greet: '어서 오세요! 귀여운 강아지들이 기다리고 있어요 🐶',
    desc: '말티즈·치와와를 쌀알로 입양하고 간식·동행을 골라요.',
    scenarios: [
      {
        id: 'petshop-cute', title: '강아지 칭찬',
        hint: '강아지를 보고 귀엽다고 말해요',
        npc: '우리 강아지 어때요? 한마디 해 주세요!',
        model: '귀여워요!',
        reply: '고마워요! 강아지가 꼬리를 살랑살랑 흔들어요 🐶',
        rules: [[['귀여워', '귀엽', '귀여운', '이뻐', '예뻐', '사랑스러']]],
        choices: [
          { text: '귀여워요!', ok: true },
          { text: '오늘 날씨가 좋아요.', ok: false },
          { text: '간식이 비싸요.', ok: false },
        ],
      },
      {
        id: 'petshop-snack', title: '간식 주문',
        hint: '강아지 간식을 하나 달라고 말해요',
        npc: '강아지 간식 필요하세요?',
        model: '간식 하나 주세요.',
        altModels: ['간식 한 개 주세요.', '간식 하나 주세요!'],
        reply: '네! 맛있는 강아지 간식 하나 드릴게요!',
        rules: [[['간식'], ['하나', '한 개', '1개', '한봉', '주세요', '주시겠어요']]],
        choices: [
          { text: '간식 하나 주세요.', ok: true },
          { text: '강아지가 많아요.', ok: false },
          { text: '여기 앉아도 돼요?', ok: false },
        ],
      },
      {
        id: 'petshop-walk', title: '산책 제안',
        hint: '강아지와 산책하자고 말해요',
        npc: '오늘 날씨가 좋은데, 강아지랑 뭐 할까요?',
        model: '산책 가자!',
        altModels: ['산책 가자요.', '산책 가요.', '산책하자!', '산책하자.', '산책할래요?', '산책할래?', '산책해요.'],
        reply: '좋아요! 목줄 챙기고 신나게 산책해요!',
        rules: [[['산책'], ['가자', '가요', '가', '하자', '할래', '해요']]],
        choices: [
          { text: '산책 가자!', ok: true },
          { text: '라면 먹었어요.', ok: false },
          { text: '머리가 아파요.', ok: false },
        ],
      },
    ],
  },
  // 🛍️ v1.3.0 소품가게 — 한국어 미션 3종(+15/-5🍚 · v1.2.1 채점) + NPC 가게와 🍚 쌀알로 사고팔기
  propstore: {
    id: 'propstore', emoji: '🛍️', name: '소품가게', interior: null, full: 'full-propstore.jpg', tone: 'mint', shop: 'propstore',
    npcName: '소품가게 사장님 지우', npcEmoji: '🧑',
    greet: '어서 오세요! 서울 소품 구경하세요 🛍️',
    desc: '서울 머그컵·키링·강아지 모자를 사고, 가진 소품을 되팔아요.',
    scenarios: [
      {
        id: 'propstore-price', title: '가격 묻기',
        hint: '물건 값을 물어봐요',
        npc: '찾으시는 소품 있으세요?',
        model: '이거 얼마예요?',
        altModels: ['이거 얼마에요?', '이거 얼마예요', '이거 얼마죠?'],
        reply: '서울 머그컵은 15쌀알이에요!',
        rules: [[['이거', '이것', '이 물건', '머그컵', '키링', '모자', '스노우볼'], ['얼마', '가격', '값']]],
        choices: [
          { text: '이거 얼마예요?', ok: true },
          { text: '오늘 날씨가 좋아요.', ok: false },
          { text: '집에 가고 싶어요.', ok: false },
        ],
      },
      {
        id: 'propstore-discount', title: '깎아 달라고 하기',
        hint: '조금 깎아 달라고 말해요',
        npc: '마음에 드세요? 가격이 궁금하세요?',
        model: '조금 깎아 주세요.',
        altModels: ['조금만 깎아 주세요.', '좀 깎아 주세요.', '조금 깎아 줄 수 있어요?'],
        reply: '첫 손님이라 조금만 깎아 드릴게요! ✨',
        rules: [[['깎'], ['조금', '좀', '주세요', '줄', '할게요']]],
        choices: [
          { text: '조금 깎아 주세요.', ok: true },
          { text: '간식 하나 주세요.', ok: false },
          { text: '병원에 가요.', ok: false },
        ],
      },
      {
        id: 'propstore-sell', title: '되팔기',
        hint: '가진 소품을 팔고 싶다고 말해요',
        npc: '혹시 파실 물건도 있으세요?',
        model: '이거 팔고 싶어요.',
        altModels: ['이거 팔고 싶어요', '이거 좀 팔고 싶어요.', '이것 팔고 싶어요.'],
        reply: '네! 확인해 보고 쌀알로 돌려드릴게요!',
        rules: [[['팔'], ['싶어', '싶어요', '게요', '할게요', '주세요']]],
        choices: [
          { text: '이거 팔고 싶어요.', ok: true },
          { text: '이거 얼마예요?', ok: false },
          { text: '산책 가자!', ok: false },
        ],
      },
    ],
  },
};
