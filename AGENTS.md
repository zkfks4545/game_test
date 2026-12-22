# 프로젝트 작업 지침

이 파일이 이 프로젝트 작업 지침의 단일 기준이다. Claude·Codex·Gemini·Antigravity 등 모든 에이전트와 사람이 따른다.
도구별 파일에는 이 파일을 불러오는 내용만 둔다: Claude `CLAUDE.md`(`@AGENTS.md`), Gemini `GEMINI.md`(`@AGENTS.md`), Antigravity `.agents/rules/workflow.md`(이 파일을 읽으라는 안내). Codex는 이 파일을 직접 읽는다. 규칙은 이 파일에만 쓰고 다른 파일에 옮겨 적지 않는다.

## 기본 원칙

- 오타 수정, 단순 조회, 지시가 명확한 소규모 작업은 질문 없이 바로 수행한다.
- 요청에 상위 목표(Why), 대상(Who), 완료 기준(Success), 제약 조건(Constraint) 중 하나라도 빠져 있어서 방향이 달라질 수 있다면, 계획·코드 작성 전에 `interview-me` 스킬로 먼저 확인한다.
- 인터뷰로 의도가 확정되면 목표(Why), 핵심 스펙, 하지 않을 것(Out of scope)을 `docs/specs/<작업명>.md`(영문 kebab-case, 작업 하나에 파일 하나)로 저장하고, 새 세션에서 구현할 수 있도록 그 자리에서 턴을 멈춘다. 다른 작업의 명세 파일은 고치지 않는다. 여러 브랜치가 한 파일을 함께 고치면 병합 때마다 충돌하므로, 루트에 공용 `SPEC.md`를 두지 않는다.
- 스킬 자체의 지침보다 이 파일의 협업·안전 규칙이 우선한다.

## Git 협업 규칙

처음 받은 저장소에서는 `node scripts/setup-agents.mjs`를 한 번 실행한다. Git 훅(main 직접 커밋·push, force push 차단)을 켜고 Claude용 스킬 링크를 만든다.

### 작업 시작 전

1. 현재 브랜치와 작업 디렉터리 상태(`git status -sb`)를 확인한다. 커밋하지 않은 변경이 있으면 누구 것인지(사용자·다른 에이전트) 확인한다.
2. `git fetch origin`으로 원격 최신 상태를 받고, 로컬과 원격의 차이·분기 여부를 확인한다. 원격에 접근하지 못하면 최신이라고 가정하지 않고 사용자에게 알린다.
3. 새 작업은 `node scripts/git-work.mjs start <브랜치>`로 최신 `origin/main`에서 작업 브랜치를 만들어 시작한다. 이 스크립트는 원격을 받지 못했거나, 커밋하지 않은 변경이 있거나, 같은 이름의 브랜치가 있으면 시작을 막는다. 지금 브랜치에 `main`에 병합되지 않은 커밋이 있어도 막는다. 이어지는 작업이면 새 브랜치를 만들지 말고 지금 브랜치에 커밋을 쌓고, 끝나는 시점이 다른 별개 작업일 때만 `--new`를 붙인다.
4. 다른 에이전트가 같은 저장소에서 작업 중이거나 남의 미커밋 변경이 있으면 `node scripts/git-work.mjs start <브랜치> --worktree <경로>`로 별도 작업 공간(git worktree)을 만든다.
5. 기존 작업을 이어갈 때는 그 브랜치에서 `node scripts/git-work.mjs check`를 실행해 최신 `main`과의 차이를 확인한다.
6. 작업과 무관한 변경은 수정하거나 삭제하지 않는다.

### 작업 중

- `main` 브랜치에서 직접 작업·커밋하지 않는다.
- 브랜치(PR)는 작업 흐름 하나 단위로 만든다. 같은 흐름의 연속 작업은 한 브랜치에 카테고리별 커밋으로 쌓고, 다른 에이전트의 작업이나 끝나는 시점이 다른 작업만 브랜치를 나눈다. 같은 브랜치를 여러 에이전트가 동시에 고치지 않는다.
- 작업 범위를 벗어나는 리팩터링, 파일 이동, 기능 수정은 하지 않는다. 필요하면 먼저 사용자에게 묻는다.
- 파일을 옮기거나 지울 때는 그 파일을 가리키는 참조와 의존성을 먼저 확인한다.
- 커밋은 변경 목적별로 나눈다(아래 "커밋 방침").
- 팀원의 변경과 사용자 작업을 승인 없이 되돌리지 않는다.

