// 🍚 싸이월드 레트로 픽셀 미니룸 (v1.1.98 · 2027-01-01) — 정적 데이터
//
// · 아트 에셋: public/miniroom/*.png (images CLI 로 1회 제작한 정적 파일 · 추가 비용 ₩0)
// · 공개 명단은 전부 익명화된 표기(앞글자+국기 또는 이름만) — 이메일·전화번호·생년월일·전체 실명 0
// · 쌀알 🍚 은 방 꾸미기·뱃지 전용 무료 포인트(현금·상품권 전환 불가·결제 UI 0)

export const MINIROOM_ASSET_BASE = './miniroom/';

// 🏠 v2.0.0 내 방 3개 확장 — 1층 거실(기존) · 2층 침실 · 옥상 테라스
//   · 세 방 모두 같은 무대 비율(960×1031) · 같은 등각 마름모 바닥 좌표(MINIROOM_FLOOR) · 같은 현관문 포털 좌표를 쓴다
//     → 걷기 스프라이트·접지 그림자·원근 스케일·깊이 정렬·z-index·강아지 동행이 3개 방에서 100% 똑같이 동작한다
//   · 배경 2장(miniroom-bedroom.png · miniroom-rooftop.png)은 room-empty.png 를 참조해 images CLI 로 1회 생성한 정적 PNG(추가 비용 ₩0)
//   · petals = 창밖 벚꽃잎 CSS 파티클 표시 여부(옥상은 하늘 배경이라 끈다)
export const MINIROOM_ROOMS = [
  { id: 'living', no: 1, name: '1층 거실', short: '거실', emoji: '🛋️', img: 'room-empty.png', petals: true },
  { id: 'bedroom', no: 2, name: '2층 침실', short: '침실', emoji: '🛏️', img: 'miniroom-bedroom.png', petals: true },
  { id: 'rooftop', no: 3, name: '옥상 테라스', short: '옥상', emoji: '🌇', img: 'miniroom-rooftop.png', petals: false },
];
export const MINIROOM_ROOM_MAP = Object.fromEntries(MINIROOM_ROOMS.map((r) => [r.id, r]));
// 새 방 첫 배치 — 모두 바닥 마름모 안쪽 좌표 · 소품은 방마다 따로 배치한다(소유 여부는 하나로 공유)
export const MINIROOM_ROOM_DEFAULTS = {
  bedroom: [
    { id: 'cushion', x: 34, y: 68 },
    { id: 'plant', x: 70, y: 72 },
  ],
  rooftop: [
    { id: 'ramen', x: 44, y: 72 },
    { id: 'flag', x: 62, y: 69 },
  ],
};
export const MINIROOM_ROOMTAB_KEY = 'kcf_miniroom_roomtab_v1';

// 소품 8종 — 가격 0~50🍚 (무료 포인트)
//   w  = 방 무대 너비 대비 소품 너비(%)
//   def = 상점에서 처음 배치할 때의 기본 위치(무대 기준 % · 앵커는 소품 아래 가운데)
export const MINIROOM_PROPS = [
  { id: 'plant', emoji: '🪴', name: '벚꽃 미니 화분', nameEn: 'Cherry Blossom Pot', price: 0, img: 'prop-plant.png', w: 11, def: { x: 20.8, y: 64.4 } },
  { id: 'cushion', emoji: '🛋️', name: '폭신 방석', nameEn: 'Cozy Cushion', price: 10, img: 'prop-cushion.png', w: 17, def: { x: 30.8, y: 83.2 } },
  { id: 'coffee', emoji: '🧋', name: '아이스 아메리카노', nameEn: 'Iced Americano', price: 15, img: 'prop-coffee.png', w: 7.5, def: { x: 60, y: 73 } },
  { id: 'flag', emoji: '🇰🇷', name: '미니 태극기', nameEn: 'Mini Taegukgi', price: 15, img: 'prop-flag.png', w: 10, def: { x: 60, y: 66 } },
  { id: 'lamp', emoji: '💡', name: '따뜻한 스탠드 조명', nameEn: 'Warm Stand Lamp', price: 20, img: 'prop-lamp.png', w: 10, def: { x: 81, y: 68 } },
  { id: 'ramen', emoji: '🍜', name: '라면 냄비 세트', nameEn: 'Ramen Pot Set', price: 25, img: 'prop-ramen.png', w: 24, def: { x: 33, y: 77 } },
  { id: 'shiba', emoji: '🐕', name: '자는 시바 강아지', nameEn: 'Sleeping Shiba', price: 30, img: 'prop-shiba.png', w: 29, def: { x: 65.3, y: 84.2 } },
  { id: 'bookshelf', emoji: '📚', name: '한국어 교재 책장', nameEn: 'Korean Bookshelf', price: 50, img: 'prop-bookshelf.png', w: 17, def: { x: 75, y: 69 } },
];

