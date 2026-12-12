# 말문클릭 알림 기능 — 완성 버전 상태 기록

> 기준 시각: 2026-08-02 (Asia/Seoul)
> 상태: 완성 버전 (Verified Complete)
> 본 문서는 코드 수정 없이 현재 확인 완료된 상태만 기록한 것입니다.

---

## 1. 확인 완료 항목

| # | 기능 | 상태 | 비고 |
|---|------|------|------|
| 1 | 개인 1명 알림 발송 | 정상 | target_type=individual, target_user_ids 단일 |
| 2 | 개인 여러 명 알림 발송 | 정상 | target_user_ids 배열, 관리자 계정 제외 |
| 3 | 전체 학습자 알림 발송 | 정상 | target_type=all |
| 4 | 레벨별 알림 발송 | 정상 | target_type=levels, target_levels(beginner/intermediate/advanced) |
| 5 | 임시저장(draft) | 정상 | 제목만으로 저장, status=draft, 사용자 미노출 |
| 6 | 임시저장 수정(계속 작성) | 정상 | 기존 초안 다시 열기 |
| 7 | 임시저장 삭제(실제 삭제) | 정상 | 초안 전용 실제 delete, 발송 완료와 분리 |
| 8 | 알림 발송 취소(노출 중지) | 정상 | status=cancelled |
| 9 | 이미지 표시 | 정상 | image_url, https/http 허용, 로딩 실패 시 안내 |
| 10 | 유튜브 영상 표시 | 정상 | youtube_url, youtube-nocookie embed, 16:9, 전체화면 |
| 11 | 단건 읽음 처리 | 정상 | markNotificationRead 백엔드, NotificationRead 중복 방지 |
| 12 | 모두 읽음 처리 | 정상 | markAllNotificationsRead 백엔드, 개인 대상 가시성 판별 |
| 13 | 발송 내용 다시 보기(상세 모달) | 정상 | 읽기 전용 AdminNotificationDetailModal, 행/제목 클릭 |
| 14 | 관리자 목록에서 발송 기록 제거 | 정상 | admin_archived=true soft archive, 실제 삭제 아님 |
| 15 | 사용자 알림 데이터 유지 | 정상 | 제거 시 사용자 알림함·읽음·배지 영향 없음 |
| 16 | 빨간 배지(미읽음 수) | 정상 | useNotifications polling, unreadCount |
| 17 | 알림 종 아이콘 | 정상 | NotificationBell |
| 18 | 노출 시작/종료 시각 | 정상 | starts_at / expires_at, 서버 시간 판별 |
| 19 | 연결 페이지 링크 | 정상 | link_url, 내부 경로/https URL |

---

## 2. 아키텍처 요약

### 엔티티
- **Notification** — 알림 본문 1건 저장. RLS: admin-only(create/update/delete), read admin-only.
  - 주요 필드: type, title, message, target_type(all/levels/individual), target_levels, target_user_ids, link_url, image_url, youtube_url, starts_at, expires_at, status(draft/sent/cancelled), admin_archived(boolean, 선택), created_by_name, sent_at
  - `admin_archived`: 관리자 발송 목록에서만 숨김. 사용자 알림함(getMyNotifications)에는 영향 없음. 기존 데이터는 필드 없어도 false로 해석.
- **NotificationRead** — 사용자별 읽음 기록. Notification 1건당 사용자별 1건. RLS: 본인만 create/read, admin 조회 가능.
- **UserAccountStatus** — 사용자 레벨(current_level) 조회용. 레벨별 발송 대상 판별.

### 백엔드 함수
- **sendNotification** — 관리자 알림 생성/수정(서버 권한 검증, 스네이크케이스 표준화, image_url/youtube_url 검증).
- **getMyNotifications** — 현재 로그인 학습자에게 보이는 알림 반환(대상/시간/레벨 서버 판별, 관리자 제외, admin_archived 조건 미적용).
- **markNotificationRead** — 단건 읽음(가시성 검증, 중복 방지, 개인 대상 user.id 전달).
- **markAllNotificationsRead** — 모두 읽음(개인 대상 가시성 판별 포함).