### 작업 완료 전

1. `node scripts/git-work.mjs check`로 원격 최신 상태를 다시 받고, 작업 시작 이후 들어온 원격 변경을 확인한다.
2. 뒤처졌으면 작업 브랜치에서만 `git merge origin/main`으로 합친다. 충돌은 한쪽을 고르지 말고 양쪽 변경의 목적과 의존성을 보고 해결한다.
3. 전체 diff(`git diff origin/main...HEAD`)를 검토해 의도하지 않은 변경이 없는지 확인한다.
4. 검증을 실행한다: `pnpm build`(타입 검사 + 빌드), `node scripts/check-layout.mjs`, 작업에 해당하는 검사 스크립트(예: `scripts/sim-check.ts`, `scripts/verify-*.mjs`).
5. 검증 결과와 해결하지 못한 문제를 PR 본문에 적는다.
6. 작업 브랜치를 push하고 PR을 만든다. `main` 병합은 사용자 승인과 리뷰를 거친다.

### 승인 없이 하지 않는 작업

다음은 사용자의 명시적 승인 없이 하지 않는다. 꼭 필요하면 영향 범위, 필요성, 대안, 복구 방법을 먼저 설명하고 승인을 받는다.

- `main` 직접 커밋·push, force push, 원격 브랜치 삭제
- `git reset --hard`, `git clean -fd`, `git checkout -- .` 등 변경을 지우는 명령, 미커밋 변경 강제 폐기
- 다른 팀원·에이전트의 커밋 삭제나 수정, 공유 브랜치 이력 재작성(rebase·amend 후 push)
- 충돌을 한쪽으로 일방적으로 덮어쓰기
- 검증 실패 상태의 병합, Git 훅·CI 우회(`--no-verify` 등)
- 저장소 보호 규칙의 완화·해제

### 저장소 보호 설정 (GitHub ruleset "main protection", 적용됨)

Git 훅은 `--no-verify`로 우회될 수 있으므로 서버 쪽 보호를 함께 쓴다. 2026-12-10부터 GitHub 저장소 Settings → Rules → Rulesets의 "main protection"이 `main`(기본 브랜치)에 적용되어 있다.

- PR을 거쳐야만 `main`에 병합된다. 직접 push는 서버에서 거부된다.
- 승인 수는 0이다. 협업자가 저장소 소유자 한 명뿐이고 GitHub는 자기 PR을 스스로 승인할 수 없어서, 승인을 요구하면 모든 PR이 병합 불가가 된다. 협업자가 늘면 승인 1명으로 올린다.
- CI 검사 `check`(`.github/workflows/ci.yml`)가 통과해야 한다. 브랜치에 최신 `main`을 반영하라는 요구(strict)는 2026-12-17에 껐다. PR마다 "Update branch"를 반복하는 부담을 없애려는 것이다. 충돌이 있으면 GitHub가 여전히 병합을 막고, 병합 뒤 깨짐은 `main` push 때 도는 CI로 확인한다.
- 해결되지 않은 리뷰 대화가 있으면 병합되지 않는다. 새 push가 오면 이전 승인은 무효가 된다.
- 병합 방식은 merge commit만 허용한다(카테고리별 커밋 기록 보존).
- 2026-12-22부터 저장소 설정 "Automatically delete head branches"가 켜져 있어, PR을 병합하면 작업 브랜치가 원격에서 지워진다. 필요하면 PR 화면의 "Restore branch"로 되살린다. 로컬은 `git config fetch.prune true`를 켜 두면 지워진 원격 브랜치가 목록에서 함께 빠진다.
- `main`의 force push와 삭제를 막는다.
- 우회 목록(bypass)은 비워 둔다. 관리자도 우회하지 않는다.
- 이 규칙을 완화하거나 해제하는 것은 "승인 없이 하지 않는 작업"에 해당한다.

## 스킬 활용 원칙

스킬은 작업 목적과 복잡도에 맞춰 필요한 것만 고른다. 세 묶음을 정해진 순서로 모두 거치게 하지 않는다.

