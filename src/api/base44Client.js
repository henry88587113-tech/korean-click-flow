/**
 * base44Client.js — Base44 SDK 를 대체하는 클라이언트.
 *
 * 원본 말문클릭은 Base44 플랫폼(엔티티 DB + 서버리스 함수 157개) 위에서 돌았다.
 * 이 이식본은 같은 코드를 그대로 두고 아래 표면만 Firebase 로 바꿔 끼운다.
 *
 *   base44.entities.<Name>...        → Firestore 컬렉션 (src/api/db.js)
 *   base44.functions.invoke(name, p) → 브라우저에서 실행되는 로컬 구현 (src/api/functions.js)
 *   base44.auth.*                    → Firebase Auth (src/api/auth.js)
 *   base44.integrations.Core.*       → 파일은 data URL 로, LLM 은 미지원 안내
 *   base44.analytics.track           → no-op (Firebase Analytics 미사용)
 *
 * 서버 함수가 브라우저에서 도는 이유: Firebase Spark(무료)에서는 Cloud Functions 를
 * 배포할 수 없기 때문이다. 채점·출제 로직은 정답을 클라이언트에 내려주지 않도록
 * question_code 로 정답표를 조회하는 형태를 유지했다.
 */
import { createEntityApi } from './db';
import { authApi } from './auth';
import { invokeLocalFunction } from './functions';
import { firebaseApp } from '@/lib/firebase';

const entityCache = new Map();

function entity(name) {
  if (!entityCache.has(name)) {
    entityCache.set(name, createEntityApi(name, () => authApi.currentUserSync?.() || null));
  }
  return entityCache.get(name);
}

const ENTITY_NAMES = [
  'AnalyticsUserTag', 'AttributionEvent', 'BugReport', 'CertificateRecord', 'CertificateTemplate',
  'CountryPricingMapping', 'Exam', 'ExamAnswer', 'ExamAttempt', 'ExamQuestion', 'ExamReview',
  'ExamReviewReport', 'ExamShareEvent', 'ExamTrialSession', 'ExamTrialSet', 'FaqKnowledge',
  'FreeEducationAdminNote', 'GameAnswer', 'GameAttempt', 'GameSession', 'ImageWordTypingCycle',
  'ImageWordTypingIssuance', 'ImageWordTypingSeen', 'InitialConsonantWord', 'LearningSession',
  'LevelAssessment', 'LevelAssessmentAnswer', 'ListenRepeatBook', 'ListenRepeatLearningSession',
  'ListenRepeatProgress', 'ListenRepeatProgressBackup', 'ListenRepeatStep', 'Notice', 'Notification',
  'NotificationOccurrence', 'NotificationRead', 'PartnerApplication', 'PartnerClickLog',
  'PartnerReassignAudit', 'PartnerReferral', 'PaymentOrder', 'PremiumEntitlement', 'PricingTier',
  'PromotionVideo', 'QuestionBank', 'QuestionIssueReport', 'QuestionMaterialBatch', 'QuestionSeen',
  'QuestionSet', 'Review', 'ReviewHelpfulVote', 'ReviewReport', 'SentenceChainWrongNote',
  'SentenceOrderCycle', 'SentenceOrderIssuance', 'StudentCard', 'StudentCardApplication',
  'StudentCardSequence', 'StudentCardTemplate', 'StudentPartner', 'SupportInquiry', 'Survey',
  'SurveyResponse', 'Textbook', 'TextbookBookmark', 'TextbookComment', 'TextbookLearningProgress',
  'TextbookLike', 'TextbookStudySession', 'TextbookView', 'User', 'UserAccountStatus', 'UserConsent',
  'UserProfile', 'UserSignupAttribution', 'VerificationAudit', 'VideoPost', 'VisitorPresence',
  'VisitorSession', 'WordRushEntry', 'WordRushSession',
];

const entities = new Proxy(
  {},
  {
    get(_target, prop) {
      if (typeof prop !== 'string') return undefined;
      return entity(prop);
    },
  }
);

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('파일을 읽을 수 없습니다.'));
    reader.readAsDataURL(file);
  });
}

const MAX_UPLOAD_BYTES = 720 * 1024;

const integrations = {
  Core: {
    async UploadFile({ file } = {}) {
      if (!file) throw new Error('no_file');
      if (file.size > MAX_UPLOAD_BYTES) {
        const err = new Error('파일이 너무 큽니다. 700KB 이하 이미지를 사용해 주세요.');
        err.status = 413;
        throw err;
      }
      const file_url = await fileToDataUrl(file);
      return { file_url, data: { file_url } };
    },
    async UploadPrivateFile({ file } = {}) {
      return this.UploadFile({ file });
    },
    async InvokeLLM() {
      const err = new Error('이 배포본에서는 AI 판정을 사용할 수 없습니다.');
      err.status = 501;
      throw err;
    },
  },
};

const analytics = {
  track() {
    return true;
  },
};

export const base44 = {
  entities,
  asServiceRole: { entities },
  functions: {
    async invoke(name, payload = {}) {
      const data = await invokeLocalFunction(name, payload);
      return { data };
    },
  },
  auth: authApi,
  integrations,
  analytics,
  appId: 'korean-click-flow',
  ENTITY_NAMES,
  firebaseApp,
};

export default base44;
