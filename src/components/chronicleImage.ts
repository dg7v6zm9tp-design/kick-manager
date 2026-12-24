// Vereinschronik als Bild (PNG, 1080 × 1350) zum Teilen. Zeichnet mit Canvas:
// Kopf in Vereinsfarbe mit Wappen, Kennzahlen, Zeitstrahl der wichtigsten
// Meilensteine (Zeichen immer mit Text), Fußzeile.
import { CHRONICLE_ICON, CHRONICLE_LABEL, type ChronicleEntry } from '../engine/chronicle'
import type { Team } from '../types'
import { inkOn } from './color'

export const IMAGE_W = 1080
export const IMAGE_H = 1350

export interface ChronicleImageInput {
  team: Team
  /** Wappen als SVG-Text (aus dem gerenderten Wappen) */
  crestSvg: string | null
  title: string
  subtitle: string
  facts: { label: string; value: string }[]
  entries: ChronicleEntry[]
  footer: string
}

const NIGHT = '#0b0f0d'
const PANEL = '#141a17'
const LINE = '#26332c'
const INK = '#eef3ef'
const MUT = '#9aaba2'

function fonts() {
  const probe = document.createElement('span')
  probe.className = 'font-display'
  document.body.appendChild(probe)
  const display = getComputedStyle(probe).fontFamily || 'sans-serif'
  probe.remove()
  const sans = getComputedStyle(document.body).fontFamily || 'sans-serif'
  return { display, sans }
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/** Zeilenumbruch nach Breite; höchstens maxLines Zeilen (letzte mit …) */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let line = ''
  for (const w of words) {
    const next = line ? `${line} ${w}` : w
    if (ctx.measureText(next).width <= width || !line) line = next
    else {
      lines.push(line)
      line = w
    }
  }
  if (line) lines.push(line)
  if (lines.length > maxLines) {
    const cut = lines.slice(0, maxLines)
    let last = cut[maxLines - 1]
    while (last.length > 1 && ctx.measureText(`${last} …`).width > width) last = last.slice(0, -1)
    cut[maxLines - 1] = `${last} …`
    return cut
  }
  return lines
}

