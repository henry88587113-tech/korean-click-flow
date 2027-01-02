import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import MiniRoomStage from "@/components/miniroom/MiniRoomStage";
import MiniSeoulInstallButton from "@/components/pwa/MiniSeoulInstallButton";
import DoorTransition, { DOOR_FX_MS } from "@/components/miniroom/DoorTransition";
import MiniRoomShopSheet from "@/components/miniroom/MiniRoomShopSheet";
import MiniRoomEarnSheet from "@/components/miniroom/MiniRoomEarnSheet";
import MiniRoomQuizSheet from "@/components/miniroom/MiniRoomQuizSheet";
import MiniRoomGuestbookSheet from "@/components/miniroom/MiniRoomGuestbookSheet";
import MiniRoomFriendsSheet from "@/components/miniroom/MiniRoomFriendsSheet";
import MiniRoomMessageSheet from "@/components/miniroom/MiniRoomMessageSheet";
import {
  MINIROOM_FRIEND_MAP,
  MINIROOM_FRIENDS,
  MINIROOM_OWN_BASE,
  MINIROOM_OWN_GUEST_SEEDS,
  MINIROOM_PET_MAP,
  MINIROOM_PROP_MAP,
  MINIROOM_ROOMS,
  MINIROOM_ROOM_MAP,
  MINIROOM_ROOMTAB_KEY,
} from "@/data/miniroomData";
import {
  QUIZ_REWARD,
  addCheer,
  addGuestbookEntry,
  answerQuiz,
  bringPropToFront,
  buyProp,
  cheerCountFor,
  claimAttendance,
  dayKey,
  defaultState,
  guestbookEntriesFor,
  levelFor,
  loadMiniroomState,
  moveProp,
  placedForRoom,
  quizStatus,
  saveMiniroomState,
  setMiniroomChar,
  setMiniroomMessage,
  sliceChars,
  togglePlacement,
} from "@/lib/miniroom";
import { shareLink } from "@/components/SiteShareButton";
import {
  celebrateMiniroomBuy,
  celebrateMiniroomCheer,
  celebrateMiniroomLevelUp,
  celebrateMiniroomQuiz,
} from "@/lib/confetti";
import { isMiniroomSoundOn, playSfx, setMiniroomSoundOn } from "@/lib/miniroomSfx";

// 🍚 싸이월드 레트로 픽셀 미니룸 (v1.3.0 · 2027-01-02 · 미니 서울 (Mini Seoul))
//   · #/miniroom        = 내 방(무료 체험 방) — 꾸미기 · 소품 상점 · 방명록 · 미니 퀴즈 · 친구 방 · 🐶 동행 강아지
//   · #/miniroom/:id    = 친구 방 구경(읽기 전용) + 방명록·응원 + [🎮 나도 내 방 만들기 · 무료] 바이럴 루프
//   · 100% 무료 · 현금 결제 0 · 이 기기(localStorage)에만 저장 · 공개 명단은 전부 익명 표기(개인정보 0)
//   · 쌀알 🍚은 방 꾸미기·뱃지 전용 무료 포인트이며 현금·상품권으로 전환되지 않는다.
//   · v1.1.96 🚶 미니미 자동 산책·터치 이동(도착 흔들흔들 + 발먼지) · 소품 디테일(라면 김·시바 Zzz/숨쉬기·조명 glow·화분 살랑·태극기 팔랑)
//   · v1.1.98 🚶 진짜 걷기 스프라이트(앞·뒤·왼·오른 × 걷기 4프레임 · 다리·팔 교대) + 발밑 접지 그림자 + y 깊이 정렬 + 원근 스케일 + 🚪 문 페이드·확대 전환

