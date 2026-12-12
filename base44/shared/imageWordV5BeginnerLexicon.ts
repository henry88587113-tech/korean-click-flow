/**
 * 말문클릭 image_word_typing V5 beginner 전용 보조 어휘집.
 *
 * 목적: 플레이 중 Vision/LLM 호출 없이, DB words/aliases에 누락된 명확한 장소·사물·사람 명사를 즉시 인정한다.
 * - common_image_key(IMG_001~IMG_048) 기준.
 * - 기존 DB pool을 대체하지 않고 보강만 한다.
 * - intermediate/advanced 및 legacy에는 사용하지 않는다.
 */

export interface V5BeginnerLexiconEntry { word: string; aliases: string[]; }

const RAW: Record<string, string[]> = {
  IMG_001: ["은행", "창구|상담창구", "직원", "남자", "할아버지", "사람", "카드", "지갑", "서류", "모니터|화면", "키보드|자판", "필기구|펜|볼펜", "차단봉", "의자", "소파|쇼파", "휴대전화|휴대폰|핸드폰", "ATM|현금인출기", "유리칸막이", "화분", "액자", "유리문", "출입구", "대기줄|줄"],
  IMG_002: ["우체국", "소포|택배|우편물", "상자|박스|택배상자", "우표", "봉투", "카운터|창구", "직원", "여자", "사람", "저울|전자저울|디지털저울", "선반", "수납장", "펜", "테이프", "시계", "꽃", "화병", "가방|숄더백", "조끼", "창문", "나무"],
  IMG_003: ["교실", "학교", "선생님|교사", "학생", "남자", "여자|여자애|여학생", "사람", "칠판", "분필", "책상", "의자", "공책|노트", "책", "지구본", "게시판", "메모지", "창문", "나무", "연필꽂이", "필통", "지우개", "배낭|가방", "인형"],
  IMG_004: ["편의점", "계산대|카운터", "직원", "손님", "남자", "여자", "사람", "바코드스캐너|스캐너", "과자", "컵라면|라면", "음료", "병", "바구니|장바구니", "냉장고", "매대", "모니터|화면", "카드리더기|카드단말기", "영수증", "상자|박스", "진열장"],
  IMG_005: ["미용실|헤어샵", "미용사", "손님", "여자", "사람", "가위", "빗", "앞치마", "가운", "의자", "거울", "헤어드라이어|드라이어|드라이기", "선반", "병", "미용용품", "화분", "식물", "머리카락|머리", "주머니"],
  IMG_006: ["공항", "공항터미널|터미널", "체크인카운터|체크인", "카운터|창구", "직원", "승객|여행객", "남자", "여자", "사람", "여권", "탑승권", "캐리어|여행가방", "가방|배낭", "컨베이어벨트", "전광판|안내판", "차단봉", "모니터|화면", "비행기|항공기", "창문", "줄|대기줄"],
  IMG_007: ["병원", "진료실|병실", "의사", "환자", "남자", "사람", "청진기", "침대|병상", "모니터|화면", "태블릿|아이패드|패드", "엑스레이|X레이", "창문", "스탠드", "바구니", "혈압계", "의료기기|의료장비", "수납장", "약병", "슬리퍼", "구두", "의자", "화분", "식물", "가운"],
  IMG_008: ["버스", "시내버스", "승객", "기사|운전기사|버스기사", "남자|할아버지", "여자|아줌마", "사람", "운전대|핸들", "스마트폰|휴대폰|핸드폰", "배낭|가방", "좌석|의자", "기둥|손잡이봉", "손잡이", "카드단말기|교통카드단말기", "창문", "통로"],
  IMG_009: ["식당", "음식점", "사람", "남자", "여자", "아이|어린이|남자애", "직원", "앞치마", "식탁|테이블", "음식", "케이크", "샐러드", "반찬", "김치", "그릇", "젓가락", "숟가락", "환기후드|후드", "불판", "메뉴판|메뉴", "조명"],
  IMG_010: ["발코니|베란다", "여자", "사람", "물뿌리개", "화분", "꽃", "식물", "앞치마", "장갑", "나무데크|데크", "난간", "의자", "탁자|테이블", "아파트", "주택", "도시", "모종삽|삽", "매트", "행잉화분"],
  IMG_011: ["도서관|열람실", "여자", "남자", "사람", "책상", "의자", "공책|노트", "펜", "책", "책장", "노트북", "스탠드|조명", "필통", "물병", "물", "창문", "나무", "시계", "후드티|후드", "교재"],
  IMG_012: ["공항", "공항터미널|터미널", "남자", "여자", "사람", "배낭|가방", "비행기|항공기", "여권", "탑승권", "캐리어|여행가방", "카트|수하물카트", "의자|좌석", "활주로", "카운터|창구", "직원", "관제탑", "창문", "하늘", "구름"],
  IMG_013: ["세탁실", "세탁기|드럼세탁기", "여자", "사람", "옷|의류", "수건", "바구니|빨래바구니", "건조대", "티셔츠", "세제", "빗자루", "선반", "수납함", "슬리퍼", "양말", "화분", "식물", "창문", "바닥", "빨래"],
  IMG_014: ["주방|부엌", "여자", "사람", "앞치마", "주걱", "프라이팬|팬", "냄비", "가스레인지|레인지", "뚜껑", "수증기", "불꽃|불", "도마", "브로콜리", "파프리카", "애호박", "식칼|칼", "채소", "그릇|볼", "냉장고", "수납장", "유리병", "싱크대", "수전|수도꼭지", "창문"],
  IMG_015: ["버스정류장|정류장", "버스", "남자", "여자|할머니|어르신", "사람", "시계", "서류가방|가방", "도로", "인도", "신호등", "버스표지판|표지판", "점자블록", "벤치", "나무", "횡단보도", "하늘", "구름"],
  IMG_016: ["공원", "피크닉", "여자", "아이|어린이", "사람", "돗자리", "샌드위치", "과일", "음료", "주스", "유리병", "유리잔|컵", "개|강아지", "골든리트리버", "바구니|피크닉바구니", "분수", "연못", "놀이터", "자전거", "공", "딸기", "포도", "사과", "잔디", "나무"],
  IMG_017: ["카페", "커피숍", "여자", "사람", "테이블|탁자", "노트북", "케이크", "딸기", "접시", "커피", "잔|컵", "음료", "직원", "남자", "카운터", "앞치마", "쇼케이스|진열장", "빵", "칠판", "유리병", "조명", "화분", "식물", "창문", "자동차|차"],
  IMG_018: ["교실", "학교", "선생님|교사", "학생", "아이|어린이", "여자", "사람", "칠판", "삼각형", "도형", "펜", "시계", "책장", "책", "화분", "액자", "공책|노트", "연필", "창문", "의자", "필통", "지우개"],
  IMG_019: ["마트|슈퍼마켓", "여자", "남자", "사람", "사과", "바나나", "상추", "우유", "식빵|빵", "방울토마토|토마토", "쇼핑카트|카트", "당근", "오렌지", "과자", "연어", "새우", "계산대", "직원", "손님", "가방", "진열대", "조명"],
  IMG_020: ["집|가정", "식당|주방", "식탁|테이블", "남자|아빠", "여자|엄마", "아이|어린이|여자애|여자아이", "사람", "밥", "국", "계란|달걀", "계란프라이|달걀프라이", "달걀말이", "반찬", "국자", "뚝배기", "젓가락", "밥공기|공기", "과일", "포도", "딸기", "오렌지", "유리병", "유리컵|컵", "창문", "화분", "싱크대", "냉장고", "숟가락"],
  IMG_021: ["버스", "시내버스", "승객", "여자", "남자", "사람", "좌석|의자", "스카프", "손잡이", "카드단말기", "책", "우산", "배낭|가방", "창문", "도시", "건물", "통로", "할머니|어르신|노인", "스마트폰|휴대폰|핸드폰", "운동화", "거울", "기둥|안전봉"],
  IMG_022: ["식당", "음식점", "사람", "남자", "여자", "직원", "음식", "메뉴판|메뉴", "젓가락", "식탁|테이블", "접시", "반찬", "김치", "창문", "조명", "선반", "화분", "식물", "밥", "케이크", "컵|물컵", "물"],
  IMG_023: ["공항", "공항터미널|터미널", "체크인카운터|체크인", "카운터|창구", "직원", "여행객|승객", "남자", "여자", "사람", "여권", "탑승권", "캐리어|여행가방", "카트|수하물카트", "활주로", "비행기|항공기", "탑승교", "모니터|화면", "화분", "하늘", "구름", "차단봉"],
  IMG_024: ["마트|슈퍼마켓", "계산대|카운터", "여자", "남자", "사람", "직원", "손님", "쇼핑카트|카트", "과일", "채소", "양배추", "진열대", "상품", "봉투", "가방", "모니터|화면", "영수증", "바구니"],
  IMG_025: ["화장실|욕실", "남자", "사람", "칫솔", "치약", "세면대", "거울", "수도꼭지|수전", "샤워부스|샤워실", "변기", "창문", "수건|타올", "러그|매트", "선반", "화분", "식물", "세정제", "샴푸|린스|바디워시", "샤워기", "샤워볼"],
  IMG_026: ["주방|부엌", "요리", "여자", "사람", "도마", "칼|식칼", "채소", "그릇|볼", "냉장고", "가스레인지|레인지", "프라이팬|팬", "냄비", "싱크대", "수도꼭지|수전", "창문", "조리도구", "식탁|테이블", "의자", "화분", "식물", "컵|물컵", "물", "바구니"],
  IMG_027: ["침실|방", "여자", "사람", "침대", "이불", "베개", "협탁|침대옆탁자", "램프|스탠드", "옷장", "옷", "창문", "커튼", "슬리퍼", "러그|카펫", "액자", "수납함", "시계"],
  IMG_028: ["거실", "집", "남자", "여자", "아이|어린이", "사람", "소파|쇼파", "방석", "커피테이블|테이블", "리모컨", "화분", "책장", "책", "TV|텔레비전", "수납장", "창문", "나무", "카펫|러그", "바닥"],
  IMG_029: ["거리|도로", "버스정류장|정류장", "여자", "사람", "쇼핑백", "버스", "신호등", "표지판", "자전거", "옷가게|의류매장", "마네킹", "옷", "횡단보도", "나무", "하늘", "구름", "벤치", "어닝|차양"],
  IMG_030: ["사무실|회사", "남자", "사람", "책상", "의자", "모니터|컴퓨터화면", "키보드|자판", "마우스", "서류|종이|용지", "펜|볼펜", "머그컵|컵", "스탠드|램프|전등", "책장", "파일", "책", "상자|박스", "액자", "창문", "블라인드", "화분", "식물", "메모지", "공책|노트", "펜케이스"],
  IMG_031: ["대학교|대학", "캠퍼스", "학교", "건물", "학생", "남자", "여자", "사람", "벤치", "노트북", "책", "배낭|가방", "자전거", "길|통로", "가로등", "깃발", "노트", "나무", "도서관"],
  IMG_032: ["해변|바닷가", "바다", "바닷물|해수|물", "모래사장|모래", "남자", "여자", "사람", "파라솔", "의자", "책", "수건", "슬리퍼", "선글라스|안경", "비치볼|공", "아이스박스", "바구니", "소라|조개껍데기", "돛단배|배", "하늘", "구름", "산", "모자|밀짚모자"],
  IMG_033: ["신발가게|신발매장", "매장|가게", "남자", "여자", "사람", "신발", "운동화", "구두", "부츠", "벤치", "신발상자|상자", "선반", "거울", "화분", "식물", "청바지"],
  IMG_034: ["병원", "병실|진료실", "접수대|안내데스크", "의사|의료진", "환자", "남자", "사람", "휠체어", "청진기", "클립보드", "서류", "펜|볼펜", "의자", "침대|병상", "무영등", "모니터|화면", "카트", "해부도|포스터", "수액걸이|링거스탠드", "컴퓨터", "병원로고|십자"],
  IMG_035: ["옷가게|의류매장", "매장|가게", "여자", "사람", "가디건", "셔츠", "청바지", "옷", "옷걸이|행거", "거울", "마네킹", "원피스", "트렌치코트|코트", "테이블", "커튼", "화분", "식물", "핸드백|가방", "조명"],
  IMG_036: ["선물가게|기념품가게", "가게|매장", "여자", "사람", "선물", "선물상자|상자|박스", "리본", "인형", "곰인형", "토끼인형", "바구니", "머그컵|컵", "향초|초", "디퓨저|방향제", "스노우볼", "카드|편지", "엽서", "리본테이프|테이프", "화분", "꽃", "열쇠고리", "기념품", "선반", "테이블", "가방|숄더백"],
  IMG_037: ["지하철|전철", "열차", "승객", "남자", "여자", "사람", "좌석|의자", "스마트폰|휴대폰|핸드폰", "배낭|가방", "손잡이", "창문", "조명", "안내화면|디스플레이", "통로", "코트|외투"],
  IMG_038: ["시장|전통시장", "가게|가판대", "상인", "손님", "남자|아저씨", "여자|아줌마", "사람", "사과", "귤", "포도", "과일", "대파", "배추", "감자", "채소", "생선", "조개", "수산물", "비닐봉투|봉투", "전구|조명", "통로", "상자|박스", "의자", "배수구"],
  IMG_039: ["백화점", "쇼핑몰", "매장", "옷가게|의류매장", "화장품매장", "여자", "남자", "사람", "에스컬레이터", "옷", "니트", "화장품", "마네킹", "코트", "접시", "컵", "꽃병|화병", "쇼핑백", "선반", "화분", "식물", "화면|디지털사이니지"],
  IMG_040: ["전자제품매장|전자상가", "매장|가게", "남자", "사람", "TV|텔레비전", "노트북", "스마트폰|휴대폰|핸드폰", "헤드폰", "스피커", "냉장고", "세탁기", "진공청소기|청소기", "로봇청소기", "테이블", "선반", "조명"],
  IMG_041: ["도서관", "열람실", "책장", "책", "학생", "남자", "여자", "사람", "탁자|테이블", "의자", "노트|공책", "펜|볼펜", "스탠드|전등", "도서카트|카트", "카운터|안내데스크", "가방|배낭", "창문", "화분", "식물", "필통"],
  IMG_042: ["병원", "병실|진료실", "접수대|안내데스크", "의사", "간호사", "환자", "남자", "여자", "사람", "휠체어", "보호대", "침대|병상", "의료카트|카트", "의자", "탁자|테이블", "병", "의료용품", "모니터|화면", "링거스탠드|수액걸이", "커튼", "태블릿", "액자", "창문", "환자복", "수술복", "가운"],
  IMG_043: ["축구장|축구경기장", "경기장|스타디움", "축구", "선수", "관중", "사람", "남자", "유니폼", "잔디", "벤치", "트랙", "축구공|공", "물병", "물", "아이스박스", "가방", "깃발", "골대", "골키퍼", "조명", "하늘", "가림막"],
  IMG_044: ["농구장|농구경기장", "경기장", "농구", "선수", "관중", "사람", "유니폼", "농구공|공", "코트", "벤치", "심판", "농구골대|골대", "백보드", "전광판", "조명", "생수병|물병", "물", "수건", "가방", "테이블", "서류"],
  IMG_045: ["우체국", "소포|택배|우편물", "상자|박스|택배상자", "우체통|우편함", "우표", "봉투", "편지", "직원", "손님", "남자", "여자", "사람", "창구|카운터", "수납장|우편분류함", "컴퓨터", "모니터|화면", "펜케이스", "테이프|포장테이프", "테이프커터기", "진열대", "바구니|플라스틱상자", "화분", "조끼", "재킷"],
  IMG_046: ["소방서", "차고", "소방관", "사람", "소방차", "차량", "호스", "사다리", "헬멧", "소방헬멧", "호흡기", "가방", "선반", "소화전", "보호복|소방복|방화복", "반사테이프", "부츠", "장비", "수납공간", "구름"],
  IMG_047: ["공항", "공항터미널|터미널", "체크인카운터|체크인", "카운터|창구", "직원", "승객|여행객", "남자", "여자", "사람", "신발", "탑승권", "배낭|가방", "캐리어|여행가방", "수하물카트|카트", "차단봉", "비행기|항공기", "모니터|화면", "휴대전화|휴대폰|핸드폰", "관제탑", "화분", "창문"],
  IMG_048: ["경찰서", "경찰", "경찰관", "남자", "사람", "제복", "책상", "의자", "경찰마크|경찰표장", "독수리마크|독수리", "CCTV|씨씨티비", "모니터|화면", "전술조끼|조끼|방탄조끼|방탄복", "경찰모|모자", "손전등", "헬멧", "수갑", "컴퓨터", "서류|종이|용지", "클립보드", "필기구", "화분", "게시판", "사진", "바인더|파일", "펜"],
};

