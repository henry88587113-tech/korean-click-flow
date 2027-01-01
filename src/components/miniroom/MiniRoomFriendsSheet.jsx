import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import MiniRoomSheet from "./MiniRoomSheet";
import { MINIROOM_ASSET_BASE, MINIROOM_CHAR_MAP, MINIROOM_PROP_MAP } from "@/data/miniroomData";
import { levelFor } from "@/lib/miniroom";

// 🏫 친구 방 놀러가기 — 공개 학생 미니룸 23곳(익명 닉네임 · 앞글자+국기)
//   판수 · 쌀알 · Today 수 · 대표 소품 · 레벨 배지 + [방문] 버튼
export default function MiniRoomFriendsSheet({ open, onClose, friends, currentRoomId = null }) {
  const list = useMemo(
    () => [...friends].sort((a, b) => (b.today - a.today) || (b.total - a.total) || (b.games - a.games)),
    [friends],
  );
  return (
    <MiniRoomSheet open={open} onClose={onClose} title="🏫 친구 방 놀러가기" testId="miniroom-friends-sheet">
      <p className="break-keep text-[12px] font-bold text-slate-500">
        친구 방에 놀러 가서 방명록과 👏 응원을 남겨 보세요! (모두 익명 표기예요)
      </p>
      <ul className="mt-2 space-y-2" data-testid="friends-list">
        {list.map((f) => {
          const lv = levelFor(f.rice);
          const mp = MINIROOM_PROP_MAP[f.mainProp];
          const ch = MINIROOM_CHAR_MAP[f.char] || MINIROOM_CHAR_MAP["char-hanbok"];
          return (
            <li
              key={f.id}
              data-testid={`friend-row-${f.id}`}
              className="flex items-center gap-2.5 rounded-2xl border-2 border-slate-100 bg-white p-2 shadow-sm"
            >
              <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full border border-sky-100 bg-sky-50">
                <img
                  src={`${MINIROOM_ASSET_BASE}${ch.img}`}
                  alt=""
                  className="h-11 w-auto object-contain"
                  draggable={false}
                  loading="lazy"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14.5px] font-black text-slate-800">
                  {f.name} <span className="kcf-flag">{f.flag}</span>
                </p>
                <p className="truncate text-[11.5px] font-bold text-slate-500">
                  🎮 {f.games}판 · 🍚 {f.rice} · TODAY {f.today}
                </p>
                <p className="truncate text-[11px] font-black text-amber-700">
                  {mp ? (
                    <>
                      <span className={mp.id === "flag" ? "kcf-flag" : ""}>{mp.emoji}</span> {mp.name}
                    </>
                  ) : null}
                  {mp ? " · " : ""}
                  {lv.emoji} {lv.label}
                </p>
              </div>
              <Link
                to={`/miniroom/${f.id}`}
                data-testid={`friend-visit-${f.id}`}
                onClick={onClose}
                aria-label={`${f.name} 방 방문`}
                className={
                  "inline-flex min-h-[46px] shrink-0 items-center justify-center rounded-xl px-3.5 text-[14px] font-black transition active:scale-95 " +
                  (currentRoomId === f.id
                    ? "border-2 border-slate-200 bg-slate-50 text-slate-500"
                    : "border-2 border-sky-400 bg-gradient-to-b from-sky-400 to-sky-500 text-white shadow-sm")
                }
              >
                {currentRoomId === f.id ? "구경 중" : "방문"}
              </Link>
            </li>
          );
        })}
      </ul>
    </MiniRoomSheet>
  );
}
