import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import {
  normalizeSessionPayload,
  buildListenRepeatProgressKey,
  unionRefs,
  sanitizeSentenceRefs,
  mergeSessionCounters,
  mergeDerivedTotals,
  sumSessionMetrics,
} from "../../shared/listenRepeatLearning.ts";

const SESSION_PAGE_SIZE = 500;
const SESSION_MAX_PAGES = 10;

/**
 * 같은 (회원, 교재)의 세션 원본을 모두 읽어 누적값을 계산한다.
 * Progress의 listened_seconds / sentence_play_count는 이 합계의 파생값이며,
 * 세션 1건이 최대 1회만 더해지므로 중복 집계가 구조적으로 불가능하다.
 */
async function loadPairSessions(service: any, ownerId: string, bookId: string) {
  const rows: any[] = [];
  for (let page = 0; page < SESSION_MAX_PAGES; page++) {
    const batch = (await service.entities.ListenRepeatLearningSession.filter(
      { owner_user_id: ownerId, book_id: bookId, source_type: "official_book" },
      "-created_date",
      SESSION_PAGE_SIZE,
      page * SESSION_PAGE_SIZE
    )) as any[];
    const safe = Array.isArray(batch) ? batch : [];
    rows.push(...safe);
    if (safe.length < SESSION_PAGE_SIZE) break;
  }
  return rows;
}