function norm(value: unknown): string {
  return String(value ?? "").normalize("NFKC").trim().toLowerCase();
}

// Beginner vocabulary policy: common natural surface forms should be accepted as the
// same concept, but must never award an extra point after the base concept was found.
// These are curated vocabulary variants, not fuzzy typo correction.
const COMMON_ALIAS_GROUPS: string[][] = [
  ["사람", "사람들"],
  ["여자", "여성", "여자들", "여성들"],
  ["남자", "남성", "남자들", "남성들"],
  ["아이", "어린이", "아이들", "어린이들"],
  ["학생", "학생들"],
  ["직원", "직원들"],
  ["손님", "손님들"],
  ["승객", "승객들"],
  ["여행객", "여행객들"],
  ["선수", "선수들"],
  ["관중", "관중들"],
  ["의사", "의사들"],
  ["간호사", "간호사들"],
  ["환자", "환자들"],
  ["경찰관", "경찰관들"],
  ["소방관", "소방관들"],
  ["상인", "상인들"],
  ["과일", "과일들"],
  ["채소", "채소들"],
  ["음식", "음식들"],
  ["반찬", "반찬들"],
  ["꽃", "꽃들"],
  ["화분", "화분들"],
  ["책", "책들"],
  ["옷", "옷들"],
  ["신발", "신발들"],
  ["상자", "상자들"],
  ["선물", "선물들"],
  ["인형", "인형들"],
  ["의자", "의자들"],
  ["가방", "가방들"],
  ["건물", "건물들"],
  ["나무", "나무들"],
  ["상품", "상품들"],
  ["차량", "차량들"],
  ["횡단보도", "보행자횡단보도"],
  ["신호등", "교통신호등"],
];

