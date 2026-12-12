// sentence_chain_ai runtime fast-path helpers.
// Pure deterministic helpers only. No SDK/LLM dependency.

export type FastJudgeResult =
  | { verdict: "CORRECT"; source: "FAST_ACCEPT" }
  | { verdict: "WRONG"; source: "FAST_REJECT"; error_type: "PARTICLE" | "TYPO"; wrong_part: string }
  | null;

// High-confidence, pre-reviewed alternatives that are safe with each scenario's
// fixed next fragment. These are intentionally server-only and are NOT exposed
// by toPublicScenarioDTO. Unknown answers still fall back to the LLM judge.
const FAST_ACCEPT: Record<string, string[][]> = {
  M001: [
    ["함께 쇼핑몰에서", "같이 백화점에서", "시내에서", "오랜만에 카페에서", "동네에서"],
    ["맛있는 점심도 먹고", "옷도 구경하고", "커피도 마시고", "저녁도 먹고", "쇼핑도 하고"],
    ["즐거운 시간을 보냈어요", "사진도 많이 찍었어요", "정말 재미있었어요", "오랜만에 많이 웃었어요", "기분 좋게 놀았어요"],
  ],
  M002: [
    ["늦게 일어나서", "알람을 못 들어서", "늦잠을 자서", "평소보다 늦게 일어나서", "시간이 없어서"],
    ["집을 나왔는데", "정류장으로 뛰어갔지만", "서둘러 집을 나왔지만", "정류장에 도착했는데", "밖으로 나왔는데"],
    ["회사에 조금 늦었어요", "택시를 타고 출근했어요", "지하철로 갈아탔어요", "아침부터 정신이 없었어요", "약속 시간에 늦었어요"],
  ],
  M003: [
    ["친구와 같이", "친구랑 같이", "친구하고 같이", "동기들과 함께", "혼자서"],
    ["도서관에 가서", "친구와 카페에 가서", "잠깐 쉬었다가", "점심을 먹은 뒤", "빈 강의실에서"],
    ["집으로 돌아왔어요", "과제도 마쳤어요", "친구와 저녁을 먹었어요", "일찍 집에 왔어요", "내일 수업도 준비했어요"],
  ],
  M004: [
    ["가족과 함께", "친구들과 같이", "연인과 함께", "혼자 기차를 타고", "오랜만에 친구들과"],
    ["맛있는 것도 먹고", "바다를 구경하고", "사진을 찍은 뒤", "근처 식당에서 점심을 먹고", "카페에서 커피도 마시고"],
    ["노을도 구경했어요", "사진도 많이 찍었어요", "즐거운 시간을 보냈어요", "바다를 실컷 봤어요", "늦게 집에 돌아왔어요"],
  ],
  M005: [
    ["엄마랑 같이", "가족과 함께", "친구랑 같이", "회사 동료와", "혼자"],
    ["한국 음식을", "불고기와 냉면을", "먹고 싶은 음식을", "여러 가지 메뉴를", "제가 좋아하는 음식을"],
    ["같이 나눠 먹었어요", "배부르게 먹었어요", "천천히 식사를 즐겼어요", "맛있게 먹었어요", "사진도 찍고 먹었어요"],
  ],
  M006: [
    ["매일 저녁에", "아침마다", "주말마다", "시간이 날 때마다", "퇴근한 뒤"],
    ["조금 걷고", "가볍게 뛰고", "스트레칭을 하고", "운동을 한 뒤", "한 시간 정도 걷고"],
    ["잠도 충분히 자려고 해요", "야식도 줄이고 있어요", "일찍 자려고 노력해요", "채소도 많이 먹고 있어요", "생활 습관을 바꾸고 있어요"],
  ],
  M007: [
    ["밖에 나가지 않고", "외출을 취소하고", "약속을 미루고", "외출하지 않고", "우산을 쓰고 나가는 대신"],
    ["영화를 한 편 보고", "책을 조금 읽고", "음악을 들으며", "따뜻한 차를 마시며", "밀린 드라마를 보고"],
    ["일찍 잠들었어요", "저녁에는 책도 읽었어요", "푹 쉬었어요", "가족과 저녁을 먹었어요", "하루를 편하게 마무리했어요"],
  ],
  M008: [
    ["오전에 회의를 하고", "오전 업무를 마치고", "팀원들과 회의를 한 뒤", "중요한 발표를 끝내고", "고객과 미팅을 하고"],
    ["보고서를 작성해서", "자료를 정리해서", "발표 자료를 수정해서", "기획안을 완성해서", "새 문서를 만들어서"],
    ["퇴근했어요", "남은 업무도 마쳤어요", "동료들과 이야기를 나눴어요", "내일 할 일을 정리했어요", "조금 늦게 퇴근했어요"],
  ],
  M009: [
    ["음악을 들으면서", "혼자서", "강아지를 데리고", "생각을 정리하면서", "팟캐스트를 들으면서"],
    ["가끔 카페에 가서", "공원 벤치에 앉아서", "집에 돌아와서", "조용한 카페에서", "도서관에 들러서"],
    ["커피도 마셔요", "음악도 들어요", "친구에게 연락도 해요", "편하게 쉬어요", "일기를 쓰기도 해요"],
  ],
  M010: [
    ["친구를 만나서", "가족과 함께", "오랜만에 친구와", "동생과 같이", "주말에 시간을 내서"],
    ["그리고 저녁에는", "전시회를 본 뒤에는", "근처 식당에 가서", "관람이 끝나면", "그 후에는"],
    ["정말 기대돼요", "벌써부터 기대하고 있어요", "친구와 많이 이야기할 거예요", "사진도 많이 찍을 거예요", "천천히 시간을 보낼 거예요"],
  ],
  A001: [
    ["마음이 한결 편했어요", "시간이 충분할 줄 알았어요", "여유롭게 도착할 줄 알았어요", "평소보다 여유가 있었어요", "늦지 않을 거라고 생각했어요"],
    ["길이 많이 막혔어요", "예상보다 교통이 혼잡했어요", "사고 때문에 차가 막혔어요", "버스가 너무 늦게 왔어요", "도로가 꽉 막혀 있었어요"],
    ["지하철로 갈아탔어요", "택시에서 내려 지하철을 탔어요", "가까운 역까지 뛰어갔어요", "다른 교통수단을 이용했어요", "서둘러 지하철을 탔어요"],
  ],
  A002: [
    ["매일 새로운 표현을 배우고 있어요", "실력이 조금씩 늘고 있어요", "새로운 단어를 익히는 게 재미있어요", "공부할수록 자신감이 생겨요", "한국어로 말하는 시간이 늘었어요"],
    ["비슷한 문법은 가끔 헷갈려요", "조사 선택이 어려울 때가 있어요", "어미 차이를 구분하기 어려워요", "자연스러운 어순이 아직 어려워요", "비슷한 표현을 자주 혼동해요"],
    ["쓰임의 차이가 미묘하기 때문이에요", "상황에 따라 표현이 달라지기 때문이에요", "비슷해 보여도 의미가 조금씩 다르기 때문이에요", "문맥을 함께 봐야 하기 때문이에요", "규칙만 외워서는 부족하기 때문이에요"],
  ],
  A003: [
    ["저녁 약속 시간이 가까워지고 있었어요", "친구와의 약속이 걱정됐어요", "약속 시간까지 얼마 남지 않았어요", "바로 이동해야 했어요", "시간이 많이 부족했어요"],
    ["서둘러 약속 장소로 갔어요", "바로 택시를 잡았어요", "급하게 지하철을 탔어요", "친구에게 늦는다고 연락했어요", "최대한 빨리 이동했어요"],
    ["친구도 비슷한 시간에 도착했어요", "친구 역시 조금 늦었어요", "친구가 아직 도착하지 않았어요", "친구도 막 도착한 참이었어요", "다행히 친구도 늦게 왔어요"],
  ],
  A004: [
    ["우산도 챙기지 못했어요", "날씨가 더 나빠질 것 같았어요", "바람까지 세게 불었어요", "외출하기 어려운 날씨였어요", "비가 그칠 기미가 없었어요"],
    ["예정대로 여행을 떠났어요", "계획한 일정을 시작했어요", "그래도 밖으로 나갔어요", "약속한 장소로 출발했어요", "여행 계획을 취소하지 않았어요"],
    ["비를 피해 카페에서 쉬었어요", "실내 관광지를 둘러봤어요", "근처 박물관에 들어갔어요", "우산을 사서 여행을 계속했어요", "예상보다 즐거운 시간을 보냈어요"],
  ],
  A005: [
    ["시골은 조용하고 자연이 많아요", "시골에서는 한적하게 지낼 수 있어요", "교외는 공기가 더 맑은 편이에요", "시골 생활은 여유로운 점이 있어요", "도시 밖에서는 자연을 가까이할 수 있어요"],
    ["생활이 조금 불편할 때도 있어요", "대중교통이 부족할 수 있어요", "편의시설이 멀리 있을 수 있어요", "이동이 불편한 경우도 있어요", "필요한 시설이 적을 수 있어요"],
    ["신중하게 결정해야 해요", "생활 방식에 맞춰 선택해야 해요", "자신의 우선순위를 생각해야 해요", "장단점을 비교해 봐야 해요", "상황에 맞는 곳을 골라야 해요"],
  ],
  A006: [
    ["기분도 훨씬 좋아져요", "몸이 더 가벼워지는 느낌이 들어요", "일상에 활력이 생겨요", "잠도 더 잘 잘 수 있어요", "집중력도 좋아지는 편이에요"],
    ["스트레스도 줄어들어요", "기분 전환에도 도움이 돼요", "마음도 더 편안해져요", "생활 리듬도 좋아져요", "자신감도 높아질 수 있어요"],
    ["꾸준히 운동하려고 해요", "매일 조금씩이라도 움직이려고 해요", "작은 목표부터 실천하려고 해요", "앞으로도 계속 운동할 거예요", "규칙적으로 운동하려고 노력해요"],
  ],
  A007: [
    ["미리 숙소를 예약하면 편해요", "교통편을 먼저 확인하면 좋아요", "기본 일정을 정하면 마음이 편해요", "준비를 해두면 시간을 아낄 수 있어요", "중요한 예약은 미리 하는 게 좋아요"],
    ["모든 일이 계획대로 되지는 않아요", "예상치 못한 일이 생길 수 있어요", "현지 상황이 달라질 수 있어요", "갑자기 일정이 바뀔 수도 있어요", "계획을 수정해야 할 때도 있어요"],
    ["숙소와 교통편은 미리 확인해요", "중요한 예약만큼은 확인해 둬요", "기본 정보는 미리 찾아봐요", "필요한 정보는 미리 확인해요", "교통 시간은 미리 확인해요"],
  ],
  A008: [
    ["언제 어디서든 들을 수 있어요", "이동 시간을 줄일 수 있어요", "원하는 장소에서 공부할 수 있어요", "시간을 비교적 자유롭게 쓸 수 있어요", "반복해서 수업을 볼 수도 있어요"],
    ["혼자 집중해야 해서 어려울 때도 있어요", "집중력이 떨어질 때가 있어요", "스스로 계획하지 않으면 미루기 쉬워요", "질문을 바로 하기 어려울 때도 있어요", "학습 관리가 어려울 수 있어요"],
    ["스스로 계획을 세워요", "학습 시간을 정해 두는 게 좋아요", "규칙적인 공부 습관을 만들어야 해요", "집중할 시간을 따로 정해야 해요", "자기 관리를 잘해야 해요"],
  ],
  A009: [
    ["세상이 넓다는 걸 느껴요", "새로운 시각을 배울 수 있어요", "다양한 사람을 만날 수 있어요", "색다른 경험을 많이 할 수 있어요", "문화 차이를 직접 배울 수 있어요"],
    ["처음엔 언어 때문에 힘들어요", "생활 방식이 달라 적응이 어려워요", "낯선 환경이 부담스러울 수 있어요", "의사소통이 어려울 때가 있어요", "처음에는 외로울 수도 있어요"],
    ["조금씩 적응해 나가요", "계속 부딪치며 배우게 돼요", "새로운 환경에 익숙해져요", "주변 사람들과 소통하려고 노력해요", "어려움 속에서도 많은 것을 배워요"],
  ],
  A010: [
    ["쓰레기가 정말 많이 생기거든요", "일회용품 쓰레기가 계속 늘고 있어요", "버려지는 물건이 너무 많아요", "한 번 쓰고 버리는 제품이 많아요", "환경 부담이 커지고 있어요"],
    ["사용 뒤 바로 버려지기 때문이에요", "재사용하기 어려운 경우가 많기 때문이에요", "쓰레기 양이 빠르게 늘기 때문이에요", "분해되는 데 오래 걸리기 때문이에요", "자원이 계속 낭비되기 때문이에요"],
    ["조심해서 쓰레기를 줄여요", "생활 속에서 작은 실천부터 시작해요", "개인 컵과 장바구니를 사용해요", "일회용품을 덜 쓰려고 노력해요", "필요한 만큼만 사용해야 해요"],
  ],
};


