// 말문클릭 SENTENCE CHAIN AI — 파일럿 시나리오 단일 소스(20행) + 사전 저작 AI 조각.
// =============================================================================
// - INTERMEDIATE 10(free_sentence_chain) + ADVANCED 10(connector_sentence_chain).
// - 이 모듈이 유일한 데이터 소스. DB/QuestionBank 미사용(파일럿).
// - reference_flow / scene_goal 은 AI 판정 컨텍스트용이며 학생에게 노출하지 않는다.
// - 학생 답 판정은 CSV exact-match 가 아니다(reference_flow는 예시 방향일 뿐).
// - [V2 RUNTIME SPEED] 런타임 AI next_fragment 생성/검수 제거.
//   각 시나리오에 사전 저작된 AI 조각(ai_after_student_1/ai_after_student_2/ai_final)을 사용.
//   학생 자유답변은 유지 → 단일 judge 호출로 누적+학생답+다음고정조각 자연스러움 판정.
// - sample_answers: 타임아웃 오답노트의 '자연스러운 표현 예시'용(런타임 AI 생성 없음).
// - 기존 reference_flow/start/connector_sequence/connector_relations 값은 변경하지 않음(CSV_EXISTING_DATA_CHANGE=0).
// =============================================================================

export type SentenceChainDifficulty = "intermediate" | "advanced";

export interface SentenceChainScenario {
  scenario_id: string;
  language: string; // "korean"
  level: SentenceChainDifficulty;
  mode: string; // "free_sentence_chain" | "connector_sentence_chain"
  kind: "free" | "connector";
  topic: string;
  start: string; // intermediate: start_fragment / advanced: start_sentence
  scene_goal: string; // AI context only
  learning_goal: string; // 학생에게 노출 가능
  max_student_turns: number;
  student_input_guidance: string;
  judge_dimensions: string[]; // ["spelling","particle",...]
  reference_flow: string; // AI context only (정답 아님)
  // advanced only
  connector_sequence?: string[];
  connector_relations?: string[];
  // [V2] 사전 저작 AI 조각(intermediate: ai_after_student_1/ai_after_student_2/ai_final, advanced: ai_final)
  ai_after_student_1?: string; // intermediate: 학생 턴1 뒤 고정 AI 조각(CHAIN_CONTINUABILITY)
  ai_after_student_2?: string; // intermediate: 학생 턴2 뒤 고정 AI 조각(CHAIN_CONTINUABILITY)
  ai_final: string; // both: 학생 턴3 뒤 자연스러운 마무리(NATURAL_CLOSING)
  // [V2] 타임아웃 오답노트 '자연스러운 표현 예시'용(턴별 1개, 사전 저작)
  sample_answers: string[]; // [student_turn_1, student_turn_2, student_turn_3]
}

// connector_relations 한국어 설명(AI 판정 컨텍스트용)
export const CONNECTOR_RELATION_DESC: Record<string, string> = {
  contrast: "대조",
  result: "결과",
  reason: "이유",
  turn: "전환",
  concession: "양보",
  final_result: "최종 결과",
  logical_result: "논리적 결과",
  addition: "추가",
  another_aspect: "다른 측면",
};

