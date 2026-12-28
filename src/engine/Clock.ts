import type { PlaybackRate } from '../types/midi'

export const MAX_DELTA_SECONDS = 0.1

export interface TimeProvider {
  getAudioTime(): number | null
  getPerformanceTime(): number
}

const defaultTimeProvider: TimeProvider = {
  getAudioTime: () => null,
  getPerformanceTime: () =>
    typeof performance !== 'undefined' ? performance.now() / 1000 : Date.now() / 1000,
}

/**
 * Precision musical clock anchored in AudioContext.currentTime with
 * safe performance.now() fallback when AudioContext is suspended.
 * Never uses setInterval or setTimeout.
 */
export class Clock {
  private audioContext: AudioContext | null = null
  private timeProvider: TimeProvider
  private lastTickTime: number | null = null

  public enabled = true
  public playing = false
  public playbackRate: PlaybackRate = 1
  public songTime = 0
  public duration = 0

  constructor(timeProvider: TimeProvider = defaultTimeProvider) {
    this.timeProvider = timeProvider
  }

  public attachAudioContext(ctx: AudioContext): void {
    this.audioContext = ctx
    this.lastTickTime = this.getNowSeconds()
  }

  public getNowSeconds(): number {
    if (this.audioContext && this.audioContext.state === 'running') {
      return this.audioContext.currentTime
    }
    const providedAudio = this.timeProvider.getAudioTime()
    if (providedAudio !== null) {
      return providedAudio
    }
    return this.timeProvider.getPerformanceTime()
  }

  public resetAnchor(nowSeconds?: number): void {
    this.lastTickTime = nowSeconds ?? this.getNowSeconds()
  }

  public onVisibilityHidden(): void {
    this.lastTickTime = null
  }

  public setDuration(seconds: number): void {
    this.duration = Math.max(0, seconds)
    this.songTime = Math.min(this.songTime, this.duration)
  }

  public setPlaybackRate(rate: PlaybackRate): void {
    this.playbackRate = rate
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled
    this.lastTickTime = this.getNowSeconds()
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing
    this.lastTickTime = this.getNowSeconds()
  }

  public seekTo(seconds: number): number {
    const clamped = Math.max(0, Math.min(seconds, this.duration))
    this.songTime = clamped
    this.lastTickTime = this.getNowSeconds()
    return clamped
  }

  public seekBy(deltaSeconds: number): number {
    return this.seekTo(this.songTime + deltaSeconds)
  }

  /**
   * Advances songTime using clamped deltaRealTime * playbackRate.
   * Returns the deltaRealTime applied.
   */
  public tick(nowSeconds?: number, blockedByWaitMode = false): number {
    const now = nowSeconds ?? this.getNowSeconds()
    if (this.lastTickTime === null) {
      this.lastTickTime = now
      return 0
    }

    const rawDelta = now - this.lastTickTime
    this.lastTickTime = now

    if (rawDelta <= 0) return 0
    const deltaRealTime = Math.min(rawDelta, MAX_DELTA_SECONDS)

    if (!this.enabled || !this.playing || blockedByWaitMode) {
      return 0
    }

    const next = this.songTime + deltaRealTime * this.playbackRate
    if (next >= this.duration && this.duration > 0) {
      this.songTime = this.duration
      this.playing = false
    } else {
      this.songTime = next
    }

    return deltaRealTime
  }
}
