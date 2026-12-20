// What the main app must keep when beta test goes (ticket 2b05f3). Own helpers, so cleanup of the shared ones can't change these tests.
import { act, fireEvent, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { restartAppActor } from "./appActor"
import { DECKS } from "./data/decks"
import { SCHEDULE_ONBOARDING_STORAGE_KEY, SCHEDULE_ONBOARDING_VERSION } from "./data/scheduleOnboarding"
import { APP_RELEASE_VERSION, WHATS_NEW_STORAGE_KEY } from "./data/whatsNew"
import { renderWithRouter } from "./test/renderWithRouter"

const A1 = DECKS.find(d => d.id === "A1")!
const A1_MOVES = A1.moves.map(m => m.text)
const DEMOS = ".ct-tap-demo, .bl-train-demo"

async function tapFirst(text: string) {
  fireEvent.click((await screen.findAllByText(text))[0])
}

async function waitForReview() {
  await waitFor(() => {
    expect(document.querySelector(".ct-overlay")).toBeInTheDocument()
  })
}

async function waitForQuestion() {
  await waitFor(() => {
    expect(document.querySelector(".bl-ghost")).toBeInTheDocument()
    expect(document.querySelector(".bl-deck .ao-option:not([disabled])")).toBeInTheDocument()
  }, { timeout: 12000 })
  // The clock opens again when the timeline lands, which would undo a tap made before it.
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 50))
  })
}

async function finishA1() {
  for (const move of A1_MOVES) {
    await waitForQuestion()
    const option = [...document.querySelectorAll<HTMLButtonElement>(".bl-deck .ao-option")]
      .find(button => !button.disabled && button.textContent?.includes(move))
    expect(option).toBeTruthy()
    fireEvent.click(option!)
    await waitFor(() => {
      expect(option!.isConnected && !option!.disabled).toBe(false)
    })
  }
  await waitFor(() => {
    expect(screen.getByRole("heading", { level: 2 }).textContent).toMatch(/Perfect/)
  }, { timeout: 15000 })
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(WHATS_NEW_STORAGE_KEY, APP_RELEASE_VERSION)
  localStorage.setItem(SCHEDULE_ONBOARDING_STORAGE_KEY, SCHEDULE_ONBOARDING_VERSION)
  restartAppActor()
})

afterEach(() => {
  vi.restoreAllMocks()
  restartAppActor()
})

describe("main app: routes", () => {
  it.each([
    ["/series/A", "Warmup Trainer"],
    ["/series/H", "Warmup Trainer"],
    ["/all", "Special Flows"],
    ["/progress", "All Decks"],
    ["/A1", "Summary"],
    ["/privacy", "Privacy Policy"],
    ["/terms", "Terms of Service"],
  ])("%s renders %s", async (path, text) => {
    const { router } = await renderWithRouter(path)
    expect(router.state.location.pathname).toBe(path)
    expect(screen.getAllByText(text).length).toBeGreaterThan(0)
  })

  it("/admin renders outside the trainer", async () => {
    const { router } = await renderWithRouter("/admin")
    expect(router.state.location.pathname).toBe("/admin")
    expect(document.querySelector(".ct-overlay, .bl-overlay")).not.toBeInTheDocument()
  })

  it("/tagger opens a warmup's editor", async () => {
    const { router } = await renderWithRouter("/tagger")
    await waitFor(() => {
      expect(router.state.location.pathname).toMatch(/^\/tagger\/[^/]+\/edit$/)
    })
  })

  it.each(["/ZZZ", "/ZZZ/review", "/series/Z"])("%s leaves for the schedule", async path => {
    const { router } = await renderWithRouter(path)
    await waitFor(() => {
      expect(router.state.location.pathname).not.toBe(path)
      expect(screen.getByText("10th Planet")).toBeInTheDocument()
    })
  })

  it.each([
    ["/A1/training", "/A1"],
    ["/B3/training", "/B3"],
  ])("%s without a session goes to %s", async (path, fallback) => {
    const { router } = await renderWithRouter(path)
    expect(router.state.location.pathname).toBe(fallback)
    expect(document.querySelector(".bl-overlay")).not.toBeInTheDocument()
  })

  it("/A1/completed without a session goes to the schedule", async () => {
    const { router } = await renderWithRouter("/A1/completed")
    await waitFor(() => {
      expect(router.state.location.pathname).not.toBe("/A1/completed")
      expect(screen.getByText("10th Planet")).toBeInTheDocument()
    })
  })
})

