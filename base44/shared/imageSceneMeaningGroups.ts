/**
 * image_word_typing intermediate/advanced 결정론적 의미그룹 판정 (순수 TypeScript).
 *
 * V5_SENTENCE_INSTANT_JUDGE: 런타임 LLM/Vision/InvokeLLM = 0회.
 * - React/DOM/SDK/LLM에 의존하지 않는다.
 * - 클라이언트·Backend(judgeImageSceneAnswer)·재채점(saveGameResult)이 동일 로직 사용.
 * - published V5 QuestionBank의 secret_answer_payload_json 내
 *   accepted_sentences/accepted_expressions(각 항목 `group` = 의미그룹 id)와
 *   scene_facts 를 READ ONLY source로 활용한다. DB 재생성·보강 불필요.
 * - beginner imageWordTypingUtils.js / 다른 게임에 영향 없음.
 *
 * 판정 우선순위(전부 즉시, AI 없음):
 *   STEP 1   exact/alias 정규화 매칭 → 의미그룹 확정.
 *   STEP 1.5 이전 승인 문장과 핵심 동사+객체 일치 → duplicate 확정.
 *   STEP 2   의미그룹 개념(concept) 매칭 — 입력 개념이 한 그룹에 2개 이상 몰리고
 *            2위와 격차가 있으면(또는 SCENE 동점 처리) 의미그룹 확정.
 *            concept = 한국어 활용형 정규화 + 동의어 통합(VERB_CONCEPTS/NOUN_CONCEPTS).
 *            scene_facts 키워드를 해당 그룹에 주입하여 장면 어휘를 넓힌다.
 *   미확정(ambiguous) → 오답 처리(LLM 미호출). 판정 기준을 전체적으로 느슨하게 하지 않는다.
 *
 * meaning_key = 그룹 id. duplicate도 동일 기준(priorKeys 비교).
 * advanced detail_level: matched scene_facts 개수 + 관계/위치 키워드로 산정(길이 아님).
 */

import {
  normalizeKoreanText,
  normalizeForCompare,
} from "./imageSceneJudge.ts";

export interface SemanticResult {
  scene_match: boolean;
  natural_korean: boolean;
  meaning_key: string | null;
  duplicate: boolean;
  detail_level: number;
  accepted: boolean;
  source: "exact" | "meaning_group" | "scene_facts" | "error";
  matched_fact_keys?: string[];
  needs_vision?: boolean;
}

// 한국어 조사(풀어쓰기). 긴 것부터 시도하도록 호출측에서 정렬한다.
const PARTICLES = [
  "에서는", "에서도", "에게는", "에게도", "한테는", "까지도", "부터", "까지", "에게", "한테", "보다", "처럼",
  "으로", "로서", "로썻", "이라고", "라고", "이고", "하고", "이며", "이나", "이라", "들의",
  "에서", "의", "이", "가", "을", "를", "에", "와", "과", "도", "만", "은", "는", "로", "나", "께", "조", "인", "란",
];
const PARTICLES_SORTED = [...PARTICLES].sort((a, b) => b.length - a.length);

// 종결 어미/연결 어미. 긴 것부터. ㅂ-불규칙(합니다/갑니다/보입니다)은 "니다"·"습니다"·"입니다"로 처리.
const ENDINGS = [
  "고 있습니다", "고 있어요", "어 있습니다", "어 있어요", "고 있어", "어 있어",
  "습니다", "습니다", "ㅂ니다", "입니다", "니다",
  "네요", "군요", "어요", "아요", "해요", "요", "다", "어", "고", "네", "군",
  "한다", "ㄴ다", "는다", "른다", "른",
  "하여서", "하여", "해서", "여서", "며", "으며",
];
const ENDINGS_SORTED = [...ENDINGS].sort((a, b) => b.length - a.length);

// 범용/의미 없는 토큰은 키워드에서 제외. 핵심 동사 어간(팔/들/앉/서/보)은 보존하기 위해 제외 항목 선별.
const STOPWORDS = new Set([
  "있", "있다", "하", "하다", "되", "되다", "그", "저", "이", "것", "수", "등", "및",
  "또는", "그리고", "매우", "좀", "더", "매", "온", "통", "중", "내", "외",
  "가", "을", "를", "에", "는", "은", "도", "만", "의", "와", "과", "로", "나", "인", "란", "못", "안", "서", "며",
  "많이", "정말", "조금", "아주", "너무",
]);

// 동사 어간 → 의미 개념. 활용형·동의어를 동일 concept으로 통합(판정 LLM 없이 자연스러운 변형 인식).
// 주의: 문맥에 따라 의미가 갈리는 어근(쓰다=쓰기/입다, 닦다=닦기/씻기)은 통합을 피하거나 안전한 쪽으로만 둔다.
const VERB_CONCEPTS: Record<string, string> = {
  // 거래/판매/전달
  팔: "TRANSACT", 팔리: "TRANSACT", 판매: "TRANSACT", 판매하: "TRANSACT", 거래: "TRANSACT", 거래하: "TRANSACT",
  사: "TRANSACT", 구매: "TRANSACT", 구매하: "TRANSACT", 결제: "TRANSACT", 계산: "TRANSACT",
  건네: "TRANSACT", 건네주: "TRANSACT", 받: "TRANSACT", 받아: "TRANSACT", 주: "TRANSACT", 주어: "TRANSACT", 줘: "TRANSACT", 줍: "TRANSACT", 넘기: "TRANSACT", 전달: "TRANSACT",
  // 진열/배치/정리
  놓: "PLACE", 놓아: "PLACE", 놓여: "PLACE", 내려놓: "PLACE", 올려놓: "PLACE", 옮기: "PLACE", 옮겨: "PLACE",
  배치: "PLACE", 배치되: "PLACE", 정리: "PLACE", 정돈: "PLACE", 쌓: "PLACE", 쌓아: "PLACE", 담: "PLACE", 담긴: "PLACE", 채우: "PLACE", 가득: "PLACE",
  // 보기/관찰
  보: "SEE", 보이: "SEE", 보여: "SEE", 보였: "SEE", 관찰: "SEE", 살피: "SEE", 바라보: "SEE", 바라봐: "SEE", 내려다보: "SEE", 들여다보: "SEE", 확인: "SEE", 확인하: "SEE", 확인해: "SEE", 구경: "SEE",
  // 들고/소지/운반
  들: "HOLD", 소지: "HOLD", 가지: "HOLD", 가져: "HOLD", 운반: "HOLD", 나르: "HOLD", 들고: "HOLD",
  // 걷기/이동/출발
  걷: "WALK", 걸어: "WALK", 걸어가: "WALK", 걸어오: "WALK", 이동: "WALK", 지나: "WALK", 지나가: "WALK", 출발: "DEPART", 도착: "ARRIVE",
  // 앉/서/기대
  앉: "SIT", 앉아: "SIT", 앉은: "SIT", 서: "STAND", 서서: "STAND", 선: "STAND", 기대: "LEAN", 기대어: "LEAN", 눕: "LIE", 누워: "LIE",
  // 학습/읽기
  읽: "READ", 공부: "STUDY", 공부하: "STUDY", 학습: "STUDY", 배우: "STUDY", 연습: "STUDY",
  // 요리/만들기/가공
  만들: "MAKE", 만들어: "MAKE", 준비: "MAKE", 준비하: "MAKE", 준비해: "MAKE", 준비하고: "MAKE", 요리: "COOK", 요리하: "COOK", 볶: "COOK", 볶아: "COOK", 끓: "COOK", 끓이: "COOK", 굽: "COOK", 구워: "COOK", 데치: "COOK", 조리: "COOK",
  자르: "CUT", 썰: "CUT", 썰어: "CUT", 깎: "CUT", 깎아: "CUT", 다지: "CUT", 다져: "CUT", 껍질: "CUT",
  씻: "WASH", 씻어: "WASH", 헹구: "WASH", 닦: "WIPE", 닦아: "WIPE", 청소: "CLEAN", 청소하: "CLEAN", 쓸: "SWEEP", 쓸어: "SWEEP", 정리하: "CLEAN",
  // 입기/착용
  입: "WEAR", 입은: "WEAR", 입고: "WEAR", 두르: "WEAR", 두른: "WEAR", 신: "WEAR", 신은: "WEAR",
  착용: "WEAR", 착용하: "WEAR", 착용하고: "WEAR",
  // 타기/운전/비행
  타: "RIDE", 타고: "RIDE", 운전: "RIDE", 운전하: "RIDE", 운행: "RIDE",
  비행: "FLY", 날: "FLY", 날아: "FLY", 이륙: "FLY", 착륙: "FLY", 출발하: "DEPART",
  // 정원/물주기/심기
  물주: "WATER", 가꾸: "GARDEN", 가꾸어: "GARDEN", 심: "PLANT", 심어: "PLANT", 따: "PICK", 따서: "PICK", 꽂: "DECOR", 꽂아: "DECOR", 꾸미: "DECOR", 꾸며: "DECOR", 장식: "DECOR",
  // 가르치기/안내/응대
  가르치: "TEACH", 가르쳐: "TEACH", 지도: "GUIDE", 지도하: "GUIDE", 안내: "GUIDE", 안내하: "GUIDE", 응대: "SERVE", 응대하: "SERVE", 서비스: "SERVE", 서비스하: "SERVE", 돕: "HELP", 도와: "HELP", 도와주: "HELP",
  // 대기
  기다: "WAIT", 기다리: "WAIT", 대기: "WAIT",
  // 일/작업
  일: "WORK", 일하: "WORK", 작업: "WORK", 업무: "WORK", 근무: "WORK", 근무하: "WORK",
  // 전등/불
  켜: "LIGHT_ON", 켜져: "LIGHT_ON", 밝: "LIGHT_ON", 밝히: "LIGHT_ON", 빛: "LIGHT_ON",
  // 사진/촬영
  찍: "PHOTO", 찍어: "PHOTO", 촬영: "PHOTO", 촬영하: "PHOTO",
  // 대화/말
  말: "TALK", 말하: "TALK", 이야기: "TALK", 대화: "TALK", 대화하: "TALK", 이야기하: "TALK", 얘기: "TALK",
  // 쓰기/진열/덮기
  적: "WRITE", 적어: "WRITE", 적고: "WRITE", 쓰: "WRITE", 써: "WRITE", 쓰고: "WRITE",
  진열: "DISPLAY", 진열되: "DISPLAY", 진열되어: "DISPLAY", 진열하: "DISPLAY",
  덮: "COVER", 덮어: "COVER", 덮인: "COVER", 덮여: "COVER",
  // 매달/걸어두기
  매달: "HANG", 매달려: "HANG", 걸: "HANG", 걸린: "HANG", 걸려: "HANG", 걸고: "HANG", 걸어두: "HANG", 걸어놓: "HANG",
  // 바라다/원하다
  원하: "WANT", 바라: "WANT",
  // 사용/이용/검색
  사용: "USE", 사용하: "USE", 이용: "USE", 이용하: "USE", 검색: "SEARCH", 검색하: "SEARCH", 검색해: "SEARCH", 스캔: "SEARCH", 스캔하: "SEARCH",
  // 편집/수정(문서/영상/사진 대상 action-object 호환성 검사용)
  편집: "EDIT", 편집하: "EDIT", 수정: "EDIT", 수정하: "EDIT",
  // 섭취
  먹: "EAT", 먹어: "EAT", 먹고: "EAT", 마시: "DRINK", 마셔: "DRINK", 마시고: "DRINK",
  // 파지/소지
  잡: "GRAB", 잡아: "GRAB", 잡고: "GRAB",
  // 선택
  고르: "CHOOSE", 골라: "CHOOSE", 고르고: "CHOOSE", 선택: "CHOOSE", 선택하: "CHOOSE",
  // 경기/운동/응원
  경기하: "COMPETE", 경기하고: "COMPETE", 운동하: "EXERCISE", 운동하고: "EXERCISE", 응원하: "CHEER", 응원하고: "CHEER", 응원: "CHEER",
  // 관람/주시
  관람: "SEE", 관람하: "SEE", 지켜보: "SEE", 지켜봐: "SEE",
  // 즐김/향유 (subject: person/animate)
  즐기: "ENJOY", 즐겨: "ENJOY", 즐기고: "ENJOY",
};

