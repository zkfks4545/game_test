// 고해상도 2배 도트 밀도(전투 화면 scale 0.5)로 그리는 양 진영 기지 스프라이트.
// - 몬스터 기지: 고딕 대성당 + 빛나는 첨두 아치 스테인드글라스 + 가고일 다리 + 까마귀/박쥐
// - 인간 기지: 타이틀 성채 모티브의 사암 성벽 + 황금 성문 + 붉은 금십자 군기 + 푸른 지붕 첨탑
import { OUTLINE, Pix } from './pixel.ts'

export const BASE_DRAW_SCALE = 0.5
const BASE_W = 156
const BASE_H = 304

/** 두꺼운 1px 외곽선(8방 연결 옵션 포함)을 칠한다. */
function addOutline(p: Pix, color: string) {
  p.outline(color)
}

/**
 * 인간 진영 기지: 타이틀 우측 성채 모티브 (왼쪽 전장을 향해 배치)
 * - 전경: 노을빛 사암 성벽, 쌍둥이 망루(붉은 금십자 군기), 황금빛으로 타오르는 아치 성문
 * - 중경: 금십자 문장이 빛나는 중앙 성채 본관과 좌우 붉은 군기 탑
 * - 상단: 푸른 슬레이트 원뿔 지붕 첨탑군과 바람에 펄럭이는 붉은 깃발
 */
