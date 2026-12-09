// 저장소를 새로 받은 뒤 한 번 실행한다 (Windows · macOS · Linux 공통).
//   node scripts/setup-agents.mjs
// 1) Git 훅 켜기: core.hooksPath = .githooks (main 직접 커밋·push, force push 차단)
// 2) Claude 용 프로젝트 스킬 링크: .claude/skills -> .agents/skills
//    Windows 는 정션(관리자 권한 불필요), 그 밖에는 디렉터리 심볼릭 링크.
import { execFileSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, symlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')

execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { cwd: root })
console.log('✔ Git 훅을 켰습니다 (core.hooksPath = .githooks)')

const target = join(root, '.agents', 'skills')
const link = join(root, '.claude', 'skills')
if (existsSync(link) || isLink(link)) {
  if (isLink(link)) console.log('✔ .claude/skills 는 이미 링크입니다.')
  else {
    console.error('✖ .claude/skills 가 실제 폴더입니다. 안의 스킬을 .agents/skills 로 옮기고 폴더를 지운 뒤 다시 실행하세요.')
    process.exit(1)
  }
} else {
  mkdirSync(join(root, '.claude'), { recursive: true })
  symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir')
  console.log('✔ .claude/skills -> .agents/skills 링크를 만들었습니다.')
}

function isLink(p) {
  try {
    return lstatSync(p).isSymbolicLink()
  } catch {
    return false
  }
}