export async function renderChronicleImage(input: ChronicleImageInput): Promise<HTMLCanvasElement> {
  if (document.fonts?.ready) await document.fonts.ready
  const { display, sans } = fonts()
  const canvas = document.createElement('canvas')
  canvas.width = IMAGE_W
  canvas.height = IMAGE_H
  const ctx = canvas.getContext('2d')!
  const club = input.team.colors.primary
  const clubInk = inkOn(club)

  // Hintergrund
  ctx.fillStyle = NIGHT
  ctx.fillRect(0, 0, IMAGE_W, IMAGE_H)

  // Kopf
  const headH = 300
  ctx.fillStyle = club
  ctx.fillRect(0, 0, IMAGE_W, headH)
  ctx.fillStyle = input.team.colors.secondary
  ctx.globalAlpha = 0.35
  ctx.fillRect(0, headH - 14, IMAGE_W, 14)
  ctx.globalAlpha = 1
  const crestSize = 190
  if (input.crestSvg) {
    const img = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(input.crestSvg)}`)
    if (img) ctx.drawImage(img, 64, (headH - crestSize) / 2 - 6, crestSize, crestSize)
  }
  const textX = input.crestSvg ? 64 + crestSize + 40 : 64
  ctx.fillStyle = clubInk
  ctx.textBaseline = 'alphabetic'
  ctx.font = `600 34px ${sans}`
  ctx.fillText('VEREINSCHRONIK', textX, 108)
  ctx.font = `700 76px ${display}`
  const nameLines = wrap(ctx, input.title, IMAGE_W - textX - 56, 2)
  nameLines.forEach((l, i) => ctx.fillText(l, textX, 186 + i * 72))
  ctx.font = `500 30px ${sans}`
  ctx.globalAlpha = 0.85
  ctx.fillText(input.subtitle, textX, nameLines.length > 1 ? 186 + 72 + 46 : 236)
  ctx.globalAlpha = 1

  // Kennzahlen
  const factsY = headH + 36
  const n = Math.max(1, input.facts.length)
  const gap = 20
  const boxW = (IMAGE_W - 128 - gap * (n - 1)) / n
  input.facts.forEach((f, i) => {
    const x = 64 + i * (boxW + gap)
    ctx.fillStyle = PANEL
    ctx.beginPath()
    // ältere Browser ohne roundRect: eckig
    if (typeof ctx.roundRect === 'function') ctx.roundRect(x, factsY, boxW, 132, 22)
    else ctx.rect(x, factsY, boxW, 132)
    ctx.fill()
    ctx.fillStyle = INK
    ctx.font = `700 54px ${display}`
    const value = wrap(ctx, f.value, boxW - 40, 1)[0]
    ctx.fillText(value, x + 22, factsY + 66)
    ctx.fillStyle = MUT
    ctx.font = `500 24px ${sans}`
    ctx.fillText(f.label, x + 22, factsY + 108)
  })

  // Zeitstrahl
  const top = factsY + 132 + 56
  const bottom = IMAGE_H - 110
  const lineX = 210
  const rowH = Math.min(118, (bottom - top) / Math.max(1, input.entries.length))
  ctx.strokeStyle = LINE
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.moveTo(lineX, top - 10)
  ctx.lineTo(lineX, top + rowH * input.entries.length - 20)
  ctx.stroke()
  input.entries.forEach((e, i) => {
    const y = top + i * rowH
    // Saison (nur beim ersten Eintrag einer Saison)
    if (i === 0 || input.entries[i - 1].label !== e.label) {
      ctx.fillStyle = MUT
      ctx.font = `600 28px ${sans}`
      ctx.textAlign = 'right'
      ctx.fillText(e.label, lineX - 40, y + 30)
      ctx.textAlign = 'left'
    }
    // Punkt mit Zeichen
    const big = e.weight === 3
    ctx.fillStyle = big ? club : PANEL
    ctx.strokeStyle = big ? INK : LINE
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(lineX, y + 20, big ? 26 : 20, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = big ? clubInk : INK
    ctx.font = `600 ${big ? 26 : 22}px ${sans}`
    ctx.textAlign = 'center'
    ctx.fillText(CHRONICLE_ICON[e.kind], lineX, y + 29)
    ctx.textAlign = 'left'
    // Text
    const tx = lineX + 52
    const tw = IMAGE_W - tx - 64
    ctx.fillStyle = MUT
    ctx.font = `600 20px ${sans}`
    ctx.fillText(CHRONICLE_LABEL[e.kind].toUpperCase(), tx, y + 6)
    ctx.fillStyle = INK
    ctx.font = `${big ? 700 : 600} ${big ? 38 : 32}px ${big ? display : sans}`
    const titleLine = wrap(ctx, e.title, tw, 1)[0]
    ctx.fillText(titleLine, tx, y + 44)
    if (e.text && rowH >= 90) {
      ctx.fillStyle = MUT
      ctx.font = `400 24px ${sans}`
      ctx.fillText(wrap(ctx, e.text, tw, 1)[0], tx, y + 78)
    }
  })
  if (input.entries.length === 0) {
    ctx.fillStyle = MUT
    ctx.font = `500 32px ${sans}`
    ctx.fillText('Die Geschichte beginnt gerade erst.', 64, top + 40)
  }

  // Fußzeile
  ctx.fillStyle = LINE
  ctx.fillRect(64, IMAGE_H - 92, IMAGE_W - 128, 2)
  ctx.fillStyle = MUT
  ctx.font = `500 26px ${sans}`
  ctx.fillText(input.footer, 64, IMAGE_H - 46)
  ctx.textAlign = 'right'
  ctx.fillStyle = INK
  ctx.font = `700 34px ${display}`
  ctx.fillText('Kick Manager', IMAGE_W - 64, IMAGE_H - 44)
  ctx.textAlign = 'left'
  return canvas
}

export function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'))
}