function expandCommonAliases(parts: string[]): string[] {
  const present = new Set(parts.map(norm).filter(Boolean));
  const out = [...parts];
  const seen = new Set(out.map(norm));
  for (const group of COMMON_ALIAS_GROUPS) {
    if (!group.some((item) => present.has(norm(item)))) continue;
    for (const item of group) {
      const n = norm(item);
      if (!n || seen.has(n)) continue;
      seen.add(n);
      out.push(item);
    }
  }
  return out;
}

// Returns curated surface-form aliases (e.g. 과일→과일들, 사람→사람들) for a single
// base word, drawn from COMMON_ALIAS_GROUPS. Used to enrich base-pool words so that
// plural/surface inputs resolve to the base concept even when the image lexicon does
// not list the singular form as an entry.
function commonAliasesFor(word: string): string[] {
  const n = norm(word);
  if (!n) return [];
  const out: string[] = [];
  for (const group of COMMON_ALIAS_GROUPS) {
    if (!group.some((item) => norm(item) === n)) continue;
    for (const item of group) {
      const ni = norm(item);
      if (ni && ni !== n) out.push(item);
    }
  }
  return out;
}

function parseEntry(raw: string): V5BeginnerLexiconEntry | null {
  const parts = String(raw || "").split("|").map((v) => v.trim()).filter(Boolean);
  if (!parts.length) return null;
  const expanded = expandCommonAliases(parts);
  return { word: expanded[0], aliases: expanded.slice(1) };
}