describe("main app: first visit", () => {
  it("shows the schedule intro and walkthrough once", async () => {
    localStorage.removeItem(SCHEDULE_ONBOARDING_STORAGE_KEY)
    const first = await renderWithRouter("/series/A")
    expect(screen.getByRole("dialog", { name: "Learn the warmups" })).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "OK" }))
    for (const label of ["schedule", "review", "train"]) {
      await waitFor(() => {
        expect(document.querySelector(".bt-sched-demo")).toBeInTheDocument()
      })
      const body = label === "schedule" ? /This week at a glance/ : label === "review" ? /Watch the warmup first/ : /Test yourself move by move/
      // jsdom has no layout, so the step shows through its zone.
      const zone = label === "schedule" ? "tracker" : label
      expect(document.querySelector(`[data-beta-demo="${zone}"]`), String(body)).toBeInTheDocument()
      fireEvent.click(document.querySelector(".bt-sched-demo")!)
    }
    await waitFor(() => {
      expect(localStorage.getItem(SCHEDULE_ONBOARDING_STORAGE_KEY)).toBe(SCHEDULE_ONBOARDING_VERSION)
      expect(document.querySelector(".bt-sched-demo")).not.toBeInTheDocument()
    })

    first.unmount()
    await renderWithRouter("/series/A")
    expect(screen.queryByRole("dialog", { name: "Learn the warmups" })).not.toBeInTheDocument()
  })

  it("shows What's New until it is dismissed", async () => {
    localStorage.removeItem(WHATS_NEW_STORAGE_KEY)
    await renderWithRouter("/series/A")
    fireEvent.click(screen.getByRole("button", { name: "Got it" }))
    expect(localStorage.getItem(WHATS_NEW_STORAGE_KEY)).toBe(APP_RELEASE_VERSION)
  })
})

describe("main app: Review", () => {
  it.each(["/A1/review", "/B3/review"])("%s opens from a link and plays at once, with no demo", async path => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play")
    const { router } = await renderWithRouter(path)

    expect(router.state.location.pathname).toBe(path)
    expect(document.querySelector(".ct-overlay")).toBeInTheDocument()
    expect(document.querySelector(DEMOS)).not.toBeInTheDocument()
    expect(document.querySelector<HTMLVideoElement>("video.ct-video")!.autoplay).toBe(true)
    expect(play).toHaveBeenCalled()
    for (const name of ["Train", "Exit review", "Show moves", "Previous move", "Play or pause", "Next move"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument()
    }
  })

  it("stays open after a reload", async () => {
    const first = await renderWithRouter("/series/A")
    await tapFirst("Review")
    await waitForReview()
    first.unmount()
    restartAppActor()
    const { router } = await renderWithRouter("/A1/review")
    expect(router.state.location.pathname).toBe("/A1/review")
    expect(document.querySelector(".ct-overlay")).toBeInTheDocument()
  })

  it("shows Paused when autoplay is refused, until tapped", async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play")
      .mockRejectedValue(new DOMException("No gesture", "NotAllowedError"))
    await renderWithRouter("/A1/review")
    const button = await screen.findByRole("button", { name: "Play video" })
    expect(screen.getByText("Paused")).toBeInTheDocument()
    expect(document.querySelector(".clip-spinner")).not.toBeInTheDocument()

    play.mockResolvedValue(undefined)
    fireEvent.click(button)
    fireEvent.play(document.querySelector("video.ct-video")!)
    expect(screen.queryByText("Paused")).not.toBeInTheDocument()
  })

  it("shows Paused on a pause and hides it on play", async () => {
    await renderWithRouter("/A1/review")
    const video = document.querySelector("video.ct-video")!
    fireEvent.pause(video)
    expect(screen.getByText("Paused")).toBeInTheDocument()
    fireEvent.play(video)
    expect(screen.queryByText("Paused")).not.toBeInTheDocument()
  })

  it("closes on Escape", async () => {
    const { router } = await renderWithRouter("/series/A")
    await tapFirst("Review")
    await waitForReview()
    fireEvent.keyDown(window, { key: "Escape" })
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/series/A")
    })
  })

  it.each(["/series/A", "/all"])("✕ returns to %s", async from => {
    const { router } = await renderWithRouter(from)
    await tapFirst("Review")
    await waitForReview()
    fireEvent.click(screen.getByRole("button", { name: "Exit review" }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(from)
    })
  })
})

