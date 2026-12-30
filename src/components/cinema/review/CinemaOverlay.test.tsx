import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { DECKS } from "../../../data/decks"
import { MOVE_TIMESTAMPS } from "../../../data/moveTimestamps"
import { normalizePlayers } from "../../../utils/movePlayers"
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

describe("review current move", () => {
  const deck = DECKS.find(d => d.id === "A3")!
  const tagged = MOVE_TIMESTAMPS.A3.flatMap((t, i) => (t == null ? [] : [i]))
  const last = tagged[tagged.length - 1]
  let video: HTMLVideoElement

  function openReview({ paused }: { paused: boolean }) {
    const { container } = render(
      <CinemaOverlay deck={deck} videoSrc="/videos/A3.mp4" review onClose={() => {}} />,
    )
    video = container.querySelector("video")!
    let position = 0
    Object.defineProperty(video, "paused", { configurable: true, value: paused })
    Object.defineProperty(video, "currentTime", {
      configurable: true,
      get: () => position,
      // Chrome keeps whole microseconds, so most tags land just before their start.
      set: (t: number) => { position = Math.floor(t * 1e6) / 1e6 },
    })
  }

  // Label and selector queries: by role, stepping through every move takes seconds.
  function tap(label: string) {
    fireEvent.click(screen.getByLabelText(label))
  }

  function finishSeek() {
    fireEvent.timeUpdate(video)
    fireEvent.seeked(video)
    fireEvent.timeUpdate(video)
  }

  function expectMove(index: number) {
    const { text, players } = deck.moves[index]
    expect(video.currentTime).toBeCloseTo(MOVE_TIMESTAMPS.A3[index]!, 4)
    expect(document.querySelector(".ct-caption-text")).toHaveTextContent(text)
    expect([...document.querySelectorAll(".ct-partner-tag")].map(tag => tag.textContent))
      .toEqual(normalizePlayers(players).map(player => `Person ${player}`))
    expect(document.querySelector('[aria-current="step"]')).toHaveAttribute("aria-label", `Move ${index + 1}`)
    expect(document.querySelectorAll(".ct-progress-seg--filled")).toHaveLength(tagged.indexOf(index) + 1)
  }

  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each([{ paused: true }, { paused: false }])("follows every step forward and back (paused: $paused)", ({ paused }) => {
    openReview({ paused })
    for (const index of [...tagged.slice(1), last]) {
      tap("Next move")
      finishSeek()
      expectMove(index)
    }
    for (const index of [...tagged.slice(0, -1).reverse(), tagged[0]]) {
      tap("Previous move")
      finishSeek()
      expectMove(index)
    }
  })

  it("follows a move picked in the sequence sheet", () => {
    openReview({ paused: true })
    fireEvent.click(screen.getByText("Show moves"))
    const rows = screen.getByLabelText("Move sequence").querySelectorAll(".move-label-btn")
    for (const index of [last, tagged[1], tagged[0]]) {
      fireEvent.click(rows[tagged.indexOf(index)])
      finishSeek()
      expectMove(index)
    }
  })

  it("steps once per tap when taps come before the seek lands", () => {
    openReview({ paused: true })
    tap("Next move")
    tap("Next move")
    tap("Next move")
    expectMove(tagged[3])
    finishSeek()
    expectMove(tagged[3])
  })
})
