# SPEC: 프로젝트 스킬 폴더 통합과 루트 파일 정리

확정일: 2026-12-09 (interview-me로 확정)

## 목표 (Why)

- 이 프로젝트에서 어떤 에이전트(Claude, Codex, Gemini, Antigravity)로 작업해도 같은 스킬 목록을 쓰게 한다.
- 루트에 섞인 파일을 어디에 둘지 매번 헷갈리지 않게, 정리 규칙을 세우고 모든 에이전트가 따르게 한다.

## 대상 (Who)

이 프로젝트에서 작업하는 모든 에이전트와 사용자 본인.

## 핵심 스펙

1. **스킬 폴더 통합 (프로젝트 안에서만)**
   - 기준 폴더는 `.agents/skills`로 한다. 지금 `.claude/skills`와 `.agents/skills`에 겹쳐 있는 스킬(`speckit-*`, `using-superpowers`)을 이 폴더 하나로 모은다.
   - `.claude/skills`는 기준 폴더를 가리키게 해서 Claude도 같은 스킬을 쓰게 한다(예: Windows 정션). 저장소를 새로 받았을 때도 같은 상태가 되도록 방법을 정한다.
   - 이 프로젝트에서 꺼 둔 `brainstorming`(`.agents/skills/brainstorming`)은 그대로 유지한다.
2. **루트 파일 정리 규칙**
   - 루트에는 실행·설정에 필요한 파일과 에이전트 지침만 남긴다. 예: `index.html`, `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `README.md`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `SPEC.md`.
   - 작업용 파일은 프로젝트 안의 정해진 하위 폴더로 옮긴다. 예: 도구 페이지(`rig.html`, `sprite-pipeline.html`, `units.html`, `units-standalone.html`)는 `tools/`, 메모와 작업 이력(`game info.txt`, `HANDOFF_CHANGELOG.md`)은 `docs/`.
   - 판단 기준은 "게임 실행에 필요한가, 작업용인가"다.
3. **일괄 정리**: 규칙에 따라 현재 루트를 정리한다. 옮긴 파일을 가리키는 경로(스크립트, 설정, 문서 링크, `.claude/launch.json` 등)도 함께 고친다.
4. **모든 에이전트 준수**: 정리 규칙을 `AGENTS.md`에 넣는다. 그러면 `CLAUDE.md`, `GEMINI.md`, `.agents/rules/workflow.md`를 거쳐 모든 에이전트가 따르게 된다.

## 완료 기준 (Success)

- 모든 에이전트가 같은 스킬 폴더(`.agents/skills`)를 쓴다.
- 루트에는 위 규칙에 맞는 파일만 남는다.
- 옮긴 뒤에도 게임(`index.html`)과 도구 페이지가 그대로 열린다.
- 정리 규칙이 `AGENTS.md`에 있다.

## 제약 조건 (Constraint)

- 작업용 파일도 프로젝트 밖으로 내보내지 않는다. 프로젝트 안의 하위 폴더로만 옮긴다.

## 하지 않을 것 (Out of scope)

- `src/` 내부 구조는 건드리지 않는다.
- 사용자 폴더(`~/.claude/skills`, `~/.agents/skills`)는 건드리지 않는다.
