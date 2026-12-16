import { act, renderHook } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { useSegmentPlayer } from "./useSegmentPlayer"

function fakeVideo(): HTMLVideoElement {
  let currentTime = 0
  let paused = true
  let playbackRate = 1
  return {
    get currentTime() {
      return currentTime
    },
    set currentTime(value: number) {
      currentTime = value
    },
    get paused() {
      return paused
    },
    get playbackRate() {
      return playbackRate
    },
    set playbackRate(value: number) {
      playbackRate = value
    },
    get ended() {
      return false
    },
    pause() {
      paused = true
    },
    play() {
      paused = false
      return Promise.resolve()
    },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  } as unknown as HTMLVideoElement
}

describe("useSegmentPlayer", () => {
  it("pauses and resumes an active reveal segment", () => {
    const video = fakeVideo()
    const onEnd = vi.fn()
    const { result } = renderHook(() => useSegmentPlayer(video))

    act(() => {
      result.current.play({ from: 0, to: 10 }, { onEnd })
    })

    expect(result.current.segmentActive).toBe(true)
    expect(result.current.segmentPaused).toBe(false)

    act(() => {
      video.currentTime = 4
      expect(result.current.togglePlayback()).toBe(true)
    })

    expect(video.paused).toBe(true)
    expect(result.current.segmentPaused).toBe(true)

    act(() => {
      expect(result.current.togglePlayback()).toBe(true)
    })

    expect(video.paused).toBe(false)
    expect(result.current.segmentPaused).toBe(false)
    expect(onEnd).not.toHaveBeenCalled()
  })

  it("reports a pause from the browser during a reveal", () => {
    const video = document.createElement("video")
    let paused = false
    Object.defineProperties(video, {
      paused: { get: () => paused },
      play: { value: () => Promise.resolve() },
      pause: { value: () => {} },
      currentTime: { value: 1, writable: true },
    })
    const { result } = renderHook(() => useSegmentPlayer(video))

    act(() => {
      result.current.play({ from: 1, to: 10 })
    })
    act(() => {
      paused = true
      video.dispatchEvent(new Event("pause"))
    })
    expect(result.current.segmentPaused).toBe(true)

    act(() => {
      paused = false
      video.dispatchEvent(new Event("play"))
    })
    expect(result.current.segmentPaused).toBe(false)
  })

  it("does not report the quiz's own hold as paused", () => {
    const video = document.createElement("video")
    Object.defineProperties(video, {
      paused: { value: true },
      pause: { value: () => {} },
      currentTime: { value: 0, writable: true },
    })
    const { result } = renderHook(() => useSegmentPlayer(video))

    act(() => {
      result.current.hold(5)
      video.dispatchEvent(new Event("pause"))
    })

    expect(result.current.segmentPaused).toBe(false)
  })

  it("waits paused when the browser refuses to play a reveal", async () => {
    const video = fakeVideo()
    video.play = () => Promise.reject(new DOMException("No gesture", "NotAllowedError"))
    const onEnd = vi.fn()
    const { result } = renderHook(() => useSegmentPlayer(video))

    await act(async () => {
      result.current.play({ from: 0, to: 10 }, { onEnd })
    })

    expect(result.current.segmentPaused).toBe(true)
    expect(onEnd).not.toHaveBeenCalled()
  })

  it("finishes immediately when the video source is unavailable", () => {
    const video = fakeVideo()
    Object.defineProperty(video, "error", { get: () => ({ code: 4 }) })
    const onEnd = vi.fn()
    const { result } = renderHook(() => useSegmentPlayer(video))

    act(() => {
      result.current.play({ from: 0, to: 10 }, { onEnd })
    })

    expect(onEnd).toHaveBeenCalledTimes(1)
    expect(result.current.segmentActive).toBe(false)
  })
})