export function drawHumanBaseArt(): Pix {
  const p = new Pix(BASE_W, BASE_H)
  const F = BASE_H - 3

  const OUT = '#1d1126'
  const STONE_HI = '#f7e6d6'
  const STONE_LIT = '#e5c5b6'
  const STONE_MID = '#b99ba8'
  const STONE_SH = '#7e6a94'
  const STONE_DK = '#513f6c'
  const ROOF_HI = '#6278a8'
  const ROOF_MID = '#425380'
  const ROOF_DK = '#283254'
  const RED_HI = '#cf3248'
  const RED_MID = '#a42138'
  const RED_DK = '#6e1428'
  const GOLD_HI = '#fff4b8'
  const GOLD = '#f5c554'
  const GOLD_DK = '#bd7d30'
  const GATE_WARM = '#ff9d52'

  /** 첨탑(돌 탑신 + 성가퀴 + 푸른 지붕 + 깃발) 그리기 헬퍼 */
  const drawSpire = (
    x: number,
    baseY: number,
    w: number,
    shaftH: number,
    roofH: number,
    flagDir: 1 | -1,
    hasFlag = true,
  ) => {
    const topY = baseY - shaftH
    const litW = Math.max(4, Math.floor(w * 0.44))
    p.rect(x, topY, w, shaftH, STONE_MID)
    p.rect(x, topY, litW, shaftH, STONE_LIT)
    p.rect(x + w - Math.max(3, Math.floor(w * 0.28)), topY, Math.max(3, Math.floor(w * 0.28)), shaftH, STONE_SH)
    for (let y = topY + 6; y < baseY; y += 7) p.rect(x + 1, y, w - 2, 1, STONE_SH)

    // 윗단 돌출 성가퀴
    p.rect(x - 2, topY - 4, w + 4, 5, STONE_SH)
    p.rect(x - 2, topY - 4, litW + 2, 5, STONE_HI)
    for (let bx = x - 2; bx <= x + w - 1; bx += 5) {
      p.rect(bx, topY - 7, 3, 3, bx < x + litW ? STONE_HI : STONE_MID)
    }

    // 빛나는 작은 아치 창
    if (w >= 14 && shaftH >= 28) {
      const wx = x + Math.floor(w / 2) - 2
      p.rect(wx, topY + 10, 4, 8, STONE_DK)
      p.rect(wx + 1, topY + 11, 2, 6, GOLD)
      p.set(wx + 1, topY + 11, GOLD_HI)
    }

    // 푸른 슬레이트 지붕
    const midX = x + Math.floor(w / 2)
    const roofBase = topY - 7
    p.poly([[x - 2, roofBase], [midX, roofBase - roofH], [x + w + 2, roofBase]], ROOF_DK)
    p.poly([[x - 2, roofBase], [midX, roofBase - roofH], [midX, roofBase]], ROOF_MID)
    p.line(x - 1, roofBase - 1, midX, roofBase - roofH, ROOF_HI)

    // 첨탑 끝대 & 펄럭이는 붉은 깃발
    const tipY = roofBase - roofH
    p.line(midX, tipY, midX, tipY - 12, OUT)
    p.set(midX, tipY - 1, GOLD)
    if (hasFlag) {
      const fy = tipY - 11
      p.poly(
        [
          [midX, fy],
          [midX + flagDir * 12, fy + 2],
          [midX + flagDir * 9, fy + 5],
          [midX + flagDir * 12, fy + 7],
          [midX, fy + 7],
        ],
        RED_MID,
      )
      p.rect(midX + (flagDir > 0 ? 2 : -5), fy + 2, 3, 2, GOLD)
    }
  }

  /** 제비꼬리 붉은 금십자 군기 그리기 헬퍼 */
  const drawBanner = (cx: number, topY: number, bw: number, bh: number, bright = false) => {
    const x0 = cx - Math.floor(bw / 2)
    p.rect(x0 - 1, topY - 2, bw + 2, 2, OUT)
    p.rect(x0, topY, bw, bh, bright ? RED_HI : RED_MID)
    p.rect(x0 + bw - 3, topY, 3, bh, RED_DK)
    // 제비꼬리 밑단
    p.poly([[x0, topY + bh], [x0 + 4, topY + bh + 5], [cx, topY + bh]], bright ? RED_HI : RED_MID)
    p.poly([[cx, topY + bh], [x0 + bw - 4, topY + bh + 5], [x0 + bw, topY + bh]], RED_DK)
    // 금십자 문장
    const crossH = Math.max(10, Math.floor(bh * 0.56))
    const crossY = topY + Math.floor((bh - crossH) / 2)
    p.rect(cx - 1, crossY, 2, crossH, GOLD)
    p.rect(cx - Math.floor(bw * 0.28), crossY + Math.floor(crossH * 0.28), Math.max(6, Math.floor(bw * 0.56)), 2, GOLD)
    p.set(cx - 1, crossY, GOLD_HI)
  }

  // ── 1) 상단 왕립 성채 첨탑군 (높낮이가 다른 5개의 첨탑) ──
  drawSpire(48, 128, 15, 36, 22, 1, true)
  drawSpire(66, 124, 18, 52, 26, 1, true)
  drawSpire(108, 124, 24, 68, 34, 1, true) // 가장 높은 주탑
  drawSpire(134, 134, 18, 48, 26, 1, true)
  // 중앙 원뿔 돔 지붕
  p.poly([[84, 114], [96, 94], [108, 114]], ROOF_MID)
  p.line(85, 113, 96, 94, ROOF_HI)

  // ── 2) 중경 내성벽 + 좌우 붉은 군기 탑 + 중앙 노을빛 본관 ──
  // 뒤쪽 성벽 연결부
  p.rect(18, 148, 136, 62, STONE_SH)
  p.rect(18, 148, 56, 62, STONE_MID)
  for (let bx = 18; bx < 152; bx += 7) p.rect(bx, 143, 4, 5, bx < 84 ? STONE_LIT : STONE_SH)

  // 왼쪽 중경 군기 탑
  p.rect(34, 124, 26, 86, STONE_MID)
  p.rect(34, 124, 12, 86, STONE_LIT)
  for (let bx = 33; bx < 60; bx += 6) p.rect(bx, 119, 4, 5, bx < 46 ? STONE_HI : STONE_MID)
  drawBanner(47, 138, 14, 28)

  // 오른쪽 중경 군기 탑
  p.rect(120, 124, 28, 86, STONE_SH)
  p.rect(120, 124, 10, 86, STONE_MID)
  for (let bx = 119; bx < 148; bx += 6) p.rect(bx, 119, 4, 5, bx < 132 ? STONE_LIT : STONE_SH)
  drawBanner(134, 136, 16, 30)

  // 중앙 황금 노을빛 성채 본관 (모티브의 중심)
  p.rect(68, 114, 42, 96, STONE_LIT)
  p.rect(68, 114, 16, 96, STONE_HI)
  p.rect(96, 114, 14, 96, STONE_MID)
  for (let bx = 67; bx < 110; bx += 7) p.rect(bx, 109, 4, 5, STONE_HI)
  // 본관 정면 노을빛 광휘 (사암 질감과 어우러지는 따스한 햇살 그라데이션) + 금십자 문장
  p.ellipse(89, 182, 18, 20, '#f3ca8c')
  p.ellipse(89, 188, 12, 14, '#ffe2a6')
  p.ellipse(89, 194, 7, 8, GOLD_HI)
  p.rect(87, 134, 4, 24, GOLD)
  p.rect(81, 141, 16, 4, GOLD)
  p.rect(88, 134, 2, 22, GOLD_HI)

  // ── 3) 전경 외성벽 & 황금빛 아치 성문 + 쌍둥이 문루 ──
  const wallY = 202
  p.rect(6, wallY, 148, F - wallY, STONE_LIT)
  p.rect(6, wallY, 18, F - wallY, STONE_HI)
  p.rect(112, wallY, 42, F - wallY, STONE_MID)
  p.rect(138, wallY, 16, F - wallY, STONE_SH)
  // 성벽 위 노을빛 반사띠 & 돌 줄눈
  p.rect(6, wallY, 148, 3, STONE_HI)
  for (let y = wallY + 9; y < F; y += 9) {
    p.rect(8, y, 144, 1, STONE_SH)
    for (let x = 12 + ((y * 7) % 12); x < 148; x += 18) p.rect(x, y - 8, 1, 8, STONE_SH)
  }
  // 외성벽 상단 흉벽
  for (let bx = 6; bx < 154; bx += 7) {
    p.rect(bx, wallY - 6, 4, 6, bx < 92 ? STONE_HI : STONE_LIT)
  }

  // 오른쪽 성벽 위 보초 기사 실루엣 (모티브의 감초 디테일)
  p.rect(134, wallY - 16, 7, 10, '#44485c')
  p.ellipse(137, wallY - 17, 4, 4, '#9ea4b8')
  p.rect(136, wallY - 17, 4, 2, OUT)
  p.poly([[138, wallY - 21], [144, wallY - 23], [146, wallY - 19], [140, wallY - 18]], RED_MID)

  // 성문 좌우 쌍둥이 망루
  for (const [tx, hasLight] of [[16, true], [56, true]] as const) {
    const tw = 20
    const ty = 190
    p.rect(tx, ty, tw, F - ty, hasLight ? STONE_LIT : STONE_MID)
    p.rect(tx, ty, 8, F - ty, STONE_HI)
    p.rect(tx + tw - 5, ty, 5, F - ty, STONE_SH)
    p.rect(tx - 1, ty - 2, tw + 2, 3, STONE_HI)
    for (let bx = tx - 1; bx < tx + tw; bx += 6) p.rect(bx, ty - 7, 4, 5, STONE_HI)
    for (let y = ty + 10; y < F; y += 10) p.rect(tx + 1, y, tw - 2, 1, STONE_SH)
    drawBanner(tx + 10, ty + 14, 12, 24, true)
  }

  // 중앙 아치 성문 (황금 노을빛 발광!)
  const gx = 46
  p.rect(36, 224, 20, F - 224, STONE_SH)
  p.ellipse(gx, 242, 11, 13, STONE_DK)
  p.rect(gx - 11, 242, 22, F - 242, STONE_DK)
  p.ellipse(gx, 244, 8, 10, GATE_WARM)
  p.rect(gx - 8, 244, 16, F - 244, GATE_WARM)
  p.ellipse(gx, 248, 6, 8, GOLD)
  p.rect(gx - 6, 248, 12, F - 248, GOLD)
  p.ellipse(gx + 1, 260, 4, 10, GOLD_HI)
  p.rect(gx - 3, 258, 7, F - 258, GOLD_HI)
  // 아치 테두리 돌
  p.line(gx - 11, 242, gx - 11, F, OUT)
  p.line(gx + 11, 242, gx + 11, F, OUT)

  // 바닥 석재 기단
  p.rect(4, F - 3, 150, 3, STONE_DK)
  addOutline(p, OUT)
  return p
}