const INTERMEDIATE: SentenceChainScenario[] = [
  {
    scenario_id: "M001",
    language: "korean",
    level: "intermediate",
    mode: "free_sentence_chain",
    kind: "free",
    topic: "friends_shopping",
    start: "저는 어제 친구와",
    scene_goal: "친구와 쇼핑·식사·카페 등 하루 활동을 자연스럽게 이어 말한다.",
    learning_goal: "장소·목적어·행동·연결어를 자연스럽게 이어 긴 문장 만들기",
    max_student_turns: 4,
    student_input_guidance: "1~5어절. 완전한 문장이 아니어도 다음 말로 자연스럽게 이어질 수 있는 구이면 허용.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness"],
    reference_flow: "AI:저는 어제 친구와 | 학생:함께 쇼핑몰에서 | AI:옷을 구경하고 | 학생:밥도 먹고 | AI:카페에 가서 | 학생:커피를 마셨어요 그리고 | AI:저녁에는 | 학생:치맥을 한잔 했어요",
    ai_after_student_1: "시간을 보내고",
    ai_after_student_2: "이야기를 나누면서",
    ai_final: "그리고 저녁에는 집에 돌아왔어요.",
    sample_answers: ["함께 쇼핑몰에서", "밥도 먹고", "즐거운 시간을 보냈어요"],
  },
  {
    scenario_id: "M002",
    language: "korean",
    level: "intermediate",
    mode: "free_sentence_chain",
    kind: "free",
    topic: "morning_commute",
    start: "저는 오늘 아침에",
    scene_goal: "늦잠·준비·출근/등교 상황을 자연스럽게 이어 말한다.",
    learning_goal: "시간 표현과 원인·결과를 자연스럽게 연결하기",
    max_student_turns: 4,
    student_input_guidance: "1~5어절. 앞 문맥을 이어갈 수 있는 자연스러운 구.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness"],
    reference_flow: "AI:저는 오늘 아침에 | 학생:늦게 일어나서 | AI:급하게 준비를 하고 | 학생:집을 나왔는데 | AI:버스를 놓쳐서 | 학생:회사에 조금 | AI:늦을 것 같아요",
    ai_after_student_1: "급하게 준비를 하고",
    ai_after_student_2: "버스를 놓쳐서",
    ai_final: "내일은 꼭 일찍 일어나야겠어요.",
    sample_answers: ["늦게 일어나서", "집을 나왔는데", "회사에 조금 늦었어요"],
  },
  {
    scenario_id: "M003",
    language: "korean",
    level: "intermediate",
    mode: "free_sentence_chain",
    kind: "free",
    topic: "school_day",
    start: "오늘 학교에서",
    scene_goal: "수업·친구·도서관·과제 등의 활동을 자연스럽게 이어 말한다.",
    learning_goal: "장소 조사와 행동 표현 연결하기",
    max_student_turns: 4,
    student_input_guidance: "1~5어절. 학교 생활 맥락에서 자연스럽게 이어지는 구.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness"],
    reference_flow: "AI:오늘 학교에서 | 학생:친구와 같이 | AI:수업을 듣고 | 학생:도서관에 가서 | AI:과제를 조금 | 학생:마무리했어요",
    ai_after_student_1: "수업을 듣고",
    ai_after_student_2: "복습도 좀 하고",
    ai_final: "오늘도 보람 있는 하루였어요.",
    sample_answers: ["친구와 같이", "도서관에 가서", "집으로 돌아왔어요"],
  },
  {
    scenario_id: "M004",
    language: "korean",
    level: "intermediate",
    mode: "free_sentence_chain",
    kind: "free",
    topic: "weekend_trip",
    start: "지난 주말에는",
    scene_goal: "주말 외출이나 여행 경험을 시간 순서대로 이어 말한다.",
    learning_goal: "과거형·장소·순서 표현",
    max_student_turns: 4,
    student_input_guidance: "1~5어절. 과거 경험을 자연스럽게 이어가는 구.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness"],
    reference_flow: "AI:지난 주말에는 | 학생:가족과 함께 | AI:바닷가에 가서 | 학생:맛있는 것도 먹고 | AI:사진도 많이 | 학생:찍었어요",
    ai_after_student_1: "바닷가에 놀러 가서",
    ai_after_student_2: "해변을 산책하고",
    ai_final: "정말 잊지 못할 주말이었어요.",
    sample_answers: ["가족과 함께", "맛있는 것도 먹고", "노을도 구경했어요"],
  },
  {
    scenario_id: "M005",
    language: "korean",
    level: "intermediate",
    mode: "free_sentence_chain",
    kind: "free",
    topic: "restaurant",
    start: "어제 저녁에는",
    scene_goal: "식당에서 주문하고 먹은 경험을 자연스럽게 이어 말한다.",
    learning_goal: "목적어 조사·음식 표현·과거형",
    max_student_turns: 4,
    student_input_guidance: "1~5어절. 식사 상황에 맞는 자연스러운 구.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness"],
    reference_flow: "AI:어제 저녁에는 | 학생:친구랑 식당에서 | AI:한국 음식을 | 학생:여러 가지 주문해서 | AI:같이 나눠 | 학생:먹었어요",
    ai_after_student_1: "식당에 가서",
    ai_after_student_2: "주문해서",
    ai_final: "정말 맛있는 저녁이었어요.",
    sample_answers: ["엄마랑 같이", "한국 음식을", "같이 나눠 먹었어요"],
  },
  {
    scenario_id: "M006",
    language: "korean",
    level: "intermediate",
    mode: "free_sentence_chain",
    kind: "free",
    topic: "health_habit",
    start: "요즘 저는 건강을 위해",
    scene_goal: "운동·식습관·수면 습관을 자연스럽게 이어 말한다.",
    learning_goal: "목적 표현과 습관 표현",
    max_student_turns: 4,
    student_input_guidance: "1~5어절. 건강 습관 맥락에 맞는 구.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness"],
    reference_flow: "AI:요즘 저는 건강을 위해 | 학생:매일 저녁에 | AI:공원에서 조금 | 학생:걷기도 하고 | AI:물도 자주 | 학생:마시고 있어요",
    ai_after_student_1: "공원에 가서",
    ai_after_student_2: "물도 자주 마시고",
    ai_final: "건강한 생활을 계속 이어가려고 해요.",
    sample_answers: ["매일 저녁에", "조금 걷고", "잠도 충분히 자려고 해요"],
  },
  {
    scenario_id: "M007",
    language: "korean",
    level: "intermediate",
    mode: "free_sentence_chain",
    kind: "free",
    topic: "weather_plan",
    start: "오늘은 비가 많이 와서",
    scene_goal: "날씨 때문에 바뀐 계획이나 행동을 자연스럽게 이어 말한다.",
    learning_goal: "원인·결과와 계획 변경 표현",
    max_student_turns: 4,
    student_input_guidance: "1~5어절. 비 오는 상황과 논리적으로 이어지는 구.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness"],
    reference_flow: "AI:오늘은 비가 많이 와서 | 학생:밖에 나가지 않고 | AI:집에서 영화를 | 학생:한 편 보고 | AI:저녁에는 책을 | 학생:읽으려고 해요",
    ai_after_student_1: "집에서 쉬면서",
    ai_after_student_2: "조용히 하루를 보내고",
    ai_final: "비 오는 날도 나름 편안했어요.",
    sample_answers: ["밖에 나가지 않고", "영화를 한 편 보고", "집에서 하루를 마무리했어요"],
  },
  {
    scenario_id: "M008",
    language: "korean",
    level: "intermediate",
    mode: "free_sentence_chain",
    kind: "free",
    topic: "work_day",
    start: "오늘 회사에서는",
    scene_goal: "회의·업무·점심·퇴근 등 회사 생활을 자연스럽게 이어 말한다.",
    learning_goal: "업무 어휘와 시간 순서",
    max_student_turns: 4,
    student_input_guidance: "1~5어절. 회사 상황에서 자연스럽게 이어지는 구.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness"],
    reference_flow: "AI:오늘 회사에서는 | 학생:오전에 회의를 하고 | AI:점심을 먹은 뒤 | 학생:보고서를 작성해서 | AI:팀장님께 바로 | 학생:보냈어요",
    ai_after_student_1: "점심을 같이 먹고",
    ai_after_student_2: "팀장님께 보여주고",
    ai_final: "오늘도 보람찬 하루였어요.",
    sample_answers: ["오전에 회의를 하고", "보고서를 작성해서", "퇴근을 했어요"],
  },
  {
    scenario_id: "M009",
    language: "korean",
    level: "intermediate",
    mode: "free_sentence_chain",
    kind: "free",
    topic: "hobby",
    start: "시간이 있을 때는",
    scene_goal: "취미 활동과 이유·느낌을 자연스럽게 이어 말한다.",
    learning_goal: "빈도·취미·감정 표현",
    max_student_turns: 4,
    student_input_guidance: "1~5어절. 취미 맥락과 자연스럽게 이어지는 구.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness"],
    reference_flow: "AI:시간이 있을 때는 | 학생:음악을 들으면서 | AI:동네를 천천히 | 학생:걷는 것을 좋아하고 | AI:가끔 카페에서 | 학생:책도 읽어요",
    ai_after_student_1: "동네를 천천히 걷고",
    ai_after_student_2: "책을 읽기도 하고",
    ai_final: "이런 시간이 정말 좋아요.",
    sample_answers: ["음악을 들으면서", "가끔 카페에 가서", "여유 있는 하루를 보내요"],
  },
  {
    scenario_id: "M010",
    language: "korean",
    level: "intermediate",
    mode: "free_sentence_chain",
    kind: "free",
    topic: "future_plan",
    start: "다음 주에는",
    scene_goal: "미래 계획과 목적을 자연스럽게 이어 말한다.",
    learning_goal: "미래형·목적·약속 표현",
    max_student_turns: 4,
    student_input_guidance: "1~5어절. 다음 주 계획과 자연스럽게 이어지는 구.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness"],
    reference_flow: "AI:다음 주에는 | 학생:친구를 만나서 | AI:새로 생긴 전시회를 | 학생:같이 보러 가고 | AI:저녁도 함께 | 학생:먹을 거예요",
    ai_after_student_1: "새로 생긴 전시회를 보려고 해요",
    ai_after_student_2: "맛있는 것도 먹으려고 해요",
    ai_final: "즐거운 하루가 될 것 같아요.",
    sample_answers: ["친구를 만나서", "그리고 저녁에는", "정말 기대돼요"],
  },
];