const MINIROOM_CSS = `
@keyframes kcfMrBreathe { 0%,100% { transform: scale(1, 1); } 50% { transform: scale(1.012, 1.02); } }
.kcf-mr-breathe { animation: kcfMrBreathe 2.6s ease-in-out infinite; transform-origin: 50% 100%; }
@keyframes kcfMrJump { 0% { transform: translateY(0) scale(1); } 22% { transform: translateY(-15%) scale(1.06, 0.94); } 48% { transform: translateY(0) scale(0.96, 1.05); } 68% { transform: translateY(-7%) scale(1.02, 0.98); } 100% { transform: translateY(0) scale(1); } }
.kcf-mr-jump { animation: kcfMrJump 0.8s ease-out 1; transform-origin: 50% 100%; }
/* v1.1.98 걷기는 통째로 흔드는 대신 스프라이트 4프레임이 실제로 다리를 번갈아 디딘다 — .kcf-mr-walk 는 상태 표시용 */
.kcf-mr-walk .kcf-mr-sprite { will-change: background-position; }
@keyframes kcfMrWiggle { 0%, 100% { transform: rotate(0deg) scale(1); } 20% { transform: rotate(-6deg) scale(1.03); } 45% { transform: rotate(6deg) scale(1.03); } 70% { transform: rotate(-3deg) scale(1.01); } }
.kcf-mr-wiggle { animation: kcfMrWiggle 0.62s ease-in-out 1; transform-origin: 50% 100%; }
@keyframes kcfMrPuff { 0% { transform: translate(0, 0) scale(0.5); opacity: 0.95; } 100% { transform: translate(var(--px, 0px), 10px) scale(1.8); opacity: 0; } }
.kcf-mr-puff { position: absolute; bottom: 0; width: 9px; height: 9px; border-radius: 9999px; background: radial-gradient(circle, rgba(255,255,255,0.95), rgba(232,214,186,0.65) 60%, rgba(232,214,186,0) 72%); animation: kcfMrPuff 0.75s ease-out forwards; opacity: 0; }
@keyframes kcfMrGreet { 0% { transform: translate(-50%, 4px) scale(0.6); opacity: 0; } 18% { transform: translate(-50%, -6px) scale(1.08); opacity: 1; } 75% { opacity: 1; } 100% { transform: translate(-50%, -22px) scale(1); opacity: 0; } }
.kcf-mr-greet { position: absolute; left: 50%; top: -16px; transform: translate(-50%, 0); padding: 1px 7px; border-radius: 9999px; border: 2px solid #fcd34d; background: #fff; color: #78350f; font-size: 11px; font-weight: 900; line-height: 1.35; white-space: nowrap; pointer-events: none; animation: kcfMrGreet 1.05s ease-out forwards; }
@keyframes kcfMrSteam { 0% { transform: translateY(12%) translateX(0) scale(0.55); opacity: 0; } 22% { opacity: 0.85; } 100% { transform: translateY(-100%) translateX(var(--drift, 5px)) scale(1.3); opacity: 0; } }
.kcf-mr-steam-wrap { position: absolute; pointer-events: none; left: 27%; top: -34%; width: 44%; height: 58%; }
.kcf-mr-steam { position: absolute; bottom: 0; width: 16%; height: 78%; border-radius: 9999px; background: linear-gradient(to top, rgba(255,255,255,0.15), rgba(255,255,255,0.92)); filter: blur(0.6px); animation: kcfMrSteam 2.6s ease-in infinite; opacity: 0; }
@keyframes kcfMrZzz { 0% { transform: translate(0, 0) rotate(-10deg) scale(0.55); opacity: 0; } 25% { opacity: 1; } 100% { transform: translate(18px, -120%) rotate(12deg) scale(1.2); opacity: 0; } }
.kcf-mr-zzz-wrap { position: absolute; pointer-events: none; left: 34%; top: -30%; width: 44%; height: 34%; }
.kcf-mr-zzz { position: absolute; bottom: 0; color: #6b8afd; font-weight: 900; line-height: 1; text-shadow: 0 1px 0 #fff, 0 0 3px rgba(255,255,255,0.9); animation: kcfMrZzz 3.2s ease-out infinite; opacity: 0; }
@keyframes kcfMrGlow { 0%, 100% { opacity: 0.4; transform: translate(-50%, -50%) scale(0.9); } 50% { opacity: 0.95; transform: translate(-50%, -50%) scale(1.12); } }
.kcf-mr-glow { position: absolute; pointer-events: none; width: 125%; aspect-ratio: 1 / 1; border-radius: 9999px; background: radial-gradient(circle, rgba(255,214,102,0.62) 0%, rgba(255,214,102,0.26) 40%, rgba(255,214,102,0) 70%); animation: kcfMrGlow 3.4s ease-in-out infinite; }
@keyframes kcfMrSway { 0%, 100% { transform: rotate(0deg); } 25% { transform: rotate(-2deg); } 75% { transform: rotate(2deg); } }
.kcf-mr-sway { animation: kcfMrSway 4.6s ease-in-out infinite; transform-origin: 50% 92%; }
@keyframes kcfMrWave { 0%, 100% { transform: rotate(0deg) skewX(0deg); } 50% { transform: rotate(-1.4deg) skewX(-2.4deg); } }
.kcf-mr-wave { animation: kcfMrWave 2.9s ease-in-out infinite; transform-origin: 24% 92%; }
@keyframes kcfMrShiba { 0%, 100% { transform: translateY(0) scale(1, 1); } 50% { transform: translateY(-1.2%) scale(1.012, 0.975); } }
.kcf-mr-shiba { animation: kcfMrShiba 3.4s ease-in-out infinite; transform-origin: 50% 90%; }
@keyframes kcfMrPopIn { 0% { transform: translate(-50%, -100%) scale(0.4); opacity: 0; } 60% { transform: translate(-50%, -100%) scale(1.16); opacity: 1; } 82% { transform: translate(-50%, -100%) scale(0.95); } 100% { transform: translate(-50%, -100%) scale(1); } }
.kcf-mr-popin { animation: kcfMrPopIn 0.55s ease-out 1; }
@keyframes kcfMrPetal { 0% { transform: translate(0, -10%) rotate(0deg); opacity: 0; } 10% { opacity: 0.95; } 100% { transform: translate(-30px, 135px) rotate(280deg); opacity: 0; } }
.kcf-mr-petal { position: absolute; top: -10%; border-radius: 70% 30% 70% 30%; background: linear-gradient(135deg, #fbcfe8, #f9a8d4); animation-name: kcfMrPetal; animation-timing-function: linear; animation-iteration-count: infinite; opacity: 0; }
@keyframes kcfMrHeart { 0% { transform: translate(-50%, 0) scale(0.5); opacity: 0; } 20% { opacity: 1; } 100% { transform: translate(calc(-50% + var(--dx, 0px)), -44px) scale(1.15); opacity: 0; } }
.kcf-mr-heart { position: absolute; top: -6px; transform: translate(-50%, 0); animation: kcfMrHeart 1s ease-out forwards; opacity: 0; pointer-events: none; }
@keyframes kcfMrShake { 0%,100% { transform: scale(1); } 35% { transform: scale(1.045); } 65% { transform: scale(0.985); } }
.kcf-mr-shake { animation: kcfMrShake 0.45s ease-out 1; }
@keyframes kcfMrPop { 0% { transform: translate(-50%, -50%) scale(0.4); opacity: 0; } 35% { transform: translate(-50%, -50%) scale(1.18); opacity: 1; } 70% { transform: translate(-50%, -50%) scale(0.96); } 100% { transform: translate(-50%, -50%) scale(1); opacity: 1; } }
.kcf-mr-pop { animation: kcfMrPop 0.5s ease-out 1 both; }
@keyframes kcfMrPrompt { 0%, 100% { transform: translate(-50%, 0) scale(1); } 50% { transform: translate(-50%, -3px) scale(1.05); } }
.kcf-mr-prompt { animation: kcfMrPrompt 0.95s ease-in-out infinite; }
@keyframes kcfMrDoorGlow { 0%, 100% { opacity: 0.35; } 50% { opacity: 1; } }
.kcf-mr-door-glow { animation: kcfMrDoorGlow 0.95s ease-in-out infinite; }
@keyframes kcfMrLeak { 0%, 100% { opacity: 0.3; transform: translateX(-50%) scaleX(0.92); } 50% { opacity: 0.7; transform: translateX(-50%) scaleX(1.08); } }
/* v1.1.98 걷기 스프라이트(5열×4행 배경 시트) · 발밑 타원형 접지 그림자 · 문틈 발광 힌트 */
.kcf-mr-sprite { background-size: 500% 400%; background-position: 0% 0%; background-repeat: no-repeat; aspect-ratio: 32 / 46; image-rendering: pixelated; }
.kcf-mr-shadow { position: absolute; border-radius: 9999px; pointer-events: none; background: radial-gradient(ellipse at center, rgba(74,52,34,0.36) 0%, rgba(74,52,34,0.22) 44%, rgba(74,52,34,0) 72%); transform: translateX(-50%) scaleX(1); transform-origin: 50% 50%; will-change: transform; }
.kcf-mr-door-leak { border-radius: 9999px; background: radial-gradient(ellipse at center, rgba(255,226,130,0.85) 0%, rgba(255,214,102,0.35) 45%, rgba(255,214,102,0) 72%); filter: blur(1.5px); animation: kcfMrLeak 2.6s ease-in-out infinite; opacity: 0.35; }
.kcf-mr-door-leak.is-near { opacity: 0.9; animation-duration: 1.1s; }
/* v1.3.0 🐶 강아지 인사 「멍! 💛」 팝업 */
@keyframes kcfPetPop { 0% { transform: translate(-50%, 0) scale(0.6); opacity: 0; } 18% { transform: translate(-50%, -8px) scale(1.12); opacity: 1; } 75% { opacity: 1; } 100% { transform: translate(-50%, -30px) scale(1); opacity: 0; } }
.kcf-pet-pop { position: absolute; left: 50%; top: -10px; transform: translate(-50%, 0); padding: 1px 8px; border-radius: 9999px; border: 2px solid #f9a8d4; background: #fff; color: #be185d; font-size: 11px; font-weight: 900; line-height: 1.4; white-space: nowrap; pointer-events: none; animation: kcfPetPop 1.05s ease-out forwards; z-index: 9000; }
@media (prefers-reduced-motion: reduce) {
  .kcf-mr-breathe, .kcf-mr-jump, .kcf-mr-walk, .kcf-mr-wiggle, .kcf-mr-puff, .kcf-mr-greet, .kcf-mr-steam, .kcf-mr-zzz, .kcf-mr-glow, .kcf-mr-sway, .kcf-mr-wave, .kcf-mr-shiba, .kcf-mr-popin, .kcf-mr-petal, .kcf-mr-heart, .kcf-mr-shake, .kcf-mr-pop, .kcf-mr-prompt, .kcf-mr-door-glow, .kcf-mr-door-leak, .kcf-pet-pop { animation: none !important; }
  .kcf-mr-petal, .kcf-mr-heart, .kcf-mr-puff, .kcf-mr-greet, .kcf-mr-steam, .kcf-mr-zzz, .kcf-pet-pop { display: none !important; }
}
`;

