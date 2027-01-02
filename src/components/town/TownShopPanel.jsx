import React from "react";
import {
  MINIROOM_ASSET_BASE,
  MINIROOM_PETS,
  MINIROOM_PET_MAP,
  MINIROOM_PET_SNACK_PRICE,
  PROPSTORE_ITEMS,
  propstoreSellPrice,
} from "@/data/miniroomData";
import { TOWN_SAFETY_LINE } from "@/data/townData";
import { speakKorean } from "@/lib/town";
import TownExploreOverlay from "@/components/town/TownExploreOverlay";

// 🐶🛍️ v1.3.0 강아지샵 · 소품가게 상점 패널 — 9:16 풀블리드 실내 위에 뜨는 반투명 플로팅 카드
//   · 강아지샵: 말티즈·치와와 입양(🍚 쌀알) · 간식 구매/주기 · 동행 선택/해제
//   · 소품가게: 서울 머그컵·키링·강아지 모자 등 사기 & 보유 소품 되팔기(쌀알 회수 · 유저 간 거래 0 · 사행성 0)
//   · 현금·결제 UI 0 · 서버 0 · 쌀알은 무료 포인트(현금·상품권 전환 불가)
//   · 미션이 아닌 '가게' 탭에서만 보인다(미션 탭은 TownRoleplay 가 그대로 담당 — v1.2.0/v1.2.1 결과 카드·채점 유지)

function PetSpriteThumb({ pet }) {
  return (
    <span
      aria-hidden="true"
      data-testid={`petshop-thumb-${pet.id}`}
      className="kcf-pet-thumb block h-[52px] w-[36px] shrink-0 rounded-xl border-2 border-white bg-white/70 shadow-sm"
      style={{
        backgroundImage: `url(${MINIROOM_ASSET_BASE}${pet.sprite})`,
        backgroundSize: "500% 400%",
        backgroundPosition: "0% 0%",
        backgroundRepeat: "no-repeat",
        imageRendering: "pixelated",
      }}
    />
  );
}

