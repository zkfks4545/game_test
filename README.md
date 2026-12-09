# WE ARE LEGION — 웹 프로토타입

몬스터 군단을 지휘하는 횡스크롤 전략 디펜스의 MVP 프로토타입.
기획서는 `docs/game info.txt`, 이번 범위는 `docs/prototype-brief.md`.

## 실행

```powershell
pnpm dev
```

이 PC는 PATH에 Node가 없어서 아래처럼 직접 실행할 수 있다.

```powershell
& "$env:USERPROFILE\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" node_modules/vite/bin/vite.js
```

브라우저에서 `http://localhost:5173` 을 연다.

## 조작

| 키 | 동작 |
|---|---|
| Enter | 타이틀에서 시작 |
| 1 ~ 4 | 생산라인 구축 (슬라임 / 고블린 / 골렘 / 임프), 최대 2개 |
| Q W E | 손패의 용병 고용 |
| Space / P | 일시정지 |
| F | ×1 / ×2 배속 |
| R / Esc | 결과 화면에서 다시 하기 / 타이틀로 |

## 구조

| 경로 | 내용 |
|---|---|
| `src/game/data.ts` | **모든 밸런스 수치** (유닛, 생산라인, 용병 카드, 경제, 적 스케줄) |
| `src/game/battle.ts` | 전투 시뮬레이션 (렌더링과 분리) |
| `src/art/` | 코드로 그리는 임시 도트 스프라이트·배경 |
| `src/art/rig.ts` | 파츠 리그 공통 엔진 (시안 도트를 파츠로 나눠 대기·걷기·공격 프레임을 굽는다) |
| `src/art/*-source.ts`, `*-rig.ts` | 임프·고블린·슬라임 시안을 복원한 도트 데이터와 각 리그 정의 |
| `src/tools/grid-extract.ts` | 개발용: 시안 이미지를 도트 격자로 복원하는 도구 |
| `src/scenes/` | Phaser 타이틀 / 전투 씬 |
| `src/ui/` | HTML 오버레이 (HUD, 결과, 화면 전환) |
| `scripts/sim-check.ts` | 브라우저 없이 전략별 승패를 확인하는 밸런스 시뮬레이션 |

밸런스 시뮬레이션: `node scripts/sim-check.ts` (Node 22.18 이상)

파츠 리그 미리보기(임프·고블린·슬라임): 개발 서버에서 `http://localhost:5173/tools/rig.html`

내부 해상도는 640x360이며 창 크기에 맞춰 가능하면 정수 배율로 확대한다.
유닛 도트 밀도는 임프 시안(키 약 38도트)을 기준으로 맞췄다.

