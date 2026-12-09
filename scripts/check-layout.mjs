// 프로젝트 정리 규칙 검사 (AGENTS.md "파일 정리 규칙").
// 실행: node scripts/check-layout.mjs
import { existsSync, lstatSync, readdirSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const problems = []

// 1. 루트에는 허용된 파일·폴더만 둔다.
const allowedFiles = new Set([
  'index.html', 'package.json', 'pnpm-lock.yaml', 'tsconfig.json', '.gitignore', '.gitattributes',
  'README.md', 'AGENTS.md', 'CLAUDE.md', 'GEMINI.md', 'SPEC.md',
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

if (problems.length) {
  console.error('정리 규칙 위반:\n- ' + problems.join('\n- '))
  process.exit(1)
}
console.log('정리 규칙 통과')