export const MINIROOM_PROP_MAP = Object.fromEntries(MINIROOM_PROPS.map((p) => [p.id, p]));

// 미니미 캐릭터 2종 (한복 / 후드티)
//   · img    = 서 있는 일러스트(친구 방 목록 썸네일용 · 그대로 보존)
//   · sprite = v1.1.98 걷기 스프라이트 시트(5열 idle+걷기 4프레임 × 4행 앞·뒤·왼·오른 · scripts/gen_walk_sprites.py 로 그린 ₩0 정적 PNG)
//   · w      = 방 무대 너비 대비 캐릭터 너비(%) — 발밑 그림자·원근 스케일은 MiniRoomStage 가 계산
export const MINIROOM_SPRITE = { cols: 5, rows: 4, frameW: 32, frameH: 46, scale: 4, aspect: 46 / 32 };
export const MINIROOM_CHARS = [
  { id: 'char-hanbok', emoji: '👧', name: '한복 미니미', img: 'char-hanbok.png', sprite: 'sprite-hanbok.png', w: 15 },
  { id: 'char-hoodie', emoji: '🧑', name: '후드티 미니미', img: 'char-hoodie.png', sprite: 'sprite-hoodie.png', w: 15.5 },
];
export const MINIROOM_CHAR_MAP = Object.fromEntries(MINIROOM_CHARS.map((c) => [c.id, c]));

// 🐶 v1.3.0 따라다니는 강아지 2종 (말티즈 · 치와와) — 강아지샵에서 🍚 쌀알로 입양
//   · sprite = 사람 미니미와 같은 규격(5열×4행 · 32×46 · 발끝 지면 고정) 의 걷기 스프라이트 시트 (scripts/gen_pet_sprites.py 코드 드로잉 · ₩0)
//   · 입양하면 #/town · #/miniroom 어디서든 주인 발자국을 약 0.35초 지연으로 쫄랑쫄랑 따라온다
//   · price 는 무료 포인트 🍚 쌀알 (현금·유료 결제 0 · 유저 간 거래 0)
export const MINIROOM_PETS = [
  { id: 'maltese', emoji: '🐶', name: '말티즈', nameEn: 'Maltese', desc: '하얀 복슬복슬 · 분홍 리본 · 빨간 볼', sprite: 'sprite-pet-maltese.png', price: 30 },
  { id: 'chihuahua', emoji: '🐕', name: '치와와', nameEn: 'Chihuahua', desc: '갈색·크림 큰 귀 · 똘망한 눈', sprite: 'sprite-pet-chihuahua.png', price: 40 },
];
export const MINIROOM_PET_MAP = Object.fromEntries(MINIROOM_PETS.map((p) => [p.id, p]));
export const MINIROOM_PET_SNACK_PRICE = 5; // 간식 1개 = 5🍚
export const MINIROOM_PET_FOLLOW_DELAY_MS = 350; // 주인 발자국을 약 0.35초 지연으로 따라온다

