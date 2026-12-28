interface ActiveVoice {
  osc: OscillatorNode
  gain: GainNode
}

function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

/**
 * Optional local Web Audio API synth for previewing notes when no Yamaha P-145
 * sound output is connected. Muted by default per project spec.
 */
export class AudioPreviewEngine {
  private ctx: AudioContext | null = null
  private voices = new Map<number, ActiveVoice>()
  public enabled = false

  public ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtor) return null
      this.ctx = new AudioCtor()
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    return this.ctx
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled
    if (enabled) {
      this.ensureContext()
    } else {
      this.stopAll()
    }
  }

  public noteOn(midi: number, velocity = 84): void {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx) return

    this.noteOff(midi)

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const normVel = Math.max(0.08, Math.min(velocity / 127, 1))

    osc.type = 'triangle'
    osc.frequency.setValueAtTime(midiToFrequency(midi), ctx.currentTime)

    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(normVel * 0.16, ctx.currentTime + 0.012)
    gain.gain.exponentialRampToValueAtTime(normVel * 0.07, ctx.currentTime + 0.25)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()

    this.voices.set(midi, { osc, gain })
  }

  public noteOff(midi: number): void {
    const voice = this.voices.get(midi)
    if (!voice || !this.ctx) return

    const now = this.ctx.currentTime
    try {
      voice.gain.gain.cancelScheduledValues(now)
      voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), now)
      voice.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14)
      voice.osc.stop(now + 0.16)
    } catch {
      // Oscillator already stopped
    }

    this.voices.delete(midi)
  }

  public stopAll(): void {
    for (const midi of Array.from(this.voices.keys())) {
      this.noteOff(midi)
    }
  }
}
