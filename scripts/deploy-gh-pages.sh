#!/usr/bin/env bash
# dist/ 를 gh-pages 브랜치로 배포한다. (main = 소스, gh-pages = 빌드 결과)
#
# 주의: 배포는 "덮어쓰기(추가)" 방식이다.
# GitHub Pages CDN 은 index.html 을 잠시 캐시하므로, 이전 빌드의 해시 자산을 지우면
# 캐시된 HTML 이 사라진 청크를 가리켜 흰 화면/모듈 로드 실패가 날 수 있다.
set -euo pipefail
cd "$(dirname "$0")/.."
REMOTE_URL="$(git remote get-url "${REMOTE:-origin}")"
# /tmp 는 이 환경에서 128MB(tmpfs)뿐이라, gh-pages 자산(100MB+)을 풀 때 꽉 찬다 → 작업 공간에 만든다.
TMP="${DEPLOY_TMP:-$(pwd)/../.deploy-gh-pages-tmp}"
rm -rf "$TMP"
mkdir -p "$TMP"

# 이 작업 환경은 메모리가 빠듯해 vite 빌드가 간헐적으로 OOM 으로 죽는다(같은 소스가 다음 시도엔 성공).
# 빌드만 최대 3번까지 재시도한다.
built=0
for attempt in 1 2 3; do
  if npm run build; then built=1; break; fi
  echo "build attempt ${attempt} failed - retrying"
  sleep 3
done
if [ "$built" != "1" ]; then
  echo "build failed after 3 attempts" >&2
  exit 1
fi

cd "$TMP"
git init -q -b gh-pages
git remote add origin "$REMOTE_URL"
if git fetch -q --depth=1 origin gh-pages 2>/dev/null; then
  git reset -q --hard FETCH_HEAD
fi
cp -r "$OLDPWD/dist/." .   # 이전 배포 자산은 유지하고 새 빌드만 덮어쓴다
git add -A
git -c user.name="henry88587113-tech" -c user.email="henry88587113@gmail.com" commit -qm "deploy: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
git push origin gh-pages
echo "deployed -> gh-pages ($REMOTE_URL)"