/**
 * 몬스터 진영 기지: 어두운 고딕 대성당 요새 모티브 (오른쪽 전장을 향해 배치)
 * - 좌측 측랑(사선 지붕 + 도머 + 빛나는 고딕 창문)
 * - 중앙 거대 고딕 탑(장미창/첨두 트레이서리 창 + 다단 버트레스 + 쌍둥이/4각 첨탑)
 * - 우측 아치 돌다리 & 가고일 한 쌍(주황빛 안광) + 안개·선회하는 까마귀/박쥐
 */
export function drawMonsterBaseArt(): Pix {
  const p = new Pix(BASE_W, BASE_H)
  const F = BASE_H - 3

  const OUT = '#15101c'
  const SLATE_HI = '#787b8f'
  const SLATE_MID = '#545669'
  const SLATE_SH = '#38384a'
  const SLATE_DK = '#242232'
  const ROOF_LIT = '#45485e'
  const ROOF_DK = '#272638'
  const GLOW_CORE = '#fff0dd'
  const GLOW_MID = '#f3cbb4'
  const GLOW_RIM = '#c98f82'
  const GARGOYLE_EYE = '#ff9c38'
  const MIST_HI = '#b8b2c8'
  const MIST_MID = '#76718a'

  /** 장식용 고딕 첨두 창(빛나는 스테인드글라스 + 창틀) */
  const drawLancetWindow = (cx: number, topY: number, halfW: number, h: number, mullions = 1) => {
    const archH = halfW + 4
    // 어두운 석재 창틀
    p.poly(
      [
        [cx - halfW - 1, topY + archH],
        [cx, topY - 1],
        [cx + halfW + 1, topY + archH],
        [cx + halfW + 1, topY + h + 1],
        [cx - halfW - 1, topY + h + 1],
      ],
      SLATE_DK,
    )
    // 내부 따뜻한 발광 유리
    p.poly(
      [
        [cx - halfW + 1, topY + archH],
        [cx, topY + 2],
        [cx + halfW - 1, topY + archH],
        [cx + halfW - 1, topY + h - 1],
        [cx - halfW + 1, topY + h - 1],
      ],
      GLOW_MID,
    )
    p.rect(cx - Math.max(1, halfW - 2), topY + archH, Math.max(2, (halfW - 2) * 2), Math.max(2, h - archH - 2), GLOW_CORE)
    p.line(cx - halfW + 1, topY + h - 1, cx + halfW - 1, topY + h - 1, GLOW_RIM)

    // 고딕 세로 창살
    if (mullions >= 1) {
      for (let i = 1; i <= mullions; i++) {
        const mx = Math.round(cx - halfW + (2 * halfW * i) / (mullions + 1))
        p.line(mx, topY + 4, mx, topY + h - 1, SLATE_DK)
      }
    }
    // 아치 상단 트레이서리(장미창 고리)
    if (halfW >= 7) {
      p.ellipse(cx, topY + archH - 1, Math.max(2, Math.floor(halfW * 0.42)), Math.max(2, Math.floor(halfW * 0.42)), SLATE_DK)
      p.ellipse(cx, topY + archH - 1, Math.max(1, Math.floor(halfW * 0.24)), Math.max(1, Math.floor(halfW * 0.24)), GLOW_CORE)
      p.line(cx - halfW + 2, topY + archH + 3, cx + halfW - 2, topY + archH + 3, SLATE_DK)
    }
  }

  /** 고딕 뾰족 첨탑(피나클) */
  const drawPinnacle = (cx: number, baseY: number, halfW: number, bodyH: number, spireH: number) => {
    p.rect(cx - halfW, baseY - bodyH, halfW * 2, bodyH, SLATE_MID)
    p.rect(cx + 1, baseY - bodyH, halfW - 1, bodyH, SLATE_HI)
    p.rect(cx - halfW, baseY - bodyH, 2, bodyH, SLATE_SH)
    const tipBase = baseY - bodyH
    p.poly([[cx - halfW - 1, tipBase], [cx, tipBase - spireH], [cx + halfW + 1, tipBase]], ROOF_DK)
    p.poly([[cx, tipBase], [cx, tipBase - spireH], [cx + halfW + 1, tipBase]], ROOF_LIT)
    p.line(cx, tipBase - spireH, cx, tipYOffset(tipBase - spireH, 6), OUT)
  }
  const tipYOffset = (y: number, len: number) => Math.max(2, y - len)

  // ── 1) 좌측 부속 성당 날개(Nave) + 사선 지붕 ──
  const wingX = 6
  const wingW = 46
  const wingTop = 204
  p.rect(wingX, wingTop, wingW, F - wingTop, SLATE_MID)
  p.rect(wingX, wingTop, 14, F - wingTop, SLATE_SH)
  // 사선 슬레이트 지붕 + 작은 뾰족 도머 창 3개
  p.poly([[wingX - 2, wingTop], [wingX + 8, wingTop - 18], [wingX + wingW, wingTop - 18], [wingX + wingW, wingTop]], ROOF_LIT)
  p.poly([[wingX - 2, wingTop], [wingX + 8, wingTop - 18], [wingX + 16, wingTop]], ROOF_DK)
  for (const dx of [16, 28, 40]) {
    p.poly([[dx - 3, wingTop - 6], [dx, wingTop - 13], [dx + 3, wingTop - 6]], SLATE_DK)
    p.rect(dx - 1, wingTop - 8, 2, 3, GLOW_CORE)
  }
  // 측랑 고딕 창문 3개
  for (const wx of [15, 29, 43]) {
    drawLancetWindow(wx, 214, 4, 24, 1)
    drawLancetWindow(wx, 248, 4, 22, 1)
  }
  // 좌측 끝 작은 첨탑
  drawPinnacle(12, 186, 4, 24, 16)

  // ── 2) 중앙 거대 고딕 대성당 본관 (모티브의 웅장한 주탑) ──
  const mainL = 46
  const mainR = 114
  const mainCX = 80
  const mainW = mainR - mainL

  // 최상부 쌍둥이 + 중앙 4각 첨탑 (하늘을 찌르는 실루엣)
  drawPinnacle(56, 76, 5, 22, 24)
  drawPinnacle(104, 76, 5, 22, 24)
  drawPinnacle(68, 66, 6, 30, 34)
  drawPinnacle(92, 66, 6, 30, 34)
  // 중앙 상층부 본체
  p.rect(60, 62, 40, 44, SLATE_MID)
  p.rect(86, 62, 14, 44, SLATE_HI)
  p.rect(60, 62, 8, 44, SLATE_SH)
  drawLancetWindow(72, 68, 5, 24, 1)
  drawLancetWindow(88, 68, 5, 24, 1)

  // 중단 광활한 대성당 몸통 + 좌우 버트레스 기둥
  p.rect(mainL, 96, mainW, F - 96, SLATE_MID)
  p.rect(mainR - 14, 96, 14, F - 96, SLATE_HI)
  p.rect(mainL, 96, 10, F - 96, SLATE_SH)
  // 수평 석재 띠
  for (const ly of [100, 148, 192, 232]) {
    p.rect(mainL - 1, ly, mainW + 2, 3, SLATE_DK)
    p.rect(mainL, ly, mainW, 1, SLATE_HI)
  }
  // 좌우 피나클 첨탑이 솟은 외벽 기둥(버트레스)
  drawPinnacle(mainL + 3, 128, 5, 34, 22)
  drawPinnacle(mainR - 3, 128, 5, 34, 22)
  p.rect(mainL + 1, 126, 6, F - 126, SLATE_SH)
  p.rect(mainR - 7, 126, 6, F - 126, SLATE_HI)

  // 중상단 작은 측면 창
  drawLancetWindow(56, 106, 4, 28, 1)
  drawLancetWindow(104, 106, 4, 28, 1)

  // ★ 핵심 시그니처: 거대한 중앙 첨두 아치 스테인드글라스 창 (트레이서리 포함)
  drawLancetWindow(mainCX, 106, 15, 76, 3)

  // 중하단 아치형 정면 회랑 창
  drawLancetWindow(62, 196, 6, 30, 1)
  drawLancetWindow(mainCX, 194, 8, 34, 2)
  drawLancetWindow(98, 196, 6, 30, 1)

  // ── 3) 우측 돌다리 · 고딕 정문 · 가고일 석상 한 쌍 ──
  // 성문 뒤쪽 낮게 이어진 부속 예배당
  p.rect(114, 212, 26, F - 212, SLATE_SH)
  p.poly([[114, 212], [126, 196], [140, 212]], ROOF_DK)
  drawPinnacle(134, 204, 4, 22, 18)
  drawLancetWindow(125, 220, 4, 18, 1)

  // 본관 정면 계단식 입구 & 어두운 고딕 아치 문 (유닛이 나오는 입구)
  const gateCX = 92
  p.poly([[gateCX - 14, 246], [gateCX, 228], [gateCX + 14, 246], [gateCX + 14, F], [gateCX - 14, F]], SLATE_DK)
  p.poly([[gateCX - 10, 248], [gateCX, 234], [gateCX + 10, 248], [gateCX + 10, F], [gateCX - 10, F]], '#140c1a')
  // 문 안쪽 은은한 불빛
  p.ellipse(gateCX, F - 18, 5, 9, '#6c385c')
  p.ellipse(gateCX, F - 12, 3, 5, '#b8687e')

  // 오른쪽 전장으로 뻗은 아치형 돌다리 (x=104..152)
  const bridgeY = 266
  p.rect(104, bridgeY, 48, F - bridgeY, SLATE_SH)
  p.rect(104, bridgeY, 48, 3, SLATE_HI)
  p.rect(104, bridgeY + 3, 48, 2, SLATE_DK)
  // 다리 아래 2개의 어두운 아치 구멍
  for (const ax of [120, 140]) {
    p.ellipse(ax, F - 12, 7, 11, OUT)
    p.rect(ax - 7, F - 12, 14, 12, OUT)
  }

  // 다리 기둥 위에 웅크린 날개 달린 가고일 석상 2기 (오른쪽을 응시하며 주황빛 안광)
  for (const [gx, gy] of [[116, bridgeY], [142, bridgeY]] as const) {
    // 돌 기둥
    p.rect(gx - 4, gy - 6, 8, 10, SLATE_MID)
    p.rect(gx + 1, gy - 6, 3, 10, SLATE_HI)
    // 가고일 날개 + 몸체 + 뿔
    p.poly([[gx - 6, gy - 12], [gx - 1, gy - 20], [gx + 3, gy - 14], [gx + 5, gy - 6], [gx - 4, gy - 6]], SLATE_DK)
    p.poly([[gx - 4, gy - 11], [gx, gy - 17], [gx + 2, gy - 13]], SLATE_MID)
    p.ellipse(gx + 2, gy - 12, 3, 3, SLATE_SH)
    p.set(gx + 1, gy - 16, SLATE_DK) // 작은 뿔
    p.set(gx + 3, gy - 13, GARGOYLE_EYE) // 빛나는 주황 눈!
    p.set(gx + 4, gy - 13, '#ffe090')
  }

  // ── 4) 기저부 흩어지는 안개 픽셀 & 상공을 맴도는 까마귀/박쥐 실루엣 ──
  addOutline(p, OUT)

  for (const [mx, my, len, c] of [
    [10, F - 3, 28, MIST_MID],
    [16, F - 5, 18, MIST_HI],
    [40, F - 2, 34, MIST_HI],
    [46, F - 4, 20, MIST_MID],
    [82, F - 3, 22, MIST_MID],
    [106, F - 2, 18, MIST_HI],
  ] as const) {
    for (let dx = 0; dx < len; dx += 2) {
      if ((dx / 2 + my) % 3 === 0) continue
      p.rect(mx + dx, my, 2, 1, c)
    }
  }

  // 외곽선 바깥 상공의 까마귀/박쥐 떼 (모티브의 고딕 분위기)
  for (const [bx, by] of [
    [28, 62], [38, 52], [44, 70], [20, 82],
    [122, 42], [134, 56], [144, 38], [130, 74], [148, 66],
  ] as const) {
    p.set(bx - 2, by - 1, OUT)
    p.set(bx - 1, by, OUT)
    p.set(bx, by + 1, OUT)
    p.set(bx + 1, by, OUT)
    p.set(bx + 2, by - 1, OUT)
  }

  return p
}