// 명사 → 대표 개념(동의어·상위어 통합). 과도한 통합 금지: 명확한 동의어/상위어만.
const NOUN_CONCEPTS: Record<string, string> = {
  // 사람 계열 → PERSON(일반). 성별/역할은 별개 concept(중복 판정 구분 근거).
  사람: "PERSON", 사람들: "PERSON", 상인: "PERSON", 손님: "PERSON", 고객: "PERSON", 승객: "PERSON", 가족: "PERSON", 코치: "PERSON", 감독: "PERSON",
  아이: "CHILD", 아이들: "CHILD", 학생: "STUDENT", 학생들: "STUDENT", 선생님: "TEACHER",
  요리사: "PERSON", 직원: "PERSON", 종업원: "PERSON", 점원: "PERSON", 바리스타: "PERSON", 청년: "PERSON", 아저씨: "PERSON", 아주머니: "PERSON",
  할머니: "PERSON", 할아버지: "PERSON", 어르신: "PERSON", 노인: "PERSON",
  여자: "WOMAN", 여성: "WOMAN", 남자: "MAN", 남성: "MAN",
  선수: "PLAYER", 선수들: "PLAYER", 운동선수: "PLAYER", 농구선수: "PLAYER", 축구선수: "PLAYER", 후보선수: "PLAYER", 교체선수: "PLAYER", 심판: "REFEREE", 농구심판: "REFEREE", 경기심판: "REFEREE",
  관중: "SPECTATOR", 관중들: "SPECTATOR", 관람객: "SPECTATOR", 청중: "SPECTATOR",
  의사: "DOCTOR", 간호사: "NURSE", 환자: "PATIENT", 환자들: "PATIENT",
  // 가방/소지품
  가방: "BAG", 여행가방: "BAG", 백: "BAG", 봉투: "BAG", 비닐: "BAG", 비닐봉투: "BAG", 캐리어: "BAG", 짐: "BAG", 소지품: "BAG",
  // 비행기
  비행기: "PLANE", 항공기: "PLANE", 여객기: "PLANE", 제트기: "PLANE",
  // 과일
  과일: "FRUIT", 사과: "FRUIT", 귤: "FRUIT", 포도: "FRUIT", 바나나: "FRUIT", 딸기: "FRUIT", 수박: "FRUIT",
  // 채소
  채소: "VEG", 야채: "VEG", 대파: "VEG", 파: "VEG", 배추: "VEG", 양배추: "VEG", 감자: "VEG", 당근: "VEG", 상추: "VEG",
  // 생선/해산물
  생선: "FISH", 해산물: "FISH", 조개: "FISH", 새우: "FISH", 어류: "FISH",
  // 꽃/식물
  꽃: "FLOWER", 화분: "FLOWER", 식물: "FLOWER", 꽃들: "FLOWER",
  // 책/도서
  책: "BOOK", 도서: "BOOK", 만화: "BOOK", 만화책: "BOOK", 교재: "BOOK",
  // 컴퓨터/기기
  컴퓨터: "COMPUTER", 노트북: "COMPUTER",
  // 전등/조명
  전등: "LIGHT", 조명: "LIGHT", 램프: "LIGHT", 전구: "LIGHT",
  // 음식/식사 (V5_BROAD_GROUNDING: 디저트/반찬/국/샐러드/면 추가, 음료/커피 상위개념 추가)
  음식: "FOOD", 요리: "FOOD", 식사: "FOOD", 밥: "FOOD", 빵: "FOOD", 과자: "FOOD", 케이크: "FOOD", 디저트: "FOOD", 반찬: "FOOD", 국: "FOOD", 샐러드: "FOOD", 면: "FOOD", 과일류: "FOOD",
  // 음료 (커피/음료/주스/우유 → 학생이 "음료" 상위개념으로 표현해도 grounding 가능)
  커피: "COFFEE", 에스프레소: "COFFEE", 라떼: "COFFEE", 음료: "BEVERAGE", 주스: "BEVERAGE", 우유: "BEVERAGE", 물: "BEVERAGE",
  // 장소
  시장: "MARKET", 가게: "MARKET", 매장: "MARKET", 노점: "MARKET", 마트: "MARKET", 식료품점: "MARKET", 식품점: "MARKET", 편의점: "MARKET", 카페: "CAFE", 커피숍: "CAFE", 식당: "RESTAURANT", 레스토랑: "RESTAURANT", 공항: "AIRPORT", 교실: "CLASSROOM", 학교: "SCHOOL",
  부엌: "KITCHEN", 주방: "KITCHEN", 거실: "LIVING", 방: "ROOM", 실내: "ROOM", 사무실: "OFFICE", 공원: "PARK", 길: "ROAD", 도로: "ROAD", 바다: "SEA", 해변: "SEA", 산: "MOUNTAIN", 베란다: "BALCONY", 발코니: "BALCONY",
  문서: "DOC", 서류: "DOC", 증명서: "DOC", 신분증: "DOC",
  // 교통/야외/실내 사물 (위치관계 grounding용)
  자전거: "BICYCLE", 나무: "TREE", 신호등: "TRAFFIC_LIGHT", 횡단보도: "CROSSWALK", 카운터: "COUNTER", 계산대: "COUNTER", 접수대: "COUNTER", 안내데스크: "DESK", 선반: "SHELF",
  버스: "BUS", 자동차: "CAR", 차량: "CAR", 건물: "BUILDING", 가로등: "STREETLAMP", 벤치: "BENCH",
  인도: "ROAD", 전봇대: "POLE", 하늘: "SKY", 바닥: "FLOOR", 벽: "WALL", 창문: "WINDOW",
  의자: "CHAIR", 탁자: "TABLE", 테이블: "TABLE", 식탁: "TABLE", 책상: "DESK", 데스크: "DESK", 침대: "BED", 계단: "STAIRS", 우산: "UMBRELLA", 골목: "ALLEY",
  // 스포츠/경기
  농구: "SPORT", 축구: "SPORT", 야구: "SPORT", 배구: "SPORT", 테니스: "SPORT", 경기: "SPORT", 경기장: "STADIUM",
  체육관: "GYM", 공: "BALL", 유니폼: "UNIFORM", 골대: "GOAL", 그물: "NET", 농구공: "BALL", 축구공: "BALL",
  // 의료
  병원: "HOSPITAL", 약: "MEDICINE", 약병: "MEDICINE", 주사: "INJECTION", 청진기: "STETHOSCOPE", 약국: "PHARMACY",
  머리: "HAIR", 머리카락: "HAIR", 머리털: "HAIR",
  // 세탁/가사
  세탁기: "WASHER", 빨래: "LAUNDRY", 세제: "DETERGENT", 빨래줄: "LAUNDRY", 세탁실: "ROOM",
  // 의류 상위개념 (V5_BROAD_GROUNDING: 가디건/셔츠/청바지/원피스/코트/니트/재킷/조끼 → CLOTHES — 학생이 "옷" 상위개념으로 표현 가능)
  옷: "CLOTHES", 의복: "CLOTHES", 의류: "CLOTHES", 가디건: "CLOTHES", 셔츠: "CLOTHES", 청바지: "CLOTHES", 바지: "CLOTHES", 원피스: "CLOTHES", 트렌치코트: "CLOTHES", 니트: "CLOTHES", 스웨터: "CLOTHES", 재킷: "CLOTHES", 조끼: "CLOTHES", 후드: "CLOTHES", 카디건: "CLOTHES", 앞치마: "CLOTHES", 가운: "CLOTHES", 신발: "CLOTHES", 구두: "CLOTHES", 부츠: "CLOTHES", 운동화: "CLOTHES", 모자: "ACCESSORY", 안경: "ACCESSORY", 마스크: "ACCESSORY", 스카프: "ACCESSORY",
  // 공항/여행
  수하물: "BAG", 탑승구: "GATE", 표: "TICKET", 티켓: "TICKET", 여권: "PASSPORT", 창밖: "WINDOW",
  // 식기/주방 (잔/커피잔/머그컵/도자기 → CUP 상위개념)
  컵: "CUP", 잔: "CUP", 커피잔: "CUP", 머그컵: "CUP", 도자기: "CUP", 접시: "DISH", 그릇: "BOWL", 포크: "FORK", 숟가락: "SPOON", 젓가락: "CHOPSTICKS", 냄비: "POT", 프라이팬: "PAN", 칼: "KNIFE", 물병: "BOTTLE", 생수병: "BOTTLE", 메뉴판: "MENU",
  // 가전/가구
  냉장고: "FRIDGE", 전자레인지: "MICROWAVE", 텔레비전: "TV", 티비: "TV", 에어컨: "AC", 선풍기: "FAN", 시계: "CLOCK", 거울: "MIRROR", 소파: "SOFA", 휴대폰: "PHONE", 핸드폰: "PHONE", 스마트폰: "PHONE", 바코드: "BARCODE", 스캐너: "SCANNER", 커피머신: "COFFEE_MACHINE",
  // 실내/기타 장소·사물
  화장실: "ROOM", 욕실: "ROOM", 침실: "ROOM", 커튼: "CURTAIN", 카펫: "CARPET", 문: "DOOR", 파라솔: "PARASOL",
  책장: "BOOK", 공책: "BOOK", 노트: "BOOK", 모니터: "COMPUTER", 화면: "SCREEN", 바구니: "BAG", 장바구니: "BAG", 상자: "BOX", 소포: "BOX", 칠판: "BOARD", 쇼케이스: "DISPLAY_CASE",
};

