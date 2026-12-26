import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search, RefreshCw, Send, Copy, Trash2, Pin, MessageCircle, ChevronDown, ChevronUp, Mic, Sparkles, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/lib/AuthContext';
import { useSpeechInput } from '@/hooks/useSpeechInput';
import {
  TEMPLATES,
  MESSENGER_LANGUAGES,
  CLASS_KO,
  parseTeacherInstruction,
  detectDue,
  todayKst,
  addDaysYmd,
  buildPersonalCopyText,
  buildBatchCopyText,
  reportSummaryKo,
  getReportMetrics,
  reportImprovement,
  pickTranslation,
  formatKstDateTime,
  formatDueLabel,
  normalizeLangCode,
  langLabel,
  translateFreeText,
} from '@/lib/studentMessenger';
import {
  loadMessengerAdminBundle,
  loadAdminFeed,
  reportForStudent,
  sendTeacherMessages,
  sendTeacherReply,
  setMessagePinned,
  deleteManyMessagesAndReplies,
  newBatchId,
} from '@/lib/studentMessengerService';

/**
 * 📨 학생 전달함 (관리자 · #/admin?section=messenger) — 선생님 → 학생 양방향 자동 번역 메신저 (₩0)
 *
 *  · 한 줄 자연어 지시("초급반한테 내일까지 숙제 내라고 전해줘" · "전체한테 학습이력 보내줘") → 대상·기한·고정 자동 추출
 *  · 원터치 템플릿 7종(숙제·수업 시간 변경·출석·칭찬·수료증 2027·입트임·📊 학습이력 보내기)
 *  · 🎤 무료 음성 입력(ko-KR) — 입력창에 텍스트만 채움(자동 발송 절대 금지)
 *  · 학생별 번역 미리보기 확인 카드 → [보내기] 클릭으로만 전송
 *  · 보낸 메시지: 대상·확인·답장 통계 · 미확인 목록 · [안 읽은 학생만 다시 알림] · 📌 고정 · [카톡·왓츠앱 복사] · 삭제
 *  · 학생별 대화 스레드: 학생 외국어 답장 → 한국어 자동 번역(크게) + 원문 보기 · 빠른 답장 칩 · 내 답장(한국어→학생 언어 번역)
 *  · Firestore 는 화면 열 때·[새로고침] 때만 bounded 조회(실시간 구독 없음)
 */

const EXAMPLES = [
  '초급반한테 내일까지 숙제 내라고 전해줘',
  '전체한테 내일 수업 10분 늦게 시작한다고 전해줘',
  'Amina한테 오늘 잘했다고 전해줘',
];
const QUICK_REPLIES = ['잘 받았어요 👍', '고마워요!', '다시 확인해 주세요', '수고했어요!'];

function recipientLangOf(student, langByUid) {
  return normalizeLangCode(langByUid[student.uid]) || student.language || 'en';
}

/** draft 의 대상 → 학생 배열 */
function resolveRecipients(draft, roster, messages) {
  if (!draft) return [];
  const selected = new Set(draft.selectedUids || []);
  if (draft.targetMode === 'all') return roster.filter((s) => s.active !== false);
  if (draft.targetMode === 'class') return roster.filter((s) => s.classId === draft.classId);
  if (draft.targetMode === 'unread') {
    const unconfirmed = new Set((messages || []).filter((m) => m.confirmed !== true).map((m) => m.student_uid));
    return roster.filter((s) => s.active !== false && unconfirmed.has(s.uid));
  }
  return roster.filter((s) => selected.has(s.uid));
}

function groupBatches(messages, replies) {
  const map = new Map();
  for (const m of messages || []) {
    const key = m.batch_id || m.id;
    if (!map.has(key)) {
      map.set(key, {
        batchId: key,
        kind: m.kind || 'text',
        textKo: '',
        commentKo: '',
        pinned: false,
        dueLabel: '',
        dueDate: '',
        createdTs: 0,
        created_at: m.created_at || '',
        messages: [],
      });
    }
    const g = map.get(key);
    g.messages.push(m);
    if (!g.createdTs || (Number(m.created_ts) || 0) > g.createdTs) {
      g.createdTs = Number(m.created_ts) || 0;
      g.created_at = m.created_at || g.created_at;
    }
    if (m.pinned) g.pinned = true;
    if (!g.dueLabel && m.due_label) { g.dueLabel = m.due_label; g.dueDate = m.due_date || ''; }
  }
  const replyByMessage = new Map();
  for (const r of replies || []) {
    if (!replyByMessage.has(r.message_id)) replyByMessage.set(r.message_id, []);
    replyByMessage.get(r.message_id).push(r);
  }
  const out = [];
  for (const g of map.values()) {
    g.messages.sort((a, b) => String(a.student_name || '').localeCompare(String(b.student_name || ''), 'ko'));
    const first = g.messages[0] || {};
    g.textKo = g.kind === 'report' ? (first.text_ko || '') : (first.text_ko || '');
    g.targetCount = g.messages.length;
    g.confirmedCount = g.messages.filter((m) => m.confirmed === true).length;
    g.unconfirmedMessages = g.messages.filter((m) => m.confirmed !== true);
    let replyCount = 0;
    let pendingReply = false;
    for (const m of g.messages) {
      const rs = replyByMessage.get(m.id) || [];
      const lastStudent = rs.filter((r) => r.from_role === 'student').sort((a, b) => (Number(b.created_ts) || 0) - (Number(a.created_ts) || 0))[0];
      const lastTeacher = rs.filter((r) => r.from_role === 'teacher').sort((a, b) => (Number(b.created_ts) || 0) - (Number(a.created_ts) || 0))[0];
      const mine = rs.filter((r) => r.from_role === 'student').length;
      replyCount += mine;
      if (lastStudent && (!lastTeacher || (Number(lastStudent.created_ts) || 0) > (Number(lastTeacher.created_ts) || 0))) pendingReply = true;
      m._replies = rs;
      m._replyCount = mine;
    }
    g.replyCount = replyCount;
    g.pendingReply = pendingReply;
    g.classIds = [...new Set(g.messages.map((m) => m.student_class_id).filter(Boolean))];
    out.push(g);
  }
  out.sort((a, b) => b.createdTs - a.createdTs);
  return out;
}

async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) { /* fallback */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (e) {
    return false;
  }
}