const ADVANCED: SentenceChainScenario[] = [
  {
    scenario_id: "A001",
    language: "korean",
    level: "advanced",
    mode: "connector_sentence_chain",
    kind: "connector",
    topic: "daily_life",
    start: "오늘은 평소보다 일찍 집을 나섰어요.",
    scene_goal: "예상과 다른 상황을 말하고 그 결과까지 논리적으로 연결한다.",
    learning_goal: "하지만=대조, 그래서=결과",
    max_student_turns: 2,
    student_input_guidance: "2~8어절 또는 짧은 한 문장. 현재 연결어의 논리관계와 반드시 맞아야 함.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness", "connector_relation"],
    reference_flow: "AI:오늘은 평소보다 일찍 집을 나섰어요. | AI:하지만 | 학생:길이 생각보다 많이 막혔어요. | AI:그래서 | 학생:중간에 지하철로 갈아탔어요.",
    connector_sequence: ["하지만", "그래서"],
    connector_relations: ["contrast", "result"],
    ai_final: "다행히 제시간에 도착할 수 있었어요.",
    sample_answers: ["마음이 좀 편했어요", "길이 많이 막혔어요", "지하철로 갈아탔어요"],
  },
  {
    scenario_id: "A002",
    language: "korean",
    level: "advanced",
    mode: "connector_sentence_chain",
    kind: "connector",
    topic: "study",
    start: "한국어 공부는 재미있고 배울수록 성취감이 있어요.",
    scene_goal: "긍정적인 내용 뒤에 어려움을 대조하고 그 이유를 설명한다.",
    learning_goal: "하지만=대조, 왜냐하면=이유",
    max_student_turns: 2,
    student_input_guidance: "2~8어절 또는 짧은 한 문장.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness", "connector_relation"],
    reference_flow: "AI:한국어 공부는 재미있고 배울수록 성취감이 있어요. | AI:하지만 | 학생:비슷한 문법 표현은 가끔 헷갈려요. | AI:왜냐하면 | 학생:쓰임의 차이가 아주 미묘하기 때문이에요.",
    connector_sequence: ["하지만", "왜냐하면"],
    connector_relations: ["contrast", "reason"],
    ai_final: "그래서 문맥을 보면서 익히는 것이 중요해요.",
    sample_answers: ["매일 새로운 표현을 배우고 있어요", "비슷한 문법은 가끔 헷갈려요", "쓰임의 차이가 미묘하기 때문이에요"],
  },
  {
    scenario_id: "A003",
    language: "korean",
    level: "advanced",
    mode: "connector_sentence_chain",
    kind: "connector",
    topic: "work",
    start: "오늘 중요한 회의가 예상보다 늦게 끝났어요.",
    scene_goal: "회의가 늦어진 결과와 이후 예상 밖 상황을 연결한다.",
    learning_goal: "그래서=결과, 그런데=전환",
    max_student_turns: 2,
    student_input_guidance: "2~8어절 또는 짧은 한 문장.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness", "connector_relation"],
    reference_flow: "AI:오늘 중요한 회의가 예상보다 늦게 끝났어요. | AI:그래서 | 학생:저녁 약속에 조금 늦었어요. | AI:그런데 | 학생:친구도 비슷한 시간에 도착했어요.",
    connector_sequence: ["그래서", "그런데"],
    connector_relations: ["result", "turn"],
    ai_final: "결국 즐거운 시간을 보냈어요.",
    sample_answers: ["저녁 약속에 늦을 것 같았어요", "서둘러 약속 장소로 갔어요", "친구도 비슷한 시간에 도착했어요"],
  },
  {
    scenario_id: "A004",
    language: "korean",
    level: "advanced",
    mode: "connector_sentence_chain",
    kind: "connector",
    topic: "weather",
    start: "아침부터 비가 아주 많이 내리고 있었어요.",
    scene_goal: "좋지 않은 조건에도 행동한 내용을 말하고 최종 결과를 연결한다.",
    learning_goal: "그럼에도 불구하고=양보, 결국=최종 결과",
    max_student_turns: 2,
    student_input_guidance: "2~8어절 또는 짧은 한 문장.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness", "connector_relation"],
    reference_flow: "AI:아침부터 비가 아주 많이 내리고 있었어요. | AI:그럼에도 불구하고 | 학생:우리는 예정대로 여행을 떠났어요. | AI:결국 | 학생:생각보다 즐거운 하루를 보냈어요.",
    connector_sequence: ["그럼에도 불구하고", "결국"],
    connector_relations: ["concession", "final_result"],
    ai_final: "정말 뜻깊은 여행이었어요.",
    sample_answers: ["우산을 챙기지 않았어요", "예정대로 여행을 떠났어요", "비를 피해 카페에서 쉬었어요"],
  },
  {
    scenario_id: "A005",
    language: "korean",
    level: "advanced",
    mode: "connector_sentence_chain",
    kind: "connector",
    topic: "comparison",
    start: "도시에서 생활하면 교통과 편의시설을 이용하기 편해요.",
    scene_goal: "도시 생활의 반대 측면을 제시하고 논리적인 결론을 말한다.",
    learning_goal: "반면에=비교·대조, 따라서=논리적 결과",
    max_student_turns: 2,
    student_input_guidance: "2~8어절 또는 짧은 한 문장.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness", "connector_relation"],
    reference_flow: "AI:도시에서 생활하면 교통과 편의시설을 이용하기 편해요. | AI:반면에 | 학생:생활비가 비싸다는 단점도 있어요. | AI:따라서 | 학생:자신의 상황에 맞게 선택하는 것이 좋아요.",
    connector_sequence: ["반면에", "따라서"],
    connector_relations: ["contrast", "logical_result"],
    ai_final: "자신에게 맞는 선택을 하는 것이 중요해요.",
    sample_answers: ["시골은 조용하고 자연이 많아요", "생활이 조금 불편할 때도 있어요", "신중하게 결정해요"],
  },
  {
    scenario_id: "A006",
    language: "korean",
    level: "advanced",
    mode: "connector_sentence_chain",
    kind: "connector",
    topic: "health",
    start: "규칙적으로 운동하면 체력을 유지하는 데 도움이 돼요.",
    scene_goal: "장점을 추가하고 그에 따른 결론을 말한다.",
    learning_goal: "게다가=추가, 그러므로=결론",
    max_student_turns: 2,
    student_input_guidance: "2~8어절 또는 짧은 한 문장.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness", "connector_relation"],
    reference_flow: "AI:규칙적으로 운동하면 체력을 유지하는 데 도움이 돼요. | AI:게다가 | 학생:스트레스를 줄이는 데도 효과가 있어요. | AI:그러므로 | 학생:꾸준히 운동하는 습관이 중요해요.",
    connector_sequence: ["게다가", "그러므로"],
    connector_relations: ["addition", "logical_result"],
    ai_final: "꾸준히 운동하는 습관이 필요해요.",
    sample_answers: ["기분도 훨씬 좋아져요", "스트레스도 줄어들어요", "꾸준히 운동하려고 해요"],
  },
  {
    scenario_id: "A007",
    language: "korean",
    level: "advanced",
    mode: "connector_sentence_chain",
    kind: "connector",
    topic: "travel",
    start: "여행을 떠나기 전에 기본적인 일정을 준비해 두는 것이 좋아요.",
    scene_goal: "계획의 한계를 말한 뒤에도 필요한 행동을 이어 말한다.",
    learning_goal: "그러나=대조, 그래도=양보 후 지속",
    max_student_turns: 2,
    student_input_guidance: "2~8어절 또는 짧은 한 문장.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness", "connector_relation"],
    reference_flow: "AI:여행을 떠나기 전에 기본적인 일정을 준비해 두는 것이 좋아요. | AI:그러나 | 학생:모든 일이 계획대로 되지는 않아요. | AI:그래도 | 학생:숙소와 교통편 정도는 미리 확인하는 게 좋아요.",
    connector_sequence: ["그러나", "그래도"],
    connector_relations: ["contrast", "concession"],
    ai_final: "기본적인 준비는 해두는 게 좋아요.",
    sample_answers: ["미리 숙소를 예약하면 편해요", "모든 일이 계획대로 되지는 않아요", "숙소와 교통편은 미리 확인해요"],
  },
  {
    scenario_id: "A008",
    language: "korean",
    level: "advanced",
    mode: "connector_sentence_chain",
    kind: "connector",
    topic: "technology",
    start: "온라인 수업은 시간과 장소에 비교적 자유롭게 참여할 수 있어요.",
    scene_goal: "다른 측면을 제시한 뒤 해결책이나 결론을 이어 말한다.",
    learning_goal: "한편=다른 측면, 따라서=결론",
    max_student_turns: 2,
    student_input_guidance: "2~8어절 또는 짧은 한 문장.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness", "connector_relation"],
    reference_flow: "AI:온라인 수업은 시간과 장소에 비교적 자유롭게 참여할 수 있어요. | AI:한편 | 학생:혼자 집중해야 해서 어려울 때도 있어요. | AI:따라서 | 학생:스스로 학습 시간을 관리하는 습관이 필요해요.",
    connector_sequence: ["한편", "따라서"],
    connector_relations: ["another_aspect", "logical_result"],
    ai_final: "스스로 학습 시간을 관리하는 습관이 필요해요.",
    sample_answers: ["언제 어디서든 들을 수 있어요", "혼자 집중해야 해서 어려울 때도 있어요", "스스로 계획을 세워요"],
  },
  {
    scenario_id: "A009",
    language: "korean",
    level: "advanced",
    mode: "connector_sentence_chain",
    kind: "connector",
    topic: "culture",
    start: "다른 나라에서 생활하면 새로운 문화와 사람들을 경험할 수 있어요.",
    scene_goal: "장점과 어려움을 비교한 뒤 긍정적인 의미를 이어 말한다.",
    learning_goal: "반면에=대조, 그럼에도 불구하고=양보",
    max_student_turns: 2,
    student_input_guidance: "2~8어절 또는 짧은 한 문장.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness", "connector_relation"],
    reference_flow: "AI:다른 나라에서 생활하면 새로운 문화와 사람들을 경험할 수 있어요. | AI:반면에 | 학생:처음에는 언어와 생활 방식 때문에 힘들 수 있어요. | AI:그럼에도 불구하고 | 학생:오래 기억에 남을 값진 경험이 될 수 있어요.",
    connector_sequence: ["반면에", "그럼에도 불구하고"],
    connector_relations: ["contrast", "concession"],
    ai_final: "오래 기억에 남을 값진 경험이 될 거예요.",
    sample_answers: ["세상이 넓다는 걸 느껴요", "처음엔 언어 때문에 힘들어요", "조금씩 적응해 나가요"],
  },
  {
    scenario_id: "A010",
    language: "korean",
    level: "advanced",
    mode: "connector_sentence_chain",
    kind: "connector",
    topic: "environment",
    start: "환경을 보호하려면 일회용품 사용을 줄이는 노력이 필요해요.",
    scene_goal: "필요성의 이유를 설명하고 실천 방향으로 결론을 이어 간다.",
    learning_goal: "왜냐하면=이유, 그러므로=결론",
    max_student_turns: 2,
    student_input_guidance: "2~8어절 또는 짧은 한 문장.",
    judge_dimensions: ["spelling", "particle", "ending", "word_order", "context", "naturalness", "connector_relation"],
    reference_flow: "AI:환경을 보호하려면 일회용품 사용을 줄이는 노력이 필요해요. | AI:왜냐하면 | 학생:사용한 뒤 바로 버려지는 쓰레기가 너무 많기 때문이에요. | AI:그러므로 | 학생:재사용할 수 있는 물건을 선택하는 것이 좋아요.",
    connector_sequence: ["왜냐하면", "그러므로"],
    connector_relations: ["reason", "logical_result"],
    ai_final: "재사용 가능한 물건을 선택하는 것이 좋아요.",
    sample_answers: ["쓰레기가 정말 많이 생기거든요", "사용 뒤 바로 버려지기 때문이에요", "조심해서 쓰레기를 줄여요"],
  },
];

