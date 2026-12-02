// HTML 오버레이 화면 전환 (타이틀 / 전투 / 결과)
type ScreenId = 'title' | 'battle' | 'result'

const roots = {
  title: document.querySelector<HTMLElement>('#title-ui')!,
  battle: document.querySelector<HTMLElement>('#battle-ui')!,
  result: document.querySelector<HTMLElement>('#result-ui')!,
}

let keyHandler: ((event: KeyboardEvent) => void) | undefined

window.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
  keyHandler?.(event)
})

export function setKeyHandler(handler: ((event: KeyboardEvent) => void) | undefined) {
  keyHandler = handler
}

interface TitleHandlers {
  onStart: () => void
}

export function showScreen(id: 'title', handlers: TitleHandlers): void
export function showScreen(id: 'battle'): void
export function showScreen(id: ScreenId, handlers?: TitleHandlers) {
  for (const [key, root] of Object.entries(roots)) root.hidden = key !== id && !(id === 'result' && key === 'battle')
  if (id === 'title' && handlers) {
    const start = roots.title.querySelector<HTMLButtonElement>('[data-act="start"]')!
    start.onclick = handlers.onStart
    start.focus({ preventScroll: true })
    setKeyHandler((event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        handlers.onStart()
      }
    })
  }
}

export interface ResultInfo {
  victory: boolean
  timeText: string
  mercsHired: number
  killed: number
  onRetry: () => void
  onTitle: () => void
}

export function showResult(info: ResultInfo) {
  roots.result.hidden = false
  roots.result.dataset.outcome = info.victory ? 'victory' : 'defeat'
  roots.result.querySelector('h2')!.textContent = info.victory ? '승리!' : '패배…'
  roots.result.querySelector('.summary')!.textContent = info.victory
    ? '인간의 초소가 무너졌다. 군단의 진격은 계속된다.'
    : '군단의 둥지가 함락되었다. 전략을 바꿔 다시 도전하자.'
  roots.result.querySelector('[data-stat="time"]')!.textContent = info.timeText
  roots.result.querySelector('[data-stat="mercs"]')!.textContent = `${info.mercsHired}명`
  roots.result.querySelector('[data-stat="killed"]')!.textContent = `${info.killed}명`
  const retry = roots.result.querySelector<HTMLButtonElement>('[data-act="retry"]')!
  const title = roots.result.querySelector<HTMLButtonElement>('[data-act="title"]')!
  retry.onclick = info.onRetry
  title.onclick = info.onTitle
  retry.focus({ preventScroll: true })
  setKeyHandler((event) => {
    if (event.key === 'Enter' || event.key === 'r' || event.key === 'R') { event.preventDefault(); info.onRetry() }
    if (event.key === 'Escape') info.onTitle()
  })
}

export function hideResult() {
  roots.result.hidden = true
}

export function formatTime(ms: number) {
  const seconds = Math.floor(ms / 1000)
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}