export default function StudentMessengerSection() {
  const { user } = useAuth();
  const [bundle, setBundle] = useState({ loading: true, error: '', roster: [], sources: {}, counts: {}, loadedAt: 0 });
  const [feed, setFeed] = useState({ loading: true, error: '', messages: [], replies: [] });
  const [instruction, setInstruction] = useState('');
  const [parseNote, setParseNote] = useState('');
  const [draft, setDraft] = useState(null);
  const [trBusy, setTrBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState('');
  const [expandedBatch, setExpandedBatch] = useState('');
  const [threadUid, setThreadUid] = useState('');
  const [threadText, setThreadText] = useState('');
  const [threadSending, setThreadSending] = useState(false);
  const [filter, setFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('');
  const [query, setQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [deletingBatch, setDeletingBatch] = useState('');
  const trCacheRef = useRef(new Map());
  const toastTimer = useRef(null);

  const showToast = useCallback((msg) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3500);
  }, []);

  const loadAll = useCallback(async () => {
    setBundle((p) => ({ ...p, loading: true, error: '' }));
    setFeed((p) => ({ ...p, loading: true, error: '' }));
    try {
      const b = await loadMessengerAdminBundle();
      setBundle({ loading: false, error: '', roster: b.roster, sources: b.sources, counts: b.counts, loadedAt: Date.now() });
    } catch (e) {
      setBundle((p) => ({ ...p, loading: false, error: String(e?.message || e || 'load_failed') }));
    }
    try {
      const f = await loadAdminFeed();
      setFeed({ loading: false, error: '', messages: f.messages, replies: f.replies });
    } catch (e) {
      setFeed((p) => ({ ...p, loading: false, error: String(e?.message || e || 'feed_failed') }));
    }
  }, []);

  const reloadFeed = useCallback(async () => {
    try {
      const f = await loadAdminFeed();
      setFeed({ loading: false, error: '', messages: f.messages, replies: f.replies });
    } catch (e) {
      setFeed((p) => ({ ...p, error: String(e?.message || e || 'feed_failed') }));
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const roster = bundle.roster;
  const rosterByUid = useMemo(() => new Map(roster.map((s) => [s.uid, s])), [roster]);

  /* ── 🎤 선생님 한 줄 지시 음성 입력(ko-KR) ── */
  const mic = useSpeechInput({
    lang: 'ko',
    onText: (text) => setInstruction((prev) => (prev && prev.trim() ? `${prev.trim()} ${text}` : text)),
  });

  const nowReports = useMemo(() => {
    const m = new Map();
    for (const s of roster) {
      m.set(s.uid, reportForStudent(s.uid, bundle.sources, bundle.loadedAt || Date.now()));
    }
    return m;
  }, [roster, bundle.sources, bundle.loadedAt]);

  const groups = useMemo(() => groupBatches(feed.messages, feed.replies), [feed.messages, feed.replies]);

  const visibleGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groups.filter((g) => {
      if (filter === 'replies' && !g.pendingReply) return false;
      if (filter === 'unread' && g.unconfirmedMessages.length === 0) return false;
      if (classFilter && !g.classIds.includes(classFilter)) return false;
      if (q) {
        const hay = [
          g.textKo,
          ...g.messages.map((m) => `${m.student_name || ''} ${pickTranslation(m, 'translated')} ${m.text_ko || ''}`),
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [groups, filter, classFilter, query]);

  const pendingReplyCount = useMemo(() => groups.filter((g) => g.pendingReply).length, [groups]);
  const unreadGroupCount = useMemo(() => groups.filter((g) => g.unconfirmedMessages.length > 0).length, [groups]);

  /* ───────────────────────── 초안(확인 카드) ───────────────────────── */

  const buildDraft = useCallback((patch) => {
    const base = {
      source: 'instruction',
      kind: 'text',
      bodyKo: '',
      targetMode: 'students',
      classId: '',
      selectedUids: [],
      langByUid: {},
      editedByUid: {},
      dueDate: '',
      dueLabel: '',
      pinned: false,
      batchId: newBatchId(),
    };
    setDraft((prev) => ({ ...base, ...(prev && patch && patch.keepBatchId ? { batchId: prev.batchId } : {}), ...patch }));
  }, []);

  const applyParsed = useCallback((parsed) => {
    const active = roster.filter((s) => s.active !== false);
    let uids = [];
    let targetMode = 'students';
    if (parsed.targetType === 'all') { targetMode = 'all'; uids = active.map((s) => s.uid); }
    else if (parsed.targetType === 'class') { targetMode = 'class'; uids = roster.filter((s) => s.classId === parsed.classId).map((s) => s.uid); }
    else if (parsed.targetType === 'students') { targetMode = 'students'; uids = parsed.studentUids; }
    else if (parsed.targetType === 'unread') {
      targetMode = 'unread';
      const unconfirmed = new Set(feed.messages.filter((m) => m.confirmed !== true).map((m) => m.student_uid));
      uids = active.filter((s) => unconfirmed.has(s.uid)).map((s) => s.uid);
    }
    setDraft({
      source: 'instruction',
      kind: parsed.mode,
      bodyKo: parsed.message || '',
      targetMode,
      classId: parsed.classId || '',
      selectedUids: uids,
      langByUid: {},
      editedByUid: {},
      dueDate: parsed.dueDate || '',
      dueLabel: parsed.dueLabel || '',
      pinned: !!parsed.pinned,
      batchId: newBatchId(),
    });
    const label = parsed.targetType === 'all' ? '전체'
      : parsed.targetType === 'class' ? `${CLASS_KO[parsed.classId] || ''}`
        : parsed.targetType === 'students' ? parsed.matchedStudents.map((s) => s.name).join(', ')
          : parsed.targetType === 'unread' ? '안 읽은 학생' : '대상 미지정';
    setParseNote(`해석: ${parsed.mode === 'report' ? '📊 학습이력 발송' : '✉️ 일반 메시지'} · 대상 ${label} · ${uids.length}명${parsed.dueLabel ? ` · 기한 ${parsed.dueLabel}` : ''}${parsed.pinned ? ' · 📌 고정' : ''}`);
  }, [roster, feed.messages]);

  const onParseInstruction = useCallback(() => {
    const raw = instruction.trim();
    if (!raw) { setParseNote('한 줄 지시를 입력하거나 🎤 마이크로 말해 주세요.'); return; }
    const parsed = parseTeacherInstruction(raw, roster, { today: todayKst() });
    applyParsed(parsed);
  }, [instruction, roster, applyParsed]);

  const applyTemplate = useCallback((tpl) => {
    const today = todayKst();
    let dueDate = '';
    let dueLabel = '';
    if (tpl.dueDays === 1) { dueDate = addDaysYmd(today, 1); dueLabel = '내일까지'; }
    const detected = detectDue(tpl.body, today);
    if (!dueDate && detected.date) { dueDate = detected.date; dueLabel = detected.label; }
    const active = roster.filter((s) => s.active !== false);
    setDraft({
      source: 'template',
      templateId: tpl.id,
      kind: tpl.kind,
      bodyKo: tpl.body,
      targetMode: 'all',
      classId: '',
      selectedUids: active.map((s) => s.uid),
      langByUid: {},
      editedByUid: {},
      dueDate,
      dueLabel,
      pinned: !!tpl.pinned,
      batchId: newBatchId(),
    });
    setParseNote(`템플릿 [${tpl.emoji} ${tpl.label}] 확인 카드를 열었어요. 대상·번역을 확인하고 [보내기]를 눌러야 전송돼요.`);
  }, [roster]);

  const openRemindDraft = useCallback((group) => {
    const unconfirmed = group.unconfirmedMessages || [];
    const first = group.messages[0] || {};
    setDraft({
      source: 'remind',
      kind: group.kind,
      bodyKo: first.text_ko || group.textKo,
      targetMode: 'students',
      classId: '',
      selectedUids: unconfirmed.map((m) => m.student_uid),
      langByUid: {},
      editedByUid: {},
      dueDate: group.dueDate || '',
      dueLabel: group.dueLabel || '',
      pinned: !!group.pinned,
      batchId: newBatchId(),
      remindOf: group.batchId,
    });
    setThreadUid('');
    setParseNote(`[안 읽은 학생만 다시 알림] ${unconfirmed.length}명에게 다시 보낼 확인 카드를 열었어요.`);
  }, []);

  const draftLangByUid = draft?.langByUid || {};
  const recipients = useMemo(() => resolveRecipients(draft, roster, feed.messages), [draft, roster, feed.messages]);
  const recipientSig = useMemo(
    () => recipients.map((s) => `${s.uid}:${recipientLangOf(s, draftLangByUid)}`).join('|'),
    [recipients, draftLangByUid]
  );

  // 번역 미리보기 — 본문·대상·언어가 바뀔 때만 무료 /api/tutor(tier:free) 호출(캐시)
  useEffect(() => {
    if (!draft) return undefined;
    const text = String(draft.bodyKo || '').trim();
    if (!text) return undefined;
    const langs = [...new Set(recipients.map((s) => recipientLangOf(s, draftLangByUid)))];
    const missing = langs.filter((lang) => !trCacheRef.current.has(`${lang}|${text}`));
    if (!missing.length) return undefined;
    let alive = true;
    setTrBusy(true);
    (async () => {
      for (const lang of missing) {
        const key = `${lang}|${text}`;
        if (trCacheRef.current.has(key)) continue;
        // eslint-disable-next-line no-await-in-loop
        const res = await translateFreeText(text, lang);
        trCacheRef.current.set(key, res);
        if (!alive) return;
        setDraft((prev) => (prev ? { ...prev, _trTick: (prev._trTick || 0) + 1 } : prev));
      }
      if (alive) setTrBusy(false);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft?.bodyKo, recipientSig]);

  const translationFor = useCallback((student) => {
    if (!draft) return { text: '', ok: false, provider: '' };
    const lang = recipientLangOf(student, draftLangByUid);
    const text = String(draft.bodyKo || '').trim();
    const edited = draft.editedByUid?.[student.uid];
    if (edited != null) return { text: edited, ok: true, provider: 'edited' };
    const hit = trCacheRef.current.get(`${lang}|${text}`);
    if (!hit) return { text: '', ok: false, provider: 'loading' };
    return hit;
  }, [draft, draftLangByUid]);

  const onSendDraft = useCallback(async () => {
    if (!draft || sending) return;
    const textKo = String(draft.bodyKo || '').trim();
    if (!textKo) { showToast('보낼 내용이 비어 있어요.'); return; }
    if (!recipients.length) { showToast('받을 학생을 선택해 주세요.'); return; }
    setSending(true);
    try {
      const now = Date.now();
      const items = recipients.map((s) => {
        const lang = recipientLangOf(s, draftLangByUid);
        const tr = translationFor(s);
        return {
          student: s,
          kind: draft.kind,
          textKo,
          lang,
          translated: tr.text || textKo,
          translationOk: !!tr.ok,
          report: draft.kind === 'report' ? reportForStudent(s.uid, bundle.sources, now) : null,
          pinned: !!draft.pinned,
          dueDate: draft.dueDate || '',
          dueLabel: draft.dueLabel || (draft.dueDate ? formatDueLabel(draft.dueDate) : ''),
        };
      });
      const res = await sendTeacherMessages({ teacher: user || {}, batchId: draft.batchId, items });
      setDraft(null);
      setInstruction('');
      setParseNote('');
      setExpandedBatch(res.batchId);
      showToast(`✅ ${res.created.length}명에게 보냈어요${res.failed.length ? ` (실패 ${res.failed.length})` : ''}`);
      await reloadFeed();
    } catch (e) {
      showToast(`보내기 실패: ${String(e?.message || e)}`);
    } finally {
      setSending(false);
    }
  }, [draft, sending, recipients, draftLangByUid, translationFor, bundle.sources, user, reloadFeed, showToast]);

  /* ── 보낸 메시지 동작들 ── */

  const onTogglePin = useCallback(async (group) => {
    const next = !group.pinned;
    try {
      await Promise.all(group.messages.map((m) => setMessagePinned(m.id, next)));
      showToast(next ? '📌 공지 상단 고정했어요.' : '📌 고정을 해제했어요.');
      await reloadFeed();
    } catch (e) {
      showToast(`고정 변경 실패: ${String(e?.message || e)}`);
    }
  }, [reloadFeed, showToast]);

  const onCopyBatch = useCallback(async (group) => {
    const text = buildBatchCopyText(group);
    const ok = await copyToClipboard(text);
    setCopiedKey(group.batchId);
    showToast(ok ? '📋 카톡·왓츠앱에 붙여넣을 문구를 복사했어요.' : '복사 권한이 없어 문구를 열었어요.');
  }, [showToast]);

  const onCopyPersonal = useCallback(async (message) => {
    const lang = normalizeLangCode(message.student_lang) || 'en';
    const text = buildPersonalCopyText({
      textKo: message.text_ko,
      translated: pickTranslation(message, 'translated'),
      lang,
      dueLabel: message.due_label || '',
      report: message.kind === 'report' ? message.report : null,
      commentKo: message.kind === 'report' ? message.text_ko : '',
      commentTranslated: message.kind === 'report' ? pickTranslation(message, 'translated') : '',
      studentName: message.student_name,
    });
    const ok = await copyToClipboard(text);
    showToast(ok ? `📋 ${message.student_name}님에게 보낼 문구를 복사했어요.` : '복사하지 못했어요.');
  }, [showToast]);

  const onDeleteBatch = useCallback(async (group) => {
    try {
      const ids = new Set(group.messages.map((m) => m.id));
      const relReplies = feed.replies.filter((r) => ids.has(r.message_id));
      const removed = await deleteManyMessagesAndReplies(group.messages, relReplies);
      setDeletingBatch('');
      showToast(`🗑 ${removed}건을 삭제했어요.`);
      await reloadFeed();
    } catch (e) {
      showToast(`삭제 실패: ${String(e?.message || e)}`);
    }
  }, [feed.replies, reloadFeed, showToast]);

  /* ── 학생 대화 스레드 ── */

  const threadMessages = useMemo(() => {
    if (!threadUid) return [];
    return feed.messages
      .filter((m) => m.student_uid === threadUid)
      .sort((a, b) => (Number(a.created_ts) || 0) - (Number(b.created_ts) || 0));
  }, [threadUid, feed.messages]);

  const threadReplies = useMemo(() => {
    if (!threadUid) return [];
    return feed.replies
      .filter((r) => r.student_uid === threadUid)
      .sort((a, b) => (Number(a.created_ts) || 0) - (Number(b.created_ts) || 0));
  }, [threadUid, feed.replies]);

  const threadStudent = rosterByUid.get(threadUid);
  const threadLatestMessage = threadMessages[threadMessages.length - 1] || null;
  const threadLang = (threadLatestMessage && normalizeLangCode(threadLatestMessage.student_lang)) || normalizeLangCode(threadStudent?.language) || 'en';

  const threadMic = useSpeechInput({
    lang: 'ko',
    onText: (text) => setThreadText((prev) => (prev && prev.trim() ? `${prev.trim()} ${text}` : text)),
  });

  const onSendThreadReply = useCallback(async () => {
    const ko = threadText.trim();
    if (!ko || !threadLatestMessage || threadSending) return;
    setThreadSending(true);
    try {
      const res = await sendTeacherReply({ teacher: user || {}, message: threadLatestMessage, textKo: ko });
      if (!res.ok) throw new Error(res.reason || 'send_failed');
      setThreadText('');
      showToast(`✅ ${threadLatestMessage.student_name}님에게 답장을 보냈어요(자동 번역 포함).`);
      await reloadFeed();
    } catch (e) {
      showToast(`답장 실패: ${String(e?.message || e)}`);
    } finally {
      setThreadSending(false);
    }
  }, [threadText, threadLatestMessage, threadSending, user, reloadFeed, showToast]);

  const openThread = useCallback((uid) => {
    setThreadUid(uid);
    setThreadText('');
    setExpandedBatch('');
    try { document.getElementById('messenger-thread')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* noop */ }
  }, []);

  const activeCount = roster.filter((s) => s.active !== false).length;

  return (
    <div className="space-y-4" data-testid="messenger-section">
      {/* ── 안내 + 요약 ── */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><Send className="h-5 w-5" /></span>
          <div className="min-w-0 text-sm leading-relaxed text-slate-600">
            <p className="font-bold text-slate-800">📨 학생 전달함 — 선생님 한국어 ↔ 학생 언어 양방향 자동 번역 (₩0)</p>
            <p className="mt-0.5 text-[13px]">
              한 줄로 지시하면 대상·기한·번역 초안을 만들고, <b className="text-slate-800">확인 카드에서 [보내기]를 눌러야만</b> 전송돼요.
              학생은 내 언어로 읽고 [✅ 확인했어요]·답장을 보내면 여기서 한국어로 바로 보여요.
            </p>
          </div>
          <Button type="button" variant="outline" onClick={loadAll} disabled={bundle.loading || feed.loading} className="h-9 shrink-0 rounded-xl border-slate-200 text-xs font-bold" data-testid="messenger-refresh">
            <RefreshCw className={`mr-1 h-4 w-4 ${bundle.loading ? 'animate-spin' : ''}`} />새로고침
          </Button>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500" data-testid="messenger-summary">
          <span>학생 <b className="text-slate-700">{roster.length}명</b> (전체 대상 {activeCount}명)</span>
          <span>·</span>
          <span>보낸 메시지 <b className="text-slate-700">{feed.messages.length}건</b> / {groups.length}회차</span>
          <span>·</span>
          <span>답장 대기 <b className="text-rose-600">{pendingReplyCount}</b></span>
          <span>·</span>
          <span>미확인 회차 <b className="text-amber-600">{unreadGroupCount}</b></span>
          {bundle.loadedAt ? <span>· 마지막 불러오기 {formatKstDateTime(bundle.loadedAt)} (무료 조회 · 열 때/새로고침만)</span> : null}
        </div>
        {bundle.error || feed.error ? (
          <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs font-bold text-amber-800">
            불러오기 오류가 있어요({bundle.error || feed.error}). [새로고침]을 눌러 주세요.
          </div>
        ) : null}
      </div>

      {/* ── ① 한 줄 자연어 지시 + 🎤 마이크 ── */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4" data-testid="messenger-composer">
        <label htmlFor="messenger-instruction" className="text-sm font-extrabold text-slate-800">✍️ 한 줄 자연어 지시</label>
        <div className="mt-2 flex items-start gap-2">
          <textarea
            id="messenger-instruction"
            data-testid="messenger-instruction-input"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) onParseInstruction(); }}
            rows={2}
            maxLength={300}
            placeholder="예) 초급반한테 내일까지 숙제 내라고 전해줘 · 전체한테 학습이력 보내줘 · Amina한테 오늘 잘했다고 전해줘"
            className="min-h-[56px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-[15px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="button"
            onClick={mic.toggle}
            data-testid="messenger-mic"
            aria-label="음성 입력"
            title="🎤 음성 입력 (한국어)"
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border transition ${mic.listening ? 'border-rose-300 bg-rose-50 ring-2 ring-rose-300' : 'border-slate-300 bg-white hover:bg-slate-100'}`}
          >
            <Mic className={`h-5 w-5 ${mic.listening ? 'text-rose-600' : 'text-slate-600'}`} />
          </button>
        </div>
        {mic.hintKey ? (
          <p data-testid="messenger-mic-hint" role="status" className={`mt-1 text-xs font-bold ${mic.listening ? 'text-indigo-600' : 'text-amber-700'}`}>
            {mic.listening ? '🎤 듣고 있어요… 말이 끝나면 입력창에 채워져요(자동 발송 안 됨). 다시 누르면 멈춰요.' : (
              mic.hintKey === 'p21.msg.micNotSupported' ? '이 브라우저는 음성 입력을 지원하지 않아요. 키보드 마이크나 타자로 입력해 주세요.'
                : mic.hintKey === 'p21.msg.micDenied' ? '마이크 권한이 필요해요. 브라우저 주소창의 마이크 허용을 켜 주세요.'
                  : mic.hintKey === 'p21.msg.micNoSpeech' ? '소리가 들리지 않았어요. 마이크 가까이에서 다시 말해 주세요.'
                    : '음성 입력을 시작하지 못했어요. 다시 눌러 주세요.'
            )}
          </p>
        ) : null}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Button type="button" onClick={onParseInstruction} data-testid="messenger-parse-btn" className="h-10 rounded-xl bg-indigo-600 font-extrabold text-white hover:bg-indigo-700">
            <Sparkles className="mr-1.5 h-4 w-4" />지시 해석 → 미리보기
          </Button>
          {EXAMPLES.map((ex, i) => (
            <button
              key={ex}
              type="button"
              data-testid={`messenger-example-${i}`}
              onClick={() => setInstruction(ex)}
              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
            >
              {ex}
            </button>
          ))}
        </div>
        {parseNote ? <p data-testid="messenger-parse-note" className="mt-2 rounded-xl bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-800">{parseNote}</p> : null}
      </div>

      {/* ── ② 원터치 빠른 템플릿 7종 ── */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4" data-testid="messenger-templates">
        <div className="text-sm font-extrabold text-slate-800">⚡ 원터치 빠른 템플릿 7종 <span className="text-xs font-semibold text-slate-500">(누르면 확인 카드가 열려요 — 자동 발송 아님)</span></div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => applyTemplate(tpl)}
              data-testid={`template-${tpl.id}`}
              className={`rounded-xl border px-3 py-2 text-[13px] font-bold transition ${tpl.kind === 'report' ? 'border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100' : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-slate-50'}`}
            >
              {tpl.emoji} {tpl.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── ③ 확인 카드(미리보기) — [보내기] 전에 반드시 여기를 거친다 ── */}
      {draft ? (
        <div className="rounded-2xl border-2 border-indigo-400 bg-white p-4 shadow-md" data-testid="messenger-draft-card">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${draft.kind === 'report' ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-100 text-slate-700'}`} data-testid="draft-mode-badge">
              {draft.kind === 'report' ? '📊 학습이력 발송 모드' : '✉️ 일반 메시지'}
              {draft.source === 'remind' ? ' · 다시 알림' : ''}
            </span>
            <span className="text-sm font-extrabold text-slate-800">확인 카드 — 대상·번역을 확인하고 [보내기]를 누르면 전송돼요</span>
            <button type="button" onClick={() => setDraft(null)} className="ml-auto rounded-lg px-2 py-1 text-xs font-bold text-slate-500 hover:bg-slate-100" data-testid="draft-cancel-btn">
              <X className="mr-0.5 inline h-3.5 w-3.5" />취소
            </button>
          </div>

          {/* 대상 */}
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-slate-600">
              <Users className="h-4 w-4" />받을 학생
              <span className="ml-1 text-indigo-700" data-testid="draft-recipient-count">대상 {recipients.length}명</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {[
                { key: 'all', label: '전체' },
                { key: 'class', label: '반별' },
                { key: 'students', label: '특정 학생' },
                { key: 'unread', label: '안 읽은 학생' },
              ].map((m) => (
                <button
                  key={m.key}
                  type="button"
                  data-testid={`draft-target-${m.key}`}
                  onClick={() => setDraft((prev) => ({ ...prev, targetMode: m.key }))}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-extrabold ${draft.targetMode === m.key ? 'bg-indigo-600 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'}`}
                >
                  {m.label}
                </button>
              ))}
              {draft.targetMode === 'class' ? (
                <select
                  data-testid="draft-class-select"
                  value={draft.classId}
                  onChange={(e) => setDraft((prev) => ({ ...prev, classId: e.target.value }))}
                  className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-slate-700"
                >
                  <option value="">반 선택</option>
                  {Object.keys(CLASS_KO).map((cid) => <option key={cid} value={cid}>{CLASS_KO[cid]}</option>)}
                </select>
              ) : null}
            </div>
            {draft.targetMode === 'students' ? (
              <div className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2">
                {roster.map((s) => {
                  const on = (draft.selectedUids || []).includes(s.uid);
                  return (
                    <label key={s.uid} className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                      <input
                        type="checkbox"
                        data-testid={`draft-student-check-${s.uid}`}
                        checked={on}
                        onChange={(e) => setDraft((prev) => {
                          const set = new Set(prev.selectedUids || []);
                          if (e.target.checked) set.add(s.uid); else set.delete(s.uid);
                          return { ...prev, selectedUids: [...set] };
                        })}
                      />
                      <span className="font-bold text-slate-800">{s.name}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">{s.classLabel}</span>
                      {(MESSENGER_LANGUAGES.find((l) => l.code === s.language) || {}).englishName || s.language}
                      {s.appStatus === 'rejected' ? <span className="text-[10px] font-bold text-rose-500">반려</span> : null}
                    </label>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* 본문 · 기한 · 고정 */}
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
            <div>
              <label htmlFor="draft-text-ko" className="text-xs font-extrabold text-slate-600">{draft.kind === 'report' ? '선생님 코멘트 (한국어)' : '보낼 메시지 (한국어 원문)'}</label>
              <textarea
                id="draft-text-ko"
                data-testid="draft-text-ko"
                value={draft.bodyKo}
                onChange={(e) => setDraft((prev) => ({ ...prev, bodyKo: e.target.value, editedByUid: {} }))}
                rows={3}
                maxLength={600}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="flex flex-col gap-2 sm:w-44">
              <div>
                <label htmlFor="draft-due-date" className="text-xs font-extrabold text-slate-600">마감/기한 배지 (선택)</label>
                <input
                  id="draft-due-date"
                  type="date"
                  data-testid="draft-due-date"
                  value={draft.dueDate || ''}
                  onChange={(e) => {
                    const d = e.target.value;
                    setDraft((prev) => ({ ...prev, dueDate: d, dueLabel: d ? formatDueLabel(d) : '' }));
                  }}
                  className="mt-1 h-9 w-full rounded-xl border border-slate-300 bg-white px-2 text-xs font-bold text-slate-700"
                />
                {draft.dueLabel ? <div className="mt-1 text-[11px] font-bold text-rose-600" data-testid="draft-due-label">⏳ {draft.dueLabel}</div> : null}
              </div>
              <button
                type="button"
                data-testid="draft-pin-toggle"
                onClick={() => setDraft((prev) => ({ ...prev, pinned: !prev.pinned }))}
                className={`rounded-xl border px-2 py-2 text-xs font-extrabold ${draft.pinned ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-slate-200 bg-white text-slate-600'}`}
              >
                📌 공지 상단 고정 {draft.pinned ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          {/* 학생별 번역·리포트 미리보기 */}
          <div className="mt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-slate-600">
              <span>{draft.kind === 'report' ? '📊 학생별 학습 리포트 + 번역 코멘트 미리보기 (각자 자기 기록만 전송)' : '🌍 학생별 번역 미리보기 (수정 가능)'}</span>
              <span className="font-semibold text-slate-400">{trBusy ? '무료 번역 중…' : '무료 번역 · /api/tutor tier:free'}</span>
            </div>
            <div className="mt-2 space-y-2" data-testid="draft-recipients">
              {recipients.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs font-bold text-slate-500">받을 학생이 없어요. 대상을 선택해 주세요.</div>
              ) : null}
              {recipients.map((s) => {
                const lang = recipientLangOf(s, draftLangByUid);
                const tr = translationFor(s);
                const edited = draft.editedByUid?.[s.uid];
                const report = draft.kind === 'report' ? nowReports.get(s.uid) : null;
                const metrics = report ? getReportMetrics(report) : [];
                const imp = report ? reportImprovement(report) : { dir: 'none' };
                return (
                  <div key={s.uid} data-testid={`draft-student-${s.uid}`} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-extrabold text-slate-800">{s.name}</span>
                      <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-500">{s.classLabel}</span>
                      <select
                        data-testid={`draft-student-lang-${s.uid}`}
                        aria-label={`${s.name} 번역 언어`}
                        value={lang}
                        onChange={(e) => setDraft((prev) => ({ ...prev, langByUid: { ...(prev.langByUid || {}), [s.uid]: e.target.value } }))}
                        className="h-7 rounded-lg border border-slate-300 bg-white px-1.5 text-[11px] font-bold text-slate-700"
                      >
                        {MESSENGER_LANGUAGES.map((l) => (
                          <option key={l.code} value={l.code}>{l.label} ({l.englishName})</option>
                        ))}
                      </select>
                      {tr.provider === 'preset' ? <span className="text-[10px] font-bold text-emerald-600">오프라인 번역</span> : null}
                      {tr.ok && tr.provider !== 'edited' && tr.provider !== 'preset' ? <span className="text-[10px] font-bold text-slate-400">{tr.provider}</span> : null}
                    </div>
                    {draft.kind === 'report' && report ? (
                      <div className="mt-1.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-slate-600">
                          <span className="text-indigo-700">📊 내 학습 리포트</span>
                          {imp.dir === 'up' ? <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-emerald-700">↑ 향상 {imp.delta != null ? `${imp.delta > 0 ? '+' : ''}${imp.delta}%p` : ''}</span> : null}
                          {imp.dir === 'down' ? <span className="rounded-full bg-rose-50 px-1.5 py-0.5 text-rose-700">↓ 보완 필요 {imp.delta != null ? `${imp.delta}%p` : ''}</span> : null}
                          {report.hasAny ? null : <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-amber-700">기록 없음</span>}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1" data-testid={`draft-report-metrics-${s.uid}`}>
                          {metrics.length ? metrics.map((r) => (
                            <span key={r.key} className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-bold text-slate-700">
                              {r.key === 'sessions' ? '세션' : r.key === 'questions' ? '문제' : r.key === 'accuracy' ? '정답률' : r.key === 'recent7' ? '최근7일' : r.key === 'studyDays' ? '학습일' : r.key === 'streak' ? '연속' : r.key === 'stamps' ? '스탬프' : r.key === 'speaking' ? '입트임' : r.key === 'speakingTrend' ? '입트임 추이' : r.key === 'listenRepeat' ? '듣기' : r.key === 'topGame' ? '많이 한 게임' : '마지막 학습'} {r.value}
                              {r.sub ? ` ${r.sub}` : ''}
                            </span>
                          )) : <span className="text-[11px] font-bold text-amber-700">기록 없음 — 수치 없이 코멘트만 전송돼요</span>}
                        </div>
                        <div className="mt-1 text-[11px] font-semibold text-slate-500">{reportSummaryKo(report)}</div>
                      </div>
                    ) : null}
                    <textarea
                      data-testid={`draft-student-translation-${s.uid}`}
                      aria-label={`${s.name} 번역문`}
                      value={edited != null ? edited : (tr.text || '')}
                      onChange={(e) => setDraft((prev) => ({ ...prev, editedByUid: { ...(prev.editedByUid || {}), [s.uid]: e.target.value } }))}
                      rows={2}
                      placeholder={tr.ok ? '' : (tr.provider === 'loading' ? '번역 중…' : '번역을 불러오지 못했어요 — 원문 그대로 전송됩니다')}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[13px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDraft(null)} className="h-11 rounded-xl border-slate-300 font-bold" data-testid="draft-cancel-btn2">취소</Button>
            <Button
              type="button"
              onClick={onSendDraft}
              disabled={sending || trBusy || recipients.length === 0 || !String(draft.bodyKo || '').trim()}
              data-testid="draft-send-btn"
              className="h-11 rounded-xl bg-indigo-600 px-5 font-extrabold text-white hover:bg-indigo-700"
            >
              <Send className="mr-1.5 h-4 w-4" />
              {sending ? '보내는 중…' : `보내기 (${recipients.length}명)`}
            </Button>
          </div>
        </div>
      ) : null}

      {/* ── ④ 보낸 메시지 현황 (통계 · 필터 · 검색) ── */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4" data-testid="messenger-sent">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-extrabold text-slate-800">📤 보낸 메시지 현황</span>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {[
              { key: 'all', label: `전체 ${groups.length}` },
              { key: 'replies', label: `답장 대기 ${pendingReplyCount}` },
              { key: 'unread', label: `미확인 ${unreadGroupCount}` },
            ].map((f) => (
              <button
                key={f.key}
                type="button"
                data-testid={`filter-${f.key}`}
                onClick={() => setFilter(f.key)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-extrabold ${filter === f.key ? 'bg-slate-800 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'}`}
              >
                {f.label}
              </button>
            ))}
            <select
              data-testid="filter-class"
              aria-label="반별 필터"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-slate-700"
            >
              <option value="">반별: 전체</option>
              {Object.keys(CLASS_KO).map((cid) => <option key={cid} value={cid}>{CLASS_KO[cid]}</option>)}
            </select>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                aria-label="학생 이름·내용 검색"
                data-testid="messenger-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="학생 이름 · 내용 검색"
                className="h-8 w-40 rounded-lg pl-7 text-xs"
              />
            </div>
          </div>
        </div>

        {feed.loading && groups.length === 0 ? (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm font-bold text-slate-500">불러오는 중…</div>
        ) : null}
        {!feed.loading && visibleGroups.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs font-bold text-slate-500">
            {groups.length === 0 ? '아직 보낸 메시지가 없어요. 위 한 줄 지시나 템플릿으로 첫 메시지를 보내 보세요.' : '조건에 맞는 메시지가 없어요.'}
          </div>
        ) : null}

        <div className="mt-3 space-y-3">
          {visibleGroups.map((g) => {
            const expanded = expandedBatch === g.batchId;
            return (
              <div key={g.batchId} data-testid={`batch-card-${g.batchId}`} className={`rounded-2xl border bg-white p-3 ${g.pinned ? 'border-amber-300 ring-1 ring-amber-200' : 'border-slate-200'}`}>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-slate-500">
                  <span className={`rounded-full px-2 py-0.5 ${g.kind === 'report' ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-100 text-slate-700'}`}>
                    {g.kind === 'report' ? '📊 학습이력' : '✉️ 메시지'}
                  </span>
                  {g.pinned ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">📌 공지</span> : null}
                  {g.dueLabel ? <span className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-700">⏳ {g.dueLabel}</span> : null}
                  <span className="font-semibold tabular-nums text-slate-400">{formatKstDateTime(g.created_at)}</span>
                </div>
                <p className="mt-1.5 break-words text-[15px] font-bold leading-relaxed text-slate-800">{g.textKo}</p>

                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-extrabold" data-testid={`batch-stats-${g.batchId}`}>
                  <span className="rounded-lg bg-slate-100 px-2 py-1 text-slate-700">대상 {g.targetCount}명</span>
                  <span className="rounded-lg bg-emerald-50 px-2 py-1 text-emerald-700">✅ 확인 {g.confirmedCount}명</span>
                  <span className="rounded-lg bg-indigo-50 px-2 py-1 text-indigo-700">⏳ 미확인 {g.unconfirmedMessages.length}명</span>
                  <span className="rounded-lg bg-rose-50 px-2 py-1 text-rose-700">💬 답장 {g.replyCount}개{g.pendingReply ? ' · 답장 대기' : ''}</span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid={`batch-expand-btn-${g.batchId}`}
                    onClick={() => setExpandedBatch(expanded ? '' : g.batchId)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    {expanded ? <ChevronUp className="mr-0.5 inline h-3.5 w-3.5" /> : <ChevronDown className="mr-0.5 inline h-3.5 w-3.5" />}
                    학생별 보기 ({g.targetCount})
                  </button>
                  <button
                    type="button"
                    data-testid={`batch-remind-btn-${g.batchId}`}
                    onClick={() => openRemindDraft(g)}
                    disabled={g.unconfirmedMessages.length === 0}
                    className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-extrabold text-amber-800 hover:bg-amber-100 disabled:opacity-40"
                  >
                    🔔 안 읽은 학생만 다시 알림 ({g.unconfirmedMessages.length})
                  </button>
                  <button
                    type="button"
                    data-testid={`batch-pin-btn-${g.batchId}`}
                    onClick={() => onTogglePin(g)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-extrabold ${g.pinned ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
                  >
                    <Pin className="mr-0.5 inline h-3.5 w-3.5" />{g.pinned ? '고정 해제' : '공지 상단 고정'}
                  </button>
                  <button
                    type="button"
                    data-testid={`batch-copy-btn-${g.batchId}`}
                    onClick={() => onCopyBatch(g)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Copy className="mr-0.5 inline h-3.5 w-3.5" />{copiedKey === g.batchId ? '복사됨 ✓' : '카톡·왓츠앱 복사'}
                  </button>
                  {deletingBatch === g.batchId ? (
                    <span className="inline-flex items-center gap-1">
                      <button type="button" data-testid={`batch-delete-confirm-${g.batchId}`} onClick={() => onDeleteBatch(g)} className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-extrabold text-white">삭제 확인</button>
                      <button type="button" onClick={() => setDeletingBatch('')} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-bold text-slate-500">취소</button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      data-testid={`batch-delete-btn-${g.batchId}`}
                      onClick={() => setDeletingBatch(g.batchId)}
                      className="ml-auto rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-400 hover:border-rose-300 hover:text-rose-600"
                    >
                      <Trash2 className="mr-0.5 inline h-3.5 w-3.5" />삭제
                    </button>
                  )}
                </div>

                {expanded ? (
                  <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2.5" data-testid={`batch-recipients-${g.batchId}`}>
                    {g.messages.map((m) => (
                      <div key={m.id} data-testid={`batch-recipient-${g.batchId}-${m.student_uid}`} className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs">
                        <span className="text-[13px] font-extrabold text-slate-800">{m.student_name}</span>
                        <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-500">{m.student_class || CLASS_KO[m.student_class_id] || '미배정'}</span>
                        <span className="text-[10px] font-bold text-slate-500">{(MESSENGER_LANGUAGES.find((l) => l.code === normalizeLangCode(m.student_lang)) || {}).englishName || m.student_lang}</span>
                        {m.confirmed ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700" data-testid={`recipient-status-${m.id}`}>✅ 확인 {m.confirmed_at ? formatKstDateTime(m.confirmed_at).slice(5, 16) : ''}</span>
                        ) : (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800" data-testid={`recipient-status-${m.id}`}>⏳ 미확인</span>
                        )}
                        {m._replyCount > 0 ? <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">💬 답장 {m._replyCount}</span> : null}
                        <span className="ml-auto inline-flex items-center gap-1">
                          <button type="button" data-testid={`recipient-copy-${g.batchId}-${m.student_uid}`} onClick={() => onCopyPersonal(m)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100">
                            <Copy className="mr-0.5 inline h-3 w-3" />복사
                          </button>
                          <button type="button" data-testid={`recipient-thread-${g.batchId}-${m.student_uid}`} onClick={() => openThread(m.student_uid)} className="rounded-lg border border-indigo-300 bg-indigo-50 px-2 py-1 text-[11px] font-extrabold text-indigo-700 hover:bg-indigo-100">
                            <MessageCircle className="mr-0.5 inline h-3 w-3" />대화 보기
                          </button>
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── ⑤ 학생별 양방향 번역 스레드 ── */}
      {threadUid && threadStudent ? (
        <div id="messenger-thread" className="rounded-2xl border-2 border-indigo-400 bg-white p-4 shadow-md" data-testid="thread-panel">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-extrabold text-indigo-900">💬 {threadStudent.name}님과의 대화</span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-600">{threadStudent.classLabel}</span>
            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-bold text-indigo-700">{langLabel(threadLang)}</span>
            <button type="button" onClick={() => setThreadUid('')} data-testid="thread-close" className="ml-auto rounded-lg px-2 py-1 text-xs font-bold text-slate-500 hover:bg-slate-100">
              <X className="mr-0.5 inline h-3.5 w-3.5" />닫기
            </button>
          </div>

          <div className="mt-3 max-h-[420px] space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-3" data-testid="thread-messages">
            {threadMessages.length === 0 ? <div className="text-center text-xs font-bold text-slate-500">보낸 메시지가 없어요.</div> : null}
            {threadMessages.map((m) => {
              const relReplies = threadReplies.filter((r) => r.message_id === m.id);
              return (
                <div key={m.id} className="space-y-1.5">
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5" data-testid={`thread-msg-${m.id}`}>
                    <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold text-slate-500">
                      <span className={m.kind === 'report' ? 'text-indigo-700' : ''}>{m.kind === 'report' ? '📊 내 학습 리포트(선생님 → 학생)' : '✉️ 선생님 메시지'}</span>
                      {m.pinned ? <span className="text-amber-700">📌</span> : null}
                      {m.due_label ? <span className="text-rose-600">⏳ {m.due_label}</span> : null}
                      {m.confirmed ? <span className="text-emerald-700">✅ 확인됨</span> : <span className="text-amber-700">⏳ 미확인</span>}
                      <span className="ml-auto font-semibold text-slate-400 tabular-nums">{formatKstDateTime(m.created_at)}</span>
                    </div>
                    <p className="text-[14px] font-bold leading-relaxed text-slate-800">{m.kind === 'report' ? `💬 ${m.text_ko}` : m.text_ko}</p>
                    <p className="mt-1 text-[12px] font-semibold text-slate-500">🌍 {pickTranslation(m, 'translated')}</p>
                    {m.kind === 'report' && m.report ? (
                      <p className="mt-1 rounded-lg bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-600">📊 {reportSummaryKo(m.report)}</p>
                    ) : null}
                  </div>
                  {relReplies.map((r) => {
                    const isTeacher = r.from_role === 'teacher';
                    const tr = pickTranslation(r, 'translated') || r.text_original || '';
                    return (
                      <div key={r.id} data-testid={`thread-reply-${r.id}`} className={`ml-3 rounded-xl border p-2.5 ${isTeacher ? 'border-indigo-200 bg-indigo-50' : 'border-rose-200 bg-rose-50/60'}`}>
                        <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold text-slate-500">
                          <span className={isTeacher ? 'text-indigo-700' : 'text-rose-700'}>{isTeacher ? '↩️ 선생님 답장' : '💬 학생 답장 → 한국어 자동 번역'}</span>
                          {r.translation_ok === false ? <span className="text-amber-700">번역 실패(원문)</span> : null}
                          <span className="ml-auto font-semibold text-slate-400 tabular-nums">{formatKstDateTime(r.created_at)}</span>
                        </div>
                        {isTeacher ? (
                          <>
                            <p className="text-[14px] font-bold text-indigo-900">{r.text_ko}</p>
                            <p className="mt-0.5 text-[12px] font-semibold text-slate-500">🌍 {tr}</p>
                          </>
                        ) : (
                          <>
                            <p className="break-words text-[18px] font-extrabold leading-relaxed text-slate-900" data-testid={`thread-reply-ko-${r.id}`}>{r.text_ko}</p>
                            <details className="mt-1">
                              <summary className="cursor-pointer text-[11px] font-bold text-slate-500">원문 보기 ({langLabel(r.original_lang)})</summary>
                              <p className="mt-1 rounded-lg bg-white px-2 py-1 text-[13px] font-semibold text-slate-600" data-testid={`thread-reply-orig-${r.id}`}>{r.text_original}</p>
                            </details>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {/* 빠른 답장 칩 + 답장 입력 + 🎤 */}
          <div className="mt-3">
            <div className="flex flex-wrap gap-1.5" data-testid="quick-replies">
              {QUICK_REPLIES.map((q, i) => (
                <button
                  key={q}
                  type="button"
                  data-testid={`quick-reply-${i}`}
                  onClick={() => setThreadText((prev) => (prev && prev.trim() ? `${prev.trim()} ${q}` : q))}
                  className="rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
                >
                  {q}
                </button>
              ))}
            </div>
            <div className="mt-2 flex items-start gap-1.5">
              <textarea
                data-testid="thread-reply-input"
                value={threadText}
                onChange={(e) => setThreadText(e.target.value)}
                rows={2}
                maxLength={600}
                placeholder={`${threadStudent.name}님에게 보낼 답장 (한국어 → ${langLabel(threadLang)} 자동 번역)`}
                className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={threadMic.toggle}
                data-testid="thread-reply-mic"
                aria-label="음성 입력"
                title="🎤 음성 입력 (한국어)"
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border transition ${threadMic.listening ? 'border-rose-300 bg-rose-50 ring-2 ring-rose-300' : 'border-slate-300 bg-white hover:bg-slate-100'}`}
              >
                <Mic className={`h-5 w-5 ${threadMic.listening ? 'text-rose-600' : 'text-slate-600'}`} />
              </button>
            </div>
            {threadMic.hintKey ? (
              <p data-testid="thread-reply-mic-hint" className={`mt-1 text-xs font-bold ${threadMic.listening ? 'text-indigo-600' : 'text-amber-700'}`}>
                {threadMic.listening ? '🎤 듣고 있어요… 말이 끝나면 입력창에 채워져요.' : '이 브라우저는 음성 입력을 지원하지 않아요. 키보드 마이크나 타자로 입력해 주세요.'}
              </p>
            ) : null}
            <div className="mt-2 flex justify-end">
              <Button
                type="button"
                onClick={onSendThreadReply}
                disabled={threadSending || !threadText.trim() || !threadLatestMessage}
                data-testid="thread-reply-send"
                className="h-10 rounded-xl bg-indigo-600 px-4 font-extrabold text-white hover:bg-indigo-700"
              >
                <Send className="mr-1.5 h-4 w-4" />{threadSending ? '보내는 중…' : '답장 보내기(자동 번역)'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div data-testid="messenger-toast" role="status" className="fixed bottom-5 left-1/2 z-50 max-w-[92vw] -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-center text-sm font-bold text-white shadow-lg">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
