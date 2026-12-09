# 프로젝트 작업 지침

- 오타 수정, 단순 조회, 지시가 명확한 소규모 작업은 질문 없이 바로 수행한다.
- 요청에 상위 목표(Why), 대상(Who), 완료 기준(Success), 제약 조건(Constraint) 중 하나라도 빠져 있어서 방향이 달라질 수 있다면, 계획·코드 작성 전에 반드시 `interview-me` 스킬을 먼저 실행한다. 인터뷰 도중에는 spec-kit(`speckit-*`)과 superpowers 계열 스킬을 실행하지 않는다.
- 인터뷰로 의도가 확정되면 목표(Why), 핵심 스펙, 하지 않을 것(Out of scope)을 루트의 `SPEC.md`로 저장하고, 새 세션에서 깔끔하게 구현할 수 있도록 그 자리에서 턴을 멈춘다.
- `SPEC.md`가 이미 확정되어 있거나 사용자가 구현 시작을 승인한 경우 아래 흐름을 실행한다. `interview-me`로 요구사항 정의를 마쳤으므로 `brainstorming`(중복 질문)은 건너뛴다.
  1. spec-kit: `speckit-specify` → `speckit-plan` → `speckit-tasks`로 `SPEC.md`를 구체화한다.
  2. superpowers: `writing-plans`(구현 계획) → `test-driven-development`(테스트 우선 작성) → `requesting-code-review`(코드 리뷰)를 엄격히 수행한다.
  3. 완료 전 `verification-before-completion`으로 `SPEC.md`의 목표(Why)·하지 않을 것(Out of scope)과 실제 결과를 대조해 증거(테스트·실행 결과)로 판정한다.
- 이 지침은 Claude, Codex, Gemini, Antigravity 등 모든 에이전트에 똑같이 적용된다. Claude는 `CLAUDE.md`, Gemini는 `GEMINI.md`, Antigravity는 `.agents/rules/workflow.md`를 통해 이 파일을 읽는다.
- 프로젝트 스킬의 원본은 `.agents/skills/` 한 곳이다(spec-kit `speckit-*`, 이 흐름에 맞게 고친 `using-superpowers`, 이 프로젝트에서 끈 `brainstorming`). Codex·Gemini·Antigravity는 이 폴더를 직접 읽고, Claude의 `.claude/skills`는 이 폴더를 가리키는 링크다. 스킬은 `.agents/skills/`에서만 추가·수정한다. 저장소를 새로 받았으면 `scripts/link-skills.ps1`을 한 번 실행해 링크를 만든다.
- 위 흐름에 필요한 스킬이 설치되어 있지 않으면, 작업을 시작하기 전에 먼저 지금 쓰는 에이전트의 사용자 스킬 폴더에 설치한다. 스킬 폴더는 Claude `~/.claude/skills/`, Codex·Gemini 공용 `~/.agents/skills/`, Antigravity `~/.gemini/config/skills/`(또는 `~/.agents/skills/`)다.
  - `interview-me`: https://github.com/addyosmani/agent-skills 의 `interview-me` 스킬 폴더를 복사한다.
  - superpowers: https://github.com/obra/superpowers 를 받아 `skills/` 아래 폴더들을 복사한다. 단 `brainstorming`은 이 흐름에서 쓰지 않으므로 설치하지 않고, `using-superpowers`는 저장소에 있는 고친 판을 쓴다.
  - spec-kit: 프로젝트에 `.specify/`와 `speckit-*` 스킬이 없으면 `python -m uv tool run --python 3.12 --from git+https://github.com/github/spec-kit.git specify init --here --integration claude --non-interactive --ignore-agent-tools`로 설치한다. 기존 파일을 덮어쓸 수 있으므로 임시 폴더에서 먼저 실행해 생성 파일을 확인한 뒤 프로젝트로 복사한다. 생성된 `speckit-*` 스킬은 `.agents/skills/`에만 둔다.

## 파일 정리 규칙