- `interview-me`: 요구사항이나 의도가 불명확할 때만 쓴다. 이미 명확하면 질문을 반복하지 않는다.
- spec-kit(`speckit-*`): 새 시스템, 복잡한 기능, 의존성이 많은 변경의 명세·구현 계획에 쓴다. 단순 수정이나 명확한 소규모 작업에는 명세 작성을 강제하지 않는다.
- superpowers: 구현 계획(`writing-plans`), 테스트(`test-driven-development`), 디버깅(`systematic-debugging`), 코드 검수(`requesting-code-review`), 완료 전 검증(`verification-before-completion`) 등 필요한 것만 쓴다. 이 파일의 절차와 충돌하면 이 파일을 따른다.
- `brainstorming`은 `interview-me`와 역할이 겹쳐 이 프로젝트에서 끄고 쓰지 않는다.
- 불필요한 문서 작성, 중복 검수, 반복 질문을 피한다. 검수에서는 개선 가능성과 실제 결함을 구분하고 재현 가능한 근거로 판단한다.

## 스킬 위치와 설치

- 프로젝트 스킬의 원본은 `.agents/skills/` 한 곳이다: spec-kit `speckit-*`, 이 프로젝트에 맞게 고친 `using-superpowers`, 끄기용 `brainstorming`. 스킬은 이 폴더에서만 추가·수정한다.
  - Codex·Gemini·Antigravity: 공식 문서상 저장소의 `.agents/skills/`를 읽는다.
  - Claude: `.claude/skills`가 `.agents/skills`를 가리키는 링크다(`node scripts/setup-agents.mjs`가 만든다. Windows는 정션, 그 밖은 심볼릭 링크). 링크는 Git에 올리지 않는다.
  - 프로젝트 스킬과 같은 이름의 개인 전역 스킬이 있을 때 어느 쪽이 우선하는지는 에이전트마다 다르고 아직 확인하지 못했다.
- 개인 전역 스킬(`interview-me`, superpowers)은 각자 자기 에이전트의 사용자 스킬 폴더에 둔다. 팀원에게 강제하지 않는다. 쓰고 싶으면 다음에서 받는다.
  - `interview-me`: https://github.com/addyosmani/agent-skills 의 `interview-me` 폴더
  - superpowers: https://github.com/obra/superpowers 의 `skills/` 아래 폴더들. `brainstorming`과 원본 `using-superpowers`는 빼고, `using-superpowers`는 저장소의 고친 판을 쓴다.
  - 사용자 스킬 폴더: Claude `~/.claude/skills/`, Codex·Gemini `~/.agents/skills/`, Antigravity `~/.gemini/config/skills/`
- spec-kit을 다시 설치해야 하면 `python -m uv tool run --python 3.12 --from git+https://github.com/github/spec-kit.git specify init --here --integration claude --non-interactive --ignore-agent-tools`를 임시 폴더에서 실행하고, 생성 파일을 확인한 뒤 `.specify/`와 `speckit-*` 스킬(`.agents/skills/`)만 옮긴다.

## 파일 정리 규칙

- 루트에는 실행·설정에 필요한 파일과 에이전트 지침만 둔다: `index.html`, `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `.gitignore`, `.gitattributes`, `README.md`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`.
- 작업용 파일은 프로젝트 안의 정해진 폴더에 둔다. 프로젝트 밖으로 내보내지 않는다.
  - `src/`: 게임 코드와 에셋
  - `tools/`: 개발 서버에서 여는 작업 도구 페이지 (예: `tools/rig.html` → `http://localhost:5173/tools/rig.html`)
  - `scripts/`: 명령줄에서 실행하는 도구 스크립트
  - `_preview/`: 검수용 미리보기 이미지·페이지
  - `docs/`: 기획서, 메모, 작업 이력, intent 문서. 작업 명세는 `docs/specs/<작업명>.md`
  - `.agents/skills/`: 에이전트 공용 스킬, `.github/`: CI, `.githooks/`: Git 훅
  - 테스트·검사: 별도 테스트 폴더 없이 `scripts/`의 검사 스크립트(`sim-check.ts`, `verify-*.mjs`, `check-*.mjs`)를 쓰는 기존 방식을 따른다.
- 이 기준을 맞추려고 기존 구조를 무조건 바꾸지 않는다. 같은 목적의 문서나 스크립트를 새로 만들지 말고 있는 것을 고친다.
- 개인 설정, 인증 정보, API 키, 임시 파일, 캐시, 생성 결과물(`dist/`, `node_modules/`)은 Git에 올리지 않는다.
- 새 파일을 루트에 두고 싶으면 먼저 위 목록에 넣을지 사용자에게 묻는다. 판단 기준은 "게임 실행에 필요한가, 작업용인가"다.
- 파일을 옮기면 그 파일을 가리키는 경로(문서 링크, 스크립트, 설정)도 함께 고친다.
- 작업을 마치기 전에 `node scripts/check-layout.mjs`로 규칙을 검사한다. 허용 목록을 바꾸면 이 스크립트도 함께 고친다.