// 🛍️ v1.3.0 소품가게 진열대 — 서울 감성 소품 · 강아지 모자 등 (🍚 쌀알로 사고팔기 · 유저 간 거래 0 · 사행성 0)
//   · sell = 되팔기 회수 쌀알 (buy 가격의 60% · 소수점 버림 · 최소 1🍚) — 사고팔기를 반복해도 손해가 나지 않는 구조가 아니다(사행성 0)
export const PROPSTORE_ITEMS = [
  { id: 'mug', emoji: '☕', name: '서울 머그컵', nameEn: 'Seoul Mug', price: 15, desc: '따뜻한 파스텔 머그컵' },
  { id: 'keyring', emoji: '🔑', name: '남산 키링', nameEn: 'Namsan Keyring', price: 12, desc: '주머니 속 미니 남산타워' },
  { id: 'sticker', emoji: '🌸', name: '벚꽃 스티커', nameEn: 'Blossom Sticker', price: 8, desc: '벚꽃 모양 스티커 한 장' },
  { id: 'postcard', emoji: '💌', name: '서울 엽서 세트', nameEn: 'Seoul Postcard Set', price: 10, desc: '서울 풍경 엽서 묶음' },
  { id: 'dogscarf', emoji: '🧣', name: '강아지 목도리', nameEn: 'Puppy Scarf', price: 18, desc: '포근한 미니 목도리' },
  { id: 'doghat', emoji: '🧢', name: '강아지 모자', nameEn: 'Puppy Hat', price: 20, desc: '산책할 때 쓰는 귀여운 모자' },
  { id: 'snowglobe', emoji: '🔮', name: '남산 스노우볼', nameEn: 'Namsan Snow Globe', price: 35, desc: '흔들면 내리는 벚꽃 눈' },
];
export const PROPSTORE_ITEM_MAP = Object.fromEntries(PROPSTORE_ITEMS.map((it) => [it.id, it]));
export const PROPSTORE_SELL_RATE = 0.6;
// 되팔기 회수 쌀알 — buy 가격의 60% (버림, 최소 1🍚)
export function propstoreSellPrice(item) {
  const price = Math.max(0, Math.floor(Number(item && item.price) || 0));
  return Math.max(1, Math.floor(price * PROPSTORE_SELL_RATE));
}

// 오늘의 한국어 한마디 말풍선 프리셋 6종 (탭하면 바뀌고, 직접 20자 이내로 쓸 수도 있어요)
export const MINIROOM_PRESETS = [
  '오늘 진짜 열심히 했어요!',
  '라면 먹고 열공 중!',
  '같이 한국어 게임 해요!',
  '한국어가 제일 재밌어요!',
  '오늘도 화이팅! 💪',
  '내 방에 놀러 오세요!',
];
export const MINIROOM_MESSAGE_MAX = 20;

// 빠른 응원 칩 3종
export const MINIROOM_CHEER_CHIPS = ['화이팅!', '방 예뻐요!', '같이 게임해요!'];

// 내 방(체험 방) 기본 싸이월드 카운터
export const MINIROOM_OWN_BASE = { today: 12, total: 148, cheers: 12 };

// 내 방 첫 방명록 씨앗(익명 표기만 — 개인정보 0)
export const MINIROOM_OWN_GUEST_SEEDS = [
  { name: 'Hera 🇲🇲', text: '방 예뻐요!', min: 25 },
  { name: 'George S. 🇺🇬', text: '같이 게임해요!', min: 80 },
];

// 내 방 첫 화면 기본 배치(웰컴 키트: 화분 0🍚 + 방석 10🍚 + 라면 25🍚 는 처음부터 놓여 있어요)
export const MINIROOM_WELCOME_OWNED = ['plant', 'cushion', 'ramen'];
export const MINIROOM_WELCOME_PLACED = [
  { id: 'plant', x: 20.8, y: 64.4 },
  { id: 'cushion', x: 30.8, y: 83.2 },
  { id: 'ramen', x: 33, y: 77 },
];