export default function MiniRoomPage() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  // 🚪 v1.1.98 — 타운 현관문으로 막 들어왔으면 문 안쪽에서 스폰 + 도착 페이드
  const fromTown = !roomId && Boolean(location.state && location.state.fromDoor === "town");
  const friend = roomId ? MINIROOM_FRIEND_MAP[roomId] : null;
  const isOwn = !roomId;
  const notFound = Boolean(roomId) && !friend;
  const roomKey = isOwn ? "me" : (friend ? friend.id : "me");
  const today = useMemo(() => dayKey(), []);

  const [state, setState] = useState(() => defaultState());
  const [ready, setReady] = useState(false);
  const [sheet, setSheet] = useState(null); // null | shop | earn | quiz | guestbook | friends | message
  const [selectedId, setSelectedId] = useState(null);
  const [toast, setToast] = useState(null);
  const [celebrate, setCelebrate] = useState(null); // { text, sub }
  const [charHappy, setCharHappy] = useState(0);
  const [freshId, setFreshId] = useState(null);
  const [soundOn, setSoundOn] = useState(true);
  // 🏠 v2.0.0 내 방 3개 — 1층 거실 · 2층 침실 · 옥상 테라스 (고른 방은 이 기기에 기억한다)
  const [roomTab, setRoomTab] = useState(() => {
    try {
      const saved = typeof window !== "undefined" ? window.localStorage.getItem(MINIROOM_ROOMTAB_KEY) : null;
      return MINIROOM_ROOM_MAP[saved] ? saved : "living";
    } catch {
      return "living";
    }
  });
  const [doorFx, setDoorFx] = useState(fromTown ? { phase: "in", emoji: "🚪", label: "내 미니룸" } : null);
  const toastTimer = useRef(null);
  const happyTimer = useRef(null);
  const freshTimer = useRef(null);

  useEffect(() => {
    setState(loadMiniroomState());
    setSoundOn(isMiniroomSoundOn());
    setReady(true);
  }, []);

  // 🚪 문으로 막 들어왔을 때: 도착 페이드가 끝나면 오버레이를 치운다
  useEffect(() => {
    if (!fromTown) return undefined;
    const t = setTimeout(() => setDoorFx(null), DOOR_FX_MS + 60);
    return () => clearTimeout(t);
  }, [fromTown]);

  useEffect(() => {
    if (ready) saveMiniroomState(state);
  }, [state, ready]);

  // 방을 옮기면 선택 해제
  useEffect(() => {
    setSelectedId(null);
  }, [roomId]);

  useEffect(() => {
    if (!toast) return undefined;
    toastTimer.current = setTimeout(() => setToast(null), 2300);
    return () => clearTimeout(toastTimer.current);
  }, [toast]);

  // 🏠 v2.0.0 고른 방 기억 — 새로고침해도 그 방에서 이어진다
  useEffect(() => {
    try {
      if (typeof window !== "undefined") window.localStorage.setItem(MINIROOM_ROOMTAB_KEY, roomTab);
    } catch {
      /* noop */
    }
  }, [roomTab]);

  useEffect(() => {
    if (!celebrate) return undefined;
    const t = setTimeout(() => setCelebrate(null), 1500);
    return () => clearTimeout(t);
  }, [celebrate]);

  useEffect(() => {
    if (!freshId) return undefined;
    freshTimer.current = setTimeout(() => setFreshId(null), 700);
    return () => clearTimeout(freshTimer.current);
  }, [freshId]);

  useEffect(
    () => () => {
      if (happyTimer.current) clearTimeout(happyTimer.current);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (freshTimer.current) clearTimeout(freshTimer.current);
    },
    [],
  );

  const sfx = (kind, force = false) => playSfx(kind, force);
  const showToast = (msg) => setToast(msg);

  // ── 화면에 보여 줄 값 (내 방 = 체험 방 / 친구 방 = 읽기 전용) ──────────────
  const rice = isOwn ? state.rice : (friend ? friend.rice : state.rice);
  const level = levelFor(isOwn ? state.lifetime : (friend ? friend.rice : state.lifetime));
  const todayCount = isOwn ? MINIROOM_OWN_BASE.today : (friend ? friend.today : 0);
  const totalCount = isOwn ? MINIROOM_OWN_BASE.total : (friend ? friend.total : 0);
  const placed = isOwn ? placedForRoom(state, roomTab) : (friend ? friend.placed : []);
  const char = isOwn ? state.char : (friend ? friend.char : "char-hanbok");
  const message = isOwn ? state.message : (friend ? friend.message : "");
  const qStat = quizStatus(state, today);
  const attendedToday = state.lastAttendDay === today;
  const activePetDef = isOwn && state.activePet && Array.isArray(state.pets) && state.pets.includes(state.activePet) ? MINIROOM_PET_MAP[state.activePet] || null : null;
  const selectedDef = selectedId ? MINIROOM_PROP_MAP[selectedId] : null;
  const roomDef = MINIROOM_ROOM_MAP[roomTab] || MINIROOM_ROOMS[0];
  const switchRoom = (id) => {
    if (!MINIROOM_ROOM_MAP[id] || id === roomTab) return;
    sfx("tap");
    setSelectedId(null);
    setRoomTab(id);
  };
  const pageTitle = isOwn ? "🍚 내 픽셀 미니룸" : (friend ? `${friend.name} ${friend.flag}의 미니룸` : "미니룸");

  const guestEntries = useMemo(() => {
    if (isOwn) {
      const mine = Array.isArray(state.guestbooks.me) ? state.guestbooks.me : [];
      return [...mine, ...MINIROOM_OWN_GUEST_SEEDS.map((s, i) => ({ ...s, key: `own-seed-${i}` }))];
    }
    if (!friend) return [];
    return guestbookEntriesFor(state, friend.id, friend.guestSeeds);
  }, [state, isOwn, friend]);

  const cheerCount = isOwn
    ? cheerCountFor(state, "me", MINIROOM_OWN_BASE.cheers)
    : (friend ? cheerCountFor(state, friend.id, friend.cheers) : 0);

  // ── 레벨 업 감지 — 레벨이 오르면 팡파레 + 폭죽 + 토스트 ───────────────────
  const commitWithLevel = (next, prev) => {
    const beforeLv = levelFor(prev.lifetime).level;
    const afterLv = levelFor(next.lifetime);
    setState(next);
    if (afterLv.level > beforeLv) {
      showToast(`🎉 레벨 업! Lv.${afterLv.level} ${afterLv.name}`);
      setCelebrate({ text: `Lv.${afterLv.level} ${afterLv.name} 🎉`, sub: "한국어 지식 레벨 업!" });
      celebrateMiniroomLevelUp();
      sfx("levelup");
      return true;
    }
    return false;
  };

  // ── 손가락/마우스 소품 조작 ────────────────────────────────────────────
  const onSelectProp = (id) => {
    setSelectedId(id);
  };
  const onMoveProp = (id, x, y) => {
    setState((s) => moveProp(s, id, x, y, roomTab));
  };
  const onClearSelect = () => setSelectedId(null);
  const onBringFront = () => {
    if (!selectedId) return;
    setState((s) => bringPropToFront(s, selectedId, roomTab));
    sfx("pop");
    showToast("맨 앞으로 가져왔어요!");
    setSelectedId(null);
  };
  const onRemoveSelected = () => {
    if (!selectedId) return;
    const r = togglePlacement(state, selectedId, roomTab);
    if (r.ok) setState(r.state);
    sfx("tap");
    showToast("방에서 뺐어요 (상점에서 다시 놓을 수 있어요)");
    setSelectedId(null);
  };

  // ── 🛍️ 소품 상점 ──────────────────────────────────────────────────────
  const onBuy = (propId) => {
    const prop = MINIROOM_PROP_MAP[propId];
    const r = buyProp(state, propId);
    if (r.ok) {
      setState(r.state);
      setFreshId(propId);
      showToast(`${prop.emoji} ${prop.name} 구매 완료! 방에 놓았어요`);
      celebrateMiniroomBuy();
      sfx("coin");
      sfx("pop");
    } else if (r.reason === "poor") {
      sfx("wrong");
      showToast("쌀알이 부족해요! ⚡ 1문제 풀고 +10🍚 받아 보세요");
    } else if (r.reason === "owned") {
      showToast("이미 가지고 있어요!");
    }
  };
  const onTogglePlace = (propId) => {
    const prop = MINIROOM_PROP_MAP[propId];
    const r = togglePlacement(state, propId, roomTab);
    if (!r.ok) return;
    setState(r.state);
    if (r.placed) setFreshId(propId);
    sfx(r.placed ? "pop" : "tap");
    showToast(r.placed ? `${prop.emoji} ${prop.name} 방에 놓았어요!` : `${prop.emoji} ${prop.name} 방에서 뺐어요`);
  };

  // ── ⚡ 미니 퀴즈 · 📅 출석 ────────────────────────────────────────────
  const onQuizCorrect = () => {
    const r = answerQuiz(state, today);
    if (!r.ok) return r;
    const leveled = commitWithLevel(r.state, state);
    setCelebrate({ text: `+${r.reward}🍚`, sub: "정답! 한국어 지식 +10" });
    celebrateMiniroomQuiz();
    if (!leveled) sfx("coin");
    return r;
  };
  const onAttend = () => {
    const r = claimAttendance(state, today);
    if (!r.ok) {
      sfx("tap");
      showToast("오늘은 이미 출석했어요! 내일 또 만나요 😊");
      return r;
    }
    const leveled = commitWithLevel(r.state, state);
    setCelebrate({
      text: `+${r.bonus}🍚`,
      sub: r.streakBonus ? `🔥 연속 ${r.streak}일 출석 보너스!` : `📅 오늘 출석 완료! 🔥 연속 ${r.streak}일`,
    });
    celebrateMiniroomQuiz();
    if (!leveled) sfx("coin");
    showToast(`출석 완료! +${r.bonus}🍚 (연속 ${r.streak}일)`);
    return r;
  };

  // ── 💌 방명록 · 👏 응원 ───────────────────────────────────────────────
  const onCheer = () => {
    const r = addCheer(state, roomKey);
    setState(r.state);
    sfx("clap");
    celebrateMiniroomCheer();
    showToast("👏 박수! 응원이 전해졌어요!");
    setCharHappy(Date.now());
    if (happyTimer.current) clearTimeout(happyTimer.current);
    happyTimer.current = setTimeout(() => setCharHappy(0), 1050);
  };
  const onAddGuest = (text) => {
    const r = addGuestbookEntry(state, roomKey, text, "나");
    if (r.ok) {
      setState(r.state);
      sfx("pop");
      showToast("방명록을 남겼어요! 💌");
    } else {
      sfx("wrong");
      showToast("한 글자라도 적어 주세요!");
    }
    return r;
  };

  // ── 💬 말풍선 · 미니미 ─────────────────────────────────────────────────
  const onSaveMessage = (text) => {
    const clean = sliceChars(text, 20);
    if (!clean) {
      sfx("wrong");
      showToast("한 글자라도 적어 주세요!");
      return;
    }
    setState((s) => setMiniroomMessage(s, clean));
    setSheet(null);
    sfx("pop");
    showToast("오늘의 한마디를 바꿨어요! 💬");
  };
  const onSaveChar = (c) => {
    setState((s) => setMiniroomChar(s, c));
    sfx("pop");
    showToast(c === "char-hoodie" ? "후드티 미니미로 바꿨어요!" : "한복 미니미로 바꿨어요!");
  };
  const onCharTap = () => {
    setCharHappy(Date.now());
    sfx("heart");
    if (happyTimer.current) clearTimeout(happyTimer.current);
    happyTimer.current = setTimeout(() => setCharHappy(0), 1050);
  };

  // ── 🔗 공유 · 🔊 효과음 토글 ────────────────────────────────────────────
  const onShare = async () => {
    sfx("tap");
    const url = `${window.location.origin}${window.location.pathname}#/miniroom${isOwn ? "" : `/${roomId}`}`;
    const res = await shareLink({
      title: `${pageTitle} · 말문클릭 픽셀 미니룸`,
      text: isOwn ? "내 픽셀 미니룸에 놀러 오세요! 🍚" : `${friend ? friend.name : "친구"}의 픽셀 미니룸에 놀러 오세요! 🍚`,
      url,
    });
    if (res === "shared") showToast("공유했어요!");
    else if (res === "copied") showToast("링크를 복사했어요! 🔗");
    else if (res === "failed") showToast("주소를 복사하지 못했어요. 주소창의 링크를 복사해 주세요.");
  };
  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setMiniroomSoundOn(next);
    if (next) playSfx("tap", true);
    showToast(next ? "🔊 효과음 켬" : "🔇 효과음 끔");
  };

  const openSheet = (name) => {
    sfx("tap");
    setSheet((cur) => (cur === name ? null : name));
  };

  // 🚪 v1.1.97 현관문 포털 — 문을 누르거나 문 앞에서 [🚪 마을로 나가기]를 누르면 미니 서울 (Mini Seoul)로!
  //   · v1.1.98 문 전환: 0.34초 부드럽게 확대·페이드된 뒤 이동하고, 도착한 마을이 0.36초 동안 드러난다
  const goTown = () => {
    if (doorFx) return;
    sfx("door");
    setDoorFx({ phase: "out", emoji: "🏙️", label: "미니 서울 (Mini Seoul)" });
    setTimeout(() => {
      navigate("/town", { state: { fromDoor: "miniroom" } });
    }, DOOR_FX_MS);
  };
  // 미니룸 무대 기준 % — 오른쪽 벽 아래 바닥 가장자리에 붙은 현관문(84, 65.5) · 반경 11% 안에 오면 펄스 버튼
  const townDoor = isOwn
    ? {
        x: 84,
        y: 65.5,
        r: 11,
        emoji: "🚪",
        label: "마을로 나가기",
        testId: "miniroom-door",
        box: { left: 77.5, top: 40.5, w: 13, h: 25 },
        onEnter: goTown,
      }
    : null;

  // ── 없는 방 ────────────────────────────────────────────────────────────
  if (notFound) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-sky-50 via-amber-50 to-rose-50">
        <style>{MINIROOM_CSS}</style>
        <div className="mx-auto flex max-w-[480px] flex-col items-center px-4 py-20 text-center">
          <p className="text-[56px]" aria-hidden="true">🏠</p>
          <h1 className="mt-2 break-keep text-xl font-black text-slate-800">앗, 이 미니룸을 찾을 수 없어요!</h1>
          <p className="mt-1 break-keep text-[13px] font-bold text-slate-500">주소가 바뀌었거나 아직 없는 방이에요.</p>
          <Link
            to="/miniroom"
            data-testid="miniroom-notfound-own"
            className="mt-5 flex min-h-[56px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 px-4 text-[17px] font-black text-amber-950 shadow-sm active:scale-[0.98]"
          >
            🍚 내 픽셀 미니룸 가기
          </Link>
          <Link to="/" className="mt-2 inline-flex min-h-[48px] items-center justify-center px-4 text-[14px] font-black text-slate-500">
            ← 말문클릭 홈
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50 via-amber-50 to-rose-50" data-testid="miniroom-page" data-room={roomKey}>
      <style>{MINIROOM_CSS}</style>

      {/* ── 상단 바: TODAY | TOTAL · 쌀알 · 🔊/🔇 · 제목 · 공유 · 레벨 게이지 ── */}
      <header className="sticky top-0 z-30 border-b border-amber-100 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-[520px] px-3 pb-2 pt-2">
          <div className="flex items-center justify-between gap-1.5">
            <Link
              to="/"
              data-testid="miniroom-home-link"
              className="inline-flex min-h-[38px] shrink-0 items-center rounded-xl px-1.5 text-[12.5px] font-black text-slate-500 hover:bg-slate-100"
            >
              ← 홈
            </Link>
            <div
              data-testid="miniroom-counter"
              className="flex items-center gap-1 rounded-lg border-2 border-slate-800 bg-slate-900 px-2 py-1.5 font-mono text-[11.5px] font-bold leading-none text-white"
            >
              <span className="text-amber-300">TODAY</span>
              <span data-testid="miniroom-today">{todayCount}</span>
              <span className="text-slate-500">|</span>
              <span className="text-sky-300">TOTAL</span>
              <span data-testid="miniroom-total">{totalCount}</span>
            </div>
            <span
              data-testid="miniroom-rice"
              className="flex shrink-0 items-center gap-1 rounded-full border-2 border-amber-300 bg-amber-50 px-2 py-1 text-[13px] font-black leading-none text-amber-900"
            >
              🍚 <span data-testid="miniroom-rice-count">{rice}</span>
            </span>
            <MiniSeoulInstallButton />
            <button
              type="button"
              data-testid="miniroom-sound-toggle"
              aria-pressed={soundOn}
              aria-label={soundOn ? "효과음 끄기" : "효과음 켜기"}
              onClick={toggleSound}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border-2 border-slate-200 bg-white text-[16px] active:scale-95"
            >
              {soundOn ? "🔊" : "🔇"}
            </button>
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2">
            <h1 data-testid="miniroom-title" className="min-w-0 truncate text-[15px] font-black text-slate-900">
              {isOwn ? (
                "🍚 내 픽셀 미니룸"
              ) : friend ? (
                <>
                  {friend.name} <span className="kcf-flag">{friend.flag}</span>의 미니룸
                </>
              ) : (
                "미니룸"
              )}
            </h1>
            <button
              type="button"
              data-testid="miniroom-share"
              onClick={onShare}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border-2 border-sky-200 bg-sky-50 px-3 text-[13px] font-black text-sky-800 active:scale-95"
            >
              🔗 공유
            </button>
          </div>

          {/* 한국어 지식 레벨 배지 + 다음 레벨까지 게이지 */}
          <div data-testid="miniroom-level" className="mt-1.5 flex items-center gap-2">
            <span
              data-testid="miniroom-level-badge"
              className="shrink-0 rounded-full border border-emerald-300 bg-gradient-to-r from-emerald-100 to-lime-100 px-2 py-1 text-[11px] font-black leading-none text-emerald-800"
            >
              {level.emoji} {level.label}
            </span>
            <div
              className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-200"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={level.pct}
              aria-label="한국어 지식 레벨 게이지"
            >
              <div
                data-testid="miniroom-level-gauge"
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-lime-400 transition-all duration-500"
                style={{ width: `${level.pct}%` }}
              />
            </div>
            <span data-testid="miniroom-level-pct" className="shrink-0 text-[10.5px] font-black leading-none text-slate-500">
              {level.isMax ? "MAX 🏆" : `${level.pct}%`}
            </span>
          </div>

          {/* 🏠 v2.0.0 내 방 3개 탭 — 1층 거실(기존) · 2층 침실 · 옥상 테라스 */}
          {isOwn ? (
            <div
              data-testid="miniroom-room-tabs"
              role="tablist"
              aria-label="내 방 고르기"
              className="mt-1.5 flex items-center gap-1 rounded-2xl border-2 border-emerald-200 bg-emerald-50/80 px-1.5 py-1"
            >
              {MINIROOM_ROOMS.map((r) => {
                const on = roomTab === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    data-testid={`miniroom-room-tab-${r.id}`}
                    aria-pressed={on}
                    onClick={() => switchRoom(r.id)}
                    className={
                      "inline-flex min-h-[34px] flex-1 shrink-0 items-center justify-center gap-0.5 whitespace-nowrap rounded-xl border-2 px-1.5 text-[11.5px] font-black leading-none active:scale-95 " +
                      (on ? "border-amber-400 bg-amber-100 text-amber-950" : "border-white bg-white text-emerald-800")
                    }
                  >
                    <span aria-hidden="true">{r.emoji}</span> {r.name}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </header>

      <main
        className={
          "mx-auto max-w-[520px] px-3 pb-10 pt-2 " +
          (doorFx ? (doorFx.phase === "out" ? "kcf-door-zoom" : "kcf-door-arrive") : "")
        }
      >
        {/* ── 가운데 픽셀 미니룸 ─────────────────────────────────────────── */}
        <MiniRoomStage
          placed={placed}
          char={char}
          message={message}
          interactive={isOwn}
          onMoveProp={onMoveProp}
          onSelectProp={onSelectProp}
          onClearSelect={onClearSelect}
          onBubbleClick={() => openSheet("message")}
          onCharTap={onCharTap}
          happyKey={charHappy}
          freshId={freshId}
          selectedId={selectedId}
          walkControls={isOwn}
          portal={townDoor}
          pet={activePetDef}
          room={roomDef}
          spawnAt={fromTown ? { x: 82, y: 70 } : null}
          initialDir={fromTown ? "left" : "down"}
        />

        {/* 선택한 소품 조작 바 (내 방) */}
        {isOwn && selectedDef ? (
          <div
            data-testid="miniroom-prop-actions"
            className="mt-1.5 flex items-center justify-between gap-2 rounded-2xl border-2 border-amber-200 bg-amber-50 px-2.5 py-1.5"
          >
            <span className="min-w-0 truncate text-[12px] font-black text-amber-900">
              <span className={selectedDef.id === "flag" ? "kcf-flag" : ""}>{selectedDef.emoji}</span> {selectedDef.name} — 끌어서 옮겨 보세요!
            </span>
            <span className="flex shrink-0 gap-1">
              <button
                type="button"
                data-testid="prop-action-front"
                onClick={onBringFront}
                className="min-h-[36px] rounded-xl border-2 border-amber-300 bg-white px-2 text-[12px] font-black text-amber-900 active:scale-95"
              >
                ⬆️ 맨 앞으로
              </button>
              <button
                type="button"
                data-testid="prop-action-remove"
                onClick={onRemoveSelected}
                className="min-h-[36px] rounded-xl border-2 border-rose-200 bg-white px-2 text-[12px] font-black text-rose-700 active:scale-95"
              >
                🗑️ 빼기
              </button>
            </span>
          </div>
        ) : null}

        {/* ⚡ 1문제 풀고 +10🍚 · 📖 적립 방법 */}
        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            data-testid="miniroom-quiz-open"
            disabled={qStat.left <= 0}
            onClick={() => openSheet("quiz")}
            className={
              "flex min-h-[54px] min-w-0 flex-1 items-center justify-center gap-1 rounded-2xl px-2 text-[16px] font-black transition active:scale-[0.98] " +
              (qStat.left > 0
                ? "bg-gradient-to-r from-amber-400 via-orange-400 to-amber-400 text-amber-950 shadow-[0_10px_22px_-10px_rgba(251,146,60,0.95)] ring-2 ring-amber-200"
                : "cursor-default border-2 border-emerald-200 bg-emerald-50 text-[13px] text-emerald-700")
            }
          >
            {qStat.left > 0 ? (
              <span className="break-keep">⚡ 1문제 풀고 +{QUIZ_REWARD}🍚</span>
            ) : (
              <span className="break-keep">✅ 오늘 5문제 완료! 내일 또 만나요</span>
            )}
          </button>
          <button
            type="button"
            data-testid="miniroom-earn-open"
            onClick={() => openSheet("earn")}
            className="flex min-h-[54px] shrink-0 items-center justify-center rounded-2xl border-2 border-emerald-200 bg-white px-2.5 text-[13px] font-black text-emerald-800 active:scale-[0.98]"
          >
            📖 적립 방법
          </button>
        </div>

        {/* ── 하단 3개 큰 버튼 ──────────────────────────────────────────── */}
        {isOwn ? (
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            <button
              type="button"
              data-testid="miniroom-btn-shop"
              onClick={() => openSheet("shop")}
              className="flex min-h-[88px] flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-amber-300 bg-gradient-to-b from-amber-50 to-orange-100 px-1 text-center shadow-sm transition active:scale-[0.97]"
            >
              <span className="text-[28px] leading-none" aria-hidden="true">🛍️</span>
              <span className="break-keep text-[14px] font-black leading-tight text-amber-950">소품 상점</span>
            </button>
            <button
              type="button"
              data-testid="miniroom-btn-guestbook"
              onClick={() => openSheet("guestbook")}
              className="flex min-h-[88px] flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-rose-200 bg-gradient-to-b from-rose-50 to-pink-100 px-1 text-center shadow-sm transition active:scale-[0.97]"
            >
              <span className="text-[28px] leading-none" aria-hidden="true">💌</span>
              <span className="break-keep text-[14px] font-black leading-tight text-rose-950">방명록 · 응원</span>
            </button>
            <button
              type="button"
              data-testid="miniroom-btn-friends"
              onClick={() => openSheet("friends")}
              className="flex min-h-[88px] flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-sky-200 bg-gradient-to-b from-sky-50 to-cyan-100 px-1 text-center shadow-sm transition active:scale-[0.97]"
            >
              <span className="text-[28px] leading-none" aria-hidden="true">🏫</span>
              <span className="break-keep text-[14px] font-black leading-tight text-sky-950">친구 방 놀러가기</span>
            </button>
          </div>
        ) : (
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            <button
              type="button"
              data-testid="miniroom-btn-guestbook"
              onClick={() => openSheet("guestbook")}
              className="flex min-h-[88px] flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-rose-200 bg-gradient-to-b from-rose-50 to-pink-100 px-1 text-center shadow-sm transition active:scale-[0.97]"
            >
              <span className="text-[28px] leading-none" aria-hidden="true">💌</span>
              <span className="break-keep text-[14px] font-black leading-tight text-rose-950">방명록 · 응원</span>
            </button>
            <button
              type="button"
              data-testid="miniroom-btn-friends"
              onClick={() => openSheet("friends")}
              className="flex min-h-[88px] flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-sky-200 bg-gradient-to-b from-sky-50 to-cyan-100 px-1 text-center shadow-sm transition active:scale-[0.97]"
            >
              <span className="text-[28px] leading-none" aria-hidden="true">🏫</span>
              <span className="break-keep text-[14px] font-black leading-tight text-sky-950">친구 방 놀러가기</span>
            </button>
            <Link
              to="/miniroom"
              data-testid="miniroom-btn-myroom"
              className="flex min-h-[88px] flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-amber-300 bg-gradient-to-b from-amber-50 to-orange-100 px-1 text-center shadow-sm transition active:scale-[0.97]"
            >
              <span className="text-[28px] leading-none" aria-hidden="true">🏠</span>
              <span className="break-keep text-[14px] font-black leading-tight text-amber-950">내 방 꾸미기</span>
            </Link>
          </div>
        )}

        {/* ── 바이럴 루프 배너 (다른 사람 방 구경 중) ────────────────────── */}
        {!isOwn ? (
          <Link
            to="/games/hangul-roulette"
            data-testid="miniroom-viral-cta"
            className="mt-3 flex min-h-[62px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 via-green-500 to-emerald-500 px-4 text-[18px] font-black tracking-tight text-white shadow-[0_14px_30px_-12px_rgba(16,185,129,0.95)] ring-4 ring-emerald-200/70 transition hover:brightness-105 active:scale-[0.99]"
          >
            <span className="break-keep">🎮 나도 내 방 만들기 · 무료</span>
          </Link>
        ) : (
          <>
            <p className="mt-2.5 text-center text-[11.5px] font-bold text-slate-500">
              바닥을 톡 치면 미니미가 걸어가요! · 소품은 끌어다 놓기 👣
            </p>
            <p data-testid="miniroom-walk-hint" className="mt-1 break-keep text-center text-[11.5px] font-black text-amber-700">
              🕹️ 조이스틱·방향키로 걸어서 🚪 현관문으로 나가면 미니 서울 (Mini Seoul)이에요!
            </p>
            <Link
              to="/town"
              data-testid="miniroom-town-link"
              className="mx-auto mt-2 flex min-h-[44px] w-full max-w-[300px] items-center justify-center rounded-2xl border-2 border-emerald-200 bg-emerald-50 px-3 text-[13.5px] font-black text-emerald-800 active:scale-95"
            >
              🏙️ 미니 서울 (Mini Seoul) 바로 가기
            </Link>
          </>
        )}

        <p className="mt-2.5 break-keep text-center text-[10.5px] font-bold leading-relaxed text-slate-400">
          무료 체험 모드 · 이 기기에만 저장돼요 · 쌀알 🍚은 방 꾸미기·뱃지 전용 무료 포인트이며 현금·상품권으로 전환되지 않아요
        </p>
      </main>

      {/* ── 시트들 ─────────────────────────────────────────────────────── */}
      <MiniRoomShopSheet
        open={sheet === "shop"}
        onClose={() => setSheet(null)}
        rice={state.rice}
        owned={state.owned}
        placed={state.placed}
        onBuy={onBuy}
        onTogglePlace={onTogglePlace}
        onOpenEarn={() => {
          sfx("tap");
          setSheet("earn");
        }}
      />
      <MiniRoomEarnSheet
        open={sheet === "earn"}
        onClose={() => setSheet(null)}
        level={level}
        streak={state.streak}
        attendedToday={attendedToday}
        onAttend={onAttend}
        quizLeft={qStat.left}
      />
      <MiniRoomQuizSheet
        open={sheet === "quiz"}
        onClose={() => setSheet(null)}
        onCorrect={onQuizCorrect}
        quizLeft={qStat.left}
        quizCount={qStat.count}
      />
      <MiniRoomGuestbookSheet
        open={sheet === "guestbook"}
        onClose={() => setSheet(null)}
        entries={guestEntries}
        cheerCount={cheerCount}
        onCheer={onCheer}
        onAdd={onAddGuest}
      />
      <MiniRoomFriendsSheet
        open={sheet === "friends"}
        onClose={() => setSheet(null)}
        friends={MINIROOM_FRIENDS}
        currentRoomId={isOwn ? null : roomId}
      />
      {isOwn ? (
        <MiniRoomMessageSheet
          open={sheet === "message"}
          onClose={() => setSheet(null)}
          message={state.message}
          char={state.char}
          onSaveMessage={onSaveMessage}
          onSaveChar={onSaveChar}
        />
      ) : null}

      {/* ── 쌀알 적립 축하 모션 (+10🍚 팡!) ────────────────────────────── */}
      {celebrate ? (
        <div
          data-testid="miniroom-celebrate"
          aria-live="polite"
          className="kcf-mr-pop pointer-events-none fixed left-1/2 top-[20%] z-[2147483250] w-[260px] text-center"
        >
          <div className="text-[46px] font-black leading-none text-amber-500 drop-shadow-[0_3px_0_rgba(255,255,255,0.95)]">
            {celebrate.text}
          </div>
          <div className="mt-1 text-[15px] font-black text-emerald-700 drop-shadow-[0_1px_0_rgba(255,255,255,0.95)]">
            {celebrate.sub}
          </div>
        </div>
      ) : null}

      {/* ── 🚪 문 전환 연출 (페이드 + 살짝 확대) ─────────────────────────── */}
      <DoorTransition fx={doorFx} />

      {/* ── 작은 토스트 ────────────────────────────────────────────────── */}
      {toast ? (
        <div
          data-testid="miniroom-toast"
          role="status"
          className="pointer-events-none fixed bottom-24 left-1/2 z-[2147483400] max-w-[92vw] -translate-x-1/2 rounded-full bg-slate-900/90 px-4 py-2 text-center text-[13px] font-black text-white shadow-lg"
        >
          {toast}
        </div>
      ) : null}
    </div>
  );
}