- 루트에는 실행·설정에 필요한 파일과 에이전트 지침만 둔다: `index.html`, `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `.gitignore`, `README.md`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `SPEC.md`.
- 작업용 파일은 프로젝트 안의 정해진 폴더에 둔다. 프로젝트 밖으로 내보내지 않는다.
  - `src/`: 게임 코드와 에셋
  - `tools/`: 개발 서버에서 여는 작업 도구 페이지 (예: `tools/rig.html` → `http://localhost:5173/tools/rig.html`)
  - `scripts/`: 명령줄에서 실행하는 도구 스크립트
  - `_preview/`: 검수용 미리보기 이미지·페이지
  - `docs/`: 기획서, 메모, 작업 이력, intent 문서
- 새 파일을 루트에 두고 싶으면 먼저 위 목록에 넣을지 사용자에게 묻는다. 판단 기준은 "게임 실행에 필요한가, 작업용인가"다.
- 파일을 옮기면 그 파일을 가리키는 경로(문서 링크, 스크립트, 설정)도 함께 고친다.
- 작업을 마치기 전에 `node scripts/check-layout.mjs`로 규칙을 검사한다. 허용 목록을 바꾸면 이 스크립트도 함께 고친다.

## 전투 스프라이트 제작

- 전투 스프라이트를 새로 만들거나 수정할 때 [전투 스프라이트 제작 기준](docs/sprite-production-standard.md)을 먼저 읽고 적용한다.
- 기준 원화와 동작 키포즈를 확인한 뒤 파츠를 분할하고, 가려진 부분까지 채워 검수한다. 그 결과를 사용해 사이동작을 만들고 실제 재생과 전투 배율에서 확인한다.
- 사용자가 지정한 공정과 검수 순서를 따른다. 자동 보간이나 좌표 보정으로 필수 중간 작업을 대체해야 하는 경우에는 먼저 사용자와 작업 방식을 맞춘다.

## 작업 시작 전 저장소 확인

- 파일을 고치기 전에 `git fetch`로 원격을 받고, `git status -sb`로 현재 브랜치가 원격보다 뒤처졌는지 확인한다. 뒤처졌으면 먼저 원격 변경을 받아(`git pull --ff-only` 등) 최신 상태에서 시작한다.
- 로컬에 커밋하지 않은 변경이 있어 바로 받을 수 없으면, 그 변경이 누구 것인지 확인하고 사용자에게 어떻게 할지 묻는다. 남의 변경을 임의로 버리거나 커밋하지 않는다.
- `main`에서 바로 작업하거나 커밋하지 않는다. 최신 `main`에서 작업용 브랜치를 만들어 그 브랜치에서 작업하고, PR로 `main`에 합친다.

## 커밋 방침

- 커밋은 작업 주체(누가, 어느 세션이 했는지)가 아니라 작업 카테고리별로 나눈다.
  작업 이력(docs/HANDOFF_CHANGELOG.md 등)에는 작업 주체를 각각 표기할 수 있지만, 커밋을 나누는 기준은 어디까지나 카테고리다.
  예: 유닛별 스프라이트·리그, 전투·게임 로직, 밸런스 수치, UI, 도구(scripts), 미리보기(_preview), 문서(docs).
- 스프라이트 작업은 "유닛 스프라이트"로 뭉뚱그리지 않고 유닛 단위로 나눈다 (예: 드라큘라 스프라이트, 슬라임 스프라이트, 가고일 스프라이트를 각각 별도 커밋).
- 이 방침은 앞으로의 커밋에 적용한다. 이미 만든 커밋은 요청이 있을 때만 고친다.
- 커밋 메시지에는 그 커밋에 실제로 들어간 변경을 빠짐없이 적는다.
- 이 방침은 CLAUDE.md · GEMINI.md(AGENTS.md 를 불러오는 한 줄 파일)로 모든 에이전트가 읽고, 커밋할 때마다 `.githooks/pre-commit` 이 다시 보여 준다.
  새로 받은 저장소에서는 `git config core.hooksPath .githooks` 를 한 번 실행해 훅을 켠다.
