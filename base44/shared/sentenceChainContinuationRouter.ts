// sentence_chain_ai continuation router (V5 adaptive continuation).
// -----------------------------------------------------------------------------
// Student correctness is judged from CURRENT CONTEXT + STUDENT FRAGMENT first.
// The next AI fragment is selected only after the student's fragment is accepted.
// This prevents a natural fragment from being marked wrong merely because one
// preauthored fixed continuation does not fit it.
//
// Runtime safety:
// - Common high-confidence fragments may take an exact 0-LLM route.
// - Unknown free fragments are NOT generated into arbitrary AI prose here.
//   The judge selects from preauthored continuation candidates.
// - If no candidate fits, the caller can RETRY_NO_PENALTY rather than blame the student.

export type ContinuationRoute = {
  fragment: string;
  source: "FAST_ROUTE" | "ROUTED_PREAUTHORED" | "FIXED_PREAUTHORED";
};

const CANDIDATES: Record<string, string[][]> = {
  M001: [
    ["시간을 보내고", "가서", "구경하고", "먹고", "보고", "그리고"],
    ["이야기를 나누면서", "카페에 가서", "사진도 찍고", "쇼핑을 계속하고", "저녁을 먹으러", "그리고"],
    ["그리고 저녁에는 집에 돌아왔어요.", "커피를 마시고 집에 돌아왔어요.", "즐거운 시간을 보냈어요.", "사진도 많이 찍었어요.", "기분 좋게 하루를 마무리했어요."],
  ],
  M002: [
    ["급하게 준비를 하고", "놓쳐서", "먹고", "서둘러 준비해서", "집을 나왔는데", "그리고"],
    ["버스를 놓쳐서", "회사로 향했는데", "정류장에 도착했는데", "택시를 타고", "서둘러 이동해서", "그리고"],
    ["내일은 꼭 일찍 일어나야겠어요.", "결국 조금 늦게 도착했어요.", "다행히 제시간에 도착했어요.", "아침부터 정신없는 하루였어요."],
  ],
  M003: [
    ["수업을 듣고", "같이", "만나서", "점심을 먹고", "이야기를 나누고", "그리고"],
    ["복습도 좀 하고", "과제를 하고", "카페에서 쉬고", "친구와 이야기를 나누고", "점심도 먹고", "그리고"],
    ["오늘도 보람 있는 하루였어요.", "집으로 돌아왔어요.", "과제를 마무리했어요.", "즐겁게 하루를 마쳤어요."],
  ],
  M004: [
    ["바닷가에 놀러 가서", "가서", "여행을 떠나서", "함께", "구경하고", "그리고"],
    ["해변을 산책하고", "사진도 찍고", "맛있는 것도 먹고", "카페에서 쉬고", "바다를 구경하고", "그리고"],
    ["정말 잊지 못할 주말이었어요.", "즐거운 시간을 보냈어요.", "늦게 집에 돌아왔어요.", "기분 좋게 여행을 마쳤어요."],
  ],
  M005: [
    ["식당에 가서", "같이", "먹으러 가서", "주문하고", "먹고", "그리고"],
    ["주문해서", "먹고", "같이 나눠 먹고", "더 시키고", "천천히 식사하고", "그리고"],
    ["정말 맛있는 저녁이었어요.", "배부르게 먹고 집에 돌아왔어요.", "즐겁게 식사를 마쳤어요.", "정말 만족스러웠어요."],
  ],
  M006: [
    ["공원에 가서", "가서 운동을 하고", "꾸준히 하고", "조절하고", "자주 마시고", "그리고"],
    ["물도 자주 마시고", "스트레칭도 하고", "식단도 조절하고", "충분히 쉬고", "잠도 일찍 자고", "그리고"],
    ["건강한 생활을 계속 이어가려고 해요.", "꾸준히 실천하려고 해요.", "건강을 잘 챙기고 있어요.", "앞으로도 계속 노력할 거예요."],
  ],
  M007: [
    ["집에서 쉬면서", "챙겨서 밖에 나갔는데", "취소하고", "있으려고 했는데", "조심해서 걸었는데", "그리고"],
    ["조용히 하루를 보내고", "따뜻한 차도 마시고", "영화를 보면서", "집으로 돌아와서", "옷을 갈아입고", "그리고"],
    ["비 오는 날도 나름 편안했어요.", "결국 집에서 푹 쉬었어요.", "그래도 무사히 하루를 보냈어요.", "편안하게 하루를 마무리했어요."],
  ],
  M008: [
    ["점심을 같이 먹고", "하고", "마친 뒤", "정리하고", "준비하고", "그리고"],
    ["팀장님께 보여주고", "마무리해서", "동료와 검토하고", "메일로 보내고", "자료를 정리하고", "그리고"],
    ["오늘도 보람찬 하루였어요.", "업무를 잘 마무리했어요.", "조금 늦게 퇴근했어요.", "내일 할 일도 정리했어요."],
  ],
  M009: [
    ["동네를 천천히 걷고", "읽고", "들으면서", "하면서", "즐기고", "그리고"],
    ["책을 읽기도 하고", "커피도 마시고", "잠깐 쉬기도 하고", "음악도 듣고", "생각을 정리하고", "그리고"],
    ["이런 시간이 정말 좋아요.", "기분 좋게 하루를 마무리해요.", "마음이 편안해져요.", "즐거운 시간을 보내요."],
  ],
  M010: [
    ["새로 생긴 전시회를 보려고 해요", "가서", "만나서", "함께 시간을 보내고", "구경하고", "그리고"],
    ["맛있는 것도 먹으려고 해요", "저녁을 먹고", "카페에도 가고", "사진도 찍고", "산책도 하고", "그리고"],
    ["즐거운 하루가 될 것 같아요.", "정말 기대돼요.", "좋은 추억을 만들 것 같아요.", "재미있는 하루를 보낼 것 같아요."],
  ],
};