/**
 * 듣고 따라 말하기 학습 세션 저장(Backend 권위).
 *  1) 로그인 사용자만(게스트 401)
 *  2) owner_user_id는 서버가 auth.me()로 고정(클라이언트 임의 지정 불가)
 *  3) 동일 client_session_id 재요청은 기존 세션 갱신(멱등, 중복 생성 없음)
 *  4) 세션 카운터는 최대값 병합 — 클라이언트가 값을 줄일 수 없고, 같은 세션
 *     재전송(checkpoint·재시도)은 멱등이다
 *  5) 공식 교재는 ListenRepeatProgress에 고유 문장 참조를 union 병합하고
 *     실제 DB 문장 수 기준으로 PAGE 완료를 재계산한다(문장 원문 저장 없음).
 *     누적 학습시간·재생 횟수는 그 세션의 값이 아니라 회원·교재 전체 세션 합계로
 *     재계산한다(세션 원본이 단일 진실 공급원, Progress는 파생 데이터)
 *  6) 개인 업로드는 통계 카운터만 저장(파일명/원문/OCR RAW/base64 금지)
 *
 * 브라우저는 checkpoint(30초 주기·pause/stop/pagehide)에만 호출한다.
 */
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") {
      return Response.json({ ok: false, error: "method_not_allowed" }, { status: 405 });
    }
    const base44 = createClientFromRequest(req);
    let user: any = null;
    try {
      user = await base44.auth.me();
    } catch {
      user = null;
    }
    if (!user || !user.id) {
      return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const payload = normalizeSessionPayload(body);
    if (!payload) {
      return Response.json({ ok: false, error: "invalid_payload" }, { status: 400 });
    }

    const service = base44.asServiceRole;
    const owner = String(user.id);
    const nowIso = new Date().toISOString();

    // 일반교재 연결 메타(서버 확정 — 클라이언트 textbook 값 무시).
    // ListenRepeatBook.textbook_id가 Source of Truth이며, 있으면 세션/진도에 함께 기록해
    // 일반교재 학습이력과 듣기 학습을 연결한다(새 Entity 없음).
    let linkedTextbookId = "";
    let linkedTextbookTitle = "";
    let linkedBook: any = null;
    if (payload.source_type === "official_book" && payload.book_id) {
      linkedBook = await service.entities.ListenRepeatBook.get(payload.book_id).catch(() => null);
      if (linkedBook && String(linkedBook.textbook_id || "").trim()) {
        linkedTextbookId = String(linkedBook.textbook_id);
        linkedTextbookTitle = String(linkedBook.textbook_title || "").slice(0, 120);
      }
    }

    // 멱등: 동일 client_session_id는 기존 세션 갱신.
    const existing = await service.entities.ListenRepeatLearningSession.filter(
      { owner_user_id: owner, client_session_id: payload.client_session_id },
      "-created_date",
      1,
      0
    );
    let session = existing[0] || null;
    if (!session) {
      session = await service.entities.ListenRepeatLearningSession.create({
        owner_user_id: owner,
        client_session_id: payload.client_session_id,
        source_type: payload.source_type,
        book_id: payload.book_id,
        book_title: payload.book_title,
        page_numbers: payload.page_numbers,
        set_numbers: payload.set_numbers,
        started_at: nowIso,
        ended_at: nowIso,
        listened_seconds: payload.listened_seconds,
        sentence_play_count: payload.sentence_play_count,
        completed_play_count: payload.completed_play_count,
        unique_sentence_count: payload.unique_sentence_count,
        repeat_setting: payload.repeat_setting,
        playback_rate: payload.playback_rate,
        source_count: payload.source_count,
        textbook_id: linkedTextbookId,
        textbook_title: linkedTextbookTitle,
        schema_version: 1,
      });
    } else {
      // 같은 client_session_id의 중간 checkpoint·재전송은 최대값 병합(멱등).
      const counters = mergeSessionCounters(session, payload);
      await service.entities.ListenRepeatLearningSession.update(session.id, {
        ended_at: nowIso,
        listened_seconds: counters.listened_seconds,
        sentence_play_count: counters.sentence_play_count,
        completed_play_count: counters.completed_play_count,
        unique_sentence_count: counters.unique_sentence_count,
        repeat_setting: payload.repeat_setting,
        playback_rate: payload.playback_rate,
        page_numbers: payload.page_numbers.length ? payload.page_numbers : session.page_numbers || [],
        set_numbers: payload.set_numbers.length ? payload.set_numbers : session.set_numbers || [],
        ...(linkedTextbookId && !session.textbook_id
          ? { textbook_id: linkedTextbookId, textbook_title: linkedTextbookTitle }
          : {}),
      });
    }

    // 공식 교재 진도 병합(고유 문장 참조 union → 실제 DB 문장 수 기준 PAGE 완료 재계산)
    let progressDto: any = null;
    if (payload.source_type === "official_book" && payload.book_id) {
      const book = linkedBook || (await service.entities.ListenRepeatBook.get(payload.book_id).catch(() => null));
      if (book && book.active !== false) {
        const refs = sanitizeSentenceRefs(payload.finished_sentence_refs);
        const key = buildListenRepeatProgressKey(owner, payload.book_id);
        const found = await service.entities.ListenRepeatProgress.filter(
          { progress_key: key },
          "created_date",
          10,
          0
        );
        let progress = found[0] || null;
        // 중복 레코드 정리(과거 경합으로 생긴 경우)
        for (let i = 1; i < found.length; i++) {
          try {
            await service.entities.ListenRepeatProgress.delete(found[i].id);
          } catch {
            // 정리 실패는 첫 레코드만 사용하는 것으로 무시
          }
        }
        const mergedRefs = unionRefs(progress?.completed_sentence_refs, refs);
        // 실제 DB 문장 수 기준 PAGE 완료 판정
        const steps = await service.entities.ListenRepeatStep.filter(
          { book_id: payload.book_id, active: true },
          "created_date",
          200,
          0
        );
        const listenedByPage = new Map<number, Set<number>>();
        for (const ref of mergedRefs) {
          const [pn, idx] = ref.split(":").map(Number);
          if (!listenedByPage.has(pn)) listenedByPage.set(pn, new Set());
          listenedByPage.get(pn)!.add(idx);
        }
        const completedPages = (steps || [])
          .filter((s: any) => {
            const sentences = Array.isArray(s.sentences) ? s.sentences.filter(Boolean) : [];
            if (!sentences.length) return false;
            const listened = listenedByPage.get(Number(s.step_number) || 0);
            if (!listened) return false;
            for (let i = 0; i < sentences.length; i++) {
              if (!listened.has(i)) return false;
            }
            return true;
          })
          .map((s: any) => Number(s.step_number) || 0)
          .sort((a: number, b: number) => a - b);

        // 누적 통계는 세션 원본 합계로 재계산한다(Progress = 파생 데이터).
        // 이번 세션의 누적값이 아니라 "회원·교재 전체 세션 합"이므로 다른 세션의
        // 학습시간·재생 횟수가 사라지지 않는다. 저장값과는 최대값 병합하므로
        // 동시 요청 경합으로 계산이 잠깐 뒤처져도 값을 깎지 않고 다음 저장에서 수렴한다.
        const pairSessions = await loadPairSessions(service, owner, payload.book_id);
        const derivedTotals = sumSessionMetrics(pairSessions);
        const totals = mergeDerivedTotals(progress, derivedTotals);

        const progressValues = {
          owner_user_id: owner,
          book_id: payload.book_id,
          progress_key: key,
          completed_sentence_refs: mergedRefs,
          completed_pages: completedPages,
          studied_unique_sentence_count: mergedRefs.length,
          listened_seconds: totals.listened_seconds,
          sentence_play_count: totals.sentence_play_count,
          last_studied_at: nowIso,
          ...(linkedTextbookId
            ? { textbook_id: linkedTextbookId, textbook_title: linkedTextbookTitle }
            : {}),
          schema_version: 1,
        };
        if (progress) {
          await service.entities.ListenRepeatProgress.update(progress.id, progressValues);
          progress = { ...progress, ...progressValues };
        } else {
          progress = await service.entities.ListenRepeatProgress.create({
            ...progressValues,
            first_studied_at: nowIso,
          });
        }
        progressDto = {
          book_id: payload.book_id,
          completed_pages: completedPages,
          studied_unique_sentence_count: mergedRefs.length,
          listened_seconds: totals.listened_seconds,
          sentence_play_count: totals.sentence_play_count,
        };
      }
    }

    return Response.json({ ok: true, session_id: session.id, progress: progressDto });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}