// 친구 방 배치 템플릿 (익명 학생 23명이 골고루 나눠 씀 — 미니미(가로 47%·세로 50~79%) 자리는 비워 둔다)
const LAYOUTS = {
  a: [
    { id: 'plant', x: 20, y: 64 },
    { id: 'cushion', x: 27, y: 85 },
    { id: 'ramen', x: 33, y: 77 },
  ],
  b: [
    { id: 'plant', x: 20, y: 64 },
    { id: 'lamp', x: 81, y: 68 },
    { id: 'shiba', x: 67, y: 85 },
    { id: 'bookshelf', x: 75, y: 69 },
  ],
  c: [
    { id: 'plant', x: 20, y: 64 },
    { id: 'flag', x: 60, y: 66 },
    { id: 'coffee', x: 62, y: 73 },
    { id: 'ramen', x: 33, y: 77 },
    { id: 'bookshelf', x: 75, y: 69 },
  ],
  d: [
    { id: 'plant', x: 20, y: 64 },
    { id: 'cushion', x: 27, y: 85 },
    { id: 'lamp', x: 81, y: 68 },
    { id: 'shiba', x: 67, y: 85 },
  ],
  e: [
    { id: 'plant', x: 20, y: 64 },
    { id: 'flag', x: 60, y: 66 },
    { id: 'coffee', x: 62, y: 73 },
    { id: 'ramen', x: 33, y: 77 },
    { id: 'shiba', x: 67, y: 85 },
  ],
};