// Exact, pre-reviewed routes for common short fragments that were previously
// falsely rejected because they did not fit the single fixed continuation.
const EXACT_ROUTES: Record<string, Record<number, Array<{ answer: string; next: string }>>> = {
  M001: {
    0: [
      { answer: "쇼핑몰에", next: "가서" },
      { answer: "옷을", next: "구경하고" },
      { answer: "점심을", next: "먹고" },
      { answer: "영화를", next: "보고" },
    ],
  },
  M002: {
    0: [
      { answer: "버스를", next: "놓쳐서" },
      { answer: "아침을", next: "먹고" },
    ],
  },
  M004: {
    0: [
      { answer: "부산에", next: "가서" },
      { answer: "제주도에", next: "가서" },
    ],
  },
  M005: {
    0: [
      { answer: "불고기를", next: "먹으러 가서" },
      { answer: "삼겹살을", next: "먹으러 가서" },
    ],
  },
  M006: {
    0: [
      { answer: "헬스장에", next: "가서 운동을 하고" },
      { answer: "헬스장에 가서", next: "운동을 하고" },
      { answer: "운동을", next: "꾸준히 하고" },
      { answer: "식단을", next: "조절하고" },
      { answer: "물을", next: "자주 마시고" },
    ],
  },
  M007: {
    0: [
      { answer: "우산을", next: "챙겨서 밖에 나갔는데" },
      { answer: "집에", next: "있으려고 했는데" },
      { answer: "약속을", next: "취소하고" },
    ],
  },
  M008: {
    0: [
      { answer: "회의를", next: "하고" },
      { answer: "자료를", next: "정리하고" },
    ],
  },
  M009: {
    0: [
      { answer: "책을", next: "읽고" },
      { answer: "음악을", next: "들으면서" },
    ],
  },
  M010: {
    0: [
      { answer: "부산에", next: "가서" },
      { answer: "전시회를", next: "구경하고" },
    ],
  },
};

function normalize(v: string): string {
  return String(v || "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, "")
    .trim();
}

export function getExactContinuationRoute(
  scenarioId: string,
  turnIndexZero: number,
  studentAnswer: string,
): ContinuationRoute | null {
  const routes = EXACT_ROUTES[scenarioId]?.[turnIndexZero] || [];
  const target = normalize(studentAnswer);
  if (!target) return null;
  const hit = routes.find((r) => normalize(r.answer) === target);
  return hit ? { fragment: hit.next, source: "FAST_ROUTE" } : null;
}

export function getContinuationCandidates(
  scenarioId: string,
  turnIndexZero: number,
  fallbackFixed: string,
): string[] {
  const configured = CANDIDATES[scenarioId]?.[turnIndexZero] || [];
  const all = [fallbackFixed, ...configured]
    .map((v) => String(v || "").trim())
    .filter(Boolean);
  return Array.from(new Set(all)).slice(0, 6);
}

export function resolveContinuationCandidate(
  candidates: string[],
  routeCode: unknown,
  fallbackFixed: string,
): ContinuationRoute | null {
  const raw = String(routeCode ?? "X").trim().toUpperCase();
  if (raw === "X") return null;
  const idx = Number(raw);
  if (!Number.isInteger(idx) || idx < 0 || idx >= candidates.length) return null;
  const fragment = String(candidates[idx] || "").trim();
  if (!fragment) return null;
  return {
    fragment,
    source: fragment === String(fallbackFixed || "").trim() ? "FIXED_PREAUTHORED" : "ROUTED_PREAUTHORED",
  };
}
