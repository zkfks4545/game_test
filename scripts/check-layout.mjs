// 프로젝트 정리 규칙 검사 (AGENTS.md "파일 정리 규칙").
// 실행: node scripts/check-layout.mjs
import { execSync } from 'node:child_process'
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const problems = []

// 1. 루트에는 허용된 파일·폴더만 둔다.
const allowedFiles = new Set([
  'index.html', 'package.json', 'pnpm-lock.yaml', 'tsconfig.json', '.gitignore', '.gitattributes',
  'README.md', 'AGENTS.md', 'CLAUDE.md', 'GEMINI.md', 'SPEC.md',
  '.git', // git worktree 에서는 .git 이 폴더가 아니라 파일이다
])
const allowedDirs = new Set([
  '.git', '.github', '.githooks', '.agents', '.claude', '.specify', 'node_modules', 'dist',
  'src', 'docs', 'scripts', 'tools', '_preview',
])
for (const entry of readdirSync(root, { withFileTypes: true })) {
  const ok = entry.isDirectory() ? allowedDirs.has(entry.name) : allowedFiles.has(entry.name)
  if (!ok) problems.push(`루트에 규칙 밖 항목: ${entry.name}`)
}

// 2. 스킬은 .agents/skills 한 곳에 두고, .claude/skills 는 그 폴더를 가리킨다.
const shared = join(root, '.agents', 'skills')
const claude = join(root, '.claude', 'skills')
if (!existsSync(shared)) problems.push('.agents/skills 가 없음')
if (!existsSync(claude)) console.warn('! .claude/skills 링크가 없음: Claude 가 프로젝트 스킬을 못 읽습니다 (node scripts/setup-agents.mjs 실행)')
else if (realpathSync(claude) !== realpathSync(shared)) problems.push('.claude/skills 가 .agents/skills 를 가리키지 않음 (별도 복사본)')
else if (!lstatSync(claude).isSymbolicLink()) problems.push('.claude/skills 가 링크가 아님')

// 3. 옮긴 작업용 파일이 정해진 폴더에 있다.
for (const p of ['tools/rig.html', 'tools/sprite-pipeline.html', 'docs/game info.txt', 'docs/HANDOFF_CHANGELOG.md']) {
  if (!existsSync(join(root, p))) problems.push(`없음: ${p}`)
}

// 4. 폴더 안 정리 규칙. 기존 항목은 check-layout.legacy.json 에서 예외로 두고 경고만 한다.
const legacy = JSON.parse(readFileSync(join(root, 'scripts', 'check-layout.legacy.json'), 'utf8'))
const legacyPreview = new Set(legacy.previewRootFiles)
const legacyBin = new Set(legacy.trackedBin)
const warnings = []

// 4-1. _preview 최상위에는 파일을 두지 않는다.
const previewDir = join(root, '_preview')
if (existsSync(previewDir)) {
  let legacyLeft = 0
  for (const entry of readdirSync(previewDir, { withFileTypes: true })) {
    if (entry.isDirectory()) continue
    if (legacyPreview.has(entry.name)) legacyLeft++
    else problems.push(`_preview 최상위에 파일을 두지 않는다 (_preview/<대상>-<작업>/ 폴더로): _preview/${entry.name}`)
  }
  if (legacyLeft) warnings.push(`_preview 최상위에 정리 전 기존 파일 ${legacyLeft}개가 남아 있음`)
}

// 4-2. *.bin 같은 원시 덤프는 Git에 올리지 않는다.
let tracked = null
try {
  tracked = execSync('git -c core.quotepath=off ls-files -z', { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean)
} catch {
  console.warn('! git ls-files 를 실행하지 못해 *.bin 추적 검사를 건너뜁니다')
}
if (tracked) {
  let legacyLeft = 0
  for (const f of tracked.filter((f) => f.endsWith('.bin'))) {
    if (legacyBin.has(f)) legacyLeft++
    else problems.push(`*.bin 원시 덤프를 Git에 올리지 않는다: ${f}`)
  }
  if (legacyLeft) warnings.push(`정리 전 기존 *.bin 추적 파일 ${legacyLeft}개가 남아 있음`)
}

for (const w of warnings) console.warn(`! ${w} (scripts/check-layout.legacy.json)`)

if (problems.length) {
  console.error('정리 규칙 위반:\n- ' + problems.join('\n- '))
  process.exit(1)
}
console.log('정리 규칙 통과')