const FAST_REJECT_EXACT: Record<string, Record<number, Array<{ answer: string; error_type: "PARTICLE" | "TYPO"; wrong_part: string }>>> = {
  M001: {
    0: [
      { answer: "함께 쇼핑몰애서", error_type: "TYPO", wrong_part: "쇼핑몰애서" },
      { answer: "쇼핑몰애서", error_type: "TYPO", wrong_part: "쇼핑몰애서" },
    ],
  },
  M003: {
    0: [
      { answer: "친구를 같이", error_type: "PARTICLE", wrong_part: "친구를" },
      { answer: "친구이 같이", error_type: "PARTICLE", wrong_part: "친구이" },
      { answer: "친구과 같이", error_type: "PARTICLE", wrong_part: "친구과" },
    ],
  },
};

function normalizeAnswer(v: string): string {
  return String(v || "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, "")
    .trim();
}

// Returns the pre-reviewed FAST_ACCEPT answer list for a given scenario + turn.
// Used by the server-side reference-route fast path, which additionally gates on
// an exact accumulated-context match before accepting. Exposing the list does
// not change the existing turn-0 acceptance behavior.
export function getFastAcceptAnswers(scenarioId: string, turnIndexZero: number): string[] {
  const slots = FAST_ACCEPT[scenarioId];
  if (!slots || turnIndexZero < 0 || turnIndexZero >= slots.length) return [];
  return slots[turnIndexZero].slice();
}

function matchFastAccept(scenarioId: string, turnIndexZero: number, answer: string): boolean {
  const slots = FAST_ACCEPT[scenarioId];
  if (!slots || turnIndexZero < 0 || turnIndexZero >= slots.length) return false;
  const target = normalizeAnswer(answer);
  if (!target) return false;
  return slots[turnIndexZero].some((v) => normalizeAnswer(v) === target);
}

// Very narrow deterministic reject. Only catches contiguous double-particle forms
// such as 쇼핑몰을에서. It intentionally does NOT try to fully parse Korean morphology.
function detectSafeParticleReject(answer: string): string | null {
  const compact = String(answer || "").normalize("NFC");
  const m = compact.match(/(?:을|를)(?:에서|에게|한테|에|으로|로|와|과|랑|이랑)/u);
  return m?.[0] || null;
}

export function runSentenceChainFastJudge(
  scenarioId: string,
  turnIndexZero: number,
  answer: string,
): FastJudgeResult {
  if (matchFastAccept(scenarioId, turnIndexZero, answer)) {
    return { verdict: "CORRECT", source: "FAST_ACCEPT" };
  }

  const exactRejects = FAST_REJECT_EXACT[scenarioId]?.[turnIndexZero] || [];
  const normalized = normalizeAnswer(answer);
  const exact = exactRejects.find((r) => normalizeAnswer(r.answer) === normalized);
  if (exact) {
    return {
      verdict: "WRONG",
      source: "FAST_REJECT",
      error_type: exact.error_type,
      wrong_part: exact.wrong_part,
    };
  }

  const wrong = detectSafeParticleReject(answer);
  if (wrong) {
    return { verdict: "WRONG", source: "FAST_REJECT", error_type: "PARTICLE", wrong_part: wrong };
  }
  return null;
}