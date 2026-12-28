import {
  MACRO_ACTIONS,
  type HandTrack,
  type MacroConfig,
  type SongNote,
  type ThemeMode,
} from '../types/midi'
import { CTRL_KEY_A0, CTRL_KEY_AS0 } from './MacroEngine'
import {
  KEYBOARD_HEIGHT,
  buildKeyboardLayout,
  findKeyAtPoint,
  type KeyGeometry,
} from './pianoLayout'

export const LOOK_AHEAD_SECONDS = 3.0

export interface RenderFrameState {
  theme: ThemeMode
  songTime: number
  notes: readonly SongNote[]
  pressedNotes: ReadonlyMap<number, HandTrack>
  expectedMidis: readonly number[]
  matchedMidis: ReadonlySet<number>
  lastWrongMidi: number | null
  ctrlActive: boolean
  macroConfig: MacroConfig
}

const PALETTES = {
  dark: {
    stageBg: '#0B0C10',
    gridH: '#1A1D26',
    gridV: '#181B24',
    gridMiddleC: '#282E40',
    seamBlack: '#000000',
    whiteKey: '#F3F4F6',
    whiteKeyStroke: '#181B24',
    whiteKeyCtrlTint: '#FDE2E7',
    blackKeyOuter: '#141720',
    blackKeyInner: '#1E2230',
    blackKeyStroke: '#090A0E',
    leftWhite: '#2563EB',
    leftWhiteStroke: '#60A5FA',
    leftBlack: '#1E40AF',
    leftBlackOuter: '#172554',
    leftBlackStroke: '#3B82F6',
    rightWhite: '#E11D3A',
    rightWhiteStroke: '#FDA4AF',
    rightBlack: '#9F1239',
    rightBlackOuter: '#700F27',
    rightBlackStroke: '#FB7185',
    ctrlBlackOuter: '#881337',
    ctrlBlackInner: '#BE123C',
    ctrlBlackStroke: '#E11D3A',
    labelGray: '#6B7280',
    activeRed: '#E11D3A',
    wrongTint: '#F59E0B',
  },
  light: {
    stageBg: '#FAFBFD',
    gridH: '#ECEFF5',
    gridV: '#E8ECF3',
    gridMiddleC: '#CBD4E3',
    seamBlack: '#000000',
    whiteKey: '#FFFFFF',
    whiteKeyStroke: '#CBD2DF',
    whiteKeyCtrlTint: '#FEE2E2',
    blackKeyOuter: '#181B24',
    blackKeyInner: '#262B3A',
    blackKeyStroke: '#0F1117',
    leftWhite: '#1D4ED8',
    leftWhiteStroke: '#1E40AF',
    leftBlack: '#1E3A8A',
    leftBlackOuter: '#172554',
    leftBlackStroke: '#1D4ED8',
    rightWhite: '#C8102E',
    rightWhiteStroke: '#991B1B',
    rightBlack: '#881337',
    rightBlackOuter: '#680B24',
    rightBlackStroke: '#C8102E',
    ctrlBlackOuter: '#680B24',
    ctrlBlackInner: '#881337',
    ctrlBlackStroke: '#C8102E',
    labelGray: '#64748B',
    activeRed: '#C8102E',
    wrongTint: '#D97706',
  },
} as const

const LABELED_OCTAVE_MIDIS = new Set([21, 24, 36, 48, 60, 72, 84, 96, 108])

/**
 * High-performance 60fps HTML5 Canvas 2D renderer isolated from Vue reactivity.
 * Draws falling note bars aligned pixel-to-pixel with the 88-key piano keyboard,
 * flush into a crisp 2px black seam (Paper Layout 0.1).
 */
export class PianoCanvasRenderer {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private resizeObserver: ResizeObserver | null = null