// 행동 개념 집합(동점 시 GROUP_ACTION 우선 근거). 상태동사(있다/놓이다/보이다)는 제외.
const ACTION_CONCEPTS = new Set([
  "TRANSACT", "HOLD", "WALK", "DEPART", "ARRIVE", "SIT", "STAND", "LEAN", "LIE",
  "READ", "STUDY", "MAKE", "COOK", "CUT", "WASH", "WIPE", "CLEAN", "SWEEP", "WEAR", "RIDE", "FLY",
  "WATER", "GARDEN", "PLANT", "PICK", "DECOR", "TEACH", "GUIDE", "SERVE", "HELP", "WAIT", "WORK",
  "LIGHT_ON", "PHOTO", "TALK", "HANG", "WANT", "USE", "SEARCH", "PLACE", "DISPLAY", "WRITE", "EDIT",
  "EAT", "DRINK", "GRAB", "CHOOSE", "COMPETE", "EXERCISE", "CHEER", "SEE", "ENJOY", "COVER",
]);

// V5_SENTENCE_PATCH_V5: 한국어의 "명사+을/를 하다" 경동사(light-verb) 표현을
// 이미지별 하드코딩 없이 공용 행동 개념으로 정규화한다.
// 아무 명사에나 하다를 허용하지 않고, 실제 한국어에서 자연스럽게 결합하는 명사만 제한적으로 지원한다.
const LIGHT_VERB_NOUN_ACTIONS: Record<string, string> = {
  농구: "COMPETE", 축구: "COMPETE", 야구: "COMPETE", 배구: "COMPETE", 테니스: "COMPETE", 경기: "COMPETE", 게임: "COMPETE",
  운동: "EXERCISE", 체조: "EXERCISE",
  컴퓨터: "USE", 노트북: "USE", 휴대폰: "USE", 핸드폰: "USE", 스마트폰: "USE",
  일: "WORK", 업무: "WORK", 작업: "WORK", 근무: "WORK",
  공부: "STUDY", 학습: "STUDY",
  대화: "TALK", 이야기: "TALK", 얘기: "TALK",
  요리: "COOK", 조리: "COOK", 준비: "MAKE",
  청소: "CLEAN", 정리: "CLEAN",
  응원: "CHEER", 관람: "SEE", 구경: "SEE",
  검색: "SEARCH", 편집: "EDIT", 수정: "EDIT",
  사용: "USE", 이용: "USE",
  계산: "TRANSACT", 결제: "TRANSACT", 쇼핑: "TRANSACT", 구매: "TRANSACT",
};

function isLightDoVerbToken(rawToken: string): boolean {
  const raw = String(rawToken || "").trim();
  // 하다의 대표 활용형을 먼저 직접 인식한다: 해요/합니다/하고/했어요/하는/하며 등.
  if (/^(?:하(?:고|는|며|면|자|여|여서|세요|지|게|다가)?|해(?:요|서|도|야|라|보|왔|왔어요)?|했|합(?:니다|시다|니까))/.test(raw)) return true;
  let stem = stripTrailing(raw, ENDINGS_SORTED);
  stem = stripFinalBieup(stem);
  stem = stripPastTense(stem);
  stem = stripTrailing(stem, PARTICLES_SORTED);
  return stem === "하" || stem === "해";
}

function inferLightVerbActionFromTokens(tokens: string[]): string | null {
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!(tok.endsWith("을") || tok.endsWith("를"))) continue;
    let base = tok.slice(0, -1);
    if (base.endsWith("들") && base.length > 2) base = base.slice(0, -1);
    const action = LIGHT_VERB_NOUN_ACTIONS[base];
    if (!action) continue;
    for (let j = i + 1; j < Math.min(tokens.length, i + 4); j++) {
      if (isLightDoVerbToken(tokens[j])) return action;
    }
  }
  return null;
}

// 관계/위치 키워드(advanced detail 산정 보조).
const RELATION_KEYWORDS = ["옆", "위", "아래", "앞", "뒤", "사이", "가운데", "양옆", "좌우", "왼쪽", "오른쪽", "주변", "근처", "안쪽", "바깥쪽"];

// 위치관계 표현 어간(조사/어미 제거 후). 위치문장 판정용.
const POSITION_WORDS = new Set([
  "앞", "뒤", "옆", "근처", "가까이", "위", "아래", "안", "밖", "사이", "주변",
  "왼쪽", "오른쪽", "양옆", "좌우", "가운데", "근방", "주위",
]);

// V5_SENTENCE_PATCH_V4: 학습자가 흔히 생략하는 띄어쓰기/지시어/복합 역할을
// 의미 변화 없이 정규화한다. (예: "탁자위에" → "탁자 위", "앉아있어요" → "앉아 있어요")
const COMPOUND_NOUN_SUFFIX_CONCEPTS: Record<string, string> = {
  후보선수: "PLAYER", 교체선수: "PLAYER", 농구선수: "PLAYER", 축구선수: "PLAYER",
  농구심판: "REFEREE", 경기심판: "REFEREE",
  카페직원: "PERSON", 매장직원: "PERSON", 병원직원: "PERSON", 공항직원: "PERSON",
};
const ROLE_SUFFIX_CONCEPTS: Array<[string, string]> = [
  ["선수", "PLAYER"], ["심판", "REFEREE"], ["직원", "PERSON"], ["점원", "PERSON"],
  ["종업원", "PERSON"], ["바리스타", "PERSON"], ["관중", "SPECTATOR"], ["사람", "PERSON"],
];

function nounConceptFromStem(rawStem: string): { stem: string; concept: string } | null {
  let stem = String(rawStem || "").trim();
  if (!stem) return null;
  if (NOUN_CONCEPTS[stem]) return { stem, concept: NOUN_CONCEPTS[stem] };
  if (COMPOUND_NOUN_SUFFIX_CONCEPTS[stem]) return { stem, concept: COMPOUND_NOUN_SUFFIX_CONCEPTS[stem] };
  if (/^[이그저]/.test(stem) && stem.length > 1) {
    const rest = stem.slice(1);
    if (NOUN_CONCEPTS[rest]) return { stem: rest, concept: NOUN_CONCEPTS[rest] };
  }
  if (stem.endsWith("들") && stem.length > 2) {
    const singular = stem.slice(0, -1);
    const hit = nounConceptFromStem(singular);
    if (hit) return hit;
  }
  for (const [suffix, concept] of ROLE_SUFFIX_CONCEPTS) {
    if (stem.length > suffix.length && stem.endsWith(suffix)) return { stem, concept };
  }
  return null;
}

function normalizeSceneInputText(text: string): string {
  let s = normalizeKoreanText(text);
  // compact progressive/state spacing: 앉아있어요/먹고있어요/대화하고있어요
  s = s.replace(/([가-힣]+?)(고|아|어|여)있(?=(?:어요|습니다|다|어|는|었|$))/g, "$1$2 있");
  // demonstrative + common role: 저여자는 → 저 여자는 (meaning unchanged)
  s = s.replace(/(^|\s)(이|그|저)(여자|남자|사람|직원|선수|관중|학생|아이|손님|선생님|의사|간호사)(들)?(?=(?:은|는|이|가|을|를|에|에서|도|만|$))/g, "$1$2 $3$4");
  return s.replace(/\s+/g, " ").trim();
}

const POSITION_WORDS_SORTED = [...POSITION_WORDS].sort((a, b) => b.length - a.length);
function splitAttachedPositionToken(tok: string): string[] {
  let stem = stripTrailing(tok, ENDINGS_SORTED);
  stem = stripFinalBieup(stem);
  stem = stripPastTense(stem);
  stem = stripTrailing(stem, PARTICLES_SORTED);
  for (const rel of POSITION_WORDS_SORTED) {
    if (!stem.endsWith(rel) || stem.length <= rel.length) continue;
    const prefix = stem.slice(0, -rel.length);
    if (nounConceptFromStem(prefix)) return [prefix, rel];
  }
  return [tok];
}

