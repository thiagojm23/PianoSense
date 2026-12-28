import { describe, expect, it } from 'vitest'
import { Clock, MAX_DELTA_SECONDS } from '../Clock'

describe('Clock', () => {
  it('advances songTime scaled by playbackRate when enabled and playing', () => {
    let now = 10
    const clock = new Clock({
      getAudioTime: () => now,
      getPerformanceTime: () => now,
    })
    clock.setDuration(60)
    clock.setPlaying(true)
    clock.setPlaybackRate(1.5)
    clock.tick(now)

    now = 10.05
    clock.tick(now)
    expect(clock.songTime).toBeCloseTo(0.075, 5)
  })

  it('clamps deltaRealTime to MAX_DELTA_SECONDS to avoid tab-switch jumps', () => {
    let now = 0
    const clock = new Clock({
      getAudioTime: () => now,
      getPerformanceTime: () => now,
    })
    clock.setDuration(60)
    clock.setPlaying(true)
    clock.tick(now)

    now = 5.0
    clock.tick(now)
    expect(clock.songTime).toBeCloseTo(MAX_DELTA_SECONDS, 5)
  })

  it('stops advancing when clock is disabled or blocked by Wait Mode', () => {
    let now = 0
    const clock = new Clock({
      getAudioTime: () => now,
      getPerformanceTime: () => now,
    })
    clock.setDuration(60)
    clock.setPlaying(true)
    clock.tick(now)

    clock.setEnabled(false)
    now = 0.05
    clock.tick(now)
    expect(clock.songTime).toBe(0)

    clock.setEnabled(true)
    now = 0.1
    clock.tick(now, true)
    expect(clock.songTime).toBe(0)
  })

  it('clamps seekTo and seekBy within [0, duration]', () => {
    const clock = new Clock()
    clock.setDuration(30)
    expect(clock.seekTo(-10)).toBe(0)
    expect(clock.seekTo(45)).toBe(30)
    expect(clock.seekBy(-5)).toBe(25)
    expect(clock.seekBy(10)).toBe(30)
  })
})