### 프론트엔드
- **NotificationSendDialog** — 발송/임시저장 폼(종류·제목·내용·이미지·유튜브·대상·레벨·개인검색·링크·노출시각).
- **NotificationManagementSection** — 관리자 발송 목록(행 클릭 상세, 초안 수정/삭제, 발송 완료 노출중지/목록제거).
- **AdminNotificationDetailModal** — 발송 내용 읽기 전용 상세 모달.
- **NotificationMedia** — 이미지/유튜브 공용 표시 컴포넌트(NotificationImage, NotificationYouTube).
- **NotificationDetailModal** — 사용자 알림 상세 모달.
- **NotificationBell / NotificationDropdown / NotificationsPage** — 사용자 알림 접근.
- **useNotifications / useNotificationDetail** — 알림 상태/읽음 훅.
- **notificationService.js** — 학습자 API + 관리자 CRUD(listAdminNotifications, archiveNotification, cancelNotification, deleteNotification, sendNotificationApi).

### 서비스 함수
- `listAdminNotifications()` — `admin_archived !== true` 필터 적용(관리자 목록만).
- `archiveNotification(id)` — `admin_archived=true` 업데이트(soft archive, 실제 삭제 아님).
- `deleteNotification(id)` — 초안 실제 delete(발송 완료와 분리).
- `cancelNotification(id)` — `status=cancelled`.

---

## 3. 보안/운영 원칙 (준수)

1. 발송 완료 알림은 **실제 삭제 금지** → `admin_archived` soft archive.
2. 임시저장(draft)만 실제 삭제 허용(사용자에게 발송되지 않은 초안).
3. `admin_archived`는 관리자 목록 표시 여부에만 사용, 사용자 알림 조회 로직에는 미적용.
4. 서버 권한 검증: 발송·읽음·제거 모두 백엔드에서 user.role/user.id 검증.
5. 필드명 표준: 스네이크케이스(target_user_ids 등), 카멜케이스 하위 호환.
6. 오류 메시지: 백엔드 한국어 메시지 우선 토스트 노출, 개발자용 영어 문구 차단.
7. 사용자 레벨: 서버가 UserAccountStatus.current_level 확인(클라이언트 값 신뢰 안 함).
8. RLS: Notification admin-only, NotificationRead 본인 only, UserAccountStatus owner_user_id 기준.

---

## 4. 테스트 커버리지 (기준 시각)

| 테스트 파일 | 통과 | 실패 | 비고 |
|---|---|---|---|
| notificationArchive.test.jsx | 9 | 0 | admin_archived 필드·필터·soft archive·초안 삭제 유지·중지 유지 |
| notificationDetailModal.test.jsx | 9 | 0 | 상세 모달 렌더링·이미지 리셋·빈 값 숨김·대상 표시 |
| notificationMedia.test.jsx | 34 | 0 | 이미지/유튜브 표시·검증 로직 |
| notificationReadFlow.test.jsx | 10 | 0 | 단건/모두 읽음 E2E |
| notificationIndividual.test.jsx 등 기타 | 63 | 0 | 가시성·payload 검증·대상 처리·오류 메시지 |
| **알림 관련 합계** | **125** | **0** | |
| 전체 테스트 | 665 | 2 | gameOverview 2건은 알림 무관 기존 실패(미수정) |

- 수정 파일 lint: 0 오류
- production build: 성공
- 신규 오류: 0

---

## 5. 수정 금지(이번 완성본 기준 변경 없음)

- 알림 발송·개인/전체/레벨 발송·발송 대상 검색·임시저장·초안 수정·초안 삭제
- 단건 읽음·모두 읽음·빨간 배지·알림 종
- 사용자 알림 상세·사용자 알림 목록
- getMyNotifications / markNotificationRead / markAllNotificationsRead
- NotificationRead 엔티티·RLS·권한 구조
- 공지사항·홍보영상·게임·학습 이력·랭킹·회원 관리·로그인·관리자 사이드바
- 기존 사용자 데이터·기존 읽음 데이터

---

## 6. 비고

- 본 문서는 코드 수정 없이 현재 상태를 기록한 스냅샷입니다.
- 향후 알림 기능 변경 시 본 문서를 기준점으로 삼아 영향도 평가 권장.
- 알림 무관 기존 실패(gameOverview.test.jsx 2건)는 본 완성본과 무관하며 미수정 상태입니다.