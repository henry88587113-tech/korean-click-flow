/**
 * 📨 학생 전달함 — Firestore 읽기/쓰기 계층 (korean-click-flow 프로젝트 · 기존 규칙 그대로 · 규칙 변경 0).
 *
 *   student_messages/{id}          → 선생님이 학생 1명에게 보낸 메시지 1건(또는 📊 내 학습 리포트 카드)
 *   student_message_replies/{id}   → 학생 ↔ 선생님 답장(양방향 자동 번역 텍스트만)
 *
 *   · 기존 firestore.rules: 읽기 공개 · create=로그인 사용자 · update/delete=관리자 또는 owner_user_id==uid
 *     → 모든 메시지·답장 문서에 owner_user_id = student_uid 를 넣어 학생이 [✅ 확인했어요] 로 본인 문서만 갱신.
 *   · 무제한 onSnapshot 금지 — 화면을 열 때·[새로고침] 때만 bounded 조회(getDocs + limit).
 *   · 음성·영상 파일 저장 없음(텍스트만) · 유료 API 0원(tier:'free' 만 호출).
 */
import {
  collection,
  doc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { buildRoster, buildLearningReport, translateFreeText, translateToKorean } from '@/lib/studentMessenger';

export const MSG_COL = 'student_messages';
export const REPLY_COL = 'student_message_replies';

export const ADMIN_EMAILS = ['henry88587113@gmail.com', 'admin@malmunclick.com'];
/** 한영 입트임(ko_en_speak_users)에 기록된 관리자 uid — 학생 명부에서 제외 */
export const KNOWN_ADMIN_UIDS = [
  'VHfBWYt9KqgitonHxTb14oGhuKd2', // admin@malmunclick.com
  'a9TdWi8Vsvd1VsA4otd2QO33MQn1', // henry88587113@gmail.com
];

const LIMITS = {
  applications: 100,
  profiles: 150,
  classroom: 150,
  koenUsers: 100,
  koenLogs: 400,
  learningLogs: 100,
  learningSessions: 400,
  studyStamps: 300,
  listenSessions: 400,
  levelAssessments: 150,
  messages: 300,
  replies: 500,
};

function rowsOf(snap) {
  return (snap?.docs || []).map((d) => ({ _id: d.id, id: d.id, ...d.data() }));
}

async function safeLimit(colName, n) {
  try {
    const snap = await getDocs(query(collection(db, colName), limit(n)));
    return rowsOf(snap);
  } catch (e) {
    return [];
  }
}

function nowIso() {
  return new Date().toISOString();
}

/** 선생님 화면용 — 학생 명부 + 학습 리포트 재료(모두 bounded 읽기). 열 때 1회 · [새로고침] 때만 다시. */
export async function loadMessengerAdminBundle() {
  const [
    applications,
    profiles,
    classroom,
    koenUsers,
    koenLogs,
    learningLogs,
    learningSessions,
    studyStamps,
    listenSessions,
    levelAssessments,
  ] = await Promise.all([
    safeLimit('recruit_applications_2027', LIMITS.applications),
    safeLimit('user_profiles', LIMITS.profiles),
    safeLimit('classroom_progress', LIMITS.classroom),
    safeLimit('ko_en_speak_users', LIMITS.koenUsers),
    safeLimit('ko_en_speak_logs', LIMITS.koenLogs),
    safeLimit('learning_logs', LIMITS.learningLogs),
    safeLimit('learning_sessions', LIMITS.learningSessions),
    safeLimit('study_stamps', LIMITS.studyStamps),
    safeLimit('listen_repeat_learning_sessions', LIMITS.listenSessions),
    safeLimit('level_assessments', LIMITS.levelAssessments),
  ]);

  const adminUids = new Set(KNOWN_ADMIN_UIDS);
  for (const u of koenUsers) {
    const email = String(u.email || '').toLowerCase();
    if (ADMIN_EMAILS.includes(email)) adminUids.add(u._id);
  }
  const activeUids = applications.filter((a) => a.status !== 'rejected').map((a) => a.owner_user_id).filter(Boolean);

  const roster = buildRoster({
    applications,
    profiles,
    classroom,
    learningSessions,
    adminUids: [...adminUids],
    activeUids,
  });

  return {
    roster,
    adminUids: [...adminUids],
    sources: {
      applications, profiles, classroom, koenUsers, koenLogs, learningLogs,
      learningSessions, studyStamps, listenSessions, levelAssessments,
    },
    counts: {
      applications: applications.length,
      profiles: profiles.length,
      classroom: classroom.length,
      learningSessions: learningSessions.length,
      studyStamps: studyStamps.length,
      koenLogs: koenLogs.length,
    },
  };
}

/** 학생 1명의 학습 리포트(실제 기록만). */
export function reportForStudent(uid, sources, now = Date.now()) {
  return buildLearningReport(uid, sources || {}, { now });
}

/** 선생님 화면 — 보낸 메시지·답장 bounded 조회(최신순). */
export async function loadAdminFeed() {
  const [messages, replies] = await Promise.all([
    safeLimit(MSG_COL, LIMITS.messages),
    safeLimit(REPLY_COL, LIMITS.replies),
  ]);
  const byTs = (a, b) => (Number(b.created_ts) || 0) - (Number(a.created_ts) || 0);
  return { messages: messages.sort(byTs), replies: replies.sort(byTs) };
}

/** 학생 화면 — 내 메시지·내 답장만(where student_uid == 내 uid). 단일 필드 조건만 써서 복합 인덱스 불필요. */
export async function loadMyMessenger(uid) {
  const key = String(uid || '');
  if (!key) return { messages: [], replies: [] };
  const [mSnap, rSnap] = await Promise.all([
    getDocs(query(collection(db, MSG_COL), where('student_uid', '==', key), limit(120))),
    getDocs(query(collection(db, REPLY_COL), where('student_uid', '==', key), limit(240))),
  ]);
  const byTs = (a, b) => (Number(b.created_ts) || 0) - (Number(a.created_ts) || 0);
  return { messages: rowsOf(mSnap).sort(byTs), replies: rowsOf(rSnap).sort(byTs) };
}

function newBatchId() {
  return `mb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export { newBatchId };

/**
 * 선생님이 확인 카드에서 [보내기]를 누른 뒤에만 호출된다.
 * @param {{teacher:{email?:string, full_name?:string}, batchId?:string, items:Array<object>}} payload
 */
export async function sendTeacherMessages({ teacher, batchId, items }) {
  const bid = batchId || newBatchId();
  const created = [];
  const failed = [];
  const teacherEmail = String(teacher?.email || '');
  const teacherName = String(teacher?.full_name || '선생님');
  for (const it of items || []) {
    const s = it.student || {};
    const uid = String(s.uid || '');
    const lang = String(it.lang || s.language || 'en');
    const kind = it.kind === 'report' ? 'report' : 'text';
    const textKo = String(it.textKo || '').trim();
    if (!uid || !textKo) {
      failed.push({ uid, reason: 'empty' });
      continue;
    }
    const translatedText = String(it.translated || textKo);
    const docData = {
      batch_id: bid,
      kind,
      student_uid: uid,
      student_name: String(s.name || ''),
      student_email: String(s.email || ''),
      student_class: String(s.classLabel || ''),
      student_class_id: String(s.classId || ''),
      student_lang: lang,
      text_ko: textKo,
      translated: { [lang]: translatedText },
      translation_ok: !!it.translationOk,
      report: kind === 'report' ? (it.report || null) : null,
      pinned: !!it.pinned,
      due_date: it.dueDate || '',
      due_label: it.dueLabel || '',
      created_at: nowIso(),
      created_ts: Date.now(),
      teacher_email: teacherEmail,
      teacher_name: teacherName,
      owner_user_id: uid,
      confirmed: false,
      confirmed_at: null,
      read_at: null,
      qa: /QA-DELETE/i.test(textKo),
    };
    try {
      // eslint-disable-next-line no-await-in-loop
      const ref = await addDoc(collection(db, MSG_COL), docData);
      created.push({ id: ref.id, ...docData });
    } catch (e) {
      failed.push({ uid, reason: String(e?.code || e?.message || 'write_failed') });
    }
  }
  return { batchId: bid, created, failed };
}

/** 학생 [✅ 확인했어요] — 본인 문서(owner_user_id == 내 uid)만 갱신(기존 규칙). */
export async function markMessageConfirmed(messageId, extra = {}) {
  if (!messageId) return false;
  const iso = nowIso();
  await updateDoc(doc(db, MSG_COL, messageId), {
    confirmed: true,
    confirmed_at: iso,
    confirmed_ts: Date.now(),
    read_at: extra.read_at || iso,
  });
  return true;
}

export async function markMessageRead(messageId) {
  if (!messageId) return false;
  await updateDoc(doc(db, MSG_COL, messageId), { read_at: nowIso() });
  return true;
}

/** 선생님 📌 공지 고정 토글(관리자 update 허용). */
export async function setMessagePinned(messageId, pinned) {
  await updateDoc(doc(db, MSG_COL, messageId), { pinned: !!pinned });
  return true;
}

export async function deleteMessageDoc(messageId) {
  await deleteDoc(doc(db, MSG_COL, messageId));
  return true;
}

export async function deleteReplyDoc(replyId) {
  await deleteDoc(doc(db, REPLY_COL, replyId));
  return true;
}

/** 학생 답장 전송 — 내 언어 원문 → 무료 번역으로 한국어 저장(선생님 화면에서 바로 한국어로). */
export async function sendStudentReply({ message, textOriginal, lang, translation }) {
  const original = String(textOriginal || '').trim();
  if (!original || !message?.id) return { ok: false, reason: 'empty' };
  const studentLang = String(lang || message.student_lang || 'en');
  let tr = translation;
  if (!tr) tr = await translateToKorean(original, studentLang);
  const textKo = tr?.ok ? tr.text : (tr?.text || original);
  const reply = {
    message_id: message.id,
    batch_id: message.batch_id || '',
    student_uid: message.student_uid || '',
    student_name: message.student_name || '',
    student_email: message.student_email || '',
    student_class: message.student_class || '',
    student_lang: studentLang,
    from_role: 'student',
    text_original: original,
    original_lang: studentLang,
    text_ko: textKo,
    translated: { [studentLang]: original },
    translation_ok: !!tr?.ok,
    translation_provider: tr?.provider || '',
    created_at: nowIso(),
    created_ts: Date.now(),
    owner_user_id: message.student_uid || '',
    qa: /QA-DELETE/i.test(original),
  };
  const ref = await addDoc(collection(db, REPLY_COL), reply);
  return { ok: true, reply: { id: ref.id, ...reply } };
}

/** 선생님 답장 전송 — 한국어 → 학생 언어로 무료 번역해 함께 저장. */
export async function sendTeacherReply({ teacher, message, textKo, translation }) {
  const ko = String(textKo || '').trim();
  if (!ko || !message?.id) return { ok: false, reason: 'empty' };
  const studentLang = String(message.student_lang || 'en');
  let tr = translation;
  if (!tr) tr = await translateFreeText(ko, studentLang);
  const translated = tr?.ok ? tr.text : ko;
  const reply = {
    message_id: message.id,
    batch_id: message.batch_id || '',
    student_uid: message.student_uid || '',
    student_name: message.student_name || '',
    student_email: message.student_email || '',
    student_class: message.student_class || '',
    student_lang: studentLang,
    from_role: 'teacher',
    text_original: ko,
    original_lang: 'ko',
    text_ko: ko,
    translated: { [studentLang]: translated },
    translation_ok: !!tr?.ok,
    translation_provider: tr?.provider || '',
    created_at: nowIso(),
    created_ts: Date.now(),
    owner_user_id: message.student_uid || '',
    teacher_email: String(teacher?.email || ''),
    qa: /QA-DELETE/i.test(ko),
  };
  const ref = await addDoc(collection(db, REPLY_COL), reply);
  return { ok: true, reply: { id: ref.id, ...reply } };
}

/** 여러 메시지·답장 문서를 한 번에 삭제(QA 정리 · 관리자). */
export async function deleteManyMessagesAndReplies(messages, replies) {
  let removed = 0;
  for (const r of replies || []) {
    try {
      // eslint-disable-next-line no-await-in-loop
      await deleteDoc(doc(db, REPLY_COL, r.id || r._id));
      removed += 1;
    } catch (e) { /* noop */ }
  }
  for (const m of messages || []) {
    try {
      // eslint-disable-next-line no-await-in-loop
      await deleteDoc(doc(db, MSG_COL, m.id || m._id));
      removed += 1;
    } catch (e) { /* noop */ }
  }
  return removed;
}
