#!/usr/bin/env bash
# dist/ 를 gh-pages 브랜치로 배포한다. (main = 소스, gh-pages = 빌드 결과)
#
# 주의: 배포는 "덮어쓰기(추가)" 방식이다.
# GitHub Pages CDN 은 index.html 을 잠시 캐시하므로, 이전 빌드의 해시 자산을 지우면
# 캐시된 HTML 이 사라진 청크를 가리켜 흰 화면/모듈 로드 실패가 날 수 있다.
set -euo pipefail
cd "$(dirname "$0")/.."

# ── 배포 전 자동 차단기 (문항·오타·NFC·미로 도달성) ────────────────
# 검사에서 하나라도 걸리면 배포하지 않는다. 일부러 건너뛰려면 SKIP_GATE=1
if [ "${SKIP_GATE:-0}" != "1" ] && [ -f qa-gate/gate.mjs ]; then
  GATE_NODE="$(command -v node || true)"
  if [ -z "$GATE_NODE" ]; then
    for c in /workspace/tools/node-v22.14.0-linux-x64/bin/node /workspace/.local/node-v22.12.0-linux-x64/bin/node; do
      [ -x "$c" ] && GATE_NODE="$c" && break
    done
  fi
  if [ -z "$GATE_NODE" ]; then
    echo "⚠️  node 를 찾지 못해 배포 전 검사를 건너뜁니다." >&2
  else
    echo "🛡️  배포 전 검사(qa-gate/gate.mjs) 실행…"
    if ! "$GATE_NODE" qa-gate/gate.mjs; then
      echo "❌ 배포 전 검사 실패 — 배포를 중단합니다. (건너뛰려면 SKIP_GATE=1)" >&2
      exit 1
    fi
  fi
fi
REMOTE_URL="$(git remote get-url "${REMOTE:-origin}")"
# /tmp 는 이 환경에서 128MB(tmpfs)뿐이라, gh-pages 자산(100MB+)을 풀 때 꽉 찬다 → 작업 공간에 만든다.
TMP="${DEPLOY_TMP:-$(pwd)/../.deploy-gh-pages-tmp}"
rm -rf "$TMP"
mkdir -p "$TMP"

# 이 작업 환경은 메모리가 빠듯해 vite 빌드가 간헐적으로 OOM 으로 죽는다(같은 소스가 다음 시도엔 성공).
# BUILD_WITH_ESBUILD=1 이면 RLIMIT_DATA 2GB 에도 들어가는 esbuild 번들러로 만든다.
built=0
if [ "${BUILD_WITH_ESBUILD:-0}" = "1" ] && [ -f scripts/build-esbuild.mjs ]; then
  echo "⚡ esbuild 번들러로 빌드합니다(메모리 절약 모드)"
  if node scripts/build-esbuild.mjs; then built=1; fi
else
for attempt in 1 2 3; do
  if npm run build; then built=1; break; fi
  echo "build attempt ${attempt} failed - retrying"
  sleep 3
done
fi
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

# 🧹 구빌드 해시 자산(.js) 정리 — gh-pages 에 쌓인 옛 청크는 구 도메인 SW 캐시와 섞여
#    React 이중 로드(useContext/useState 널 크래시)를 일으키므로, 이번 빌드에 없는 옛 JS 는
#    새 도메인 루트로 이동하는 스텁으로 치환한다(scripts/neutralize-stale-assets.mjs 참고).
NEUTRAL_NODE="$(command -v node || true)"
if [ -z "$NEUTRAL_NODE" ]; then
  for c in /workspace/tools/node-v22.14.0-linux-x64/bin/node /workspace/.local/node-v22.12.0-linux-x64/bin/node; do
    [ -x "$c" ] && NEUTRAL_NODE="$c" && break
  done
fi
if [ -n "$NEUTRAL_NODE" ] && [ -f "$OLDPWD/scripts/neutralize-stale-assets.mjs" ]; then
  "$NEUTRAL_NODE" "$OLDPWD/scripts/neutralize-stale-assets.mjs" "$TMP" "$OLDPWD/dist/assets"
else
  echo "⚠️  neutralize-stale-assets.mjs 를 건너뜁니다(node 없음 또는 스크립트 없음)." >&2
fi

git add -A
git -c user.name="henry88587113-tech" -c user.email="henry88587113@gmail.com" commit -qm "${DEPLOY_MSG:-deploy} · $(date -u +%Y-%m-%dT%H:%M:%SZ)"
git push origin gh-pages
echo "deployed -> gh-pages ($REMOTE_URL)"