  private width = 1440
  private height = 792
  private keyboardHeight = KEYBOARD_HEIGHT
  private keys: KeyGeometry[] = []
  private keyByMidi = new Map<number, KeyGeometry>()

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const context = canvas.getContext('2d')
    if (!context) {
      throw new Error('Could not initialize 2D canvas context')
    }
    this.ctx = context
    this.updateSize()

    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => {
        this.updateSize()
      })
      this.resizeObserver.observe(canvas.parentElement)
    }
  }

  public updateSize(): void {
    const parent = this.canvas.parentElement
    const rect = parent?.getBoundingClientRect()
    const nextW = Math.max(640, Math.floor(rect?.width ?? window.innerWidth))
    const nextH = Math.max(360, Math.floor(rect?.height ?? window.innerHeight - 108))
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    this.width = nextW
    this.height = nextH
    this.keyboardHeight = Math.max(170, Math.min(220, Math.floor(nextH * 0.285)))

    this.canvas.width = Math.floor(nextW * dpr)
    this.canvas.height = Math.floor(nextH * dpr)
    this.canvas.style.width = `${nextW}px`
    this.canvas.style.height = `${nextH}px`

    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.keys = buildKeyboardLayout(this.width, this.keyboardHeight)
    this.keyByMidi.clear()
    for (const key of this.keys) {
      this.keyByMidi.set(key.midi, key)
    }
  }

  public hitTestKey(clientX: number, clientY: number): number | null {
    const rect = this.canvas.getBoundingClientRect()
    const x = clientX - rect.left
    const y = clientY - rect.top
    const keyboardTopY = this.height - this.keyboardHeight
    const hit = findKeyAtPoint(this.keys, x, y, keyboardTopY)
    return hit?.midi ?? null
  }

  public render(state: RenderFrameState): void {
    const p = PALETTES[state.theme]
    const ctx = this.ctx
    const stageH = this.height - this.keyboardHeight

    // 1. Background stage
    ctx.fillStyle = p.stageBg
    ctx.fillRect(0, 0, this.width, this.height)

    // 2. Subtle measure horizontal grid
    ctx.strokeStyle = p.gridH
    ctx.lineWidth = 1
    ctx.beginPath()
    const stepY = Math.max(64, Math.floor(stageH / 6))
    for (let y = stepY; y < stageH; y += stepY) {
      ctx.moveTo(0, y + 0.5)
      ctx.lineTo(this.width, y + 0.5)
    }
    ctx.stroke()

    // 3. Vertical octave lines aligned strictly to C keys
    for (const key of this.keys) {
      if (key.midi % 12 !== 0) continue
      const isMiddleC = key.midi === 60
      ctx.strokeStyle = isMiddleC ? p.gridMiddleC : p.gridV
      ctx.lineWidth = isMiddleC ? 1.2 : 1
      ctx.beginPath()
      ctx.moveTo(Math.round(key.x) + 0.5, 0)
      ctx.lineTo(Math.round(key.x) + 0.5, stageH)
      ctx.stroke()
    }

    const pxPerSec = stageH / LOOK_AHEAD_SECONDS
    const visibleEnd = state.songTime + LOOK_AHEAD_SECONDS

    // 4. Vertical subtle lane glow and key coloring apply ONLY to user-pressed keys.
    // Song notes near the seam are tracked separately solely to choose the hand color
    // (ME blue / MD red) once the user presses that key.
    const seamHandByMidi = new Map<number, HandTrack>()
    for (let i = 0; i < state.notes.length; i++) {
      const note = state.notes[i]!
      if (note.time + note.duration < state.songTime) continue
      if (note.time > visibleEnd) break
      if (note.time <= state.songTime && note.time + note.duration >= state.songTime) {
        seamHandByMidi.set(note.midi, note.hand)
      }
    }

    const pressedHandByMidi = new Map<number, HandTrack>()
    for (const [midi, fallbackHand] of state.pressedNotes.entries()) {
      pressedHandByMidi.set(midi, seamHandByMidi.get(midi) ?? fallbackHand)
    }

    for (const [midi, hand] of pressedHandByMidi.entries()) {
      const key = this.keyByMidi.get(midi)
      if (!key) continue
      ctx.fillStyle =
        hand === 'left'
          ? state.theme === 'dark'
            ? key.isBlack
              ? 'rgba(30, 64, 175, 0.14)'
              : 'rgba(37, 99, 235, 0.06)'
            : key.isBlack
              ? 'rgba(30, 58, 138, 0.09)'
              : 'rgba(29, 78, 216, 0.05)'
          : state.theme === 'dark'
            ? key.isBlack
              ? 'rgba(159, 18, 57, 0.14)'
              : 'rgba(225, 29, 58, 0.06)'
            : key.isBlack
              ? 'rgba(136, 19, 55, 0.09)'
              : 'rgba(200, 16, 46, 0.05)'
      ctx.fillRect(key.x, 0, key.width, stageH)
    }

    // 5. Falling notes (clipped cleanly at stageH so bars flow flush into the keyboard seam)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, this.width, stageH)
    ctx.clip()

    for (let i = 0; i < state.notes.length; i++) {
      const note = state.notes[i]!
      const noteEnd = note.time + note.duration
      if (noteEnd < state.songTime - 0.05) continue
      if (note.time > visibleEnd) break

      const key = this.keyByMidi.get(note.midi)
      if (!key) continue

      const bottomY = stageH - (note.time - state.songTime) * pxPerSec
      const topY = stageH - (noteEnd - state.songTime) * pxPerSec
      const barHeight = Math.max(6, bottomY - topY)

      const pad = key.isBlack ? 0 : 1.5
      const x = key.x + pad
      const w = Math.max(4, key.width - pad * 2)

      const isActive = note.time <= state.songTime && noteEnd >= state.songTime
      const fill =
        note.hand === 'left'
          ? key.isBlack
            ? p.leftBlack
            : p.leftWhite
          : key.isBlack
            ? p.rightBlack
            : p.rightWhite
      const stroke =
        note.hand === 'left'
          ? key.isBlack
            ? p.leftBlackStroke
            : p.leftWhiteStroke
          : key.isBlack
            ? p.rightBlackStroke
            : p.rightWhiteStroke

      ctx.globalAlpha = isActive ? 1 : Math.max(0.62, 1 - (note.time - state.songTime) / (LOOK_AHEAD_SECONDS * 1.4))
      drawRoundedRect(ctx, x, topY, w, barHeight, key.isBlack ? 3 : 4)
      ctx.fillStyle = fill
      ctx.fill()

      if (isActive) {
        ctx.strokeStyle = stroke
        ctx.lineWidth = 1
        ctx.stroke()
      }
    }
    ctx.restore()
    ctx.globalAlpha = 1

    // 6. Razor-thin 2px pure black seam directly above keyboard (Paper 0.1)
    ctx.fillStyle = p.seamBlack
    ctx.fillRect(0, stageH, this.width, this.keyboardHeight)

    const keyTop = stageH + 2
    const whiteH = this.keyboardHeight - 4
    const blackH = Math.floor(this.keyboardHeight * 0.61)

    // Precompute macro shortcut labels by MIDI number
    const shortcutByMidi = new Map<number, { label: string; isPlayPause: boolean }>()
    for (const action of MACRO_ACTIONS) {
      const midi = state.macroConfig.bindings[action.id]
      if (midi !== null) {
        shortcutByMidi.set(midi, {
          label: action.shortLabel,
          isPlayPause: action.icon === 'play_pause',
        })
      }
    }

    // 7. Draw 52 White Keys (colored only when pressed by the user)
    for (const key of this.keys) {
      if (key.isBlack) continue

      const activeHand = pressedHandByMidi.get(key.midi)
      const isCtrlKey = state.macroConfig.modifierMode === 'keys_a0_as0' && key.midi === CTRL_KEY_A0
      const isWrong = state.lastWrongMidi === key.midi

      let fill: string = p.whiteKey
      let stroke: string = p.whiteKeyStroke

      if (isWrong) {
        fill = p.wrongTint
      } else if (activeHand === 'left') {
        fill = p.leftWhite
        stroke = p.leftWhiteStroke
      } else if (activeHand === 'right') {
        fill = p.rightWhite
        stroke = p.rightWhiteStroke
      } else if (isCtrlKey && state.ctrlActive) {
        fill = p.whiteKeyCtrlTint
      }

      drawRoundedRect(ctx, key.x + 0.5, keyTop, key.width - 1, whiteH, 2)
      ctx.fillStyle = fill
      ctx.fill()
      ctx.strokeStyle = stroke
      ctx.lineWidth = 1
      ctx.stroke()

      const cx = key.x + key.width / 2
      const shortcut = shortcutByMidi.get(key.midi)

      // On-key CTRL modifier label on A0
      if (isCtrlKey) {
        ctx.fillStyle = state.ctrlActive ? p.activeRed : p.labelGray
        ctx.font = `${state.ctrlActive ? '700' : '600'} 8px "JetBrains Mono", monospace`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('CTRL', cx, keyTop + whiteH - 29)
      }

      // On-key macro shortcut label right above the note label (gray when OFF, crimson when CTRL ON)
      if (shortcut) {
        const scColor = state.ctrlActive ? p.activeRed : p.labelGray
        if (shortcut.isPlayPause) {
          drawPlayPauseSymbol(ctx, cx, keyTop + whiteH - 31, 13, scColor)
        } else {
          const fontSize = shortcut.label.length >= 5 ? 7 : shortcut.label.length >= 4 ? 7.5 : 9
          ctx.fillStyle = scColor
          ctx.font = `${state.ctrlActive ? '700' : '500'} ${fontSize}px "JetBrains Mono", monospace`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(shortcut.label, cx, keyTop + whiteH - 30)
        }
      }

      // Octave / reference note labels (A0, C1..C8)
      if (LABELED_OCTAVE_MIDIS.has(key.midi)) {
        const isPressed = Boolean(activeHand) || isWrong
        ctx.fillStyle = isPressed ? '#FFFFFF' : p.labelGray
        ctx.font = `${isPressed || key.midi === 60 ? '700' : '500'} 10px "JetBrains Mono", monospace`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(key.noteName, cx, keyTop + whiteH - 11)
      }
    }

    // 8. Draw 36 Black Keys on top (colored only when pressed by the user)
    for (const key of this.keys) {
      if (!key.isBlack) continue

      const activeHand = pressedHandByMidi.get(key.midi)
      const isCtrlBlack = state.macroConfig.modifierMode === 'keys_a0_as0' && key.midi === CTRL_KEY_AS0
      const isWrong = state.lastWrongMidi === key.midi

      let outerFill: string = p.blackKeyOuter
      let innerFill: string = p.blackKeyInner
      let outerStroke: string = p.blackKeyStroke

      if (isWrong) {
        outerFill = '#92400E'
        innerFill = p.wrongTint
        outerStroke = '#FCD34D'
      } else if (activeHand === 'left') {
        outerFill = p.leftBlackOuter
        innerFill = p.leftBlack
        outerStroke = p.leftBlackStroke
      } else if (activeHand === 'right') {
        outerFill = p.rightBlackOuter
        innerFill = p.rightBlack
        outerStroke = p.rightBlackStroke
      } else if (isCtrlBlack && state.ctrlActive) {
        outerFill = p.ctrlBlackOuter
        innerFill = p.ctrlBlackInner
        outerStroke = p.ctrlBlackStroke
      }

      drawRoundedRect(ctx, key.x, keyTop, key.width, blackH, 2)
      ctx.fillStyle = outerFill
      ctx.fill()
      ctx.strokeStyle = outerStroke
      ctx.lineWidth = 1
      ctx.stroke()

      const inset = Math.max(2, key.width * 0.14)
      drawRoundedRect(ctx, key.x + inset, keyTop + 2, key.width - inset * 2, blackH - 14, 1.5)
      ctx.fillStyle = innerFill
      ctx.globalAlpha = activeHand ? 0.92 : 0.65
      ctx.fill()
      ctx.globalAlpha = 1
    }
  }

  public dispose(): void {
    this.resizeObserver?.disconnect()
    this.resizeObserver = null
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

/**
 * Draws the Google Material Symbols `play_pause` glyph vector directly on the canvas key.
 */
function drawPlayPauseSymbol(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
): void {
  const half = size / 2
  const left = cx - half
  ctx.fillStyle = color

  // Play triangle
  ctx.beginPath()
  ctx.moveTo(left, cy - half * 0.62)
  ctx.lineTo(left + size * 0.44, cy)
  ctx.lineTo(left, cy + half * 0.62)
  ctx.closePath()
  ctx.fill()

  // Pause double bars
  const barW = Math.max(1.4, size * 0.14)
  const barH = size * 0.72
  ctx.fillRect(left + size * 0.58, cy - barH / 2, barW, barH)
  ctx.fillRect(left + size * 0.84, cy - barH / 2, barW, barH)
}
