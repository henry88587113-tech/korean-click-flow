/* 말문클릭 서비스워커 — 새 빌드가 올라가면 자동으로 교체된다.
   네트워크 우선(항상 최신), 오프라인이면 마지막 캐시로 화면을 띄운다.

   ⚠️ 2027-01-02 수정 (v1.3.1) — 🔧 미니 서울 문 진입 수리 — 마을 8곳(내 미니룸·은행·카페·편의점·병원·학교·강아지샵·소품가게) 문을 쉽게 눌러 들어가게 (₩0 · 유료 API 0 · Firestore 규칙 변경 0):
     · 문 터치 영역(z-index) 수리: 모든 town-portal-* 버튼을 zIndex 2500으로 통일 — 미니 건물(townZFor(baseY) 최대 1096)·소품·캐릭터 위, 이름 간판 배지(z-[3000]) 아래 → 강아지샵·소품가게도 문/반짝임 링이 건물 이미지에 가리지 않는다
     · 문 발광 힌트(town-door-leak-*)는 실제 문 위치(p.leak)로 분리하고 zIndex 2490(건물 이미지 위)으로 올림
     · 문 터치 박스 8곳 모두 건물 본체를 넉넉히 덮게 확대(최소 14×12% · 강아지샵 17.2×13.6% · 소품가게 21.2×15.4%) — 건물 아무 데나 톡 눌러도 바로 입장
     · 걸어서 입장 동선 수리: 강아지샵 트리거를 지붕 위(11.5, 85.3) → 실제 문 앞(15.7, 95.0 · 반경 8)으로, 소품가게는 왼쪽 문 앞(79, 12.5 · 반경 7)으로 옮겨 보행 가능 구역에서 바로 [입장] 활성 · 출구도 반경 밖 안전 좌표로 조정
     · 8곳 모두 정면 좌표(front) · BFS 도달성 · 출구 안전 · 문 박스 겹침 0 자동 테스트 추가 · 기존 기능 100% 보존
     · 소품가게로 걸어가는 사잇길 확보: 벚꽃 나무(tree-school-r) 충돌을 꼭대기(r 4.6)에서 둥치(r 2.2)로 줄여 학교 오른쪽~병원 왼쪽(x 63~68) 통로를 개방(이전에는 0.3% 틈새로 사실상 막혀 있었음)
     · SW 캐시 malmunclick-v1.3.1

   ⚠️ 2027-01-02 수정 (v1.3.0) — 🏙️ 미니 서울 (Mini Seoul) v1.3.0 — 단독 앱 설치 + 따라다니는 강아지 + 강아지샵 + 소품가게 (₩0 · 유료 API 0 · Firestore 규칙 변경 0):
     · 단독 앱 설치: /mini-seoul/ (public/mini-seoul/manifest.json — name "미니 서울 (Mini Seoul)" · start_url·scope "/mini-seoul/" · display standalone · 파스텔 크림/민트 theme_color) + 전용 아이콘 icon-192.png · icon-512.png · icon-maskable-512.png (A안 파스텔 픽셀 남산타워+강아지 · images CLI 1회 ₩0)
     · /mini-seoul/ 로 들어가면 #/town 으로 바로 열리고(빌드가 dist/mini-seoul/index.html 단독 엔트리 생성 · 매니페스트는 /mini-seoul/manifest.json), town·miniroom 상단 [📲 앱 설치] 버튼(Android beforeinstallprompt + iOS Safari 공유→홈 화면에 추가 안내 모달) · 루트 manifest.json 은 그대로
     · 홈(#/) 첫 화면에 「🏙️ 미니 서울 (Mini Seoul)」 간판 진입 버튼 추가
     · 이름표 통일: 코리언클릭 타운 → 미니 서울 (Mini Seoul) (#/town·#/miniroom 헤더·안내·문 전환·공유 문구)
     · 🐶 따라다니는 강아지: 말티즈(하얀 복슬복슬·분홍 리본·빨간 볼) · 치와와(갈색·크림 큰 귀·똘망한 눈) 스프라이트 시트(sprite-pet-maltese.png · sprite-pet-chihuahua.png · 5열×4행 32×46 · 발끝 지면 고정 · scripts/gen_pet_sprites.py 코드 드로잉 ₩0)
     · 입양한 강아지를 동행으로 선택하면 #/town·#/miniroom 어디서든 주인 발자국을 약 0.35초 지연으로 쫄랑쫄랑 따라 걷기(발자국 보간 · y 깊이 정렬 · 타원 접지 그림자) · 강아지 탭 → 「멍! 💛」 하트 팝업 + 무료 효과음(음소거 존중)
     · localStorage(kcf_miniroom_v1) 하위 호환 필드 추가: pets · activePet · petSnackCount · inventory · ownedProps (옛 세이브·빈 값도 크래시 0)
     · 🐶 강아지샵(petshop) · 🛍️ 소품가게(propstore) 마을 포털 2곳 추가(8곳) — town-map.png 빈 터에 미니 건물(town-shop-petshop.png · town-shop-propstore.png) + 9:16 풀블리드 실내(full-petshop.jpg · full-propstore.jpg · 720×1280)
     · 강아지샵: 한국어 미션 3종(귀여워요! · 간식 하나 주세요. · 산책 가자!) + 🍚 쌀알로 말티즈/치와와 입양·간식 구매·동행 선택 / 소품가게: 한국어 미션 3종(이거 얼마예요? · 조금 깎아 주세요. · 이거 팔고 싶어요.) + NPC 가게와 사과팔기(보유 소품 되팔기 → 쌀알 회수 · 유저 간 거래 0 · 사행성 0)
     · 두 가게 모두 v1.2.0 슬림 1층 결과 카드 + v1.2.1 75% 일치율/신뢰도 채점 그대로 · 기존 기능 100% 보존 · 토토리/🌰 0
     · SW 캐시 malmunclick-v1.3.0

   ⚠️ 2027-01-02 수정 (v1.2.1) — 🎯 타운 발음 채점 깐깐하게 개편 (₩0 · 유료 API 0 · Firestore 규칙 변경 0):
     · judgeReply: 기존 rules 핵심 표현 체크 + 모범 문장(scenario.model)과의 글자 단위 일치율(Levenshtein 편집거리 0~100%) 계산 — 둘 다 만족해야 통과(+15🍚)
     · 통과 기준: 일치율 >= 75% · 마이크 인식 신뢰도(Web Speech API confidence)가 실제 숫자(> 0)로 들어온 경우에만 >= 0.55(미제공 기기·직접 쓰기는 신뢰도 검사 생략)
     · 낮은 일치율·오답(wrong)은 -5🍚 · 인식 신뢰도만 낮아 흐릿하게 들린 경우(unclear)는 -0🍚 재도전 안내("조금 더 또박또박 말해 보세요!") — 억울한 차감 방지
     · 포장·매장·사이즈·열 표현처럼 정반대·동의 정상 답이 있는 상황은 choices 정답 문장·altModels 도 비교해 최고 일치율 채택("여기서 마실게요" · "매장에서 먹을게요" 정상 인정)
     · 결과 카드(v1.2.0 슬림 1층 유지)에 작은 배지: 정답 "일치율 94%" · 아쉬움 "일치율 52% · 기준 75%" · 흐릿함 "조금 더 또박또박 말해 보세요!" · 규칙 줄 "일치율 75% 이상 +15🍚 · 미만 -5🍚"
     · 보기 정답 제출은 기존처럼 100% 통과 · 기존 기능 100% 보존 · 반환값에 score(0~100 정수 %)·confidencePct(있을 때만) 추가
     · SW 캐시 malmunclick-v1.2.1

   ⚠️ 2027-01-01 수정 (v1.2.0) — 🔧 타운 결과 카드 겹침 수리 · NPC 호칭 · 은행 중복 안내 · #/recruit 리다이렉트 (₩0 · Firestore 변경 0):
     · 결과(+15🍚 / -5🍚)가 뜬 상태에서는 1·2·3단계 칩과 “이렇게 말해요” 예문 카드를 자동으로 숨기고, 하단에 슬림한 1층 결과 카드(점수·정답/오답·내가 말한 것·지금 N쌀알·➡️ 다음 상황/🔁 다시 연습)만 표시 → 바리스타·한복 캐릭터·배경이 화면 상단~중앙 65%+ 로 시원하게 보인다
     · 상단 1줄 바(← 마을로 | 건물명 | 🍚 쌀알)를 position: fixed · safe-area 패딩으로 화면 맨 위에 고정 — 스크롤·키보드·어떤 상태에서도 안 잘림
     · 짧은 폰 화면(360×640 · 390×700)에서는 @media (max-height: 720px) 로 하단 UI 여백·패딩을 컴팩트 조정(말풍선·칩·예문 카드·🎤 버튼·규칙 줄) · 하단 패널 max-h 72dvh
     · 병원 NPC 호칭 ‘간호사 선생님’ → ‘의사 선생님’ (청진기 흰 가운 그림과 일치)
     · 쌀알 은행 하단에 두 번 보이던 비현금 안내 제거 — TOWN_SAFETY_LINE 1줄로 정리
     · 옛 링크 #/recruit → #/recruit-2027 자동 리다이렉트(쿼리·해시 유지 · 404 없음)
     · viewport meta interactive-widget=resizes-content — 키보드가 올라와도 고정 상단 바가 화면 안에 남는다
     · 기존 기능 100% 보존(걷기 스프라이트·문 전환·무료 마이크 +15/-5🍚 · 폴백 · 은행 · 학교 · 비현금 안내 · ₩0)
     · SW 캐시 malmunclick-v1.2.0

   ⚠️ 2027-01-01 수정 (v1.1.99) — 🖼️ 코리언클릭 타운 실내 4곳 풀블리드 오버레이 개편 (서울 카페·쌀알 은행·편의점·병원 · 여백 0% · ₩0 · Firestore 변경 0):
     · 실내 4곳에 화면 가득 차는 9:16 풀블리드 배경(full-cafe.jpg · full-bank.jpg · full-conv.jpg · full-hospital.jpg · 720×1280 · 각 155~253KB) — position:fixed · height:100dvh · width:100% · background-size:cover · background-position:center
     · 건물 안에 들어가면 기존 중복 상단 헤더(← 내 방 | 코리언클릭 타운 | 🍚)를 숨기고, 1줄 반투명 상단 바(← 마을로 | 건물명 | 🍚 쌀알)만 띄운다
     · 상단 벽 영역: 다크 틸 반투명 NPC 말풍선(rgba(38,62,72,0.88) · 이름 골드 · 본문 화이트) + 원형 듣기 버튼 + 버튼 접기/펼치기 토글(접으면 온전히 방 그림만 크게 감상)
     · 하단 바닥 영역: 미세 하단 스크림 + 반투명 유리 카드(1·2·3단계 칩 · “이렇게 말해요” 예문 + 듣기 + 0.7배속 느리게) + 굵은 골드 🎤 말해 보기 (+15 쌀알) — 중앙의 캐릭터·카운터·창문은 가리지 않는다
     · 🏦 쌀알 은행: 은행원 말풍선 + 유리 카드(오늘 출석·지식 레벨 게이지·보유 쌀알·연속 출석·최근 기록) 그대로
     · 마이크가 안 되면 ⌨️ 직접 쓰기·보기(텍스트 입력·제출·선택지 3개)가 자동으로 펼쳐지는 폴백 그대로 보존
     · 기존 기능 100% 보존(무료 마이크 음성 인식 · +15/-5🍚 0 이하 방지 · 비현금 안내 · localStorage kcf_miniroom_v1 · #/miniroom ↔ #/town 걷기 스프라이트·문 전환 · 학교 링크 · firestore.rules 무변경)
     · SW 캐시 malmunclick-v1.1.99

   ⚠️ 2027-01-01 수정 (v1.1.98) — 🚶 2D 스프라이트 걷기·원근·깊이·문 전환 업그레이드 (#/miniroom · #/town · ₩0 · Firestore 변경 0):
     · 🚶 진짜 걷기 스프라이트 시트(sprite-hanbok.png · sprite-hoodie.png — 5열 idle+걷기 4프레임 × 4행 앞·뒤·왼·오른 · 논리 픽셀 32×46 · scripts/gen_walk_sprites.py 로 그린 ₩0 정적 PNG): 다리·팔이 실제로 교대하고 발끝은 언제나 지면선에 붙는다 · 이동 벡터로 4방향 판정 · 멈추면 idle 프레임
     · 발밑 타원형 접지 그림자(radial-gradient) — 걷기 프레임에 맞춰 넓어졌다 좁아진다(front stride 1.06 ↔ passing 0.86배)
     · 마을 캐릭터 크기를 건물 문 높이의 ~75~100% 로 축소(지도 높이 4.1%~5.45%) + y 보간 원근 스케일(위 학교는 작게 · 아래 집은 크게) · 내 방도 0.93~1.07배 원근 스케일
     · y 좌표 깊이 정렬(z-index) — 내 방 테이블·시바·화분·현관문 앞/뒤가 자연스럽게 바뀌고, 마을 분수대·벚꽃 나무(town-fg-fountain.png · town-fg-tree.png) 뒤로 가면 가려진다
     · 이동 가능 구역 충돌 보정(건물 6곳·분수대·나무·벤치) — 지붕·벽 위를 밟고 지나가지 않고 벽을 따라 미끄러진다(resolveTownMove) · 6곳 포털 모두 걸어서 도착 가능
     · 🚪 문 전환 연출(문 진입·퇴장 0.34초 페이드 + 살짝 확대 zoom-in → 도착 0.36초 드러나기) · 문틈 발광 힌트(닫힌 문 위치 안내 · 문 앞에 오면 밝아짐) · 문으로 막 들어오면 문 안쪽/앞쪽 자연스러운 스폰(내 방 (82,70) · 마을 현관 앞 (45,92))
     · 기존 기능 100% 보존(TODAY/TOTAL · 🍚 쌀알 · Lv.1~5 · 상점·방명록·친구 방·1문제 퀴즈 · 라면 김·시바 Zzz·조명 glow·태극기 팔랑·벚꽃잎 · 조이스틱·WASD·터치 이동 · 6개 건물·카페/편의점/병원 무료 마이크 +15/-5🍚 · 은행 통장 기록 · 비현금 안내 · 개인정보 0 · 도토리/🌰 0)
     · SW 캐시 malmunclick-v1.1.98

   ⚠️ 2027-01-01 수정 (v1.1.97) — 🏘️ 코리언클릭 타운 2단계 (ZEP 스타일 픽셀 마을 #/town · 내 방 현관문 포털 · 추가 비용 ₩0 · Firestore 변경 0):
     · 내 미니룸(#/miniroom) 🚪 현관문 포털: 오른쪽 벽 아래 바닥에 이어진 문 — 문 앞(반경 11%)에 걸어가면 [🚪 마을로 나가기] 펄스 버튼, 문을 직접 톡 눌러도 바로 마을로
     · 🕹️ 실시간 조종(내 방·마을 공통): 모바일 하단 왼쪽 가상 조이스틱 + 바닥 톡 이동 · PC 방향키(↑↓←→)/WASD · 좌우 방향 반전(scaleX) + 아장아장 걷기 바운스 + 이동 중 발먼지(puff)
     · #/town 마을 지도(town-map.png 파스텔 픽셀 1장) + 미니미 + 6곳 포털: 🏠 내 미니룸 · 🏦 쌀알 은행 · ☕ 서울 카페 · 🏪 편의점 · 🏥 병원 · 🏫 학교 — 문 앞에서 [입장] 펄스 + 문·간판 클릭으로도 입장 · 첫 입장 한 줄 힌트 「조이스틱·터치로 걷고, 문 앞에서 [입장]을 눌러요!」
     · 🏦 쌀알 은행 실내(inside-bank.png): 오늘 출석 · 지식 레벨(Lv.1~5 게이지) · 보유 🍚 쌀알 · 연속 출석 · 최근 적립/차감 기록(최근 12줄 중 8줄 표시)
     · ☕ 서울 카페(inside-cafe.png) · 🏪 편의점(inside-conv.png) · 🏥 병원(inside-hospital.png) — NPC 대화 + 🎤 무료 마이크 한국어 말하기(Web Speech API ko-KR) + 마이크가 안 되면 직접 쓰기·보기(선택지) 폴백 · 🔊 듣기 · 🐢 0.7배속 느리게 듣기
     · 성공 +15🍚 / 아쉬움 -5🍚(쌀알은 0 아래로 안 내려감) — 기존 localStorage(kcf_miniroom_v1) 쌀알·누적 지식 점수·레벨과 100% 연동 · 기록은 townLog 로 저장
     · 🏫 학교: 한글 소리 룰렛 · 일상 짝꿍 동사 룰렛 · 4단계 자동 입트임 드릴 · 읽기클릭 바로 가기
     · 기존 miniroom 기능(TODAY/TOTAL · 🍚 쌀알 · Lv.1~5 · 상점/방명록/친구 방 · 라면 김 · 시바 Zzz · 조명 glow · 태극기 팔랑 · 벚꽃잎 · 비현금 안내) 100% 보존 · 금지어 0 · 개인정보 0
     · SW 캐시 malmunclick-v1.1.97

   ⚠️ 2027-01-01 수정 (v1.1.96) — 🚶 미니룸 미니미 산책·모션 업그레이드 (#/miniroom · 순수 CSS/JS · 추가 에셋·비용 ₩0 · Firestore 변경 0):
     · 미니미 자동 산책 & 터치 이동: 빈 바닥을 톡 치면 그 자리로 좌우 방향 전환(scaleX) + 아장아장 걷기 바운스(kcfMrWalk)로 이동 · 도착하면 흔들흔들(kcfMrWiggle) + 작은 발먼지(puff) 3개 · 아무 조작 없어도 5~8초마다 바닥 안전 좌표(이소메트릭 마름모 내부 clamp)로 혼자 산책 · 소품 드래그 중에는 걷기 트리거 분리 · 미니미 터치 점프+하트/음표+「반가워요!」 미니 팝 유지 · 말풍선이 미니미를 따라다니며 화면 밖 잘림 방지(clamp)
     · 소품별 살아있는 디테일: 라면 냄비 모락모락 하얀 김 3줄 · 자는 시바 강아지 숨쉬기 + 떠오르는 Zzz · 따뜻한 스탠드 조명 은은한 노란 glow pulse · 벚꽃 미니 화분 살랑 흔들림 + 창밖 벚꽃잎 9장 · 미니 태극기 살짝 팔랑
     · 방 아래 힌트 「바닥을 톡 치면 미니미가 걸어가요! · 소품은 끌어다 놓기 👣」 · prefers-reduced-motion 존중(모든 새 모션 off)
     · 기존 기능(TODAY/TOTAL · 쌀알 🍚 · 상점/방명록/친구 방/1문제 퀴즈 · v1.1.93 첫 화면 · v1.1.94 로그인 우회) 100% 보존
     · SW 캐시 malmunclick-v1.1.96

   ⚠️ 2027-01-01 수정 (v1.1.95) — 🍚 싸이월드 레트로 픽셀 미니룸 1단계 (공개 페이지 #/miniroom · #/miniroom/:roomId · 100% 무료 · Firestore 변경 0 · ₩0):
     · 내 방(#/miniroom) — 픽셀 방 배경(public/miniroom/room-empty.png) 위에 미니미 + 소품 8종을 끌어서/터치로 배치 · 말풍선(오늘의 한국어 한마디 프리셋 6종 + 직접 20자) · 상단 TODAY | TOTAL 카운터 · 🍚 쌀알 · 🔊/🔇 효과음 · 🔗 공유(navigator.share + 링크 복사)
     · 소품 상점 8종(0~50🍚) 1탭 구매+배치 · 방명록·👏 응원(빠른 칩 3종 + 1줄 작성 + 박수 카운트) · 🏫 친구 방 놀러가기(익명 23명 · 앞글자+국기만 · 개인정보 0)
     · 친구 방 구경 중 하단 [🎮 나도 내 방 만들기 · 무료] → 한글 소리 룰렛으로 연결(바이럴 루프)
     · 🍚 쌀알 = 한국어 지식 포인트: Lv.1 새싹 · Lv.2 도전자 · Lv.3 대화러 · Lv.4 유창러 · Lv.5 한국어 도사 + 다음 레벨 게이지(상단) · [📖 적립 방법] 6가지(게임 1판 +10 · 오늘 출석 +20 · 읽기클릭 1지문 +15 · 입트임 1세트 +20 · 연속 3일 출석 +30 · 오늘의 1문제 정답 +10) · [⚡ 1문제 풀고 +10🍚] 미니 퀴즈(기존 문제은행 10문항 · 하루 5번 · 정답 1개)
     · 축하·손맛 연출: canvas-confetti(ISC) 쌀알·꽃가루 팡(정답·구매·응원·레벨업) · 미니미 숨쉬기/터치 점프+하트 · 창밖 벚꽃잎 CSS 파티클 · 소품 배치 뿅! · Web Audio API 무료 효과음 + 음소거 버튼
     · 쌀알 🍚은 방 꾸미기·뱃지 전용 무료 포인트이며 현금·상품권으로 전환되지 않습니다(결제 UI 0)
     · 진입: 홈 [📂 전체 게임·메뉴 보기] 안 「🍚 내 픽셀 미니룸」 카드 1개 + 2027 학생 화면(마이페이지) 카드 1개 · 첫 화면 초심플·기존 기능 그대로
     · SW 캐시 malmunclick-v1.1.95

   ⚠️ 2027-01-01 수정 (v1.1.94) — 🔐 Google 로그인 팝업 우회 · 인앱 브라우저 주소 복사 배너 · 🔗 「다음 1판 바로 하기 ▶」 게임 연결 (Firestore 변경 0 · ₩0 · 라우트 그대로):
     · 구글 로그인 중복 클릭 잠금(in-flight) — 두 번째 팝업 auth/cancelled-popup-request 예방 · 열림 중 버튼 잠금 + 'Google 로그인 창을 여는 중…'
     · auth/popup-blocked · 미지원 환경이면 signInWithRedirect 로 자동 폴백 + getRedirectResult 복귀 처리(returnTo 이동 · 취소/오류 안내 1회)
     · 사용자가 팝업을 닫은 auth/popup-closed-by-user · auth/cancelled-popup-request 는 오류 신고(텔레메트리) 0 · 조용한 인라인 안내 + [🎮 로그인 없이 무료 게임 해 보기]
     · 카카오톡·인스타그램·페이스북·왓츠앱·라인 인앱 브라우저: Google OAuth 가 막혀(disallowed_useragent) 팝업 대신 1탭 [📋 주소 복사해서 Chrome/Safari로 열기] 배너(복사 완료/실패 안내 · KO/EN 포함 10개 언어 · p32.googleAuth)
     · 게임은 로그인 없이 그대로 100% 무료(게스트 막힘 0)
     · 결과·완료 화면 큰 주황 버튼 [다음 1판 바로 하기 ▶]: 한글 소리 룰렛 → 일상 짝꿍 동사 룰렛 → 4단계 자동 입트임 드릴 → K-드라마 말투 변신 → 전국 팔도 사투리 룰렛 → 읽기클릭(무료 PWA)
     · 🧪 뮤즈 자동검수 FAIL 3건 수리: ① 방탈출 s036 “___ 가져다 주세요.” (음식을 우리 집까지) · ② 대결 완료 화면 방 코드·문제 수 0 표기 방지(URL 코드·기억 meta·완주 index 폴백 · normalizeRoom 문서 ID 코드 복구) · ③ 대결 입장 국기 목록 라벨을 로마자 영문명(Korea·Japan·China·Thailand·India·Myanmar·Saudi Arabia 등)으로 바꿔 □ 박스 깨짐 제거
     · SW 캐시 malmunclick-v1.1.94

   ⚠️ 2027-01-01 수정 (v1.1.93) — ✨ 듀오링고식 첫 화면 · 2027 학생 화면 「오늘 할 다음 1단계」만 크게 (기능·라우트·데이터 삭제 0 · Firestore 변경 0 · ₩0):
     · 방문자 첫 화면(VisitorCatchHero) — 맨 위에는 한 줄 소개 + 큰 주 버튼 1개 [▶ 지금 1분 게임 해 보기](#/games/hangul-roulette · 로그인 없이 1탭 직결) + 작은 보조 링크 1개 [2027 학생 로그인](#/login?returnTo=%2Fmy-learning → 로그인 뒤 마이페이지)만
     · 기존 첫 화면의 큰 그림 카드 4개(룰렛·스펠링 비·스피드 게임 시트·3D 카페/읽기 시트) · 자격증 안내·취업센터 · 기존 홈 섹션 전부는 [📂 전체 게임·메뉴 보기] 접힘(기본 닫힘) 안에 그대로 보존 (삭제 0)
     · 2027 학생 화면(Class60Section #/my-learning) — 1→2→3→4→5 중 완료한 단계는 작은 ✓ 한 줄, 아직 안 한 가장 앞 1단계만 가장 큰 버튼 + 은은한 펄스 하이라이트 + 「👉 지금 이것만 누르세요!」 배지 · 화면 맨 위에 오늘 할 다음 1단계 요약 띠(class60-next-strip) · 완료하면 다음 단계로 부드럽게 이동
     · 5단계 후기 폼은 다음 차례가 됐을 때 펼쳐지고, 그 전에는 작은 줄 + [⭐ 후기 쓰기] 버튼으로 접힘(기존 저장 기능·testid 그대로)
     · 영어 모드(en) 완전 분리 — Play a 1-Min Game Now · 2027 Student Login · See All Games & Menu · Just tap this one now! (한국어 혼재 0 · p30·p28 10개 언어 키 동기화)
     · SW 캐시 malmunclick-v1.1.93

   ⚠️ 2027-01-01 수정 (v1.1.92) — 🔍 전수감사 데이터 결함 수리(문항만 정리 · 게임 규칙·화면 변경 없음):
     · D1 빈칸 채우기(fill_blank) 같은 조사가 여러 번 나오는 58문항 — '이번 여행___는 서울에서' 처럼 첫 글자만 가려 낱말 중간이 가려지고 정답이 남던 문제 → maskFillBlankSentence 가 데이터의 빈칸 위치(blank_index)를 최우선으로 쓰고, 없으면 '앞 낱말에 붙은 어절 끝'(조사 자리) 출현을 고른다 (public/content/kcf-bank/fill_blank.json 58문항에 blank_index 추가 · intermediates 6 + advanced 52)
     · D5 타이핑·동사 타이핑 문제 코드 100건 중복 제거 — typing.json 의 100문항 코드/배치코드를 typing_verb_korean_beginner_base_* 로 분리(동사 타이핑 300문항 코드는 그대로 · 학습기록이 겹치지 않게)
     · D4 방탈출 확장 275문항 ID 는 감사 스크립트 이중 집계에 의한 오탐 — koreanEscapeQuestions.js 466문항(기본 191 + 확장 275) ID 중복 0 확인, 데이터 변경 없음
     · qa-gate 8-b(빈칸 이식 은행 1,252문항 빈칸 위치 전수) · 8-c(타이핑↔동사 타이핑 코드 충돌 0) 검사 추가
   ⚠️ 2026-12-31 수정 (v1.1.91) — 🎰 전국 팔도 사투리 룰렛 정식 탑재 (public/games/satoori-roulette.html · 6지역 × 6상황 = 36표현 · ₩0 · 외부 요청 0):
     · #/games/satoori-roulette · 게임 허브 맨 위 NEW 카드 · RouletteGamePage iframe 래퍼 · BGM 양보 추가 · localStorage satooriRoulette.kcf.v1
     · ① 팔도 룰렛 — 6지역 바퀴(서울(표준어)·충청·전라·부산·대구(경상)·강원·제주) 🎰 돌리기! → 감속 틱-틱-틱(Web Audio) → 뙁! · 상황 6종(밥 안부·진짜?·놀람·괜찮아·거절·맛있어!·어디 가?·고마워·인사)
     · 표현마다 사투리 + 표준어 짝꿍 + 로마자 발음 힌트 + 자연스러운 영어 뜻 + 지역 특징 1줄 꿀팁 · ₩0 Web Speech 듣기(1.0x)/천천히 0.7배속
     · 듣기 바로 아래 큰 '🎤 따라 말하고 발음 체크'(54px) — ko-KR 인식 · 일치율 % · 틀린/누락 단어 빨간 표시 · 0.7x 다시 듣기/다시 말하기 · 미지원·권한거부·무음 폴백 + 스스로 체크 · 정직한 안내 1줄
     · ② 어느 지역 말? 10문제 4지선다(정답 유일·즉시 피드백·점수/콤보/최고점) · ③ 전국 팔도 밥 한 끼 6컷 스토리(서울→충청→전라→부산·대구→강원→제주) · 첫 방문 3초 안내 카드 · 푸터 · 금지어 0
   ⚠️ 2026-12-31 수정 (v1.1.90) — 🎤 K-드라마 말투 변신 ① 첫 화면에서 바로 '따라 말하고 발음 체크' (public/games/kdrama-tone.html · ₩0 · 외부 요청 0):
     · ① 말투 변신 대사 카드 안 듣기/천천히 0.7배속 바로 아래 큰 버튼 '🎤 따라 말하고 발음 체크'(54px 터치) — 탭 이동 없이 그 자리에서 ko-KR 음성 인식
     · 인식 중 '🔴 듣고 있어요… 다시 누르면 종료'(다시 누르면 종료) → 즉시 일치율 % 점수판 + 들린 말 + 틀린/누락 단어 빨간 표시 + 🐢 0.7x 다시 듣기 / 🔁 다시 말하기
     · 80%↑ 🎉 완벽에 가까워요!(효과음·초록) · 50~79% 👍 거의 다 왔어요! 빨간 단어만 다시! · 50%↓ 🔁 0.7배속으로 듣고 한 번 더!
     · 미지원·권한거부·무음은 기존과 같은 친절한 안내 + 😀 스스로 체크 · ② 말투 퀴즈 · ③ 따라 말하기 · 푸터 · 저작권 배지 · speechSynthesis unlock 그대로 · 금지어 0
   ⚠️ 2026-12-31 수정 (v1.1.89) — 🎬 K-드라마 말투 변신 정식 탑재 + 🛠️ 마이페이지 학습 여정 크래시 방어:
     · 🎬 K-드라마 말투 변신 (#/games/kdrama-tone · public/games/kdrama-tone.html · 10상황 × 4말투 = 40개 오리지널 패러디 창작 대사 · 말투 퀴즈 10문제 · 🎤 따라 말하기(ko-KR) · localStorage kdramaTone.kcf.v1)
       — 정식 버전 표기 · 첫 버튼 클릭 시 speechSynthesis unlock(모바일 WebView/Chrome) · ko-KR 음성 없을 때 안내 1줄 · ₩0 · 외부 요청 0
     · 게임 허브 NEW 카드(🎬 K-드라마 말투 변신) · RouletteGamePage.jsx iframe 래퍼 · BGM 양보 추가 · 금지어 0
     · 🛠️ fix: MyKoreanJourneyCard.jsx · MemberJourneySection.jsx — dataFlags 없음/ null 일 때 flags = dataFlags || {} 폴백 (Cannot read properties of undefined reading hasLevels · runtime_errors YH9GqxgAjNd2Wp4UHod6)
   ⚠️ 2026-12-31 수정 (v1.1.88) — 📧 푸터 문의 메일을 회사 메일로 교체: henry88587113@gmail.com → contact@battlelingo.com (mailto 일치 · 개통) · 모바일 390px 떠 있는 채팅·AI 버튼 가림 수정(pb-56 · 전화/메일 줄바꿈 묶음)
   ⚠️ 2026-12-31 수정 (v1.1.87) — 📞 하단 푸터 문의 연락처·브랜드 표기 (SiteFooter · 10개 언어 라벨 · 레이아웃 변경 없음):
     · 문의 전화 010-3337-8858 (tel:+821033378858 · 기존 tel:01033378858 → 국제표기로 통일) · 문의 메일 henry88587113@gmail.com (mailto)
     · 배움누리 · 코리언클릭 국제교육원 (영문 화면 BaeumNuri · KoreanClick International Education Center) — 사업자 정보 블록에 1줄 추가
   ⚠️ 2026-12-31 수정 (v1.1.86) — 🔊 일상 짝꿍 동사 룰렛 100쌍 회전음·정답 자동 발음 업그레이드 (public/games/collocation-roulette.html · ₩0 · 외부 요청 0):
     · 룰렛 회전 효과음(Web Audio 합성): 칸이 바뀔 때마다 틱!(점점 느려지는 감속) → 멈출 때 뙁!·딩! · 정답 딩동!(2음) · 오답 띠용~(부드러운 하강음)
     · 헤더 🔊/🔇 효과음 토글(기본 ON · localStorage collocation100.kcf.v1 에 sfx 저장) · 끄면 자동 효과음·자동 읽기 모두 끔(수동 듣기 버튼은 그대로)
     · 정답·오답 직후 0.35초 뒤 바른 짝꿍 문장 자동 읽기(speechSynthesis · ko-KR / 한·영 동시는 한국어 → 0.45초 쉼 → en-US · cancel 직후 70ms 가드)
     · 기존 기능·기본 ko·저장키 collocation100.kcf.v1 유지
   ⚠️ 2026-12-31 수정 (v1.1.85) — 🎰🔄🗣️ 신규 룰렛·입트임 게임 3종 정식 탑재 (게임 허브 NEW 카드 · ₩0 · 외부 요청 0):
     · 🎰 일상 짝꿍 동사 룰렛 100쌍 (#/games/collocation-roulette · public/games/collocation-roulette.html · 기본 ko · localStorage collocation100.kcf.v1)
     · 🗣️ 4단계 자동 입트임 드릴 (#/games/pattern-drill · public/games/pattern-drill.html · 480문장 · 기본 ko · 🎤 무료 말하기 체크(Web Speech) + 70% 미만 자동 [발음 다시 공부] · 80% 이상 졸업 · patternDrill.pronWeak.v1)
     · 🔄 한국어 동사 활용 룰렛 (#/games/verb-roulette · public/games/verb-roulette.html · ?lang=ko · 10동사 × 6활용 60칸 · 원어민 MP3 · ⭐ 도장)
     · 같은 출처 iframe 래퍼 RouletteGamePage.jsx · BGM 양보에 3종 추가 · 금지어 0
   ⚠️ 2026-12-31 수정 (v1.1.84) — 🛠️ 뮤즈 자동검수 FAIL 31건 중 말문클릭 13건:
     · 타이핑 오답 사유 — 정답을 다른 단어로 바꾼 오답(먹다 등)에 "글자가 누락되었습니다" 대신 "정답과 다른 단어·문장입니다"
       (진짜 글자 누락·추가일 때만 누락/추가 문구 · typingAnswerUtils isSubsequence)
     · 이미지 단어 찾기 초성 힌트 — 제목 "목표 단어 N개"와 실제 목록 불일치(24개 나열) → 목표 개수만큼만 표시
     · 빈칸 채우기 초급 7문항(차가움·전화·알람·자리·손 씻기·이름·얼굴 씻기) + 즉시 퀴즈 7문항 — 정답이 하나만 남게 맥락 단서 추가
     · 티키타카 초급 8문항(몇 시에 일어나요·얼마나 걸려요×3·쓰레기 버리기×2·택배 왔어요·열차 언제 와요) — 복수 정답 보기 교체
   ⚠️ 2026-12-30 수정 (v1.1.83) — 💼 취업센터 상단 4탭 + 경기데이터드림 실측 데이터(키 노출 0% · ₩0):
     · 상단 쉬운 4탭(초1·70대 3초 이해): ①외국인 채용(86건 · 시군 필터 · 급여·마감일·원문 링크) ②지원정책·비자·교원(14건)
       ③외국인·다문화 센터(45곳 · 시군 필터 · 주소·전화) ④해외·원격 공식 링크(월드잡플러스·KOTRA·한국산업인력공단 K-Move·고용24)
     · 정적 JSON 3종: content/career-jobs/auto.json(86) · support.json(14) · centers.json(45 · 대표자/센터장 실명 0)
     · 기존 등록민간자격 제2022-005474 링크 · 무료 정보 서비스 고지 · 채용/알선 주체 아님 고지 그대로 유지 · 금지어 0
     · 수집기 scripts/collect-career-jobs.mjs(UA 필수 · PBANC_CONT=외국인&pSize=500 · (기업명·공고명·URL) 중복 제거 · 마감 유효)
       + .github/workflows/career-jobs-daily.yml 매일 06:00 KST 자동 갱신(시크릿 GG_OPENAPI_KEY · 값은 코드/JSON/로그에 없음)
     · Firestore 쓰기 0 · 외부 발송 0 · 유료 API 0 (₩0)

   ⚠️ 2026-12-30 수정 (v1.1.82) — 📊 관리자 2027 모집현황 글로벌 팀 · 미얀마 팀 분리 표시:
     · 상단 KPI 스트립: 전체 지원자 옆에 「🌍 글로벌 팀 N명」 · 「🇲🇲 미얀마 팀 N명」 나란히 (각 접수·전체·반려) · 카드 1탭 = 해당 팀만 보기 / 다시 누르면 전체
     · 하단 트랙 필터 3버튼 통일: 전체 (N) · 🌍 글로벌 팀 (N) · 🇲🇲 미얀마 팀 (N)
     · 판별: isMyanmarApplication(track:myanmar_2027 · src:mm · lang:my · country Myanmar/Myany 등) → 미얀마 팀, 나머지 → 글로벌 팀 (global.total + myanmar.total === 전체 total)
     · Firestore 쓰기·삭제 0건 · 전역 언어 무오염 · 유료 API 0 (₩0)

   ⚠️ 2026-12-30 수정 (v1.1.81) — 🏅 「아무나 받지 못하는 자격증 — 진짜 해낸 사람에게만!」 선별 발급 · 실력 향상 동기 부여 공지 카드:
     · #/recruit-mm 자격증 섹션 상단 + #/recruit-2027 상단(특징 하이라이트 아래) + /cert/ 상단에 골드/앰버 공지 카드 추가
     · 문구: 단순 등록만으로 발급하지 않음 · 코리언클릭 시스템으로 꾸준히 출석 · 실제 실력 향상(사전→사후)·평가를 통과한 우수 수료생에게만 선별 발급
     · 법적 경계 유지: 등록민간자격 한국어활용전문가 제2022-005474호 · pqi.or.kr 공식 조회 · 공인자격 아님 · 취업을 약속하지 않음
     · i18n: p31.mm.boost*(my·ko·en 3개 언어) + p12.recruit.boost*(10개 언어) · 기존 cert2Free·certDiffDesc 를 「선별 발급 (2027 시범 응시료 ₩0)」 톤으로 정돈
     · #/recruit-mm 전역 언어 오염 수리(v1.1.80) 그대로 유지 — 페이지 전용 pageLang · 전역 setLanguage 0 · localStorage 언어 키 쓰기 0
     · 신청서 저장·외부 발송·유료 API 0 (₩0) · qa-gate cert-boost-tests.mjs 추가

   ⚠️ 2026-12-30 수정 (v1.1.80) — 🛠️ #/recruit-mm 전역 언어 오염 긴급 수리 (미얀마어로 대문까지 바뀌던 버그):
     · 원인: RecruitMyanmarPage 가 열리자마자·토글할 때마다 전역 I18nContext 언어를 'my' 로 덮어써 localStorage(malmoonclick_lang_v1)까지 my 로 저장 → 대문(/)이 미얀마어로 표시됨
     · 수정: 페이지 전용 로컬 상태 pageLang(기본 my · ?lang=ko|en|my) + p31.mm.* / p12.recruit.* 사전 직접 조회(translateForPage)로 렌더 — 전역 언어 설정 함수 호출 0 · localStorage 언어 키 쓰기 0 · documentElement.lang 변경 0
     · 이제 #/recruit-mm 은 미얀마어로 보이고, 대문(/)·헤더는 사용자의 기존 언어(예: 한국어) 그대로 유지
     · 신청 태그(track:myanmar_2027 · src:mm · lang:my) · qa-gate myanmar2027-tests.mjs 회귀 검사 추가(전역 언어 오염 0)

   ⚠️ 2026-12-30 수정 (v1.1.79) — ⏰ 2027 모집 마감 2027-01-10 연장 + 🇲🇲 미얀마 별도 집계:
     · 모집 마감 2027-01-02 → 2027-01-10 (23:59 KST) — #/recruit-2027 · #/recruit-mm · 홈 배너 · 10개 언어 · 관리자 마감 카드
     · #/recruit-mm 에 「🇲🇲 현재 미얀마 신청 N명 (정원 40명 중)」 실시간 숫자 — Firestore 서버 집계(count)만 읽어 개인명·이메일 0 노출 · 실패 시 조용히 숨김
     · 관리자 2027 모집현황: 총 지원자 옆 「🇲🇲 미얀마 별도」 카드(접수 · 전체 · 반려) + 1탭 필터(🇲🇲 미얀마만) + 행 배지
     · 미얀마 기준: track === "myanmar_2027" 또는 country 가 미얀마 표기(Myanmar · Myany · မြန်မာ · Burma)

   ⚠️ 2026-12-30 수정 (v1.1.78) — 🇲🇲 미얀마 2027 전용 모집·신청 페이지 (#/recruit-mm):
     · 미얀마어(မြန်မာ) 기본 표시 + 한국어 · English 토글 3개 (p31.mm.* i18n) · Noto Sans Myanmar 웹폰트
     · 무료 AI 학습·말하기 5종(읽기클릭 · 말문클릭 · 한영 입트임 · 코리언클릭 톡 · 3분 보이스 짝꿍) 카드
     · Zoom 수업에서 미얀마어로 편하게 참여하는 에듀스포츠 게임 3단계 안내(초1·70대도 3초 이해)
     · 1년 수료증(빨간 직인) & 등록민간자격 한국어활용전문가(2022-005474 · pqi.or.kr 조회) · 법적 안내(공인 아님 · 취업 약속 아님)
     · 🇳🇬 나이지리아 vs 🇲🇲 미얀마 미니 에듀스포츠 대항전 예고 (4팀 vs 4팀 · 30분 · 한국 21:00 = 미얀마 18:30 = 나이지리아 13:00)
     · 신청 완료 시 기존 recruit_applications_2027 에 track:"myanmar_2027" · src:"mm" · lang:"my" 태그 저장 · /recruit-2027 무손상

   ⚠️ 2026-12-30 수정 (v1.1.77) — 🌍 live_activity 익명 3칸: 시간대 tz(국가 추정 · 예 Africa/Lagos→나이지리아) · 언어 lang(en-NG·ko-KR) · 유입경로 src(?from=/?utm_source= · 탭 첫 진입 1회 기억) — IP 저장 0% · 기존 필드는 그대로

   ⚠️ 2026-12-30 수정 (v1.1.76) — 🎬 2027 자동 수업 숙제: 실제 게임 플레이 15~30초 영상 필수 + 📢 SNS 홍보 활용 동의 체크박스:
     · 5단계 숙제에 초1·70대도 3초에 이해하는 3줄 안내(① 15~30초 화면 녹화·폰 촬영 ② 얼굴 안 나와도 OK ③ 영상 파일 또는 Google Drive/YouTube 링크)
     · 영상 링크가 비어 있으면 저장 불가 — 부드러운 안내 문구('영상 숙제가 아직 비어 있어요') · 저장 버튼 안내
     · 📢 SNS 홍보 활용 동의 체크박스 — 선택·기본 false(미체크)·체크 안 해도 수업·수료 불이익 0 · 문서에 snsConsent / snsConsentAt / snsConsentVersion("2026-12-30") 저장
     · 관리자 피드·학생 상세·전체 학생 목록에 📢 SNS 동의 / 🔒 비공개 배지 1줄 표시 · 10개 언어 i18n 동기화 · Storage 업로드 0 · 유료 API 0

   ⚠️ 2026-12-29 수정 (v1.1.75) — 🎓💼 메뉴·슬로건·알약 줄바꿈:
     · 메뉴(모바일 드로어 상단 고정 버튼 · PC 드롭다운 학습 그룹 맨 아래)에 「🎓 자격증 안내」('./cert/') · 「💼 취업센터」('#/career-center') 추가
     · 홈 더보기 영역 상단(큰 카드 4개 아래 = 첫 화면 안)에 한 줄 슬로건 「한국어 교육부터, 자격증·취업까지!」 + 자격증·취업 버튼 2개 — 1버튼+4큰카드 그대로
     · 10개 언어 p30.catch.slogan / certGuide / careerCenter 추가(비한국어 한글 누출 0 · 과대 표현 없음)
     · 취업센터(#/career-center) 알약 필터 flex-wrap 줄바꿈 — 390px 에서 '부산·대구' 잘림 수정 · 작은 화면 오른쪽 플로팅 버튼 안전 여백(pr-[68px], xl 원복)
     · /cert/ 필수 표시 5종 · 취업센터 무료 정보 고지 그대로 · 유료 API/외부 발송 0

   ⚠️ 2026-12-29 수정 (v1.1.74) — 💼 말문클릭 취업센터 (#/career-center) 「₩0 무료 풀세트」:
     · 상단 3개 큰 알약 필터 — 🗣️ 한국어 레벨(전체·무관·초급·중급·TOPIK 3+) · 📍 지역(전체·서울·경기·부산·대구·전국·기타) · 🛂 비자(전체·E-7·D-10·F비자·H-2·무관), 한 줄에 하나만 · 줄끼리 AND · 48px↑ 1탭
     · 공식 외국인 채용 포털 5곳 바로가기 카드(MyBusan · K-Work · 경기도외국인일자리포털 · 서울외국인포털 · 스터디인코리아) — 공식 포털 이동 ↗(outbound) + 🎤 면접 한국어 연습 버튼
     · 자동 수집 공개 JSON(content/career-jobs/auto.json) 로더 + scripts/collect-career-jobs.mjs 골격 + .github/workflows/career-jobs-daily.yml(스케줄 OFF · 수동 실행만)
     · 기존 분야·나라 필터는 알약 아래에 유지 · 마감 공고는 기본 숨김(토글) · 법적 고지 고정 문구(한·영) + /cert/ 자격증 안내 링크 1줄
     · /cert/ 상단에 「이게 뭐예요? / What is this certificate?」 쉬운 설명 공지 카드 추가(필수 표시 5종 그대로 유지)
     · 홈 방문자 잡기 UI(1버튼+4큰카드+더보기) 변경 0 · 자동 수집 스케줄 OFF · 외부 발송 0 · 유료 API ₩0

   ⚠️ 2026-12-29 수정 (v1.1.73) — 🎓 한국어활용전문가(등록민간자격 제2022-005474호) 안내 정적 페이지 /cert/ 추가:
     · public/cert/index.html (단독 정적 페이지 · KO/EN 전환 · 인라인 CSS/JS · 외부 요청 0 · ₩0)
     · 자격기본법 필수 표시사항 5종(자격의 종류·등록번호·관리운영기관·총비용·세부비용·환불 기준·공인 아님 알림) + 2027 시범 전액 무료(0원)
     · 푸터에 「🎓 자격증 안내 (2022-005474)」 링크 1줄 추가 · 1층/2층 방문자 잡기 홈 UI 변경 없음

   ⚠️ 2026-12-29 수정 (v1.1.72) — 🎯 방문자 잡기 홈 (1버튼 + 4큰카드 + 더보기):
     · 첫 화면 맨 위 큰 초록 버튼 [▶ 지금 바로 1판 하기] → 로그인 없이 한글 소리 룰렛(#/games/hangul-roulette)으로 0초 시작
     · 바로 아래 2×2 큰 카드 4개 — 🎡 룰렛(한글 소리 룰렛) · 🐝 스펠링 비 · ⚔️ 스피드 게임(몬스터·링고 매치·워드 레인 선택 시트) · 🏫 3D 카페 · 읽기(말문 월드 3D · 읽기클릭 선택 시트)
     · 맨 아래 📂 더보기(전체 메뉴) 접힘 — 기존 홈 섹션(즉시 퀴즈·히어로·교재·TOPIK·2027 모집·후기·BattleLingo·앱 설치 배너 등)은 하나도 삭제하지 않고 그대로 보존
     · i18n p30.catch.* (10개 언어) · 기존 라우트·게임·학습 이력 로직 변경 없음 · 유료 API 0원

   ⚠️ 2026-12-29 수정 (v1.1.71) — 🎡 한글 소리 룰렛 → 왕초보 「📚 오늘의 10일 한글 코스」 교육 모드 탑재 (#/games/hangul-roulette · 말문 월드 3D 오버레이 공용 HTML):
     · 모음 10개 = 10일(1일차 ㅏ 가~하 … 10일차 ㅣ 기~히) · 하루 14자음을 ㄱ→ㅎ 순서로 크게 · 🔊 듣기 → 🎤 따라하기(또는 ✅ 알겠어요) → 다음 › 1탭
     · 한 글자 성공마다 도장 자동 지급 · 하루 완주 시 「Day N 완료! 🎉」 축하 배너 + 다음 날 이어하기 · student_history(game hangul_roulette) 자동 저장
     · 상단 큰 코스 버튼이 140칸 중 아직 도장 안 찍힌 가장 앞 모음 줄을 오늘의 Day 로 자동 추천 · 기존 자유 돌리기·소리 퀴즈·따라하기·140칸 도장 100% 보존
     · 수리: ⭐ 140칸 도장 팝업 진행바↔문구 겹침(헤더 .bhead 클래스 충돌) · 상단 언어 버튼 국기 이모지 제거(KO/EN 알약) · EN 모드 한글 누출 0
   ⚠️ 2026-12-29 수정 (v1.1.70) — 🐝 한·영 스펠링 비 (Spelling Bee) 정식 탑재 (#/games/spelling-bee):
     한국어 60 + English 60 = 120단어 · 정적 MP3 240개(₩0) · 3하트·콤보·20초 타이머 · 3단계 안내 카드 ·
     채점=타일/키보드 100% · 정답 뒤 🎤 따라 말하기 선택 보너스 · 통합 학습 이력(student_history · game spelling-bee) ·
     게임 목록 NEW 카드 · 마이페이지 빠른 메뉴 링크
   ⚠️ 2026-12-29 수정 (v1.1.69) — 🎬 2027 시작 안내 영상(90초) 배너 — 마이페이지(#/my-learning) 맨 위:
     · 「🎬 90초 2027 안내 영상 보기」 큰 배너(한국어 ↔ English 병기 · 한국어 사용자는 한국어 먼저, 그 밖은 English 먼저) + [▶ 90초 안내 영상 보기] 1탭 버튼(GitHub Pages 공개 호스팅 · 비로그인 HTTP 200 · 로그인 불필요 · ₩0)
     · 4줄 요약: ① KoreanClick Talk · ② Level Test (30 Qs) · ③ 3×/week 60-min Class + Day 1/2/3 Game Clip (My Page Step 5) · ④ KO·EN Speak — 5 min EVERY DAY!
     · i18n p29(onboardingVideo) ko·en · 기존 기능 변경 없음 · 유료 API 0원

   ⚠️ 2026-12-29 수정 (v1.1.68) — 🎓 말문클릭 레벨별 주 3회 × 60분 자동 수업 + ⭐ 한 줄 후기 + 🎬 게임 영상 숙제 링크 + 📊 관리자 분석 대시보드:
     · 마이페이지(#/my-learning) 맨 위 「🎓 주 3회 × 60분 자동 수업」 — KC2027-STD-V1 배정/레벨테스트 자동 레벨(초급/중급 토글) · Day 1/2/3 로테이션 · 60분 5단계
       (🗣️말하기 10 · 📖읽기 10 · 🎮게임 15 = Day1 링고매치/Day2 워드레인/Day3 몬스터단어막기 · 🌏말문월드3D 15 · ✅정리·후기 10) · 진행률 바
     · 5가지 핵심 실력 태그(🔊발음 · 📖읽기 · 🗣️말하기 · ⌨️어휘·타이핑 · 🧩문장나열·3D) + 12주 마일스톤 바(W0 Pre → W1~4 → W4 Mid1 → W5~8 → W8 Mid2 → W9~12 → W12 Post)
     · 5단계: 별점 난이도·만족도 1~5 + 한 줄 후기 + 익명 연구·홍보 동의(기본 false) + 🎬 게임 영상 숙제 링크(https 검증 · Day마다 다른 추천 게임 · 익명 활용 동의 기본 false)
     · 저장: kc2027_session_reviews (기존 규칙 그대로 · ₩0 · Storage 업로드 0 · 한 주·한 Day 1문서) · 익명 영상 동의 시각 videoConsentAt
     · 관리자 #/admin?section=unified-history: Pre→Mid 1→Mid 2→Post 평균 궤적 SVG + 5가지 실력 분포 + 🚦 신호등 필터(향상 중/정체·활동 부족/3일↑ 미접속) · 학생 상세 Drawer(미니 궤적·실력·별점 후기·영상 링크) · 후기·영상 피드(동의 완료만/게임 태그)
     · 기존 기능 변경 없음 · 유료 API 0원

   ⚠️ 2026-12-29 수정 (v1.1.67) — 📊 관리자 「전체 학생 통합 이력 (5대 앱 합산)」 탭 (#/admin?section=unified-history):
     · playon-academy student_history 읽기 전용(₩0) — 학생별 한 줄: 총 판수 · 총 문항 · 평균 정확도 · 총 학습 분 · 5대 앱 미니 칸 · 한글 소리 룰렛 도장 N/140
     · Pre→Mid4→Mid8→Post12 점수 변화 + 향상폭(%p) · 연구 동의 배지 · 경고 단계(kct_penalties 읽기 전용 · 없으면 생략)
     · 상단 요약 5칸 · 정렬 4종 · 필터(전체·2027 정식/지원자·연구 동의자만·초급·중급·3일 이상 미접속) · 검색 · 상세 펼침(최근 20세션)
     · [📥 엑셀 CSV 저장] UTF-8 BOM · 기존 기능 변경 없음 · 쓰기 0건(보안 규칙 변경 없음)

   ⚠️ 2026-12-28 수정 (v1.1.66) — 🎡 한글 소리 룰렛 (가나다 휠) 정식 탑재 (#/games/hangul-roulette):
     · public/games/hangul-roulette.html (같은 출처 iframe · 140개 원어민 Edge-TTS MP3 base64 내장 · ₩0 · 외부 요청 0)
     · 3모드 — 🔊 자유 돌리기(14자음×10모음=140음절 · 드래그 스침) · 🎯 소리 퀴즈(10문제) · 🎤 따라하기(무료 SpeechRecognition ko-KR · 마이크 미지원 시 친절 안내 + '직접 체크' 대체 버튼)
     · ⭐ 140칸 마스터 도장(14×10 도장판) — localStorage + Firestore student_history/{key}.hangul_stamps 동기화(kc2027-writer.html 허용 필드에 hangul_stamps 추가)
     · 퀴즈 10문제 / 따라하기 세션 완료 → 학습 보상(recordGameComplete) · 통합 이력(site:'malmun' · game:'hangul_roulette') · 2027 자동 학습(learning_logs) 합산 · 비로그인 무료
     · 자체 합성 BGM(0.36 · MP3 덕킹 0.06 · 마이크 0 · 🎵 토글) · 게임 목록 입문자 NEW 카드 · 10개 언어(p27.roulette.*) · 기존 기능 변경 없음 · 유료 API 0원
   ⚠️ 2026-12-28 수정 (v1.1.65 · Wave 3-B) — 📈 나의 향상 그래프 · 🎓 2027 입학 레벨테스트(Pre/Mid4/Mid8/Post12) · 🔬 익명 연구 동의:
     · 마이페이지 「나의 향상 그래프」 카드(주차별 정확도·풀이량 SVG · 5대 앱 합산 · Pre→Mid→Post 배지 · 추천 반배정) + 「익명 연구 활용 동의」 체크박스(기본 false · 철회 가능)
     · 신규 /kc2027-level-test — KC2027-STD-V1 표준 시험지 30문항(어휘·빈칸·듣기·나열) 자동 채점 → student_history.level_tests[pre|mid4|mid8|post12] · placement · recruit_applications_2027 미러
     · 커스텀 도메인용 github.io 대신 쓰기 도우미 — malmun-3d-town 저장소 kc2027-writer.html (research_consent · placement · level_tests)
     · 5대 앱 통합 이력 라벨: 한영 입트임(drive_tikitaka) · 말하기 세션(speaking) · 모집 흐름 레벨테스트 링크를 /kc2027-level-test 로

   ⚠️ 2026-12-28 수정 (v1.1.64 · Wave 2) — 🧭 학생 마이페이지 '학습 내비게이션' · 플로팅 가림 수리 · 모집일 통일 · 영어 잔존 · BGM 3배:
     · 학습 내비게이션: 밀린 숙제 배너 · Day1→Day2→Day3→목 Zoom→3D 시험 5칸 상태 바 · 오늘의 15분 3단계 · 주간 필수 미션(하나 쌤·읽기클릭·말문 월드 3D) · 오답→웹진 직행 · 권한 분리
     · 게임·퀴즈·학습 화면(마이페이지 학습 내비·오답노트 포함)에서 💬 AI·🐛 버그·AI 상담봇 플로팅 버튼 자동 숨김(src/lib/fabVisibility.js)
     · 2027 모집 기간 2026-12-17 ~ 2027-01-02 통일 · 영어 모드 한국어 라벨(상담·AI·버그 신고) 수리
     · ₩0 Web Audio 배경음악 3배 증폭판(bright .36 · calm .26 · mystery .28 · duck .06 · 컴프레서 · 첫 탭 가드 · 링고 iframe 양보)

   ⚠️ 2026-12-28 수정 (malmunclick-v1.1.62) — 🧩 링고 매치 · 🌧️ 링고 클릭: 워드 레인 정식 탑재 (#/games/lingo-match · #/games/word-rain):
     · public/games/lingo-match.html · public/games/word-rain.html (같은 출처 iframe) · 원어민 Edge-TTS MP3 138개(public/audio/lingo/*.mp3 · ₩0)
     · Web Audio 자체 합성 BGM(₩0 · 자동 덕킹: 평소 0.12 · MP3/TTS 발음 0.03 · 🎤 마이크 0) · 🎵 BGM 토글(localStorage) · 진행 중 설정 변경 확인 모달
     · 게임 완료 → postMessage → 학습 보상(recordGameComplete) · 통합 학습 이력(student_history) · 2027 자동 학습(learning_logs) 자동 합산 · 비로그인 무료
     · 게임 목록 NEW 카드 2개 · 10개 언어(p24.lingo.* · game.catalog.lingo_match·word_rain) · 기존 기능 변경 없음 · 유료 API 0원
   ⚠️ 2026-12-28 수정 (malmunclick-v1.1.61) — 🎤 AI 회화 올바른 문장 자동 읽기·쉬운 교정 카드 + 🔒 방탈출 모바일 집중 모드 (v1.1.60):
     · 🔒 방탈출 플레이 중 진짜 풀스크린 고정(헤더·플로팅 버튼 숨김·키보드 연동·16px 입력) — escapeFocus.js · EscapeGame.jsx
     · 교정 카드 맨 위에 ❌ 내가 말한 것 / ✅ 이렇게 말해요: 올바른 문장 1줄(크게) / 💡 쉬운 이유 1줄(문법 용어 0개 · 어려운 용어는 쉬운 문장으로 자동 대체)
     · 교정이 있으면 "이렇게 말하면 더 자연스러워요." + 올바른 문장을 성우(ko-KR-SunHiNeural)로 1번 읊고 → 이어서 민준 선생님 본문 답변 (겹치지 않게 순차 재생)
     · [🔊 다시 듣기] · [🐢 천천히(0.75x)] 버튼(1탭 즉시 재생) · AI 교정이 내장 규칙보다 우선 표시 · 예: "나는 책상을 먹어요" → "저는 사과를 먹어요."
     · /api/tutor·Gemini 프롬프트에 few-shot 추가 · 유료 API 0원 · 기존 기능 변경 없음
   ⚠️ 2026-12-28 수정 (v1.1.54) — 📊 통합 학습 보상 합계 (unified_rewards) — 읽기클릭·영고·말문클릭 한 아이디 합산:
     · #/rewards 3초 요약(불꽃·별·이번 주 XP)에 다른 앱(unified_rewards/{emailKey})의 기록을 합산 표시 (로그인 시)
     · 새 카드 「📊 통합 학습 합계」 — 읽기클릭·영고 별·XP·연속·이번 주 XP 행 (unifiedRewards.js · 클라우드 합계, ₩0)
     · 읽기클릭 #/my-history(마이페이지) 통합 이력에 readclick 세션·라벨 추가 · 실패해도 이 기기 기록으로 그대로 동작
     · 기존 몬스터 단어 막기·학습 보상·게임·다국어·PWA 변경 없음 · 유료 API 0원
   ⚠️ 2026-12-28 수정 (v1.1.53) — 👾 몬스터 단어 막기 (Word Defense) 정식 탑재 (#/games/word-defense · #/defense 별칭):
     · 캔버스 몬스터 타워 디펜스 — 몬스터가 머리에 쓴 문제를 읽고 3색 대포(과거·현재·미래 또는 뜻 3지선다)로 정답을 쏜다
     · 문제은행 111문항: 시제 45(과거·현재·미래 각 15) + 영어 낱말·표현 뜻 66 — 모두 정답 정확히 1개 · 보기 3개 섞기
     · 하트 3 · 5마리 잡을 때마다 웨이브 업 · 콤보 점수 · 오답이면 정답 대포 초록 번쩍 + "정답" 표시 · 게임 오버 → 다시 하기 · 최고 점수 기억
     · 시작 직후 3단계 "어떻게 하는지" 안내 카드(큰 이모지·큰 글씨) · ❓ 다시 보기 · 소리 토글(WebAudio 비프 + 무료 speechSynthesis · 유료 API 0원)
     · 10개 언어(p23.wordDefense.*) · 게임 목록 카드·상단 NEW 배너 연결 · 게임 오버 시 학습 보상 자동 적립 · 기존 기능 변경 없음
   ⚠️ 2026-12-28 수정 (v1.1.52) — 🏆 학습 보상(#/rewards · ₩0 · localStorage · 비환전) 신규:
     · 🔥 연속 출석 불꽃(스트릭) & 이번 주 달력 스탬프 · 3·7·14·30일 배지 — 하루 1번 학습/퀴즈/게임/도장으로 불꽃 +1일
     · ⭐ 비환전 학습 별(★) & 꾸미기 상점 — 칭호·배지·프로필 테두리·테마 색상 해제/적용(새로고침 유지) · 환전·양도·현금/기프티콘/상품권 교환·랜덤 뽑기 없음
     · ⚡ 주간 학습 리그(브론즈~마스터 5티어) — 이번 주(월~일 KST) XP 기준 · 개인 목표 게이지 · 비로그인은 이 기기 기록, 로그인은 서버 learning_logs 실제 기록과 합산(최댓값·중복 계산 없음) · 다른 사람 순위 지어내기 없음
     · 🎓 30일 완주 목표 안내판 — 수료증·장학 심사(준비 중) / 학습 별 기부 캠페인(예정) 안내만 · 현금 지급·결제 연동 없음
     · 첫 진입 3단계 안내 카드(kcf.rewards.tutorial.v1) · 홈 배너 · 헤더 🏆 링크 · 게임 완료/즉시 퀴즈/오답노트 복습에서 자동 적립
     · 이 파일·기존 기능(학생 전달함·TOPIK 모의시험장·게임·튜토리얼·다국어·PWA) 변경 없음 · 유료 API 0원
   ⚠️ 2026-12-28 수정 (v1.1.51) — 🚨 구 도메인(github.io/korean-click-flow) 잔여 SW 캐시 × 새 도메인 자산 혼합 크래시 근본 차단:
     · gh-pages 에 쌓여 있던 구빌드 해시 자산(약 9,650개 JS)을 새 도메인 루트로 보내는 리다이렉트 스텁으로 치환
       (deploy-gh-pages.sh 가 scripts/neutralize-stale-assets.mjs 로 매 배포마다 자동 처리)
     · 구 도메인 페이지에서도 네트워크로 받는 해시 없는 installux.js 에서 hostname/path 가드로 즉시 https://malmoonclick.com/ 루트 이동
     · 이로써 같은 React 청크(chunk-WZMIEYB2 등)가 github.io 캐시 URL 과 malmoonclick.com URL 두 벌로 로드되어
       useContext/useState 널 크래시(12/25~12/27 실사용 4건: iPad/Android 구 경로)가 나던 경로를 없앤다 · 유료 API 0원 · 기존 기능 변경 없음
   ⚠️ 2026-12-27 수정 (v1.1.50) — 📨 학생 전달함(선생님 ↔ 학생 양방향 자동 번역 · ₩0):
     · 관리자 #/admin?section=messenger — 한 줄 자연어 지시(대상·기한·고정 추출) · 템플릿 7종(📊 학습이력 보내기 포함) · 🎤 음성 입력(ko-KR)
       · 학생별 번역 미리보기 확인 카드 → [보내기] · 대상/확인/답장 통계 · [안 읽은 학생만 다시 알림] · 📌 고정 · [카톡·왓츠앱 복사] · 학생별 스레드(한국어 자동 번역 + 빠른 답장)
     · 학생 #/teacher-messages — 첫 진입 3단계 '어떻게 하는지' 안내 카드 · 내 언어 번역 메시지 · 📊 내 학습 리포트 카드(실제 기록만) · 🔊 읽어주기(Web Speech) · [✅ 확인했어요] · 내 언어로 답장(🎤)
     · 새 컬렉션 student_messages · student_message_replies (기존 규칙 그대로 — 읽기 공개 · 로그인 쓰기 · owner_user_id 본인/관리자 갱신) · 유료 API 0원 · 무제한 구독 없음
   ⚠️ 2026-12-26 수정 (v1.1.49) — 🎙️ 관리자 [한영 입트임 이력] 탭 (#/admin?section=koen-speak):
     drive-tikitaka(한영 입트임 · KO·EN Speak)에서 구글 로그인(이름·소속)한 학생의 연습 기록(ko_en_speak_users · ko_en_speak_logs · 텍스트만 · ₩0)을
     소속/이름·이메일로 찾아 총 연습·최근 연습일·오답률 변화(↑ 향상 / ↓ 보완 필요)·최근 교정 문장(빨간→초록)으로 보여 준다 · 새로고침 시에만 Firestore REST 2회 GET
   ⚠️ 2026-12-26 수정 (v1.1.48) — 📅 AI 대화·AI 안내 도우미·AI 선생님: 현재 한국 시각(Asia/Seoul) 날짜·요일 자동 반영 —
     "오늘 무슨 요일이야?"에 날짜·요일을 모른다고 답하던 문제 수리: Gemini 지시문에 [CURRENT TIME] 블록 + 날짜·요일 질문은 내장 엔진·안내 도우미에서 로컬 즉답(LLM 실패에도 정확)
   ⚠️ 2026-12-26 수정 (v1.1.47) — 🏛️ TOPIK 모의시험장 난이도 정렬 + 약한 유형 맞춤 연습 바로가기:
     TOPIK II 읽기 50문항을 전부 중급·고급 band 문제은행(101문항 · 출제 풀 96문항)에서만 출제 — 초급(beginner) 문항·일반 게임 은행 혼입 0
     · 신규 검수 문항 TOPIK II 55문항(어휘·문법 12 · 빈칸 14 · 순서 배열 12 · 중심 생각 8 · 내용 일치 10) + TOPIK I 어휘 6문항 · 시험 선택·결과 화면에 "세종학당 초급/중급 1-1~2-2 수준 참고(공식 기출 아님)" 한 줄 안내
     · 결과 화면 [유형별 약점] 각 행 + 약한 유형 TOP 3 에 1탭 연습 게임 버튼(빈칸→빈칸 채우기 · 순서→문장 나열 · 듣기→듣기 게임 · 쓰기→듣기 받아쓰기 · 어휘·문법/중심 생각/내용 일치→TOPIK 실전 게임 · TOPIK I beginner/intermediate · TOPIK II intermediate/advanced) · 10개 언어
   ⚠️ 2026-12-26 수정 (v1.1.46) — 🃏 고스톱 UX P0: 듣기·받아쓰기 뜻(영어 번역)은 답한 뒤 공개 · 티키타카 오답 보기 같은 상황 큐레이션(무관 보기 0) ·
     첫 화면 [▶ 바로 한 판](마지막 게임·난이도 localStorage kcf.lastPlay.v1 기억 · 탭=즉시 시작) · 정답 손맛(+10·연속 콤보 점수 팝업 + 탁 붙는 애니메이션)
   ⚠️ 2026-12-26 수정 (v1.1.45) — 🎮 인터랙티브 튜토리얼(15게임): 학사모 병아리 캐릭터 + 크림색 말풍선 + 노란 발광 스포트라이트·화살표(클릭/입력/확인)
     · 게임 종류마다 맞춤 2~3단계(타이핑·동사타이핑·빈칸·문장나열·맞는문장·티키타카·듣기·받아쓰기·이미지단어·초성AI·문장변신·단어매칭·낱말퍼즐·TOPIK·문장연결AI)
     · 처음 1번만 자동 표시(localStorage kcf.tutorial.v1.{game}) · 게임 상단 [?] 버튼으로 언제든 다시보기 · 튜토리얼 동안 타이머 일시정지 · 10개 언어 자동
   ⚠️ 2026-12-25 수정 (v1.1.43) — 🚨 user_block 신고 사이트 이름 수리: reportUserBlock 가 site:'korean-click-flow' 로 보내
     관제탑의 사이트별 배포 기준(deployBaseline)·구경로 필터가 안 걸리던 것을 'malmun' 18곳으로 통일 · 대결방 입장/답안/완주 저장 실패 신고 추가
   ⚠️ 2026-12-25 수정 (v1.1.42) — ⚡ 첫 화면 최상단 "로그인 없이 1문제 바로 풀기" 즉시 퀴즈 카드: 관제탑 실사용 분석에서
     말문클릭 유입 1위(263세션)·그냥 이탈률 91.3%(게임 시작 8.7%) → 메뉴·긴 설명보다 위(above the fold, 모바일 390×844)에
     초급/생활 한국어 1문제 + 보기 4개를 바로 표시(instant_quiz.json 100문항 · choiceSpread 시드 셔플) · 정답 초록+효과/오답 정답 표시+짧은 해설 ·
     다음 문제 계속 풀기 ▶ 3문제 미니 콤보 → 전체 게임 보기 · 앱 설치하기 · 첫 터치 game_start · 3문제 완주 game_complete(?from= 유지) · 10개 언어 i18n
   · 2026-12-24 수정 (v1.1.41) — 🔀 TOPIK 모의시험·TOPIK 실전 게임 보기 셔플: 문제은행 정답이 늘 ①에 몰리던 문제를 문항마다
     Fisher–Yates 로 보기를 섞고 정답 위치를 ①~④에 고르게 배치(한 위치 45% 이하 · 같은 번호 5연속 없음 · seed 로 같은 보기 순서 유지 · 즉시 채점·OMR·해설은 정답 문자열 기준)
   · 2026-12-24 수정 (v1.1.40) — 🔀 도메인 전환(malmoonclick.com) 구 경로 리다이렉트: /korean-click-flow/… 로 들어오면
     앱 로드 전에 루트 '/' 로 이동(해시 화면 경로 유지) — 404.html 상대경로 404 빈 화면 방지 · 구 도메인 SW 캐시(청크 WZMIEYB2 등)와
     새 도메인 자산이 섞여 React 가 두 번 로드되던 useContext 널 크래시(2026-12-24 20:42 KST) 후속 정리
   · 2026-12-24 수정 (v1.1.39) — 🏛️ TOPIK 모의 시험장 정확도 업그레이드: 번호대별 공식 배점(TOPIK I 듣기 3점×20+4점×10 · 읽기 2점×20+3점×20 = 100점 · TOPIK II 듣기·읽기 2점×50 · 쓰기 10·10·30·50 = 100점 · 하프 진단도 200/300점 정확 환산) ·
     앞(쉬움)→뒤(어려움) 난이도 곡선 정렬 · 문항/OMR/결과 리포트 [배점] 배지 · 실제 TOPIK 점수 제보 보정표(topik_calibration · N≥5 보정 추정±오차 · 익명 숫자만) ·
     💼 취업센터 구인구직 공고 모집 중/모집 완료 자동 판정(KST 마감일 경과 + 관리자 조기 마감/다시 열기 토글 · 마감 공고 포함 보기) ·
     🚨 조용한 실패 user_block 자동 신고(로그인·가입 · 게임/코스/시험 시작 · 결과 저장 실패 → runtime_errors · 개인정보 0 · 30초 중복 차단 · QA/localhost 제외)
   · 2026-12-24 수정 (v1.1.38) — 2027 자동 학습 3단계: 2027 정식 승인 잠금(학생증·1년 수료증은 승인 학생만 · 일반/외부 학생 🔒 "2027 정식 학생 전용"+발급 문의) ·
     1년 수료증(#/my-certificate · 12개월 D+365/관리자 예외 + 시험 60점+ + 주 3회 자동 코스 성실 이행 70% → KC-CERT-2027-XXXX · PNG/인쇄/진위 #/verify/certificate/:code) ·
     짝꿍 2분 대화(#/buddy-chat · 같은 레벨·비슷한 스케줄 자동 매칭 · AI 연습 짝꿍 민준 쌤 폴백 · 2분 타이머 · 오늘의 3문장 · 완료 시 learning_logs 자동 기록) ·
     초반 3주 이탈 방지 미접속 1줄 알림 카드(KO/EN 복사 · 관리자 mailto) · 말문클릭 취업센터(#/career-center · 검증 인재 풀·본인 공개 동의 기본 OFF·연락처 비공개·기업 면접 문의 career_inquiries·구인구직 공고 보드·관리자 #/admin?section=career) ·
     관리자 #/admin?section=student-ids 에 2027 정식 승인 토글·수료증 예외 발급/회수 추가 · 시험(#/level-exam · #/topik-mock)은 누구나 무료 유지 · 10개 언어 i18n
   · 2026-12-24 수정 (v1.1.37) — 🏛️ TOPIK 실전 모의 시험장(#/topik-mock): TOPIK I(듣기 30/40분+읽기 40/60분=100분·200점) ·
     TOPIK II(듣기 50/60분+읽기 50/70분+쓰기 4/50분=180분·300점) · 하프 진단(환산 추정) · 교시별 카운트다운 ·
     OMR 답안지 점프 · 중간 저장·이어 풀기 · 예상 급수/부족 점수/유형별 약점 그래프/쓰기 자기평가 루브릭 ·
     오답노트·learning_logs(topik:{attemptId}) 자동 합산 · topik_mock_results 저장 · 마이페이지 진입 카드+3단계 따라하기 가이드 · 상단 메뉴 링크
   · 2026-12-24 수정 (v1.1.36) — 2027 자동 학습 2단계: 레벨별 종합 시험(#/level-exam · 6영역×20문항=120문항 · K1~K6 등급 · 중간 저장·이어 풀기) ·
     학생증 자동 발급(#/my-student-id · 시험 60점 이상 + 최근 7일 코스 완주 3일 → KC-ID-2027-XXXX · 조건 게이지 · PNG/인쇄) ·
     목요일 방탈출(#/thursday-escape · #/thursday-escape/relay 16:9 중계 · 관리자 초급반/중급반 방 [🚀 방탈출 시작]) ·
     마이페이지 2단계 진입 카드 3장 · 오토코스 오답 기록 → 방탈출 출제 연동
   · 2026-12-24 수정 (v1.1.35) — 2027 자동 학습 1단계: 마이페이지 주 3회 스케줄(초급·중급 × 요일 3개)·
     오늘의 15분 자동 코스(그림·동사 타이핑 → 문장 나열·만들기 → 듣고 따라 말하기 0.75→1배속)·3·6·9·12개월 성장 리포트·
     관리자 자동 학습 신호등 탭·개별 게임 결과 learning_logs 자동 합산("말문클릭으로 배우기" 배지)
   · 2026-12-23 수정 (v1.1.34) — 구버전(Base44) CSV 이식: 모의고사 23탄(460문항·웹진 문제지·해설)·무료 체험 세트 5문항(모의고사 1탄)·
     초성 스무고개 단어 DB 1,700개(테마 11종) + 초성 게임 주제 선택/힌트·모의고사 채점·결과 화면 해설 표시 수정
   · 2026-12-23 수정 (v1.1.33) — 실시간 아바타 대화 티키타카: fastTutor temperature 0.7·maxTokens 300 · 발화 뒤 잔향 가드 280→550ms · 다시 듣기 400→550ms
   · 2026-12-23 수정 (v1.1.32) — 구버전(Base44) 문제은행 이식(public/content/kcf-bank/*.json 지연 로드),
     availableCount 실제 풀 크기로 수정, 타이핑 결과 flex-wrap/링크 수정
   · 2026-12-22 수정 (v1.1.31) — ?from=/?ref= 유입 꼬리표 추적: 방문(site_visits)·실시간 활동(live_activity)·앱 설치(app_installs) 문서에
     from 필드(90일 기억) 추가 · fromTag.js
   · 2026-12-22 수정 — 청크(JS) 요청 실패 시 index.html 을 대신 돌려주던 버그 제거
   · 예전에는 어떤 GET 이든 fetch 가 실패하면 caches.match('./index.html') 로 떨어져,
     모듈 스크립트 자리에 HTML 이 와 버려 "Failed to fetch dynamically imported module" 이 났다.
     (느린 통신·일시 끊김에서 페이지가 ErrorBoundary 로 막히고 새로고침해도 반복)
   · 이제 index.html 폴백은 "화면 이동(navigation)" 요청에만 쓴다.
     자산(스크립트·스타일)은 실패하면 캐시에 있으면 그걸, 없으면 네트워크 오류(Response.error)로 돌려준다. */
