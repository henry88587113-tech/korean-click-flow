import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import {
  buildListenRepeatProgressKey,
  sumSessionMetrics,
} from "../../shared/listenRepeatLearning.ts";

/**
 * 듣기 학습 교재별 누적 통계 재계산/복구(관리자 전용).
 *
 * 원칙
 *  - 세션(ListenRepeatLearningSession) 원본이 단일 진실 공급원이다.
 *  - Progress의 listened_seconds / sentence_play_count만 재계산한다.
 *    진도율(completed_pages)·고유 학습 문장·최초 학습일 등은 절대 변경하지 않는다.
 *  - 세션 원본이 없는 값은 추정 생성하지 않는다(레코드 신규 생성 금지).
 *  - apply는 반드시 같은 batch_id의 백업이 존재할 때만 실행된다.
 *
 * mode
 *  - dry_run : 변경 전/후 수치만 반환(쓰기 없음)
 *  - backup  : 현재 Progress 값 전체를 ListenRepeatProgressBackup에 스냅샷 저장
 *  - apply   : batch_id 백업 확인 후 누적값 재계산 반영
 */
const PAGE_SIZE = 500;
const MAX_PAGES = 40;
const CHUNK = 200;

async function loadAll(service: any, entityName: string) {
  const rows: any[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const batch = (await service.entities[entityName].filter(
      {},
      "-created_date",
      PAGE_SIZE,
      page * PAGE_SIZE
    )) as any[];
    const safe = Array.isArray(batch) ? batch : [];
    rows.push(...safe);
    if (safe.length < PAGE_SIZE) break;
  }
  return rows;
}

export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") {
      return Response.json({ ok: false, error: "method_not_allowed" }, { status: 405 });
    }
    const base44 = createClientFromRequest(req);
    const user: any = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user || user.role !== "admin") {
      return Response.json({ ok: false, error: "forbidden" }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const mode = ["dry_run", "backup", "apply"].includes(body?.mode) ? body.mode : "dry_run";
    const requestedBatch = String(body?.batch_id || "").trim();

    const service = base44.asServiceRole;
    const sessions = await loadAll(service, "ListenRepeatLearningSession");
    const progresses = await loadAll(service, "ListenRepeatProgress");

    // (회원, 교재)별 세션 합계
    const pairSessions = new Map<string, any[]>();
    for (const s of sessions) {
      if (s.source_type !== "official_book" || !s.book_id) continue;
      const key = buildListenRepeatProgressKey(s.owner_user_id, s.book_id);
      if (!pairSessions.has(key)) pairSessions.set(key, []);
      pairSessions.get(key)!.push(s);
    }

    const progressByKey = new Map<string, any>();
    for (const p of progresses) progressByKey.set(p.progress_key, p);

    const rows: any[] = [];
    for (const p of progresses) {
      const key = p.progress_key;
      const list = pairSessions.get(key);
      if (!list || !list.length) {
        rows.push({
          progress_id: p.id,
          owner_user_id: p.owner_user_id,
          book_id: p.book_id,
          status: "no_sessions",
          before_seconds: Number(p.listened_seconds) || 0,
          before_plays: Number(p.sentence_play_count) || 0,
          after_seconds: Number(p.listened_seconds) || 0,
          after_plays: Number(p.sentence_play_count) || 0,
        });
        continue;
      }
      const derived = sumSessionMetrics(list);
      const beforeSeconds = Number(p.listened_seconds) || 0;
      const beforePlays = Number(p.sentence_play_count) || 0;
      rows.push({
        progress_id: p.id,
        owner_user_id: p.owner_user_id,
        book_id: p.book_id,
        status:
          derived.listened_seconds === beforeSeconds && derived.sentence_play_count === beforePlays
            ? "unchanged"
            : "needs_update",
        sessions: list.length,
        before_seconds: beforeSeconds,
        before_plays: beforePlays,
        after_seconds: derived.listened_seconds,
        after_plays: derived.sentence_play_count,
        delta_seconds: derived.listened_seconds - beforeSeconds,
        delta_plays: derived.sentence_play_count - beforePlays,
      });
    }

    // 세션은 있는데 진도 레코드가 없는 조합(참조 원본이 없어 자동 생성하지 않음)
    const orphanPairs = [...pairSessions.keys()]
      .filter((key) => !progressByKey.has(key))
      .map((key) => {
        const [owner, book] = key.split("|");
        return { owner_user_id: owner, book_id: book, sessions: pairSessions.get(key)!.length };
      });

    const sumOf = (arr: any[], field: string) => arr.reduce((acc, r) => acc + (Number(r[field]) || 0), 0);
    const totals = {
      progress_records: progresses.length,
      needs_update: rows.filter((r) => r.status === "needs_update").length,
      no_sessions: rows.filter((r) => r.status === "no_sessions").length,
      orphan_session_pairs: orphanPairs.length,
      before_seconds: sumOf(rows, "before_seconds"),
      before_plays: sumOf(rows, "before_plays"),
      after_seconds: sumOf(rows, "after_seconds"),
      after_plays: sumOf(rows, "after_plays"),
    };
    const changed = rows.filter((r) => r.status === "needs_update");

    if (mode === "dry_run") {
      return Response.json({ ok: true, mode, batch_id: null, totals, rows, orphan_pairs: orphanPairs });
    }

    if (mode === "backup") {
      const batchId = `lrp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      const payload = progresses.map((p) => ({
        batch_id: batchId,
        progress_id: p.id,
        owner_user_id: p.owner_user_id,
        book_id: p.book_id,
        progress_key: p.progress_key,
        listened_seconds: Number(p.listened_seconds) || 0,
        sentence_play_count: Number(p.sentence_play_count) || 0,
        studied_unique_sentence_count: Number(p.studied_unique_sentence_count) || 0,
        completed_pages: Array.isArray(p.completed_pages) ? p.completed_pages : [],
        snapshot_json: JSON.stringify(p),
      }));
      for (let i = 0; i < payload.length; i += CHUNK) {
        await service.entities.ListenRepeatProgressBackup.bulkCreate(payload.slice(i, i + CHUNK));
      }
      return Response.json({
        ok: true,
        mode,
        batch_id: batchId,
        backed_up: payload.length,
        totals,
      });
    }

    // apply — 같은 batch_id의 백업이 있어야만 실행
    if (!requestedBatch) {
      return Response.json({ ok: false, error: "batch_id_required" }, { status: 400 });
    }
    const backupRows = (await service.entities.ListenRepeatProgressBackup.filter(
      { batch_id: requestedBatch },
      "-created_date",
      1,
      0
    )) as any[];
    if (!Array.isArray(backupRows) || !backupRows.length) {
      return Response.json({ ok: false, error: "backup_not_found" }, { status: 400 });
    }

    const updates = changed.map((r) => ({
      id: r.progress_id,
      listened_seconds: r.after_seconds,
      sentence_play_count: r.after_plays,
    }));
    for (let i = 0; i < updates.length; i += CHUNK) {
      await service.entities.ListenRepeatProgress.bulkUpdate(updates.slice(i, i + CHUNK));
    }

    return Response.json({
      ok: true,
      mode,
      batch_id: requestedBatch,
      updated: updates.length,
      totals,
    });
  } catch (error: any) {
    return Response.json(
      { ok: false, error: "internal_error", message: error?.message || "unknown" },
      { status: 500 }
    );
  }
}