// 공개 친구 방 23곳 — 전부 익명 표기(앞글자+국기 또는 이름만). 실제 개인정보 0.
//   rice  = 모은 쌀알(누적 지식 점수 · 레벨 계산에 그대로 사용)
//   games = 지금까지 푼 게임 판수 · mainProp = 대표 소품 · layout = 배치 템플릿
const FRIEND_SEED = [
  { id: 'george', name: 'George S.', flag: '🇺🇬', country: 'Uganda', games: 42, rice: 320, today: 7, total: 214, char: 'char-hoodie', layout: 'c', mainProp: 'ramen', cheers: 18, message: '같이 한국어 게임 해요!', guest: [['Hera 🇲🇲', '우와 방 멋져요!', 12], ['Eddie 🇳🇬', '같이 게임해요!', 47]] },
  { id: 'muminat', name: 'Muminat O.', flag: '🇳🇬', country: 'Nigeria', games: 58, rice: 480, today: 9, total: 302, char: 'char-hanbok', layout: 'b', mainProp: 'bookshelf', cheers: 26, message: '한국어가 제일 재밌어요!', guest: [['George S. 🇺🇬', '책장 멋지다!', 25], ['Priya S. 🇮🇳', '오늘도 화이팅!', 130]] },
  { id: 'khine', name: 'Khine T.', flag: '🇲🇲', country: 'Myanmar', games: 31, rice: 240, today: 5, total: 168, char: 'char-hanbok', layout: 'a', mainProp: 'ramen', cheers: 14, message: '라면 먹고 열공 중!', guest: [['Zaw L. 🇲🇲', '라면 맛있겠다 🍜', 38]] },
  { id: 'hera', name: 'Hera', flag: '🇲🇲', country: 'Myanmar', games: 21, rice: 130, today: 4, total: 96, char: 'char-hanbok', layout: 'd', mainProp: 'cushion', cheers: 9, message: '오늘 진짜 열심히 했어요!', guest: [['Su M. 🇲🇲', '방 예뻐요!', 60]] },
  { id: 'eddie', name: 'Eddie', flag: '🇳🇬', country: 'Nigeria', games: 64, rice: 520, today: 11, total: 355, char: 'char-hoodie', layout: 'e', mainProp: 'shiba', cheers: 33, message: '내 방에 놀러 오세요!', guest: [['Muminat O. 🇳🇬', '강아지 너무 귀여워요!', 9], ['George S. 🇺🇬', '같이 게임해요!', 90]] },
  { id: 'aye', name: 'Aye A.', flag: '🇲🇲', country: 'Myanmar', games: 14, rice: 90, today: 2, total: 61, char: 'char-hanbok', layout: 'a', mainProp: 'plant', cheers: 6, message: '처음 만든 내 방이에요!', guest: [['Khine T. 🇲🇲', '화이팅!', 180]] },
  { id: 'thazin', name: 'Thazin M.', flag: '🇲🇲', country: 'Myanmar', games: 49, rice: 410, today: 8, total: 271, char: 'char-hanbok', layout: 'b', mainProp: 'bookshelf', cheers: 21, message: '같이 한국어 게임 해요!', guest: [['Naing T. 🇲🇲', '책장 부럽다!', 33]] },
  { id: 'zaw', name: 'Zaw L.', flag: '🇲🇲', country: 'Myanmar', games: 23, rice: 160, today: 3, total: 104, char: 'char-hoodie', layout: 'c', mainProp: 'coffee', cheers: 11, message: '커피 한 잔이면 충분해요!', guest: [['Hera 🇲🇲', '방 예뻐요!', 74]] },
  { id: 'kyaw', name: 'Kyaw H.', flag: '🇲🇲', country: 'Myanmar', games: 9, rice: 60, today: 1, total: 38, char: 'char-hoodie', layout: 'b', mainProp: 'lamp', cheers: 4, message: '오늘도 화이팅! 💪', guest: [] },
  { id: 'su', name: 'Su M.', flag: '🇲🇲', country: 'Myanmar', games: 27, rice: 210, today: 6, total: 142, char: 'char-hanbok', layout: 'd', mainProp: 'shiba', cheers: 15, message: '같이 게임해요!', guest: [['Aye A. 🇲🇲', '강아지 보고 싶어요 🐕', 21]] },
  { id: 'naing', name: 'Naing T.', flag: '🇲🇲', country: 'Myanmar', games: 44, rice: 350, today: 6, total: 233, char: 'char-hoodie', layout: 'e', mainProp: 'flag', cheers: 19, message: '한국어가 제일 재밌어요!', guest: [['Thazin M. 🇲🇲', '태극기 멋져요!', 55]] },
  { id: 'megha', name: 'Megha C.', flag: '🇮🇳', country: 'India', games: 36, rice: 280, today: 5, total: 187, char: 'char-hanbok', layout: 'c', mainProp: 'ramen', cheers: 16, message: '라면 먹고 열공 중!', guest: [['Arjun P. 🇮🇳', '화이팅!', 40]] },
  { id: 'arjun', name: 'Arjun P.', flag: '🇮🇳', country: 'India', games: 6, rice: 45, today: 1, total: 22, char: 'char-hoodie', layout: 'a', mainProp: 'cushion', cheers: 3, message: '처음 시작해요!', guest: [] },
  { id: 'priya', name: 'Priya S.', flag: '🇮🇳', country: 'India', games: 24, rice: 190, today: 4, total: 118, char: 'char-hanbok', layout: 'd', mainProp: 'lamp', cheers: 12, message: '오늘 진짜 열심히 했어요!', guest: [['Megha C. 🇮🇳', '방 예뻐요!', 66]] },
  { id: 'nguyen', name: 'Nguyen T.', flag: '🇻🇳', country: 'Vietnam', games: 19, rice: 140, today: 3, total: 88, char: 'char-hoodie', layout: 'b', mainProp: 'bookshelf', cheers: 8, message: '내 방에 놀러 오세요!', guest: [['Linh N. 🇻🇳', '같이 게임해요!', 95]] },
  { id: 'linh', name: 'Linh N.', flag: '🇻🇳', country: 'Vietnam', games: 10, rice: 70, today: 2, total: 45, char: 'char-hanbok', layout: 'a', mainProp: 'plant', cheers: 5, message: '오늘도 화이팅! 💪', guest: [] },
  { id: 'budi', name: 'Budi S.', flag: '🇮🇩', country: 'Indonesia', games: 30, rice: 230, today: 5, total: 151, char: 'char-hoodie', layout: 'c', mainProp: 'coffee', cheers: 13, message: '커피 한 잔이면 충분해요!', guest: [['Sari W. 🇮🇩', '방 예뻐요!', 50]] },
  { id: 'sari', name: 'Sari W.', flag: '🇮🇩', country: 'Indonesia', games: 16, rice: 110, today: 2, total: 70, char: 'char-hanbok', layout: 'd', mainProp: 'shiba', cheers: 7, message: '같이 한국어 게임 해요!', guest: [] },
  { id: 'pornsiri', name: 'Pornsiri K.', flag: '🇹🇭', country: 'Thailand', games: 38, rice: 300, today: 7, total: 199, char: 'char-hanbok', layout: 'e', mainProp: 'flag', cheers: 17, message: '한국어가 제일 재밌어요!', guest: [['Niran C. 🇹🇭', '화이팅!', 44]] },
  { id: 'niran', name: 'Niran C.', flag: '🇹🇭', country: 'Thailand', games: 8, rice: 55, today: 1, total: 34, char: 'char-hoodie', layout: 'a', mainProp: 'ramen', cheers: 4, message: '라면 먹고 열공 중!', guest: [] },
  { id: 'fatima', name: 'Fatima A.', flag: '🇸🇦', country: 'Saudi Arabia', games: 33, rice: 260, today: 4, total: 173, char: 'char-hanbok', layout: 'c', mainProp: 'lamp', cheers: 14, message: '오늘 진짜 열심히 했어요!', guest: [['Omar H. 🇸🇦', '방 예뻐요!', 70]] },
  { id: 'omar', name: 'Omar H.', flag: '🇸🇦', country: 'Saudi Arabia', games: 4, rice: 30, today: 1, total: 15, char: 'char-hoodie', layout: 'b', mainProp: 'plant', cheers: 2, message: '처음 만든 내 방이에요!', guest: [] },
  { id: 'minji', name: 'Minji K.', flag: '🇰🇷', country: 'Korea', games: 120, rice: 900, today: 12, total: 640, char: 'char-hanbok', layout: 'e', mainProp: 'bookshelf', cheers: 48, message: '한국어 도사가 될 거예요!', guest: [['George S. 🇺🇬', '도사님! 👑', 15], ['Hera 🇲🇲', '부러워요!', 120]] },
];