### 폴더 안 정리 규칙

- `_preview/` 최상위에는 파일을 두지 않는다. 미리보기는 `_preview/<대상>-<작업>/`(예: `succubus-rig/`, `mimic-motion/`, `card-art/`) 폴더에 넣는다.
- 미리보기를 만드는 스크립트는 `_preview/`에 두지 않고 `scripts/`에 둔다(유닛 전용은 `scripts/sprite/<유닛>/`). `_preview/`에는 결과물만 둔다.
- 스프라이트의 원본 원화(시안)는 무손실 PNG로 `_preview/<유닛>-rig/source/`에 보관한다. 원시 픽셀 덤프(`*.bin`)는 Git에 올리지 않는다(`.gitignore`가 막는다). 덤프로만 남은 원화는 PNG로 변환해 보관한다.
- 새 파일·폴더 이름은 영문 kebab-case로 쓴다(공백·한글·`_` 섞기 금지). 이미 import로 참조되는 `src/` 파일 이름은 정리 작업 때만 바꾼다.
- `src/assets/`에는 게임이 실제로 불러오는 에셋만 둔다. 참고용 원화·컨셉은 `docs/images/`에 둔다.
- `src/art/`와 `src/assets/`는 유닛 단위로 나눈다.
  - 유닛 코드(`-source`, `-rig`, `-partmap`, `-attack-source` 등): `src/art/units/<유닛>/`
  - 유닛 에셋: `src/assets/units/<유닛>/`
  - 여러 유닛이 쓰는 엔진 코드(`pixel.ts`, `rig.ts`, `regions.ts`): `src/art/core/`
  - 유닛이 아닌 그림(타이틀, 기지, 스펠 초상화): `src/art/scene/`
  - 유닛 목록을 모으는 `library.ts`, `sprites.ts`: `src/art/` 바로 아래
  - 폴더 안에서도 파일 이름의 유닛 접두어는 유지한다(예: `units/succubus/succubus-rig.ts`).
  - 기존 파일은 진행 중인 art 브랜치가 없을 때 별도 브랜치에서 유닛 단위 커밋으로 옮긴다. 그 전까지 새 유닛만 이 구조로 만든다.
- `_preview/` 최상위 파일과 추적되는 `*.bin`은 `node scripts/check-layout.mjs`가 위반으로 잡는다.

## 전투 스프라이트 제작

- 전투 스프라이트를 새로 만들거나 수정할 때 [전투 스프라이트 제작 기준](docs/sprite-production-standard.md)을 먼저 읽고 적용한다.
- 기준 원화와 동작 키포즈를 확인한 뒤 파츠를 분할하고, 가려진 부분까지 채워 검수한다. 그 결과를 사용해 사이동작을 만들고 실제 재생과 전투 배율에서 확인한다.
- 사용자가 지정한 공정과 검수 순서를 따른다. 자동 보간이나 좌표 보정으로 필수 중간 작업을 대체해야 하는 경우에는 먼저 사용자와 작업 방식을 맞춘다.

## 커밋 방침

- 커밋은 작업 주체(누가, 어느 세션이 했는지)가 아니라 작업 카테고리별로 나눈다.
  작업 이력(docs/HANDOFF_CHANGELOG.md 등)에는 작업 주체를 각각 표기할 수 있지만, 커밋을 나누는 기준은 어디까지나 카테고리다.
  예: 유닛별 스프라이트·리그, 전투·게임 로직, 밸런스 수치, UI, 도구(scripts), 미리보기(_preview), 문서(docs).
- 스프라이트 작업은 "유닛 스프라이트"로 뭉뚱그리지 않고 유닛 단위로 나눈다 (예: 드라큘라 스프라이트, 슬라임 스프라이트, 가고일 스프라이트를 각각 별도 커밋).
- 이 방침은 앞으로의 커밋에 적용한다. 이미 만든 커밋은 요청이 있을 때만 고친다.
- 커밋 메시지에는 그 커밋에 실제로 들어간 변경을 빠짐없이 적는다.
- 이 방침은 CLAUDE.md · GEMINI.md(AGENTS.md 를 불러오는 한 줄 파일)로 모든 에이전트가 읽고, 커밋할 때마다 `.githooks/pre-commit` 이 다시 보여 준다.
  새로 받은 저장소에서는 `node scripts/setup-agents.mjs` 를 한 번 실행해 훅을 켠다. 이 훅은 `main` 에서의 직접 커밋도 막는다.
