// 웨어캣 걷기 A·B안 Contact 키포즈의 얼굴(눈·코·볼·입)을 기존 대기 원본 얼굴 도트로 되살린다.
// 걷기 키포즈는 대기 원본 머리를 다시 양자화하면서 가로·세로가 1~2칸 줄어, 가까운 눈의 위 속눈썹·하이라이트와 입이 뭉개졌다.
// 대기 원본의 얼굴 영역을 키포즈 머리 위치에 그대로 옮기고(옮긴 칸만 덮어씀), 이어지는 곳은 아래 fixes로 손질한다.
// Passing 키포즈는 build-walk-anims.mjs 가 Contact 머리를 덮어씌우므로 Contact 만 고친다.
// 실행: node --experimental-strip-types _preview/werecat-rig/face-restore.mjs [--dry]
//   --dry: walk-keyposes-rows.json 을 바꾸지 않고 face-restore-preview.json 에만 쓴다.
import fs from 'node:fs'
import path from 'node:path'
import { werecatRows } from '../../src/art/werecat-source.ts'

const DIR = path.resolve(process.cwd(), '_preview', 'werecat-rig')
const SRC = path.join(DIR, 'walk-keyposes-rows.json')
const BACKUP = path.join(DIR, 'walk-keyposes-rows.before-face.json')
const dry = process.argv.includes('--dry')

// 원본을 한 번만 보관하고, 다시 실행할 때는 보관본에서 시작해 결과가 늘 같게 한다.
if (!fs.existsSync(BACKUP)) fs.copyFileSync(SRC, BACKUP)
const data = JSON.parse(fs.readFileSync(BACKUP, 'utf8'))

/**
 * 얼굴 이식 설정 (원본 좌표계: 왼쪽을 봄)
 * - from: 대기 원본에서 옮길 영역 [x0, x1, y0, y1]
 * - dx, dy: 대기 원본 → 키포즈 좌표 이동량
 * - mask: 행별로 옮길 x 범위를 좁힌다 (머리카락·외곽선은 키포즈 것을 남김)
 */
const plans = {
  proposalA: { from: [8, 22, 18, 29], dx: -1, dy: -3 },
  // B는 얼굴이 대기보다 한 줄 짧다. 입 아래 끝 줄(대기 y28)은 옮기지 않고 B의 턱 외곽선(y25)을 남겨 입을 닫는다.
  proposalB: { from: [8, 22, 18, 27], dx: -4, dy: -3 },
}

function setChar(rows, x, y, ch) {
  const row = rows[y].padEnd(x + 1, '.')
  rows[y] = row.slice(0, x) + ch + row.slice(x + 1)
}

/** 손질: [x, y, 문자] — 이식 뒤 이음새를 맞추는 개별 도트 */
const fixes = {
  proposalA: [],
  proposalB: [],
}

for (const [key, plan] of Object.entries(plans)) {
  const pose = data[key]
  const rows = pose.rows.slice()
  const [x0, x1, y0, y1] = plan.from
  for (let sy = y0; sy <= y1; sy++) {
    const ty = sy + plan.dy
    if (ty < 0 || ty >= rows.length) continue
    for (let sx = x0; sx <= x1; sx++) {
      const ch = werecatRows[sy]?.[sx]
      if (!ch || ch === '.') continue
      const tx = sx + plan.dx
      if (tx < 0 || tx >= pose.w) continue
      setChar(rows, tx, ty, ch)
    }
  }
  for (const [x, y, ch] of fixes[key]) setChar(rows, x, y, ch)
  pose.rows = rows.map((r) => r.slice(0, pose.w).padEnd(pose.w, '.'))
}

const out = dry ? path.join(DIR, 'face-restore-preview.json') : SRC
fs.writeFileSync(out, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('저장:', path.relative(process.cwd(), out))