const CACHE_PREFIX = 'malmunclick-';
const CACHE = 'malmunclick-v1.3.1';
const CORE = ['./', './index.html', './manifest.json', './icons/icon-192.png', './icons/icon-512.png', './mini-seoul/', './mini-seoul/manifest.json', './mini-seoul/icon-192.png', './mini-seoul/icon-512.png'];
const NAV_TIMEOUT_MS = 6000;

function cachePut(req, res) {
  try {
    const url = new URL(req.url);
    // 캐시 버스트용 임시 쿼리(?_r=...)는 캐시에 남기지 않는다.
    if (url.searchParams.has('_r')) return;
    const copy = res.clone();
    caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => undefined);
  } catch (_) { /* noop */ }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(CORE))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 1) 화면 이동(HTML 문서) — 네트워크 우선. 6초 넘게 느리면 캐시된 index.html 을 먼저 띄운다.
  if (req.mode === 'navigate' || req.destination === 'document') {
    const network = fetch(req).then((res) => {
      if (res && res.status === 200 && res.type === 'basic') cachePut(req, res.clone());
      return res;
    });
    event.respondWith(
      Promise.race([
        network,
        new Promise((_, reject) => setTimeout(() => reject(new Error('navigation-timeout')), NAV_TIMEOUT_MS)),
      ]).catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')).then((hit) => hit || network))
    );
    return;
  }

  // 2) 앱 자산(스크립트·스타일 등) — 네트워크 우선, 실패하면 캐시. ★ HTML 폴백 금지(모듈 자리에 HTML 이 오면 실패)
  const isAsset = req.destination === 'script' || req.destination === 'style' || req.destination === 'worker'
    || /\.(?:m?js|css|json)$/i.test(url.pathname);
  if (isAsset) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') cachePut(req, res.clone());
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || Response.error()))
    );
    return;
  }

  // 3) 그 밖의 같은 출처 GET(이미지·폰트·영상·오디오) — 네트워크 우선 + 캐시 폴백
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') cachePut(req, res.clone());
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || Response.error()))
  );
});