function tokenizeSceneText(text: string): string[] {
  const s = normalizeSceneInputText(text).replace(/[.,!?\'"()·]/g, " ");
  const raw = s.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (const tok of raw) out.push(...splitAttachedPositionToken(tok));
  return out;
}

/** 토큰에서 위치관계 어간 추출(조사/어미 제거 후 POSITION_WORDS 일치). */
function tokenPositionStem(tok: string): string | null {
  let stem = stripTrailing(tok, ENDINGS_SORTED);
  stem = stripFinalBieup(stem);
  stem = stripPastTense(stem);
  stem = stripTrailing(stem, PARTICLES_SORTED);
  if (POSITION_WORDS.has(stem)) return stem;
  return null;
}

/** 토큰에서 구체 명사(사물/장소/사람)의 대표 개념 추출. 위치문장 주체/기준 식별용. */
function tokenNounConcept(tok: string): { stem: string; concept: string } | null {
  const direct = nounConceptFromStem(tok);
  if (direct) return direct;
  let stem = stripTrailing(tok, ENDINGS_SORTED);
  stem = stripFinalBieup(stem);
  stem = stripPastTense(stem);
  stem = stripTrailing(stem, PARTICLES_SORTED);
  return nounConceptFromStem(stem);
}

/**
 * 위치관계 문장 감지: 주체 명사 + 위치관계 + 기준 명사 (+ 서술어).
 * 주체/기준 명사는 위치 어간의 바로 앞(기준)과 그 앞(주체)에서 가장 가까운 구체 명사로 식별.
 * sceneConcepts에 두 대상 개념이 모두 있으면 장면과 충돌하지 않는 위치 설명으로 인정.
 */
function detectPositionRelation(
  input: string,
  sceneConcepts: Set<string>
): {
  positionWord: string;
  subjectConcept: string;
  referenceConcept: string;
  subjectGrounded: boolean;
  referenceGrounded: boolean;
} | null {
  const tokens = tokenizeSceneText(input);
  let posIdx = -1;
  let posStem = "";
  for (let i = 0; i < tokens.length; i++) {
    const ps = tokenPositionStem(tokens[i]);
    if (ps) { posIdx = i; posStem = ps; break; }
  }
  if (posIdx < 1) return null;
  let ref: { stem: string; concept: string } | null = null;
  let refAt = -1;
  for (let i = posIdx - 1; i >= 0; i--) {
    const nc = tokenNounConcept(tokens[i]);
    if (nc) { ref = nc; refAt = i; break; }
  }
  if (!ref) return null;
  let sub: { stem: string; concept: string } | null = null;
  for (let i = refAt - 1; i >= 0; i--) {
    const nc = tokenNounConcept(tokens[i]);
    if (nc) { sub = nc; break; }
  }
  if (!sub) return null;
  return {
    positionWord: posStem,
    subjectConcept: sub.concept,
    referenceConcept: ref.concept,
    subjectGrounded: sceneConcepts.has(sub.concept),
    referenceGrounded: sceneConcepts.has(ref.concept),
  };
}

// 형용사/상태 → soft concept(장면 grounding 면제). 서술어로도 인정(자연문장 판정).
// 존재/부존재(있/없)는 STOPWORDS에서 이미 제거되므로 inputConcepts에 등장하지 않는다.
const ADJECTIVE_CONCEPTS: Record<string, string> = {
  있: "EXIST", 계시: "EXIST", 위치하: "EXIST", 위치: "EXIST", 존재: "EXIST", 존재하: "EXIST", 놓이: "EXIST",
  많: "MANY", 적: "FEW",
  크: "BIG", 작: "SMALL", 같: "SAME", 좋: "GOOD", 나쁘: "BAD", 예쁘: "PRETTY",
  깨끗: "CLEAN_S", 더럽: "DIRTY", 따뜻: "WARM", 춥: "COLD", 덥: "HOT", 시원: "COOL", 밝: "BRIGHT", 어둡: "DARK",
  조용: "QUIET", 편: "COMFORTABLE", 안전: "SAFE", 높: "HIGH", 낮: "LOW", 넓: "WIDE", 좁: "NARROW",
  깊: "DEEP", 얕: "SHALLOW", 무겁: "HEAVY", 가볍: "LIGHT_W", 빠르: "FAST", 느리: "SLOW", 신선: "FRESH",
  젊: "YOUNG", 늙: "OLD_AGE", 행복: "HAPPY", 즐겁: "JOY", 슬프: "SAD", 화: "ANGRY", 바쁘: "BUSY", 피곤: "TIRED",
  비싸: "EXPENSIVE", 싸: "CHEAP", 멀: "FAR", 가깝: "NEAR", 다르: "DIFFERENT",
};

// soft concept = 장면 grounding 면제(형용사 + 위치 어간). 의미 claim에는 포함(중복 구분 근거).
const SOFT_CONCEPTS = new Set<string>(Object.values(ADJECTIVE_CONCEPTS));

// 사람 계열 concept family. 일반 PERSON은 장면에 사람 family 중 하나라도 있으면 grounded.
// 특정 역할(WOMAN/PLAYER/…)은 정확히 일치하거나 장면에 일반 PERSON이 있을 때만 grounded(과잉 교차 금지).
const PERSON_FAMILY = new Set([
  "PERSON", "WOMAN", "MAN", "CHILD", "STUDENT", "TEACHER", "PLAYER", "SPECTATOR",
  "DOCTOR", "NURSE", "PATIENT", "VENDOR", "CUSTOMER", "PASSENGER", "REFEREE",
]);

// 스포츠 장면 context — 코트(coat↔court) 다의어 disambiguation 기준.
const SPORTS_CONTEXT_CONCEPTS = new Set([
  "SPORT", "PLAYER", "BALL", "GOAL", "STADIUM", "GYM", "UNIFORM", "SPECTATOR", "NET",
]);

// 장소/공간 concept — copula 식별문("공원 배경이다")에서 구체 사물 동일시가 아님.
const PLACE_CONCEPTS = new Set([
  "MARKET", "AIRPORT", "CLASSROOM", "SCHOOL", "KITCHEN", "LIVING", "ROOM", "OFFICE", "PARK",
  "ROAD", "SEA", "MOUNTAIN", "BALCONY", "HOSPITAL", "STADIUM", "GYM", "PHARMACY", "ALLEY", "CAFE", "RESTAURANT",
]);

// 추상/수식/색상/숫자 개념 — 장면 grounding 면제(soft). 어휘 나열은 isNaturalKoreanSentence가 거부.
const DESCRIPTOR_CONCEPTS = new Set<string>([
  // 추상 명사 (V5_BROAD_GROUNDING: 줄/일렬/열/순서/차례 — 학생이 자주 쓰는 추상 대상, 구체 사물이 아니므로 grounding 면제)
  "환경", "장소", "매장", "공간", "구역", "코너", "내부", "배경", "모습", "상태", "느낌", "분위기", "공기", "풍경", "곳", "글", "무언가", "것", "수", "등", "내용", "부분", "모양", "형태", "종류", "일대", "부근", "덩", "덩이", "안내", "줄", "일렬", "열", "순서", "차례",
  // 의존 명사/단위
  "명", "개", "권", "장", "살", "대", "채", "병", "잔", "그루", "송이", "가지", "종",
  // 숫자/수량
  "하나", "둘", "셋", "넷", "다섯", "여섯", "일곱", "여덟", "아홉", "열", "한", "두", "세", "네", "두세", "한두",
  // 색상
  "검은", "검정", "까만", "흰", "흰색", "하얀", "파란", "파란색", "파래", "파랑", "빨간", "빨간색", "빨강", "노란", "노란색", "노랑", "초록", "초록색", "녹색", "베이지", "베이지색", "크림", "크림색", "남색", "하늘색", "하늘", "회색", "갈색", "은색", "금색", "주황", "주황색", "자주", "자주색", "보라", "보라색", "분홍", "분홍색", "청", "흑", "백",
]);

// copula 식별문의 서술 명사(추상/장소) — "A가 B이다" 중 B가 추상 명사면 자연스러운 장면 설명.
const ABSTRACT_COPULA_NOUNS = new Set<string>([
  "환경", "장소", "매장", "공간", "구역", "코너", "내부", "배경", "모습", "상태", "분위기", "공기", "풍경", "곳", "내용", "부분", "모양", "형태", "종류", "일대", "부근", "안내",
]);

function isSoftConcept(c: string): boolean {
  return SOFT_CONCEPTS.has(c) || POSITION_WORDS.has(c) || DESCRIPTOR_CONCEPTS.has(c);
}

function conceptGrounded(c: string, sceneConcepts: Set<string>): boolean {
  if (sceneConcepts.has(c)) return true;
  if (c === "PERSON") {
    for (const pc of PERSON_FAMILY) if (sceneConcepts.has(pc)) return true;
    return false;
  }
  if (PERSON_FAMILY.has(c)) {
    return sceneConcepts.has("PERSON");
  }
  return false;
}

function stripTrailing(token: string, suffixes: string[]): string {
  for (const s of suffixes) {
    if (s && token.length > s.length && token.endsWith(s)) {
      return token.slice(0, token.length - s.length);
    }
  }
  return token;
}

// 규칙 ㅂ 어간(입다/잡다/집다 등) — ㅂ이 어간의 일부라 불규칙 제거에서 보존.
const REGULAR_BIEUP_STEMS = new Set(["입", "잡", "집", "굽", "뽑", "뱉", "깁", "업", "얽", "씹", "좁", "넓", "떡", "섞", "집"]);

/** ㅂ-불규칙 종성 제거(합니다→하, 갑니다→가, 보입니다→보이, 줍니다→주). 단일 ㅂ patchim만.
 *  규칙 ㅂ 어간(입/잡/집 등)은 ㅂ이 어간 일부이므로 보존(입→이 오류 방지). */
function stripFinalBieup(stem: string): string {
  if (!stem) return stem;
  const last = stem.charCodeAt(stem.length - 1);
  if (last < 0xac00 || last > 0xd7a3) return stem;
  const jong = (last - 0xac00) % 28;
  if (jong === 17) {
    if (REGULAR_BIEUP_STEMS.has(stem)) return stem;
    return stem.slice(0, -1) + String.fromCharCode(last - 17);
  }
  return stem;
}

/** 과거 ㅆ 종성 제거(줬→줘, 먹었→먹어, 처리했→처리해). 단일 ㅆ patchim만. */
function stripPastTense(stem: string): string {
  if (!stem) return stem;
  const last = stem.charCodeAt(stem.length - 1);
  if (last < 0xac00 || last > 0xd7a3) return stem;
  const jong = (last - 0xac00) % 28;
  if (jong === 22) {
    return stem.slice(0, -1) + String.fromCharCode(last - 22);
  }
  return stem;
}

function canonicalizeStem(stem: string): string {
  if (!stem) return stem;
  if (VERB_CONCEPTS[stem]) return VERB_CONCEPTS[stem];
  if (NOUN_CONCEPTS[stem]) return NOUN_CONCEPTS[stem];
  if (ADJECTIVE_CONCEPTS[stem]) return ADJECTIVE_CONCEPTS[stem];
  // X하다 동사(계산하다/요리하다/운동하다/청소하다/진료하다 …) → base 명사/어간 개념으로 정규화(활용형 인식).
  // (V5_BROAD_GROUNDING: VERB_CONCEPTS base(계산/거래/청소…)도 X하다 형태에서 복원.)
  if (stem.length > 2 && stem.endsWith("하")) {
    const base = stem.slice(0, -1);
    if (VERB_CONCEPTS[base]) return VERB_CONCEPTS[base];
    if (NOUN_CONCEPTS[base]) return NOUN_CONCEPTS[base];
  }
  return stem;
}

/** 입력에서 의미 단어(명사/어간) 토큰 추출. 조사·어미 제거, 2글자 미만·불용어 제거. (원형 stem) */
export function extractContentTokens(text: string): string[] {
  const tokens = tokenizeSceneText(text);
  const out: string[] = [];
  const seen = new Set<string>();
  for (let tok of tokens) {
    // 사전의 완전한 명사(횡단보도/인도처럼 조사 음절로 끝나는 단어)는 조사 제거 전에 보존한다.
    const directNoun = nounConceptFromStem(tok);
    if (directNoun) {
      if (!seen.has(directNoun.stem)) { seen.add(directNoun.stem); out.push(directNoun.stem); }
      continue;
    }
    let stem = stripTrailing(tok, ENDINGS_SORTED);
    stem = stripFinalBieup(stem);
    stem = stripPastTense(stem);
    // 어미 제거 후 완전한 명사가 된 경우도 먼저 보존한다.
    const afterEndingNoun = nounConceptFromStem(stem);
    if (afterEndingNoun) {
      if (!seen.has(afterEndingNoun.stem)) { seen.add(afterEndingNoun.stem); out.push(afterEndingNoun.stem); }
      continue;
    }
    stem = stripTrailing(stem, PARTICLES_SORTED);
    if (stem.length > 2 && stem.endsWith("들")) stem = stem.slice(0, -1);
    if (stem.length < 1) continue;
    if (STOPWORDS.has(stem)) continue;
    if (seen.has(stem)) continue;
    seen.add(stem);
    out.push(stem);
  }
  return out;
}

/** 입력에서 개념(concept) 토큰 추출. 동의어·활용형 통합 후 중복 제거. */
export function extractConceptTokens(text: string): string[] {
  const stems = extractContentTokens(text);
  const out: string[] = [];
  const seen = new Set<string>();
  const lightAction = inferLightVerbActionFromTokens(tokenizeSceneText(normalizeSceneInputText(text)));
  for (const s of stems) {
    const c = canonicalizeStem(s);
    // 경동사 구조에서는 하다 자체(하/해)가 독립 의미 concept가 아니므로 제거한다.
    if (lightAction && (c === "하" || c === "해")) continue;
    if (!c || seen.has(c)) continue;
    seen.add(c);
    out.push(c);
  }
  // "농구를 하다", "컴퓨터를 하다"처럼 목적 명사가 실제 행동 의미를 결정하는 경동사 표현 보강.
  if (lightAction && !seen.has(lightAction)) out.push(lightAction);
  return out;
}

export interface GroupModel {
  groups: string[];
  byGroup: Record<string, { keywords: string[]; concepts: Set<string>; acceptedConcepts: Set<string>; sentenceNoSpace: string[]; items: any[] }>;
  allKeywords: string[];
  allConcepts: Set<string>;
}

/** 범용 개념(2개 이상 그룹에 등장) 집합 — scene_fact 주입 시 공유 근거로 과잉 사용 방지. */
function computeGenericConcepts(model: GroupModel): Set<string> {
  const freq = new Map<string, number>();
  for (const group of model.groups) {
    for (const c of model.byGroup[group].concepts) {
      freq.set(c, (freq.get(c) || 0) + 1);
    }
  }
  const generic = new Set<string>();
  for (const [c, n] of freq) if (n >= 2) generic.add(c);
  return generic;
}

/**
 * scene_fact 를 해당 그룹에 주입하여 장면 어휘를 넓힌다.
 * 주입 조건(과잉 유출 방지): 해당 그룹과
 *   - 공유 개념 ≥ 2개, 또는
 *   - 공유 개념 1개이되 범용(PERSON/PLACE 등 다중 그룹 등장)이 아닌 특정 개념
 * 범용 개념만으로는 다른 그룹에 어휘가 유출하지 않도록 한다.
 */
function injectSceneFacts(model: GroupModel, sceneFacts: any[]): void {
  if (!Array.isArray(sceneFacts) || sceneFacts.length === 0) return;
  const generic = computeGenericConcepts(model);
  for (const f of sceneFacts) {
    const factText = String(f?.fact ?? "");
    if (!factText) continue;
    const factConcepts = extractConceptTokens(factText);
    if (factConcepts.length === 0) continue;
    let injected = false;
    for (const group of model.groups) {
      const gset = model.byGroup[group].concepts;
      const shared = factConcepts.filter((c) => gset.has(c));
      if (shared.length >= 2 || (shared.length >= 1 && shared.some((c) => !generic.has(c)))) {
        for (const c of factConcepts) {
          if (!gset.has(c)) {
            gset.add(c);
            model.byGroup[group].keywords.push(c);
            model.allConcepts.add(c);
          }
        }
        injected = true;
      }
    }
    // 어떤 그룹에도 주입되지 않은 scene_fact는 allConcepts에만 추가(장면 grounding용).
    if (!injected) {
      for (const c of factConcepts) model.allConcepts.add(c);
    }
  }
}

/** acceptedRef 로부터 그룹별 개념 모델 구축. sceneFacts 주입 옵션. */
export function buildGroupModel(acceptedRef: any[], sceneFacts?: any[]): GroupModel {
  const byGroup: Record<string, { keywords: string[]; concepts: Set<string>; acceptedConcepts: Set<string>; sentenceNoSpace: string[]; items: any[] }> = {};
  const order: string[] = [];
  const allKeywords: string[] = [];
  const allConcepts = new Set<string>();
  for (const item of acceptedRef || []) {
    const group = String(item?.group ?? "").trim() || "(nogroup)";
    if (!byGroup[group]) { byGroup[group] = { keywords: [], concepts: new Set(), acceptedConcepts: new Set(), sentenceNoSpace: [], items: [] }; order.push(group); }
    byGroup[group].items.push(item);
    const phrases = [String(item?.sentence ?? ""), ...(Array.isArray(item?.aliases) ? item.aliases : [])].filter(Boolean);
    for (const p of phrases) {
      byGroup[group].sentenceNoSpace.push(normalizeForCompare(p));
      for (const c of extractConceptTokens(p)) {
        if (!byGroup[group].concepts.has(c)) {
          byGroup[group].concepts.add(c);
          byGroup[group].acceptedConcepts.add(c);
          byGroup[group].keywords.push(c);
        }
        if (!allConcepts.has(c)) { allConcepts.add(c); allKeywords.push(c); }
      }
    }
  }
  const model: GroupModel = { groups: order, byGroup, allKeywords, allConcepts };
  if (Array.isArray(sceneFacts)) injectSceneFacts(model, sceneFacts);
  // 코트(coat↔court) 다의어 disambiguation — scene context 기반 (IMG별 if문 없음).
  const hasSports = [...model.allConcepts].some((c) => SPORTS_CONTEXT_CONCEPTS.has(c));
  const coatConcept = hasSports ? "COURT" : "CLOTHES";
  if (model.allConcepts.has("코트")) {
    model.allConcepts.delete("코트");
    model.allConcepts.add(coatConcept);
  }
  for (const group of model.groups) {
    if (model.byGroup[group].concepts.has("코트")) {
      model.byGroup[group].concepts.delete("코트");
      model.byGroup[group].concepts.add(coatConcept);
    }
  }
  return model;
}

/** scene_facts 개념 집합(장면 grounding). */
export function buildSceneKeywords(sceneFacts: any[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const f of sceneFacts || []) {
    const fact = String(f?.fact ?? "");
    for (const kw of extractConceptTokens(fact)) {
      if (!seen.has(kw)) { seen.add(kw); out.push(kw); }
    }
  }
  return out;
}

// 상태/존재 서술어 어간 — 장면 묘사의 서술어로 인정(동사 개념 외). 학습자 문장의 핵심 술어.
const STATE_STEMS = new Set([
  "있", "없", "계시", "많", "적", "크", "작", "같", "예쁘", "좋", "나쁘", "깨끗", "더럽",
  "따뜻", "춥", "덥", "밝", "어둡", "맛", "재미", "조용", "편", "강", "약", "높", "낮",
  "넓", "좁", "깊", "얕", "무겁", "가볍", "새", "헌", "젊", "늙", "행복", "슬프", "화", "바쁘",
  "피곤", "비싸", "싸", "멀", "가깝",
]);

// copula 종결(이다). "많습니다/있습니다"는 습니다 종결이므로 제외.
const COPULA_RE = /(?:입니다|이다|이야|이에요|예요|이네요|이죠|입니까|이까)[.!?]*$/;

// 지시대명사 — copula 식별문(이것은 사과입니다 / 저것은 비행기입니다)은 허용.
const DEMONSTRATIVE_RE = /(이것|그것|저것|이거|그거|저거|이게|그게|저게|저건|이건|그건)/;

/** 원문 토큰에서 명사 어간(구체 사물/장소/사람) 추출. copula·나열 판정용. */
function extractNounStems(text: string): { stem: string; concept: string }[] {
  const tokens = tokenizeSceneText(text);
  const out: { stem: string; concept: string }[] = [];
  const seen = new Set<string>();
  for (const tok of tokens) {
    const nc = tokenNounConcept(tok);
    if (nc && !seen.has(nc.stem)) {
      seen.add(nc.stem);
      out.push(nc);
    }
  }
  return out;
}

/** 완결된 자연스러운 한국어 문장 여부(deterministic 최소 검사).
 * V5 문장 성립 조건(학습자의 작은 조사 오류는 허용):
 *   1) 서술어(동사 개념 / 상태·존재 어간 / copula) ≥1 — "여자 물 화분" 거부.
 *   2) 조사 없는 구체명사 나열(≥2) 거부 — "사람 과일 시장 있습니다" 거부.
 *   3) copula + 비인물 구체명사 ≥2 + 지시대명사 없음 거부 — "발코니에 식물이 화분입니다" 거부.
 *   비정상 토큰(여자가슴)은 서술어 인식 실패로 1)에서 거부.
 * 실제 장면 적합성은 의미그룹 판정이 담당한다. */
export function isNaturalKoreanSentence(text: string): boolean {
  const s = normalizeSceneInputText(text);
  if (!s) return false;
  if (s.length < 4) return false;
  const noSpace = normalizeForCompare(s);
  if (noSpace.length < 3) return false;
  if (!/[\uac00-\ud7a3]/.test(noSpace)) return false;
  // 상태동사(있다/없다/계시다) + 진행형(고 있다)은 비문 — "선생님이 있고 있어요" 거부. (regex 대신 문자열 포함 검사)
  {
    const ns = s.replace(/\s+/g, "");
    if (ns.includes("있고있") || ns.includes("없고있") || ns.includes("계시고있")) return false;
  }

  const tokens = tokenizeSceneText(s);

  // 1) 서술어 존재
  const noSpaceText = s.replace(/\s+/g, "");
  const hasCopula = COPULA_RE.test(noSpaceText);
  const lightVerbAction = inferLightVerbActionFromTokens(tokens);
  let hasPredicate = hasCopula || !!lightVerbAction;
  if (!hasPredicate) {
    for (const tok of tokens) {
      let stem = stripTrailing(tok, ENDINGS_SORTED);
      stem = stripFinalBieup(stem);
      stem = stripPastTense(stem);
      stem = stripTrailing(stem, PARTICLES_SORTED);
      if (VERB_CONCEPTS[stem] || STATE_STEMS.has(stem) || ADJECTIVE_CONCEPTS[stem]) { hasPredicate = true; break; }
    }
  }
  if (!hasPredicate) return false;

  // 2) copula 문장 — 잘못된 동일시("A가 B입니다", A·B 모두 구체 사물)만 거부.
  // 장소/배경 식별문("야외 공원 배경이다", "계산대 구역이다")은 자연스러운 장면 설명이므로 허용.
  // 관계사절(~는 / ~고 있는 / ~여 있는 / ~된) + 명사 + 이다, 추상 서술 명사 + 이다도 허용.
  if (hasCopula) {
    const hasRelativeClause = tokens.some((tok) => {
      const stem = stripFinalBieup(stripTrailing(stripPastTense(stripTrailing(tok, ENDINGS_SORTED)), PARTICLES_SORTED));
      return stem.endsWith("는") || stem.endsWith("된") || stem.endsWith("한") ||
        tok.endsWith("고 있는") || tok.endsWith("여 있는") || tok.endsWith("어 있는") || tok.endsWith("되어 있는");
    });
    const hasAbstractCopulaNoun = tokens.some((tok) => {
      const stem = stripFinalBieup(stripTrailing(stripPastTense(stripTrailing(tok, ENDINGS_SORTED)), PARTICLES_SORTED));
      return ABSTRACT_COPULA_NOUNS.has(stem);
    });
    if (hasRelativeClause || hasAbstractCopulaNoun) return true;
    if (!DEMONSTRATIVE_RE.test(s)) {
      let subjConcrete = false;
      let concreteObjCount = 0;
      for (const tok of tokens) {
        let stem = stripTrailing(tok, ENDINGS_SORTED);
        stem = stripFinalBieup(stem);
        stem = stripPastTense(stem);
        stem = stripTrailing(stem, PARTICLES_SORTED);
        if (stem.endsWith("들") && stem.length > 2 && NOUN_CONCEPTS[stem.slice(0, -1)]) stem = stem.slice(0, -1);
        const concept = NOUN_CONCEPTS[stem];
        if (!concept) continue;
        if (PERSON_FAMILY.has(concept) || PLACE_CONCEPTS.has(concept)) continue;
        concreteObjCount++;
        if (tok.endsWith("이") || tok.endsWith("가")) subjConcrete = true;
      }
      if (subjConcrete && concreteObjCount >= 2) return false;
    }
    return true; // copula 식별문(장소/배경/지시대명사)은 자연스러운 문장
  }

  // 3) 구체명사 나열(조사 없이 ≥2) — 행동 동사나 위치 표현(에/에서)이 있으면 실질 문장이므로 허용, 아니면 거부.
  let bareConcrete = 0;
  for (const tok of tokens) {
    if (tokenNounConcept(tok)) bareConcrete++;
  }
  if (bareConcrete >= 2) {
    let hasActionVerb = !!inferLightVerbActionFromTokens(tokens);
    for (const tok of tokens) {
      let stem = stripTrailing(tok, ENDINGS_SORTED);
      stem = stripFinalBieup(stem);
      stem = stripPastTense(stem);
      stem = stripTrailing(stem, PARTICLES_SORTED);
      const vc = VERB_CONCEPTS[stem];
      if (vc && ACTION_CONCEPTS.has(vc)) { hasActionVerb = true; break; }
    }
    if (!hasActionVerb) {
      const hasLocation = tokens.some((t) => t.endsWith("에") || t.endsWith("에서") || !!tokenPositionStem(t));
      if (!hasLocation) return false;
    }
  }

  return true;
}

export interface PriorSentence {
  sentence: string;
  meaningKey: string;
}

export interface DeterministicVerdict {
  decided: boolean;
  result?: SemanticResult;
}

/** 문장의 핵심 동사 개념(마지막 의미 토큰). 중복 판정용. */
function mainVerbOf(concepts: string[]): string {
  for (let i = concepts.length - 1; i >= 0; i--) {
    const t = concepts[i];
    if (t && t.length >= 1) return t;
  }
  return "";
}

function tokensOverlap(a: string[], b: string[]): string[] {
  const out: string[] = [];
  for (const t of a) {
    if (b.some((pt) => pt === t || pt.includes(t) || t.includes(pt))) out.push(t);
  }
  return out;
}

/** advanced detail_level: 실제로 grounding된 구체 정보량 기반 1~3.
 * generic person/place 1개가 여러 fact에 반복된다고 상세도가 과대평가되지 않도록 한다. */
function computeAdvancedDetail(input: string, inputConcepts: string[], sceneFacts: any[]): { detail: number; matchedKeys: string[] } {
  if (!Array.isArray(sceneFacts) || sceneFacts.length === 0) return { detail: 1, matchedKeys: [] };
  const specificInput = inputConcepts.filter((c) =>
    !isSoftConcept(c) && !PERSON_FAMILY.has(c) && !PLACE_CONCEPTS.has(c) && c !== "PERSON"
  );
  const inputSet = new Set(specificInput);
  const matchedKeys: string[] = [];
  for (const f of sceneFacts) {
    const fc = extractConceptTokens(String(f?.fact ?? ""));
    const overlap = fc.filter((c) => inputSet.has(c));
    if (overlap.length > 0) matchedKeys.push(String(f?.key ?? ""));
  }
  const normInput = normalizeSceneInputText(input);
  const hasRelation = RELATION_KEYWORDS.some((kw) => normInput.includes(kw));
  const distinctSpecific = new Set(specificInput).size;
  let detail = 1;
  if (distinctSpecific >= 3 || matchedKeys.length >= 2) detail = 2;
  if (distinctSpecific >= 5 || (distinctSpecific >= 3 && hasRelation) || matchedKeys.length >= 3) detail = 3;
  return { detail, matchedKeys };
}

// ── V5_BROAD_GROUNDING: action context soft grounding + position plausibility ──

// 장면에 음식/음료 계열 concept가 있는지 (MAKE/COOK/EAT action soft grounding용).
const FOODISH_CONCEPTS = new Set([
  "FOOD", "DRINK", "FRUIT", "VEG", "FISH", "COFFEE", "BEVERAGE", "CAKE", "BREAD", "RICE", "NOODLE", "SOUP", "SNACK", "DESSERT", "SALAD",
]);

// 매장/기관 계열 concept (SHOP/TRANSACT action soft grounding용).
const MARKETISH_CONCEPTS = new Set([
  "MARKET", "CAFE", "RESTAURANT", "AIRPORT", "HOSPITAL", "SCHOOL", "OFFICE", "STADIUM", "GYM", "PHARMACY", "CLASSROOM", "KITCHEN",
]);

// 대형 야외 사물 concept (position plausibility — ON 관계 부정합 판정용).
const LARGE_OUTDOOR_CONCEPTS = new Set([
  "CAR", "BUS", "PLANE", "BICYCLE", "BOAT", "TRUCK", "BUILDING", "TREE", "TRAFFIC_LIGHT", "POLE", "STREETLAMP", "MOUNTAIN", "SEA", "STADIUM",
]);

// 작은 표면/그릇 concept (위에 올릴 수 있는 좁은 대상).
const SMALL_REF_CONCEPTS = new Set([
  "TABLE", "DESK", "CHAIR", "CUP", "DISH", "BOWL", "BOOK",
]);

function sceneHasPerson(sceneConcepts: Set<string>): boolean {
  for (const c of PERSON_FAMILY) if (sceneConcepts.has(c)) return true;
  return false;
}

function sceneHasFoodish(sceneConcepts: Set<string>): boolean {
  for (const c of FOODISH_CONCEPTS) if (sceneConcepts.has(c)) return true;
  return false;
}

function sceneHasMarketish(sceneConcepts: Set<string>): boolean {
  for (const c of MARKETISH_CONCEPTS) if (sceneConcepts.has(c)) return true;
  return false;
}

function sceneHasVehicle(sceneConcepts: Set<string>): boolean {
  for (const c of ["CAR", "BUS", "PLANE", "BICYCLE", "BOAT", "TRUCK"]) if (sceneConcepts.has(c)) return true;
  return false;
}

/**
 * Action soft grounding: 입력 행동 concept가 장면에 직접 없어도,
 * 장면의 subject/object/place context가 해당 행동을 충분히 지지하면 soft-ground.
 * (V5_BROAD_GROUNDING: exact fact 문자열 일치 대신 context 기반 paraphrase 허용.
 *  만들다/준비하다/요리하다 — 음식+사람 맥락, 일하다/업무보다 — 사람 맥락 등.)
 */
function softGroundAction(action: string, sceneConcepts: Set<string>): boolean {
  // 음식 준비/조리 계열: 음식/음료 + 사람 맥락 → 만들다/준비하다/요리하다/씻다/썰다 허용.
  if (action === "MAKE" || action === "COOK" || action === "CUT" || action === "WASH" || action === "DECOR" || action === "PLACE") {
    return sceneHasFoodish(sceneConcepts) && sceneHasPerson(sceneConcepts);
  }
  // 일/업무/서비스/안내/대기/청소 계열: 사람만 있으면 일반 업무 paraphrase 허용.
  if (action === "WORK" || action === "SERVE" || action === "GUIDE" || action === "HELP" || action === "TEACH" || action === "WAIT" || action === "CLEAN" || action === "SWEEP" || action === "WIPE" || action === "HOLD" || action === "GRAB" || action === "STAND" || action === "SIT" || action === "LEAN" || action === "LIE" || action === "WALK" || action === "DEPART" || action === "ARRIVE" || action === "WRITE" || action === "USE" || action === "WANT" || action === "LIGHT_ON") {
    return sceneHasPerson(sceneConcepts);
  }
  // 대화 계열: 사람만 있으면 허용.
  if (action === "TALK") return sceneHasPerson(sceneConcepts);
  // 섭취 계열: 음식/음료 맥락.
  if (action === "EAT" || action === "DRINK") return sceneHasFoodish(sceneConcepts);
  // 구매/선택 계열: 매장 또는 음식 맥락.
  if (action === "CHOOSE" || action === "TRANSACT") return sceneHasMarketish(sceneConcepts) || sceneHasFoodish(sceneConcepts);
  // 스포츠 경동사/운동/응원: 실제 스포츠 맥락에서만 soft grounding.
  if (action === "COMPETE") return sceneConcepts.has("SPORT") && (sceneConcepts.has("PLAYER") || sceneHasPerson(sceneConcepts));
  if (action === "EXERCISE") return sceneConcepts.has("SPORT") || sceneConcepts.has("GYM") || sceneConcepts.has("PLAYER");
  if (action === "CHEER") return sceneConcepts.has("SPORT") && (sceneConcepts.has("SPECTATOR") || sceneHasPerson(sceneConcepts));
  // 학습/읽기 계열: 책/컴퓨터/학생/교실/학교 맥락.
  if (action === "READ" || action === "STUDY") return sceneConcepts.has("BOOK") || sceneConcepts.has("COMPUTER") || sceneConcepts.has("STUDENT") || sceneConcepts.has("CLASSROOM") || sceneConcepts.has("SCHOOL");
  if (action === "SEARCH") return sceneConcepts.has("BARCODE") || sceneConcepts.has("SCANNER") || sceneConcepts.has("COMPUTER") || sceneConcepts.has("SCREEN") || sceneConcepts.has("DOC") || sceneHasMarketish(sceneConcepts);
  // 착용: 사람.
  if (action === "WEAR") return sceneHasPerson(sceneConcepts);
  // 탑승/운전/이동: 차량 또는 사람 맥락(에스컬레이터 등 탑승 대상은 object grounding가 별도 검증).
  if (action === "RIDE") return sceneHasVehicle(sceneConcepts) || sceneHasPerson(sceneConcepts);
  // 관찰: 장면에 무언가 있으면 일반적.
  if (action === "SEE") return sceneConcepts.size > 0;
  // 사진 촬영: 사람 또는 사물.
  if (action === "PHOTO") return sceneHasPerson(sceneConcepts) || sceneConcepts.size > 0;
  return false;
}

/**
 * Position plausibility: SUBJ + 위/아래(ON) + REF + EXIST 형태에서
 * 대형 야외 사물(차량/건물/나무 등)이 작은 표면/그릇(탁자/의자/컵) 위에 있다는
 * 물리적 부정합만 REJECT. 옆/근처/앞/뒤/안/밖 등은 일반적으로 plausible → 허용.
 */
function positionImplausible(input: string, sceneConcepts: Set<string>): boolean {
  const rel = detectPositionRelation(input, sceneConcepts);
  if (!rel) return false;
  if (rel.positionWord !== "위" && rel.positionWord !== "아래") return false;
  return LARGE_OUTDOOR_CONCEPTS.has(rel.subjectConcept) && SMALL_REF_CONCEPTS.has(rel.referenceConcept);
}

// ── V5_BROAD_GROUNDING_SAFE: 의미관계 안전장치 (action-object / subject-action compatibility) ──
// 장면 grounding과 무관하게, 문장 자체가 의미적으로 성립해야 ACCEPT 한다.
// 각 요소가 따로 존재하는 것만으로 관계가 성립하지 않는다.

// 행동 주체가 사람이어야 하는 action 집합(비인물 주체 → REJECT).
// FLY(비행기/새), STAND/LEAN(사물도 가능)은 제외.
const PERSON_ONLY_ACTIONS = new Set<string>([
  "TRANSACT", "HOLD", "WALK", "DEPART", "ARRIVE", "SIT", "LIE", "READ", "STUDY",
  "MAKE", "COOK", "CUT", "WASH", "WIPE", "CLEAN", "SWEEP", "WEAR", "RIDE",
  "WATER", "GARDEN", "PLANT", "PICK", "DECOR", "TEACH", "GUIDE", "SERVE", "HELP",
  "WAIT", "WORK", "PHOTO", "TALK", "WANT", "USE", "SEARCH", "EDIT", "WRITE",
  "EAT", "DRINK", "GRAB", "CHOOSE", "COMPETE", "EXERCISE", "CHEER", "SEE", "ENJOY",
]);
// 능동 목적어가 있는 경우에만 사람 agent를 요구한다. 수동 상태("케이크가 놓여 있어요")는 허용.
const PERSON_AGENT_IF_OBJECT_ACTIONS = new Set<string>(["PLACE", "DISPLAY", "HANG", "LIGHT_ON"]);

// action → 허용 object concept 집합. table 미등록 action은 object 제한 없음(HOLD/SEE/TALK/TRANSACT/USE 등).
const FOODISH_OBJECTS = new Set<string>([...FOODISH_CONCEPTS]);
const ACTION_OBJECT_COMPATIBILITY: Record<string, Set<string>> = {
  MAKE: FOODISH_OBJECTS,
  COOK: FOODISH_OBJECTS,
  EAT: FOODISH_OBJECTS,
  CUT: new Set<string>([...FOODISH_OBJECTS, "CLOTHES", "DOC", "HAIR"]),
  WASH: new Set<string>(["CLOTHES", "LAUNDRY", "DISH", "BOWL", "CUP", "CAR", "BICYCLE", "HAIR", ...FOODISH_OBJECTS]),
  EDIT: new Set<string>(["DOC", "BOOK", "COMPUTER", "SCREEN"]),
  READ: new Set<string>(["BOOK", "DOC"]),
  WRITE: new Set<string>(["DOC", "BOOK", "COMPUTER"]),
  WEAR: new Set<string>(["CLOTHES", "ACCESSORY"]),
  DRINK: new Set<string>(["BEVERAGE", "COFFEE"]),
  SEARCH: new Set<string>(["BARCODE", "SCANNER", "DOC", "BOOK", "COMPUTER", "SCREEN", "PRODUCT"]),
  LIGHT_ON: new Set<string>(["LIGHT"]),
};

function isPersonFamilyConcept(c: string | null): boolean {
  if (!c) return false;
  return PERSON_FAMILY.has(c);
}

// 조사가 붙은 명사에서 (stem, concept) 추출. 미지정 명사(에스컬레이터/상자/호스 등)는 raw stem으로 인정.
function particleNounConcept(base: string): { stem: string; concept: string | null } | null {
  if (!base) return null;
  const nc = tokenNounConcept(base);
  if (nc) return { stem: nc.stem, concept: nc.concept };
  if (base.length >= 2 && !VERB_CONCEPTS[base]) return { stem: base, concept: null };
  return null;
}

// 문장에서 subject / object / action 역할 추출(deterministic).
// - subject: 주격 조사(이/가/은/는) 명사, 없으면 관형사절 머리(마지막 명사).
// - object: 목적격 조사(을/를) 명사.
// - action: 활용형 동사 concept(ACTION_CONCEPTS).
// - lastVerbIdx: 마지막 동사 위치(SOV 위반 검사용).
function extractSentenceRoles(input: string): {
  subject: string | null;
  object: string | null;
  action: string | null;
  lastVerbIdx: number;
  objectIdx: number;
} {
  const tokens = tokenizeSceneText(input);
  let subject: string | null = null;
  let object: string | null = null;
  let action: string | null = null;
  let lastVerbIdx = -1;
  let objectIdx = -1;
  const nouns: { idx: number; concept: string }[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.endsWith("을") || tok.endsWith("를")) {
      const base = tok.slice(0, -1);
      const nc = particleNounConcept(base);
      if (nc) { object = nc.concept || nc.stem; objectIdx = i; continue; }
    }
    if (tok.endsWith("이") || tok.endsWith("가") || tok.endsWith("은") || tok.endsWith("는")) {
      const base = tok.slice(0, -1);
      const nc = particleNounConcept(base);
      if (nc) { subject = nc.concept || nc.stem; nouns.push({ idx: i, concept: nc.concept || nc.stem }); continue; }
    }
    let stem = stripTrailing(tok, ENDINGS_SORTED);
    stem = stripFinalBieup(stem);
    stem = stripPastTense(stem);
    stem = stripTrailing(stem, PARTICLES_SORTED);
    const vc = VERB_CONCEPTS[stem];
    if (vc && ACTION_CONCEPTS.has(vc)) { action = vc; lastVerbIdx = i; continue; }
    const nc = tokenNounConcept(tok);
    if (nc) nouns.push({ idx: i, concept: nc.concept });
  }
  const lightAction = inferLightVerbActionFromTokens(tokens);
  if (!action && lightAction) {
    action = lightAction;
    for (let i = tokens.length - 1; i >= 0; i--) {
      if (isLightDoVerbToken(tokens[i])) { lastVerbIdx = i; break; }
    }
  }
  if (!subject && nouns.length > 0) subject = nouns[nouns.length - 1].concept;
  return { subject, object, action, lastVerbIdx, objectIdx };
}

/**
 * STEP 1 + STEP 1.5 + STEP 2 결정론적 판정(AI 없음).
 * - exact/alias 매칭 → 그룹 확정.
 * - 키워드 그룹 매칭: 입력 개념이 한 그룹에 2개 이상 몰리고 2위와 격차 → 그룹 확정.
 *   동점(≥2) 시 행동개념 있으면 ACTION, 否면 SCENE 우선(상태 묘사).
 * - 미확정 → decided=false(호출측에서 오답 처리).
 */
export function judgeDeterministic(opts: {
  input: string;
  acceptedRef: any[];
  priorKeys: string[];
  priorSentences?: PriorSentence[];
  difficulty: "intermediate" | "advanced";
  sceneFacts?: any[];
}): DeterministicVerdict {
  const input = String(opts.input ?? "").trim();
  if (!input) {
    return {
      decided: true,
      result: { scene_match: false, natural_korean: false, meaning_key: null, duplicate: false, detail_level: 0, accepted: false, source: "exact", matched_fact_keys: [], needs_vision: false },
    };
  }
  const model = buildGroupModel(opts.acceptedRef, opts.sceneFacts);
  const sceneFacts = Array.isArray(opts.sceneFacts) ? opts.sceneFacts : [];
  const natural = isNaturalKoreanSentence(input);
  const inputConcepts = extractConceptTokens(input);
  // 코트(coat↔court) 다의어 disambiguation — scene context 기반.
  const hasSports = [...model.allConcepts].some((c) => SPORTS_CONTEXT_CONCEPTS.has(c));
  const coatConcept = hasSports ? "COURT" : "CLOTHES";
  for (let i = 0; i < inputConcepts.length; i++) {
    if (inputConcepts[i] === "코트") inputConcepts[i] = coatConcept;
  }
  const inputVerb = mainVerbOf(inputConcepts);

  // STEP 1: 비문/단어 나열/copula 비문 → REJECT. 자연스러운 한국어 문장만 허용.
  if (!natural) {
    return {
      decided: true,
      result: {
        scene_match: false, natural_korean: false, meaning_key: null, duplicate: false,
        detail_level: 0, accepted: false, source: "meaning_group", matched_fact_keys: [], needs_vision: false,
      },
    };
  }

  // STEP 1.7: 의미관계 안전장치 — subject-action / action-object compatibility + SOV 위반 (V5_BROAD_GROUNDING_SAFE).
  // 장면 grounding과 무관하게, 문장 자체가 의미적으로 성립해야 한다.
  // 각 요소(SUBJECT/ACTION/OBJECT)가 따로 존재하는 것만으로 관계가 성립하지 않는다.
  {
    const roles = extractSentenceRoles(input);
    // 코트 disambiguation을 roles에도 적용 (action-object 호환성 검사용).
    if (roles.object === "코트") roles.object = coatConcept;
    if (roles.subject === "코트") roles.subject = coatConcept;
    // SOV 위반: 목적어(을/를)가 마지막 동사 뒤에 나오면 비문 — "먹고 있습니다 커피를 사람" 거부.
    if (roles.objectIdx >= 0 && roles.lastVerbIdx >= 0 && roles.objectIdx > roles.lastVerbIdx) {
      return {
        decided: true,
        result: { scene_match: false, natural_korean: true, meaning_key: null, duplicate: false,
          detail_level: 0, accepted: false, source: "meaning_group", matched_fact_keys: [], needs_vision: false },
      };
    }
    if (roles.action) {
      // subject-action: 비인물 주체(커피/케이크/자전거 등)가 사람 전용 행동(TALK/DRINK/MAKE/EDIT…) → REJECT.
      if (PERSON_ONLY_ACTIONS.has(roles.action) && roles.subject && !isPersonFamilyConcept(roles.subject)) {
        return {
          decided: true,
          result: { scene_match: false, natural_korean: true, meaning_key: null, duplicate: false,
            detail_level: 0, accepted: false, source: "meaning_group", matched_fact_keys: [], needs_vision: false },
        };
      }
      if (PERSON_AGENT_IF_OBJECT_ACTIONS.has(roles.action) && roles.object && roles.subject && !isPersonFamilyConcept(roles.subject)) {
        return {
          decided: true,
          result: { scene_match: false, natural_korean: true, meaning_key: null, duplicate: false,
            detail_level: 0, accepted: false, source: "meaning_group", matched_fact_keys: [], needs_vision: false },
        };
      }
      // action-object: 허용 object 집합 위반 → REJECT. (MAKE+에스컬레이터, EDIT+커피, DRINK+탁자 등)
      const allowed = ACTION_OBJECT_COMPATIBILITY[roles.action];
      if (allowed && roles.object && !allowed.has(roles.object)) {
        return {
          decided: true,
          result: { scene_match: false, natural_korean: true, meaning_key: null, duplicate: false,
            detail_level: 0, accepted: false, source: "meaning_group", matched_fact_keys: [], needs_vision: false },
        };
      }
    }
  }

  // 의미 claim key = hard concept 집합(soft/수량/위치/형용사 제외). 중복 판정 기준(문장 문자열 아님).
  // (V5_BROAD_GROUNDING: "두 여자가 이야기를 하고 있어요" vs "여자들이 대화를 하고 있어요" 같은 의미 duplicate 보장.)
  const hardConcepts = inputConcepts.filter((c) => !isSoftConcept(c));
  const claimKey = hardConcepts.length > 0 ? hardConcepts.slice().sort().join("_") : "EMPTY";

  // STEP 2: SOFT grounding — hard concept가 장면에 직접 없어도 role/action context로 soft-ground.
  // (V5_BROAD_GROUNDING: exact fact 일치 대신 subject/object/place context 기반 paraphrase 허용.
  //  단수/복수(들)는 정규화에서 이미 통합, 상위개념은 NOUN_CONCEPTS 매핑 + PERSON family grounding,
  //  행동 paraphrase는 softGroundAction으로 맥락 지지 시 허용.)
  const ungrounded: string[] = [];
  for (const c of inputConcepts) {
    if (isSoftConcept(c)) continue;
    if (conceptGrounded(c, model.allConcepts)) continue;
    if (ACTION_CONCEPTS.has(c) && softGroundAction(c, model.allConcepts)) continue;
    ungrounded.push(c);
  }
  if (ungrounded.length > 0) {
    return {
      decided: true,
      result: {
        scene_match: false, natural_korean: true, meaning_key: null, duplicate: false,
        detail_level: 0, accepted: false, source: "meaning_group", matched_fact_keys: [], needs_vision: false,
      },
    };
  }

  // STEP 2.5: position plausibility — 대형 야외 사물이 작은 표면 위에 있다는 물리적 부정합만 REJECT.
  // (예: 자동차가 탁자 위에 있어요 → REJECT. 커피가 탁자 위에 있어요 → ACCEPT.)
  if (positionImplausible(input, model.allConcepts)) {
    return {
      decided: true,
      result: {
        scene_match: false, natural_korean: true, meaning_key: null, duplicate: false,
        detail_level: 0, accepted: false, source: "meaning_group", matched_fact_keys: [], needs_vision: false,
      },
    };
  }

  // STEP 3: 같은 의미 claim 반복 → DUPLICATE.
  const dup = opts.priorKeys.includes(claimKey);

  // STEP 4: ACCEPT — 장면에 맞는 자연스러운 자유 문장.
  let detail = 0;
  let matchedKeys: string[] = [];
  if (opts.difficulty === "advanced") {
    const adv = computeAdvancedDetail(input, inputConcepts, sceneFacts);
    detail = adv.detail;
    matchedKeys = adv.matchedKeys;
  }
  return {
    decided: true,
    result: {
      scene_match: true, natural_korean: true, meaning_key: claimKey, duplicate: dup,
      detail_level: detail, accepted: !dup, source: "scene_facts",
      matched_fact_keys: matchedKeys, needs_vision: false,
    },
  };
}