export const MINIROOM_FRIENDS = FRIEND_SEED.map((f) => ({
  ...f,
  placed: LAYOUTS[f.layout] || LAYOUTS.a,
  owned: (LAYOUTS[f.layout] || LAYOUTS.a).map((p) => p.id),
  guestSeeds: (f.guest || []).map(([name, text, min], i) => ({ name, text, min, key: `${f.id}-seed-${i}` })),
}));

export const MINIROOM_FRIEND_MAP = Object.fromEntries(MINIROOM_FRIENDS.map((f) => [f.id, f]));

export const MINIROOM_EARN_METHODS = [
  { id: 'game', emoji: '🎮', title: '게임 1판', sub: '한글 소리 룰렛 · 스펠링 비 등', amount: 10, live: false },
  { id: 'attend', emoji: '📅', title: '오늘 출석', sub: '하루에 한 번 체크', amount: 20, live: true },
  { id: 'read', emoji: '📖', title: '읽기클릭 1지문 완독', sub: '레벨별 읽기 훈련', amount: 15, live: false },
  { id: 'drill', emoji: '🗣️', title: '입트임 1세트', sub: '4단계 자동 입트임 드릴', amount: 20, live: false },
  { id: 'streak3', emoji: '🔥', title: '연속 3일 출석', sub: '3일마다 보너스', amount: 30, live: true },
  { id: 'quiz', emoji: '⚡', title: '오늘의 1문제 정답', sub: '미니룸에서 바로 풀기 · 하루 5번', amount: 10, live: true },
];
