# AGENTS.md

## Project Context

This is a Base44 app repository. Treat it as user-owned application code, keep changes focused on the user's request, and preserve existing project conventions.

Start with `README.md` for local setup, environment variables, and publish workflow.

## Base44 References

- CLI overview: https://docs.base44.com/developers/references/cli/get-started/overview.md
- Agent skills: https://docs.base44.com/developers/backend/overview/skills.md

If your agent supports Agent Skills, install or update Base44 skills before Base44-specific work:

```bash
npx skills add base44/skills
```

## Key Files

- `src/`: frontend application source.
- `src/api/base44Client.js`: frontend Base44 SDK client.
- `vite.config.js`: Vite config and Base44 Vite plugin setup.
- `.env.local`: local-only environment values; never commit secrets.

## Working Notes

- Use `base44 dev` as the default local development command when you need the local Base44 backend. It can run the backend and frontend together.
- When docs or code mention the frontend being started automatically, that usually means the Base44 project config includes `site.serveCommand`, for example `"serveCommand": "npm run dev"` in `base44/config.jsonc`.
- Use `npm run dev` only for frontend-only work against the hosted Base44 backend.
- Prefer the existing Base44 CLI workflow over adding new npm scripts for Base44-specific tasks.
- Reuse the existing SDK client and Vite plugin patterns before adding new Base44 integration paths.
- Run the relevant checks from `package.json` before finishing code changes.

## 말문클릭 구조 규칙 (요약)

자세한 기준은 `ARCHITECTURE.md`와 `docs/CHANGE_BOUNDARY_CHECKLIST.md`를 참고한다.

- 모든 기능 변경 전 `ARCHITECTURE.md`를 먼저 확인한다.
- 요청받은 feature boundary 밖 코드 수정 금지.
- shared 코드는 실제 공통 정책일 때만 수정(게임마다 다르면 shared가 아님).
- 게임별 정책을 global config로 올리기 전에 사용 범위를 확인한다.
- 한 게임 수정 때문에 다른 게임 behavior가 변경되면 안 된다.
- 관련 없는 리팩터링은 금지.
- 작업 종료 시 실제 변경 파일 목록을 보고한다.
- 범위 밖 변경이 생기면 원복 후 종료한다.