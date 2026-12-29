# 💼 career-jobs-daily 워크플로 활성화 방법 (1분)

`career-jobs-daily.yml` 은 말문클릭 취업센터의 자동 채용공고 수집(경기도 잡아바 · ₩0)용
GitHub Actions 워크플로입니다.

> 2026-12-29 현재 이 파일은 `.github/workflows/` 가 아니라 여기(`docs/workflows/`)에 있습니다.
> Pickle의 GitHub 연결에 `workflows` 권한이 없어 `.github/workflows/` 로의 푸시가 거부됐기 때문입니다.

## 켜는 순서

1. GitHub `henry88587113-tech/korean-click-flow` → **Add file → Create new file**
   파일 경로: `.github/workflows/career-jobs-daily.yml`
   내용: 이 폴더의 `career-jobs-daily.yml` 그대로 붙여넣기 → Commit.
2. (키 발급 후) **Settings → Secrets and variables → Actions → New repository secret**
   이름 `GG_OPENAPI_KEY`, 값: 경기데이터드림(data.gg.go.kr) 인증키.
3. **Actions → career-jobs-daily → Run workflow** 로 1회 수동 실행 → `public/content/career-jobs/auto.json` 갱신 확인.
4. 검수 후 자동 스케줄을 켜려면 워크플로 파일에서 아래 두 줄의 `#` 을 지웁니다.

   ```yaml
   # schedule:
   #   - cron: "0 21 * * *"   # 21:00 UTC = 다음날 06:00 KST
   ```

⚠️ 직업정보제공사업 신고 전까지는 스케줄(schedule)을 켜지 마세요. 키가 없으면 스크립트는 아무것도 바꾸지 않고 종료 0으로 끝납니다.
