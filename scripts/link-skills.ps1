# .claude/skills 를 .agents/skills 로 연결한다 (Windows 정션, 관리자 권한 불필요).
# 프로젝트 스킬의 원본은 .agents/skills 한 곳이다. 저장소를 새로 받은 뒤 한 번 실행한다.
# 실행: powershell -ExecutionPolicy Bypass -File scripts/link-skills.ps1
$root = Split-Path -Parent $PSScriptRoot
$target = Join-Path $root '.agents\skills'
$link = Join-Path $root '.claude\skills'

if (Test-Path $link) {
    $item = Get-Item $link -Force
    if ($item.LinkType) { Write-Host '.claude/skills 는 이미 링크입니다.'; exit 0 }
    Write-Error '.claude/skills 가 실제 폴더입니다. 안의 스킬을 .agents/skills 로 옮긴 뒤 폴더를 지우고 다시 실행하세요.'
    exit 1
}
New-Item -ItemType Directory -Force (Join-Path $root '.claude') | Out-Null
New-Item -ItemType Junction -Path $link -Target $target | Out-Null
Write-Host '.claude/skills -> .agents/skills 연결 완료'
