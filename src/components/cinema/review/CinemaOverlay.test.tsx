import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { DECKS } from "../../../data/decks"
import CinemaOverlay from "./CinemaOverlay"

function renderReview() {
  const deck = DECKS.find(d => d.id === "A1")!
  const { container } = render(
    <CinemaOverlay deck={deck} videoSrc="/videos/A1.mp4" review onClose={() => {}} />,
  )
  return container.querySelector("video")!
}

function playButton() {
  return screen.queryByRole("button", { name: "Play video" })
}

describe("review paused state", () => {
  let play: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined)
  })

  afterEach(() => {
    play.mockRestore()
  })

  it("waits paused when autoplay is refused, and plays on a tap", async () => {
    play.mockRejectedValue(new DOMException("No gesture", "NotAllowedError"))
    const video = renderReview()

    expect(await screen.findByText("Paused")).toBeInTheDocument()
    expect(screen.queryByRole("status", { name: "Loading video" })).not.toBeInTheDocument()

    play.mockResolvedValue(undefined)
    play.mockClear()
    fireEvent.click(playButton()!)
    expect(play).toHaveBeenCalled()
    fireEvent.play(video)

    expect(playButton()).not.toBeInTheDocument()
  })

  it("stays paused through a seek and clears as soon as it plays", () => {
    const video = renderReview()

    fireEvent.pause(video)
    expect(playButton()).toBeInTheDocument()

    fireEvent.seeking(video)
    expect(playButton()).toBeInTheDocument()
    fireEvent.seeked(video)
    expect(playButton()).toBeInTheDocument()

    fireEvent.play(video)
    expect(playButton()).not.toBeInTheDocument()
  })

  it("does not show paused while loading or seeking during playback", async () => {
    play.mockReturnValue(new Promise<void>(() => {}))
    const video = renderReview()
    await act(async () => {})

    fireEvent.loadedData(video)
    fireEvent.seeking(video)
    fireEvent.waiting(video)

    expect(playButton()).not.toBeInTheDocument()
  })

  it("shows Play again, not paused, when the clip ends", () => {
    const video = renderReview()
    Object.defineProperty(video, "ended", { configurable: true, value: true })

    fireEvent.pause(video)
    expect(playButton()).not.toBeInTheDocument()
    fireEvent.ended(video)

    expect(screen.getByRole("button", { name: "Play again" })).toBeInTheDocument()
    expect(playButton()).not.toBeInTheDocument()
  })
})