const ALL: SentenceChainScenario[] = [...INTERMEDIATE, ...ADVANCED];

const ENABLED = true;

export function isSentenceChainPilotEnabled(): boolean {
  return ENABLED;
}

export function getScenariosByDifficulty(difficulty: string): SentenceChainScenario[] {
  const d = String(difficulty || "").toLowerCase();
  if (d !== "intermediate" && d !== "advanced") return [];
  return ALL.filter((s) => s.level === d);
}

export function getScenarioById(id: string): SentenceChainScenario | null {
  const sid = String(id || "").trim();
  if (!sid) return null;
  return ALL.find((s) => s.scenario_id === sid) || null;
}

// 학생에게 노출 가능한 공개 DTO(reference_flow / scene_goal 제외, 사전 저작 AI 조각 포함).
export function toPublicScenarioDTO(s: SentenceChainScenario) {
  return {
    scenario_id: s.scenario_id,
    level: s.level,
    mode: s.mode,
    kind: s.kind,
    topic: s.topic,
    start: s.start,
    learning_goal: s.learning_goal,
    max_student_turns: s.max_student_turns,
    student_input_guidance: s.student_input_guidance,
    connector_sequence: s.connector_sequence || null,
    connector_relations: s.connector_relations || null,
    ai_after_student_1: s.ai_after_student_1 || null,
    ai_after_student_2: s.ai_after_student_2 || null,
    ai_final: s.ai_final || null,
    sample_answers: Array.isArray(s.sample_answers) ? s.sample_answers : [],
  };
}

export const SENTENCE_CHAIN_PILOT_TOTAL = ALL.length; // 20
export const SENTENCE_CHAIN_INTERMEDIATE_COUNT = INTERMEDIATE.length; // 10
export const SENTENCE_CHAIN_ADVANCED_COUNT = ADVANCED.length; // 10