describe("main app: Train", () => {
  it("opens the clock and the answers at once, with no demo", async () => {
    const { router } = await renderWithRouter("/series/A")
    await tapFirst("Train")
    await waitForQuestion()
    expect(router.state.location.pathname).toBe("/A1/training")
    expect(document.querySelector(DEMOS)).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Review" })).toBeInTheDocument()
  })

  it("pauses and resumes the timer", async () => {
    await renderWithRouter("/series/A")
    await tapFirst("Train")
    await waitForQuestion()
    expect(screen.queryByText("Paused")).not.toBeInTheDocument()
    fireEvent.click(document.querySelector("video.bl-video")!)
    expect(screen.getByText("Paused")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Resume timer" }))
    expect(screen.queryByText("Paused")).not.toBeInTheDocument()
  })

  it("waits paused when the browser refuses to play a reveal", async () => {
    await renderWithRouter("/series/A")
    await tapFirst("Train")
    await waitForQuestion()
    vi.spyOn(HTMLMediaElement.prototype, "play").mockRejectedValue(new DOMException("No gesture", "NotAllowedError"))
    fireEvent.click([...document.querySelectorAll(".bl-deck .ao-option")].find(o => o.textContent?.includes(A1_MOVES[0]))!)
    expect(await screen.findByRole("button", { name: "Play video" })).toBeInTheDocument()
    expect(screen.getByText("Paused")).toBeInTheDocument()
  })

  it("closes on Escape", async () => {
    const { router } = await renderWithRouter("/series/A")
    await tapFirst("Train")
    await waitForQuestion()
    fireEvent.keyDown(window, { key: "Escape" })
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/series/A")
    })
  })

  it.each(["/series/A", "/all"])("✕ returns to %s and saves no attempt", async from => {
    const { router } = await renderWithRouter(from)
    await tapFirst("Train")
    await waitForQuestion()
    fireEvent.click(screen.getByRole("button", { name: "Exit training" }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(from)
    })
    expect(JSON.parse(localStorage.getItem("tp_progress")!).A1?.attempts ?? []).toHaveLength(0)
  })

  it("asks before leaving for Review", async () => {
    const { router } = await renderWithRouter("/series/A")
    await tapFirst("Train")
    await waitForQuestion()
    fireEvent.click(screen.getByRole("button", { name: "Review" }))
    fireEvent.click(screen.getByText("Keep training"))
    expect(router.state.location.pathname).toBe("/A1/training")
  })
})

describe("main app: Back after switches", () => {
  it.each([
    { from: "/series/A", steps: ["Review", "Train"] },
    { from: "/series/A", steps: ["Train", "Review"] },
    { from: "/series/A", steps: ["Review", "Train", "Review"] },
    { from: "/all", steps: ["Train", "Review", "Train"] },
  ])("$steps from $from, then Back", async ({ from, steps }) => {
    const { router, history } = await renderWithRouter("/progress")
    await act(async () => {
      await router.navigate({ to: from })
    })
    await tapFirst(steps[0])
    for (let i = 0; i < steps.length; i++) {
      if (steps[i] === "Review") await waitForReview()
      else await waitForQuestion()
      const next = steps[i + 1]
      if (!next) break
      fireEvent.click(screen.getByRole("button", { name: next }))
      if (next === "Review") fireEvent.click(screen.getByText("Go to review"))
    }

    await act(async () => {
      history.back()
    })
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(from)
      expect(document.querySelector(".ct-overlay, .bl-overlay")).not.toBeInTheDocument()
    })
    await act(async () => {
      history.back()
    })
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/progress")
    })
  })
})

describe("main app: progress", () => {
  it("saves a finished round, keeps it through a reload and restores it on Forward", async () => {
    const first = await renderWithRouter("/series/A")
    await tapFirst("Train")
    await finishA1()
    await waitFor(() => {
      expect(first.router.state.location.pathname).toBe("/A1/completed")
    })

    const saved = JSON.parse(localStorage.getItem("tp_progress")!)
    expect(saved.A1.attempts).toHaveLength(1)
    expect(saved.A1.bestStreak).toBe(A1_MOVES.length)

    await act(async () => {
      first.history.back()
    })
    await waitFor(() => {
      expect(first.router.state.location.pathname).toBe("/series/A")
    })
    await act(async () => {
      first.history.forward()
    })
    await waitFor(() => {
      expect(first.router.state.location.pathname).toBe("/A1/completed")
    })

    first.unmount()
    restartAppActor()
    await renderWithRouter("/series/A")
    expect(screen.getByText(`${A1_MOVES.length}/${A1_MOVES.length} moves · complete`)).toBeInTheDocument()
  }, 90000)

  it("reads progress an older version saved", async () => {
    localStorage.setItem("tp_progress", JSON.stringify({ A1: { bestStreak: 2, attempts: [] } }))
    restartAppActor()
    await renderWithRouter("/A1")
    expect(screen.getByText(`2/${A1_MOVES.length}`)).toBeInTheDocument()
  })

  it("records nothing for a Review", async () => {
    await renderWithRouter("/series/A")
    await tapFirst("Review")
    await waitForReview()
    const saved: Record<string, { bestStreak: number, attempts: unknown[] }> =
      JSON.parse(localStorage.getItem("tp_progress") ?? "{}")
    expect(Object.values(saved).filter(deck => deck.bestStreak || deck.attempts.length)).toEqual([])
  })
})
