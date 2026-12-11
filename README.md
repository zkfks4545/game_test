# WE ARE LEGION — 웹 프로토타입

몬스터 군단을 지휘해 인간의 거점을 무너뜨리는 횡스크롤 전략 디펜스 MVP.
생산라인으로 잡몹을 계속 내보내 전선을 버티고, 손패의 용병과 마법 카드로 결정적인 순간에 전황을 뒤집는다.

### ▶ [바로 플레이하기 — game-test-lfem.onrender.com](https://game-test-lfem.onrender.com)

> render.com 무료 인스턴스라 한동안 접속이 없으면 첫 접속에 수십 초 정도 걸릴 수 있다.

![타이틀 화면](docs/images/title.png)

![인게임 화면 — 슬라임·고블린 라인이 전선을 밀고, 오른쪽 위는 생산라인, 아래는 골드와 손패](docs/images/ingame.png)

## 게임 방식

- **목표**: 오른쪽 인간 기지를 부수면 승리, 왼쪽 군단 둥지가 무너지면 패배.
- **스테이지와 난이도**: 3개 스테이지를 차례로 돌파한다. 이기면 다음 스테이지로, 지면 그 스테이지를 다시 한다. 스테이지가 곧 난이도이며, 유닛 스펙은 그대로 두고 인간 진영이 내보내는 유닛의 종류와 양으로만 차이를 둔다.

  | 스테이지 | 난이도 | 인간 진영 편성 |
  |---|---|---|
  | 1 국경 초소 | 쉬움 | 검사 · 방패병 · 궁수, 생산 4줄 |
  | 2 수비대 요새 | 중간 | 성직자가 합류, 생산 7줄 |
  | 3 왕도 성벽 | 어려움 | 성직자 · 궁수 · 검사 줄이 더 붙어 생산 10줄 |

- **골드**: 초당 20씩 들어온다. 생산라인·용병·마법 모두 골드를 쓴다.
- **생산라인** (오른쪽 위): 슬라임 · 고블린 · 미믹 · 임프. 켜고 끄는 건 무료이고 동시에 2개까지 가동한다. 유닛이 나올 때마다 비용(10 · 30 · 50 · 40)을 내며, 골드가 모자라면 그 라인은 기다린다.
- **손패** (아래): 카드 3장. 용병(웨어캣 · 드라큘라 · 마왕 · 마녀 · 서큐버스 · 가고일)과 마법(마력 파열 · 격퇴의 바람 · 저주의 안개 · 총공세! · 피안개)이 섞여 나오고, 쓴 자리는 새 카드로 채워진다.

## 조작

| 키 | 동작 |
|---|---|
| ↑ ↓ · Enter | 타이틀 메뉴 선택 (Start → 1스테이지부터 시작) |
| 1 ~ 4 | 생산라인 가동 / 정지 (슬라임 / 고블린 / 미믹 / 임프) |
| Q W E | 손패 카드 사용 |
| 마우스 클릭 · ← → + Enter · Esc | 범위 마법 조준 · 시전 · 취소 |
| Space / P | 일시정지 |
| F | ×1 / ×2 배속 |
| Enter · R · Esc | 결과 화면: 다음 스테이지(이겼을 때) · 다시 하기 · 타이틀로 |

## 로컬 실행

```powershell
pnpm install
pnpm dev
```

브라우저에서 `http://localhost:5173` 을 연다. 배포용 빌드는 `pnpm build` (타입 검사 후 `dist/` 생성).

PATH에 Node가 없는 PC에서는 Node 실행 파일로 직접 실행할 수 있다.

```powershell
& "$env:USERPROFILE\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" node_modules/vite/bin/vite.js
```

## 구조

| 경로 | 내용 |
|---|---|
| `src/game/data.ts` | **모든 밸런스 수치** (유닛, 생산라인, 용병 카드, 경제, 스테이지별 적 편성) |
| `src/game/spell-cards.ts` | 마법 카드 5종의 비용과 효과 수치 |
| `src/game/battle.ts` | 전투 시뮬레이션 (렌더링과 분리, 브라우저 없이도 돈다) |
| `src/scenes/` | Phaser 타이틀 / 전투 씬 |
| `src/ui/` | HTML 오버레이 (HUD, 결과, 화면 전환) |
| `src/art/` | 도트 스프라이트·배경. `rig.ts` 는 파츠 리그 공통 엔진, `*-source.ts` · `*-rig.ts` 는 유닛별 도트 데이터와 리그 |
| `tools/` | 개발 서버에서 여는 작업 도구 페이지 (예: `tools/rig.html`) |
| `scripts/` | 명령줄 도구와 검사 스크립트 |
| `docs/` | 기획서, 설계 문서, 작업 이력 |

## 개발 도구

- 밸런스 시뮬레이션: `node scripts/sim-check.ts [스테이지 1~3]` (Node 22.18 이상). 생략하면 1스테이지(쉬움).
- 파츠 리그 미리보기: 개발 서버에서 `http://localhost:5173/tools/rig.html`
- 내부 해상도는 640×360이며 창 크기에 맞춰 가능하면 정수 배율로 확대한다.

## 문서

- 기획서 `docs/game info.txt`, 프로토타입 범위 `docs/prototype-brief.md`
- 로그라이트 방향 `docs/roguelite-intent.md`, 설계 `docs/roguelite-design.md`
- 전투 스프라이트 제작 기준 `docs/sprite-production-standard.md`
- 작업 지침 `AGENTS.md`
