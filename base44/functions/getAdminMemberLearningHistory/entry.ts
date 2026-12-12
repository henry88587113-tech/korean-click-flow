import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";

/**
 * 관리자 전용: 특정 회원 1명의 학습이력 원본을 서버 페이지네이션으로 반환한다.
 *
 * - 반드시 user.role === "admin" 검증(401/403). 대상 회원은 서버에서 존재 확인 후
 *   그 회원 ID로만 조회 범위를 고정한다(클라이언트가 student_id를 바꿔도 본인 권한 밖 조회 불가).
 * - 학생 페이지와 같은 원본 엔티티·같은 정렬 기준을 사용한다.
 *   게임: LearningSession ($or owner_user_id / 레거시 created_by_id)
 *   교재: TextbookStudySession / 듣기: ListenRepeatLearningSession / 시험: ExamAttempt
 * - 개인 업로드 듣기는 카운터(시간·재생수·문장수)만 반환한다(원문·파일은 DB에 없음).
 * - 새 학습이력 엔티티를 만들지 않고 읽기만 한다.
 */

const SOURCES = ["game", "textbook", "listen", "exam"];

const ENTITY = {
  game: "LearningSession",
  textbook: "TextbookStudySession",
  listen: "ListenRepeatLearningSession",
  exam: "ExamAttempt",
};

// 학생 학습이력과 동일한 서버 정렬 필드(learningHistorySources.js와 일치).
const SORT = {
  game: "-ended_at",
  textbook: "-updated_date",
  listen: "-ended_at",
  exam: "-updated_date",
};

const FIELDS = {
  game: [
    "id",
    "created_date",
    "session_mode",
    "source",
    "game_types",
    "difficulty",
    "total_games",
    "completed_games",
    "total_questions",
    "answered_count",
    "correct_count",
    "wrong_count",
    "skipped_count",
    "total_raw_score",
    "total_max_score",
    "score_percent",
    "ranking_points",
    "accuracy_percent",
    "started_at",
    "ended_at",
    "active_duration_seconds",
    "elapsed_duration_seconds",
    "completion_status",
    "client_learning_session_id",
    "result_summary",
    "owner_user_id",
  ],
  textbook: [
    "id",
    "textbook_id",
    "textbook_slug",
    "started_at",
    "last_heartbeat_at",
    "active_seconds",
    "ended_at",
    "created_date",
    "updated_date",
    "owner_user_id",
  ],
  listen: [
    "id",
    "source_type",
    "book_id",
    "book_title",
    "textbook_id",
    "textbook_title",
    "page_numbers",
    "set_numbers",
    "started_at",
    "ended_at",
    "listened_seconds",
    "sentence_play_count",
    "completed_play_count",
    "unique_sentence_count",
    "source_count",
    "repeat_setting",
    "playback_rate",
    "created_date",
    "owner_user_id",
  ],
  exam: [
    "id",
    "exam_id",
    "exam_title",
    "is_level_test",
    "level_code",
    "set_label",
    "status",
    "is_test_attempt",
    "time_limit_minutes",
    "started_at",
    "submitted_at",
    "graded_at",
    "question_count",
    "answered_count",
    "correct_count",
    "wrong_count",
    "unanswered_count",
    "total_score",
    "max_score",
    "score_percent",
    "created_date",
    "updated_date",
    "owner_user_id",
  ],
};

const PROGRESS_FIELDS = [
  "id",
  "textbook_id",
  "textbook_slug",
  "status",
  "first_opened_at",
  "last_opened_at",
  "open_count",
  "total_active_seconds",
  "completed_at",
  "last_page",
  "page_count",
  "progress_percent",
];

function pickFields(record, fields) {
  const out = {};
  for (const field of fields) {
    if (record && record[field] !== undefined) out[field] = record[field];
  }
  return out;
}

export default async function (req) {
  try {
    if (req.method !== "POST") {
      return Response.json({ ok: false, error: "method_not_allowed" }, { status: 405 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user || !user.id) {
      return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
    if (user.role !== "admin") {
      return Response.json({ ok: false, error: "forbidden" }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));

    // 개인정보 최소화: 서버는 student_id 외의 회원 정보를 받거나 반환하지 않는다.
    const studentId = String(body?.student_id || "").trim();
    if (!studentId) {
      return Response.json({ ok: false, error: "student_id_required" }, { status: 400 });
    }

    const rawRequests = Array.isArray(body?.requests) ? body.requests.slice(0, 4) : [];
    const requests = rawRequests
      .map((item) => ({
        source: String(item?.source || ""),
        skip: Math.max(0, Math.min(500000, Number(item?.skip) || 0)),
        limit: Math.max(1, Math.min(100, Number(item?.limit) || 30)),
      }))
      .filter((item) => SOURCES.includes(item.source));
    if (requests.length === 0) {
      return Response.json({ ok: false, error: "requests_required" }, { status: 400 });
    }

    const service = base44.asServiceRole;

    // 대상 회원 존재 확인(조회 범위를 이 ID로만 고정).
    const targets = await service.entities.User.filter({ id: studentId }, "-created_date", 1, 0);
    if (!Array.isArray(targets) || targets.length === 0) {
      return Response.json({ ok: false, error: "student_not_found" }, { status: 404 });
    }

    const results = await Promise.all(
      requests.map(async ({ source, skip, limit }) => {
        // 게임은 학생 페이지와 동일하게 레거시(created_by_id) 기록을 함께 포함한다.
        const query =
          source === "game"
            ? { $or: [{ owner_user_id: studentId }, { created_by_id: studentId }] }
            : { owner_user_id: studentId };

        const rows = await service.entities[ENTITY[source]].filter(query, SORT[source], limit, skip);
        const list = Array.isArray(rows) ? rows : rows?.items || [];
        const items = list.map((record) => pickFields(record, FIELDS[source]));
        return {
          source,
          items,
          has_more: items.length === limit,
          next_skip: skip + items.length,
        };
      })
    );

    const payload = { ok: true, student_id: studentId, results };

    // 교재명·교재 진도(기존 TextbookLearningProgress 재사용)는 첫 호출에서만 함께 준다.
    if (body?.include_meta === true) {
      const [progressRows, textbooks] = await Promise.all([
        service.entities.TextbookLearningProgress.filter(
          { owner_user_id: studentId },
          "-last_opened_at",
          100,
          0
        ),
        service.entities.Textbook.filter({}, "sort_order", 300, 0),
      ]);

      const titleMap = {};
      for (const book of Array.isArray(textbooks) ? textbooks : []) {
        if (book?.slug) titleMap[book.slug] = book.title || "";
        if (book?.id) titleMap[book.id] = book.title || "";
      }

      payload.textbook_titles = titleMap;
      payload.textbook_progress = (Array.isArray(progressRows) ? progressRows : []).map((row) => ({
        ...pickFields(row, PROGRESS_FIELDS),
        title: titleMap[row?.textbook_slug] || titleMap[row?.textbook_id] || row?.textbook_slug || "교재",
      }));
    }

    return Response.json(payload);
  } catch (error) {
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }
}