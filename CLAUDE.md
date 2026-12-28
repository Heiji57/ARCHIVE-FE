# CLAUDE.md — ARCHIVE-FE (레포 공통 규칙)

## 문서 위치 규칙

이 레포의 모든 문서는 **레포 루트의 `docs/`** 한 곳에만 모인다. `my-app/docs/`는 사용하지 않는다.

```
docs/
├── design.md
├── be-request-*.md              # 백엔드에 보내는 요청/제안 문서
└── superpowers/
    ├── plans/                   # writing-plans 스킬 산출물
    └── specs/                   # brainstorming 스킬 산출물
```

- `superpowers:writing-plans`, `superpowers:brainstorming` 스킬은 저장 경로를 `docs/superpowers/plans|specs/...`라는 **상대경로**로 하드코딩하고 있어서, 세션의 현재 작업 디렉터리(cwd)가 레포 루트가 아니면 (예: `my-app/`) 엉뚱한 곳에 문서가 생긴다. **이 스킬들을 실행할 때는 항상 레포 루트에서 실행한다.**
- `.claude/settings.json`에 `my-app/docs/` 밑에 쓰기를 시도하면 차단하고 `docs/`로 안내하는 PreToolUse hook이 걸려 있다. 이 hook에 막히면 해당 파일을 `docs/` 하위 동일 구조로 다시 쓴다.
- `.superpowers/sdd/`는 `subagent-driven-development` 스킬이 쓰는 **git-ignored 스크래치 워크스페이스**다 (레포 루트에 항상 자동으로 고정됨, git에 커밋되지 않음). 이건 문서가 아니라 실행 중 임시 기록(ledger/brief/report)이므로 `docs/`로 옮기지 않는다 — 기능 완료 후 `finishing-a-development-branch` 스킬 절차대로 정리(삭제)한다.

## 배포 절차: "커밋하고 PR 올리고 리뷰해서 main 에 올려줘"

이런 요청을 받으면 아래를 끝까지 진행한다. 흐름은 `작업 브랜치 → develop → main` 이고, `main` 에 직접 커밋하거나 작업 브랜치에서 `main` 으로 PR 을 만들지 않는다.

1. **검증**: `my-app/` 에서 `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm build`, `pnpm lint`. 실패하면 멈추고 알린다. lint 는 기존 경고를 늘리지 않으면 통과다.
2. **커밋**: 작업 브랜치에 커밋한다(`feat(범위): …`, `fix(범위): …`, `docs: …`). `git fetch` 후 `origin/develop` 위로 rebase 하고, 새 커밋이 들어왔으면 1번을 다시 돌린다.
3. **PR**: 작업 브랜치를 push 하고 base 가 `develop` 인 PR 을 만든다. API 계약(`api.yaml`)이 바뀌어 백엔드 PR 이 있으면 그쪽을 먼저 머지한다.
4. **리뷰**: 그 PR 에 `code-review:code-review` 스킬을 실행한다.
   - 80점 이상 문제: 고치고 1번부터 다시 검증한 뒤 push 한다.
   - 80점 미만이지만 실제 버그로 보이는 것(75점 안팎): 머지 전에 고칠지 사용자에게 묻는다.
   - 없음: 다음 단계로 간다.
5. **develop 머지**: merge commit 으로 머지한다(`gh pr merge --merge`).
6. **main 머지**: `develop → main` PR(제목 `develop → main: …`)을 만들어 merge commit 으로 머지한다. 이번 작업이 아닌 커밋이 `develop` 에 섞여 있으면 머지 전에 사용자에게 알린다.
7. **보고**: PR 번호, 리뷰 결과, 검증 결과를 알린다. 브랜치 삭제는 사용자가 요청할 때만 한다.
