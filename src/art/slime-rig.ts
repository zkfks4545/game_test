// 슬라임 리그: 시안(25x19)을 몸과 얼굴(눈·하이라이트) 2파츠로 나눈다.
// 다리가 없으니 몸을 누르고 늘이는 변형으로 움직인다. 얼굴은 늘이지 않고 몸 윗면을 따라 옮긴다.
import { slimePalette, slimeRows } from './slime-source.ts'
import { Rig } from './rig.ts'
import type { Pose, RigDef } from './rig.ts'

type SlimePart = 'body' | 'face'

/** 바닥 가운데를 기준으로 몸을 sx·sy 배 하고, 얼굴은 눈높이가 따라가도록 옮긴다 */
function squash(sx: number, sy: number, dx = 0, dy = 0): Pose<SlimePart> {
  const eyeHeight = 17 - 7.5
  return {
    parts: {
      body: { sx, sy, dx, dy },
      face: { dx, dy: dy + Math.round(eyeHeight * (1 - sy)) },
    },
  }
}

export const slimeDef: RigDef<SlimePart> = {
  name: 'slime',
  label: '슬라임',
  palette: slimePalette,
  rows: slimeRows,
  repairOutline: slimePalette[0],
  order: ['body', 'face'],
  labels: { body: '몸', face: '눈·하이라이트' },
  pivots: { body: [11.5, 17], face: [11.5, 17] },
  classify(x, y) {
    if (y >= 6 && y <= 9 && (x === 6 || x === 7 || x === 12 || x === 13)) return 'face' // 눈: 전진 방향(시안 왼쪽, 게임에선 좌우 반전)으로 2px 옮김
    if (y === 4 && x === 8) return 'face'
    return 'body'
  },
  fill(layers, owner, W) {
    // 얼굴이 빠진 자리는 몸 색으로 채워서, 얼굴이 움직여도 구멍이 안 보이게 한다
    owner.forEach((part, i) => {
      if (part === 'face' && !layers.body[i]) layers.body[i] = slimePalette[1]
    })
    void W
  },
  pad: { left: 7, right: 5, top: 8, bottom: 1 },
  windupFrames: 2,
  animations: [
    {
      name: 'idle', label: '대기 (숨쉬기)', frameMs: 240,
      poses: [squash(1, 1), squash(1.04, 0.95), squash(1.07, 0.91), squash(1.03, 0.96)],
    },
    {
      name: 'walk', label: '이동 (통통 뛰기)', frameMs: 150,
      poses: [
        squash(1.12, 0.84),
        squash(0.92, 1.12, 0, -3),
        squash(0.96, 1.05, 0, -6),
        squash(1.08, 0.9),
      ],
    },
    {
      name: 'attack', label: '공격 (몸통 박치기)', frameMs: 100,
      poses: [
        squash(1.1, 0.88, 1),
        squash(1.16, 0.82, 2),
        squash(1.26, 0.86, -4),
        squash(1.16, 0.93, -3),
        squash(1.04, 0.98, -1),
      ],
    },
  ],
}

export const slimeRig = new Rig(slimeDef)