export default function TownShopPanel({
  building,
  state,
  rice,
  note = "",
  topOffset = 108,
  safeTop = true,
  collapsed = false,
  onToggleCollapsed,
  onAdopt,
  onSetActive,
  onBuySnack,
  onFeedSnack,
  onBuyItem,
  onSellItem,
  charSprite = "sprite-hanbok.png",
  doneKeys = [],
  onExploreReward,
}) {
  const isPetshop = building.shop === "petshop";
  const pets = Array.isArray(state.pets) ? state.pets.filter((id) => MINIROOM_PET_MAP[id]) : [];
  const activePet = state.activePet && pets.includes(state.activePet) ? state.activePet : null;
  const snacks = Math.max(0, Math.floor(Number(state.petSnackCount) || 0));
  const inventory = state.inventory && typeof state.inventory === "object" ? state.inventory : {};
  const ownedTotal = Object.values(inventory).reduce((a, n) => a + Math.max(0, Math.floor(Number(n) || 0)), 0);

  return (
    <div data-testid="town-shop" data-shop={building.shop} className="pointer-events-none absolute inset-0 z-20">
      {/* 상단 벽 — 점주 말풍선 + 원형 듣기 + 버튼 접기 (기존 실내 UI와 같은 톤) */}
      <div
        data-top-offset={topOffset}
        data-safe-top={safeTop ? "1" : "0"}
        className="kcf-shop-top pointer-events-auto absolute inset-x-3"
        style={{ top: safeTop ? `calc(${topOffset}px + env(safe-area-inset-top, 0px))` : `${topOffset}px` }}
      >
        {collapsed ? (
          <div className="flex justify-end">
            {onToggleCollapsed ? (
              <button
                type="button"
                data-testid="town-overlay-collapse"
                aria-expanded={false}
                onClick={onToggleCollapsed}
                className="inline-flex min-h-[32px] items-center rounded-full border border-white/70 bg-white/80 px-3 text-[11.5px] font-black text-slate-500 shadow-[0_6px_14px_-10px_rgba(15,23,42,0.6)] backdrop-blur active:scale-95"
              >
                버튼 펼치기
              </button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <div className="kcf-shop-npc min-w-0 flex-1 rounded-[20px] border-2 border-sky-100/70 bg-[rgba(38,62,72,0.88)] px-3.5 py-2.5 shadow-[0_12px_28px_-16px_rgba(15,23,42,0.85)] backdrop-blur-[2px]">
                <p className="text-[12px] font-black leading-none text-amber-300">{building.npcName}</p>
                <p data-testid="town-shop-greet" className="mt-1.5 break-keep text-[15px] font-black leading-snug text-white">
                  {building.greet}
                </p>
              </div>
              <button
                type="button"
                data-testid="town-shop-listen"
                aria-label="점주 말 듣기"
                onClick={() => speakKorean(building.greet, 1)}
                className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full border-2 border-sky-200 bg-white/95 text-[13px] font-black text-sky-700 shadow-[0_10px_22px_-12px_rgba(15,23,42,0.7)] active:scale-95"
              >
                듣기
              </button>
            </div>
            {onToggleCollapsed ? (
              <div className="mt-1.5 flex justify-end pr-0.5">
                <button
                  type="button"
                  data-testid="town-overlay-collapse"
                  aria-expanded
                  onClick={onToggleCollapsed}
                  className="inline-flex min-h-[32px] items-center rounded-full border border-white/70 bg-white/80 px-3 text-[11.5px] font-black text-slate-500 shadow-[0_6px_14px_-10px_rgba(15,23,42,0.6)] backdrop-blur active:scale-95"
                >
                  버튼 접기
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* 🔍 v1.3.2 접기 = 자유 탐험 — 가게 그림 위 반짝이는 물건·강아지 핫스팟(공통 컴포넌트) */}
      {collapsed && Array.isArray(building.hotspots) && building.hotspots.length ? (
        <TownExploreOverlay
          building={building}
          spots={building.hotspots}
          charSprite={charSprite}
          doneKeys={doneKeys}
          onReward={onExploreReward}
          hint={building.exploreHint || "반짝이는 곳을 톡 눌러 보세요!"}
        />
      ) : null}

      {!collapsed ? (
        <>
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[30%] bg-gradient-to-t from-slate-900/25 via-slate-900/5 to-transparent" />
          <div
            className="kcf-shop-bottom pointer-events-auto absolute inset-x-0 bottom-0 z-20 max-h-[62dvh] overflow-y-auto overscroll-contain px-3 pb-1.5"
            style={{ paddingBottom: "max(6px, env(safe-area-inset-bottom, 0px))" }}
          >
            {isPetshop ? (
              /* ── 🐶 강아지샵: 입양 · 간식 · 동행 ─────────────────────────────── */
              <div data-testid="petshop-ui" className="rounded-[20px] border-2 border-white/90 bg-white/85 px-3 py-2.5 shadow-[0_12px_28px_-16px_rgba(15,23,42,0.6)] backdrop-blur-md">
                <p className="text-[12.5px] font-black leading-none text-rose-700">🐶 강아지 입양 · 간식 · 동행</p>
                <div data-testid="petshop-pets" className="mt-2 grid grid-cols-2 gap-2">
                  {MINIROOM_PETS.map((pet) => {
                    const owned = pets.includes(pet.id);
                    const walking = activePet === pet.id;
                    const poor = !owned && rice < pet.price;
                    return (
                      <div
                        key={pet.id}
                        data-testid={`petshop-pet-${pet.id}`}
                        className={
                          "flex flex-col gap-1.5 rounded-2xl border-2 px-2 py-1.5 " +
                          (walking ? "border-rose-300 bg-rose-50/95" : "border-slate-200 bg-white/95")
                        }
                      >
                        <div className="flex items-center gap-2">
                          <PetSpriteThumb pet={pet} />
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-black leading-tight text-slate-900">
                              {pet.emoji} {pet.name}
                            </p>
                            <p className="break-keep text-[10px] font-bold leading-tight text-slate-500">{pet.desc}</p>
                            <p className="mt-0.5 text-[11.5px] font-black leading-none text-amber-800">🍚 {pet.price}</p>
                          </div>
                        </div>
                        {owned ? (
                          walking ? (
                            <span
                              data-testid={`petshop-active-${pet.id}`}
                              className="flex min-h-[38px] items-center justify-center rounded-xl border-2 border-rose-300 bg-rose-100 px-1 text-[12px] font-black text-rose-800"
                            >
                              🐾 동행 중
                            </span>
                          ) : (
                            <button
                              type="button"
                              data-testid={`petshop-walk-${pet.id}`}
                              onClick={() => onSetActive?.(pet.id)}
                              className="min-h-[38px] rounded-xl border-2 border-rose-300 bg-white px-1 text-[12px] font-black text-rose-700 active:scale-95"
                            >
                              🐾 동행 선택
                            </button>
                          )
                        ) : (
                          <button
                            type="button"
                            data-testid={`petshop-adopt-${pet.id}`}
                            disabled={poor}
                            onClick={() => onAdopt?.(pet.id)}
                            className={
                              "min-h-[38px] rounded-xl px-1 text-[12px] font-black active:scale-95 " +
                              (poor
                                ? "cursor-default border-2 border-slate-200 bg-slate-50 text-slate-400"
                                : "bg-gradient-to-r from-rose-400 to-pink-400 text-white shadow-[0_8px_16px_-10px_rgba(244,114,182,0.95)]")
                            }
                          >
                            {poor ? `쌀알 부족 (${pet.price}🍚)` : `입양 · ${pet.price}🍚`}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div data-testid="petshop-snack" className="mt-2 rounded-2xl border-2 border-amber-200 bg-amber-50/90 px-2.5 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[12.5px] font-black leading-none text-amber-900">
                      🦴 강아지 간식 <span data-testid="petshop-snack-count">{snacks}</span>개
                    </p>
                    <p className="text-[10.5px] font-bold leading-none text-amber-800/80">1개 {MINIROOM_PET_SNACK_PRICE}🍚</p>
                  </div>
                  <div className="mt-1.5 flex gap-1.5">
                    <button
                      type="button"
                      data-testid="petshop-buy-snack"
                      disabled={rice < MINIROOM_PET_SNACK_PRICE}
                      onClick={() => onBuySnack?.()}
                      className={
                        "min-h-[40px] flex-1 rounded-xl px-1 text-[12.5px] font-black active:scale-95 " +
                        (rice < MINIROOM_PET_SNACK_PRICE
                          ? "cursor-default border-2 border-slate-200 bg-white text-slate-400"
                          : "bg-gradient-to-r from-amber-400 to-orange-400 text-amber-950")
                      }
                    >
                      간식 사기 · {MINIROOM_PET_SNACK_PRICE}🍚
                    </button>
                    <button
                      type="button"
                      data-testid="petshop-feed-snack"
                      disabled={snacks <= 0 || !activePet}
                      onClick={() => onFeedSnack?.()}
                      className={
                        "min-h-[40px] flex-1 rounded-xl border-2 px-1 text-[12.5px] font-black active:scale-95 " +
                        (snacks > 0 && activePet
                          ? "border-emerald-300 bg-white text-emerald-800"
                          : "cursor-default border-slate-200 bg-white text-slate-400")
                      }
                    >
                      간식 주기 💛
                    </button>
                  </div>
                </div>

                {activePet ? (
                  <button
                    type="button"
                    data-testid="petshop-walk-off"
                    onClick={() => onSetActive?.(null)}
                    className="mt-1.5 min-h-[38px] w-full rounded-xl border-2 border-slate-200 bg-white/90 px-2 text-[12px] font-black text-slate-600 active:scale-95"
                  >
                    혼자 걷기 (동행 해제)
                  </button>
                ) : (
                  <p data-testid="petshop-no-walk" className="mt-1.5 break-keep text-center text-[11px] font-bold leading-snug text-slate-500">
                    강아지를 입양하면 어디서든 쫄랑쫄랑 따라와요 🐾
                  </p>
                )}

                {note ? (
                  <p data-testid="town-shop-note" role="status" className="mt-1.5 break-keep rounded-xl bg-emerald-50 px-2.5 py-1.5 text-center text-[12px] font-black leading-snug text-emerald-800">
                    {note}
                  </p>
                ) : null}
                <p className="mt-1.5 break-keep text-center text-[10px] font-bold leading-snug text-slate-500">
                  {TOWN_SAFETY_LINE} · 이 기기에만 저장돼요
                </p>
              </div>
            ) : (
              /* ── 🛍️ 소품가게: 사고팔기 ─────────────────────────────────────── */
              <div data-testid="propstore-ui" className="rounded-[20px] border-2 border-white/90 bg-white/85 px-3 py-2.5 shadow-[0_12px_28px_-16px_rgba(15,23,42,0.6)] backdrop-blur-md">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12.5px] font-black leading-none text-emerald-800">🛍️ 사고팔기</p>
                  <p data-testid="propstore-owned-total" className="text-[11px] font-black leading-none text-slate-500">
                    🧺 내 보유 소품 {ownedTotal}개
                  </p>
                </div>
                <div data-testid="propstore-items" className="mt-1.5 space-y-1.5">
                  {PROPSTORE_ITEMS.map((it) => {
                    const have = Math.max(0, Math.floor(Number(inventory[it.id]) || 0));
                    const sell = propstoreSellPrice(it);
                    const poor = rice < it.price;
                    return (
                      <div
                        key={it.id}
                        data-testid={`propstore-item-${it.id}`}
                        className="flex items-center gap-2 rounded-2xl border-2 border-slate-200 bg-white/95 px-2 py-1.5"
                      >
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-[20px] leading-none" aria-hidden="true">
                          {it.emoji}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12.5px] font-black leading-tight text-slate-900">
                            {it.name}
                            {have > 0 ? <span data-testid={`prop-have-${it.id}`} className="ml-1 text-[11px] font-black text-emerald-700">×{have}</span> : null}
                          </span>
                          <span className="block truncate text-[10px] font-bold leading-tight text-slate-500">{it.desc} · {it.price}🍚</span>
                        </span>
                        <span className="flex shrink-0 flex-col gap-1">
                          <button
                            type="button"
                            data-testid={`prop-buy-${it.id}`}
                            disabled={poor}
                            onClick={() => onBuyItem?.(it.id)}
                            className={
                              "min-h-[34px] min-w-[76px] rounded-lg px-1.5 text-[11px] font-black leading-none active:scale-95 " +
                              (poor ? "cursor-default border-2 border-slate-200 bg-slate-50 text-slate-400" : "bg-gradient-to-r from-emerald-500 to-green-500 text-white")
                            }
                          >
                            사기 {it.price}🍚
                          </button>
                          <button
                            type="button"
                            data-testid={`prop-sell-${it.id}`}
                            disabled={have <= 0}
                            onClick={() => onSellItem?.(it.id)}
                            className={
                              "min-h-[34px] min-w-[76px] rounded-lg border-2 px-1.5 text-[11px] font-black leading-none active:scale-95 " +
                              (have > 0 ? "border-amber-300 bg-amber-50 text-amber-900" : "cursor-default border-slate-200 bg-slate-50 text-slate-400")
                            }
                          >
                            되팔기 +{sell}🍚
                          </button>
                        </span>
                      </div>
                    );
                  })}
                </div>

                {note ? (
                  <p data-testid="town-shop-note" role="status" className="mt-1.5 break-keep rounded-xl bg-emerald-50 px-2.5 py-1.5 text-center text-[12px] font-black leading-snug text-emerald-800">
                    {note}
                  </p>
                ) : null}
                <p className="mt-1.5 break-keep text-center text-[10px] font-bold leading-snug text-slate-500">
                  {TOWN_SAFETY_LINE} · NPC 가게와만 사고팔아요(유저 간 거래 없음) · 이 기기에만 저장돼요
                </p>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
