import { describe, expect, it } from "vitest"
import { act, render, screen } from "@testing-library/react"
import { useAwaitingVideoFrame } from "./useAwaitingVideoFrame"
import { VideoFrameCover } from "./VideoFrameCover"

type VideoState = { paused: boolean, readyState: number, currentTime?: number }

/** A video that never presents another frame, as when autoplay is refused. */
function videoWithoutNewFrames({ paused, readyState, currentTime = 0 }: VideoState) {
  const video = document.createElement("video")
  const state = { paused, readyState }
  Object.defineProperties(video, {
    paused: { get: () => state.paused },
    readyState: { get: () => state.readyState },
    seeking: { value: false },
    currentTime: { value: currentTime },
    requestVideoFrameCallback: { value: () => 1 },
    cancelVideoFrameCallback: { value: () => {} },
  })
  return { video, state }
}

function Cover({ video }: { video: HTMLVideoElement }) {
  const awaiting = useAwaitingVideoFrame(video, 0, "open")
  return <VideoFrameCover show={awaiting} src={null} />
}

function spinner() {
  return screen.queryByRole("status", { name: "Loading video" })
}

describe("video frame cover", () => {
  it("clears when the video is already ready and paused", () => {
    const { video } = videoWithoutNewFrames({ paused: true, readyState: 4 })
    render(<Cover video={video} />)

    expect(spinner()).not.toBeInTheDocument()
  })

  it("clears when a paused video becomes ready", () => {
    const { video, state } = videoWithoutNewFrames({ paused: true, readyState: 1 })
    render(<Cover video={video} />)
    expect(spinner()).toBeInTheDocument()

    act(() => {
      state.readyState = 4
      video.dispatchEvent(new Event("canplay"))
    })

    expect(spinner()).not.toBeInTheDocument()
  })

  it("stays while a playing video has not presented a frame", () => {
    const { video } = videoWithoutNewFrames({ paused: false, readyState: 4 })
    render(<Cover video={video} />)

    expect(spinner()).toBeInTheDocument()
  })

  it("stays while a paused video shows a different moment", () => {
    const { video } = videoWithoutNewFrames({ paused: true, readyState: 4, currentTime: 5 })
    render(<Cover video={video} />)

    expect(spinner()).toBeInTheDocument()
  })
})