export function isV5BeginnerLexiconEligible(input: {
  commonImageKey?: unknown;
  sourceBatchCode?: unknown;
  questionCode?: unknown;
}): boolean {
  const key = String(input?.commonImageKey ?? "").trim().toUpperCase();
  if (!/^IMG_\d{3}$/.test(key)) return false;

  const batch = String(input?.sourceBatchCode ?? "").trim().toUpperCase();
  const question = String(input?.questionCode ?? "").trim().toLowerCase();

  // V5 records have a stable IMG_### common key. Prefer explicit V5 markers when present,
  // but do not require source_batch_code alone because runtime records may expose a
  // material-batch/source code in a different field. The iwt_v5 question prefix is the
  // secondary marker used by the published V5 QuestionBank.
  return batch.startsWith("IMAGE_WORD_TYPING_V5_") || question.startsWith("iwt_v5_");
}

export function getV5BeginnerLexicon(commonImageKey: string): V5BeginnerLexiconEntry[] {
  const values = RAW[String(commonImageKey || "").trim()] || [];
  return values.map(parseEntry).filter((v): v is V5BeginnerLexiconEntry => Boolean(v));
}

export function mergeV5BeginnerLexicon(
  commonImageKey: string,
  words: string[],
  aliases: Record<string, string[]>
): { words: string[]; aliases: Record<string, string[]> } {
  const entries = getV5BeginnerLexicon(commonImageKey);
  if (!entries.length) return { words: [...(words || [])], aliases: { ...(aliases || {}) } };

  const outWords: string[] = [];
  const outAliases: Record<string, string[]> = {};
  const seen = new Set<string>();

  for (const rawWord of words || []) {
    const word = String(rawWord || "").trim();
    const n = norm(word);
    if (!n || seen.has(n)) continue;
    seen.add(n);
    outWords.push(word);
    outAliases[word] = Array.isArray(aliases?.[word]) ? [...aliases[word]] : [];
    // V3: enrich base-pool words with curated common surface-form aliases
    // (e.g. 과일→과일들, 사람→사람들) so plural/surface inputs resolve to the base
    // concept even when the image lexicon does not list the singular form as an entry.
    for (const alias of commonAliasesFor(word)) {
      const na = norm(alias);
      if (!na || na === n) continue;
      if (!outAliases[word].some((x) => norm(x) === na)) outAliases[word].push(alias);
      if (!seen.has(na)) seen.add(na);
    }
  }

  const conceptTokens = (word: string): Set<string> => {
    const set = new Set<string>([norm(word)]);
    for (const a of outAliases[word] || []) set.add(norm(a));
    return set;
  };

  for (const entry of entries) {
    const entryTokens = new Set<string>([norm(entry.word), ...entry.aliases.map(norm)].filter(Boolean));
    let canonical = outWords.find((word) => {
      for (const token of conceptTokens(word)) if (entryTokens.has(token)) return true;
      return false;
    });

    if (!canonical) {
      canonical = entry.word.trim();
      const n = norm(canonical);
      if (!n) continue;
      if (!seen.has(n)) { seen.add(n); outWords.push(canonical); }
      outAliases[canonical] = outAliases[canonical] || [];
    }

    const merged = new Map<string, string>();
    for (const a of [...(outAliases[canonical] || []), entry.word, ...entry.aliases]) {
      const text = String(a || "").trim();
      const n = norm(text);
      if (!n || n === norm(canonical)) continue;
      if (!merged.has(n)) merged.set(n, text);
    }
    outAliases[canonical] = Array.from(merged.values());
  }

  return { words: outWords, aliases: outAliases };
}