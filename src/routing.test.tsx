import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { act, screen, fireEvent, waitFor, within } from "@testing-library/react"
import { DECKS } from "./data/decks"
import { APP_RELEASE_VERSION, WHATS_NEW_STORAGE_KEY } from "./data/whatsNew"
import { SCHEDULE_ONBOARDING_STORAGE_KEY, SCHEDULE_ONBOARDING_VERSION } from "./data/scheduleOnboarding"
import { restartAppActor } from "./appActor"
import { renderWithRouter } from "./test/renderWithRouter"
import {
  answerDeckMoves,
  clickOptionWithText,
  dismissScheduleOnboarding,
  startFirstDeck,
  HOME_ALL,
  HOME_SERIES_A,
} from "./test/trainingHelpers"
import { waitForCinematicOptions } from "./test/cinematicTrainingHelpers"
import { getWeekNumber } from "./data/warmupSchedule"
import { defaultWeekSeriesLetter } from "./utils/seriesRoute"

const A1_MOVES = DECKS.find(d => d.id === "A1")!.moves.map(m => m.text)

function watchForText(text: string) {
  let seen = document.body.textContent?.includes(text) ?? false
  const observer = new MutationObserver(() => {
    if (document.body.textContent?.includes(text)) {
      seen = true
    }
  })
  observer.observe(document.body, { childList: true, characterData: true, subtree: true })

  return {
    disconnect: () => observer.disconnect(),
    wasSeen: () => seen,
  }
}

describe("routing", () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem(WHATS_NEW_STORAGE_KEY, APP_RELEASE_VERSION)
    localStorage.setItem(SCHEDULE_ONBOARDING_STORAGE_KEY, SCHEDULE_ONBOARDING_VERSION)
    restartAppActor()
  })

  afterEach(() => {
    restartAppActor()
  })

  it.each([
    { path: "/privacy", title: "Privacy Policy", detail: "Google Analytics 4" },
    { path: "/privacy/", title: "Privacy Policy", detail: "Google Analytics 4" },
    { path: "/terms", title: "Terms of Service", detail: "carry a risk of injury" },
    { path: "/terms/", title: "Terms of Service", detail: "carry a risk of injury" },
  ])("renders the $title page and shared legal links", async ({ path, title, detail }) => {
    await renderWithRouter(path)

    expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument()
    expect(screen.getByText(new RegExp(detail, "i"))).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy")
    expect(screen.getByRole("link", { name: "Terms of Service" })).toHaveAttribute("href", "/terms")
  })

  it("links Latest Updates to the site root from a nested page", async () => {
    localStorage.removeItem(WHATS_NEW_STORAGE_KEY)
    await renderWithRouter(HOME_SERIES_A)

    const links = screen.getAllByRole("link", { name: /latest updates/i })
    expect(links.map(link => link.getAttribute("href"))).toEqual(["/updates.html", "/updates.html"])
  })

  it("renders all-deck progress at /progress", async () => {
    await renderWithRouter("/progress")
    expect(screen.getByText("Progress")).toBeInTheDocument()
    expect(screen.getByText("Overall")).toBeInTheDocument()
    expect(screen.getByText("All Decks")).toBeInTheDocument()
  })

  it("renders single-deck progress at /A1/", async () => {
    await renderWithRouter("/A1/")
    expect(screen.getByText("Progress")).toBeInTheDocument()
    expect(screen.getByText("Kneeling")).toBeInTheDocument()
    expect(screen.getByText("Summary")).toBeInTheDocument()
  })

  it("navigates to training URL when Train is clicked", async () => {
    const { router } = await renderWithRouter(HOME_SERIES_A)
    await startFirstDeck()
    expect(router.state.location.pathname).toBe("/A1/training")
    expect(document.querySelector(".bl-overlay")).toBeTruthy()
    expect(document.querySelector(".bl-deck .ao-option")).toBeTruthy()
  })

  it("shows paused in training only when the timer is paused, not on the question's freeze", async () => {
    await renderWithRouter(HOME_SERIES_A)
    await startFirstDeck()
    expect(screen.queryByText("Paused")).not.toBeInTheDocument()

    fireEvent.click(document.querySelector("video.bl-video")!)
    expect(screen.getByText("Paused")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Resume timer" }))
    expect(screen.queryByText("Paused")).not.toBeInTheDocument()
  })

  it("returns to the rest day after opening another day on the schedule", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date(2026, 7, 29))
    try {
      const { router } = await renderWithRouter("/")
      expect(router.state.location.pathname).toBe("/")
      expect(screen.getByText(/No scheduled warmup/)).toBeInTheDocument()
      expect(screen.getByRole("button", { name: "Sat rest" })).toBeEnabled()

      fireEvent.click(screen.getByRole("button", { name: "Fri rest" }))
      expect(router.state.location.pathname).toBe("/")
      expect(screen.getByText(/No scheduled warmup/)).toBeInTheDocument()

      fireEvent.click(screen.getByRole("button", { name: "Mon H3" }))
      await waitFor(() => {
        expect(router.state.location.pathname).toBe("/series/H")
      })
      expect(screen.getByText(/Series H/)).toBeInTheDocument()

      fireEvent.click(screen.getByRole("button", { name: "Sat rest" }))
      await waitFor(() => {
        expect(router.state.location.pathname).toBe("/")
      })
      expect(screen.getByText(/No scheduled warmup/)).toBeInTheDocument()
      expect(screen.queryByText(/Series H/)).not.toBeInTheDocument()

      vi.setSystemTime(new Date(2026, 7, 26))
      await act(async () => {
        await router.navigate({ to: "/" })
      })
      await waitFor(() => {
        expect(router.state.location.pathname).toBe("/series/F")
      })
      fireEvent.click(screen.getByRole("button", { name: "Mon H3" }))
      await waitFor(() => {
        expect(router.state.location.pathname).toBe("/series/H")
      })
      fireEvent.click(screen.getByRole("button", { name: "Fri rest" }))
      await waitFor(() => {
        expect(router.state.location.pathname).toBe("/series/F")
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it("navigates to /progress when Stats is clicked", async () => {
    const { router } = await renderWithRouter(HOME_SERIES_A)
    fireEvent.click(screen.getByText("Stats"))
    await screen.findByText("All Decks")
    expect(router.state.location.pathname).toBe("/progress")
  })

  it("navigates to completed URL after finishing a deck", async () => {
    const { router } = await renderWithRouter(HOME_SERIES_A)
    await startFirstDeck()
    await answerDeckMoves(A1_MOVES)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/A1/completed")
      expect(screen.getByRole("heading", { level: 2 }).textContent).toMatch(/Perfect/)
    }, { timeout: 15000 })
  }, 60000)

  it("browser back from training after one answer returns home immediately", async () => {
    const { router, history } = await renderWithRouter(HOME_SERIES_A)
    await startFirstDeck()
    await clickOptionWithText(A1_MOVES[0])
    const homeScreen = watchForText("10th Planet")

    try {
      await act(async () => {
        history.back()
      })
      await waitFor(() => {
        expect(router.state.location.pathname).toBe("/series/A")
        expect(screen.getByText("10th Planet")).toBeInTheDocument()
        expect(screen.queryByText(/Leave this test/i)).not.toBeInTheDocument()
      })
      expect(homeScreen.wasSeen()).toBe(true)
    } finally {
      homeScreen.disconnect()
    }

    const saved = JSON.parse(localStorage.getItem("tp_progress")!)
    expect(saved.A1.attempts).toHaveLength(0)
  })

  it("allows router navigation away from active training without a prompt", async () => {
    const { router } = await renderWithRouter(HOME_SERIES_A)
    await startFirstDeck()
    await clickOptionWithText(A1_MOVES[0])

    await act(async () => {
      await router.navigate({ to: "/series/$letter", params: { letter: "A" } })
    })

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/series/A")
      expect(screen.getByText("10th Planet")).toBeInTheDocument()
      expect(screen.queryByText(/Leave this test/i)).not.toBeInTheDocument()
    })
  })

  it("in-screen back leaves training immediately", async () => {
    const { router } = await renderWithRouter(HOME_SERIES_A)
    await startFirstDeck()

    fireEvent.click(screen.getByRole("button", { name: "Exit training" }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/series/A")
      expect(screen.getByText("10th Planet")).toBeInTheDocument()
      expect(screen.queryByText(/Leave this test/i)).not.toBeInTheDocument()
    })
  })

  it("in-screen back from /all training returns to /all", async () => {
    const { router } = await renderWithRouter(HOME_ALL)
    await dismissScheduleOnboarding()
    const trainButtons = await screen.findAllByText("Train")
    fireEvent.click(trainButtons[0])
    await waitForCinematicOptions()

    fireEvent.click(screen.getByRole("button", { name: "Exit training" }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/all")
      expect(screen.getByText("10th Planet")).toBeInTheDocument()
    })
  })

  it("in-screen back from /all review returns to /all", async () => {
    const { router } = await renderWithRouter(HOME_ALL)
    await dismissScheduleOnboarding()
    const reviewButtons = await screen.findAllByText("Review")
    fireEvent.click(reviewButtons[0])
    await waitFor(() => {
      expect(router.state.location.pathname).toMatch(/\/review$/)
    })

    fireEvent.click(screen.getByRole("button", { name: "Exit review" }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/all")
      expect(screen.getByText("10th Planet")).toBeInTheDocument()
    })
  })

  it("shows an untagged deck for review and disables Train", async () => {
    const { router } = await renderWithRouter(HOME_ALL)
    await dismissScheduleOnboarding()
    const row = (await screen.findByText("D1")).closest("tr")!
    expect(within(row).getByRole("button", { name: "Review" })).toBeEnabled()
    expect(within(row).getByRole("button", { name: "Train" })).toBeDisabled()

    fireEvent.click(within(row).getByRole("button", { name: "Review" }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/D1/review")
    })
    expect(screen.getByRole("button", { name: "Train" })).toBeDisabled()
    expect(document.querySelector("video")?.getAttribute("src")).toBe("/videos/D1.mp4")
  })

  it("navigates to review URL when Review is clicked", async () => {
    const { router } = await renderWithRouter(HOME_SERIES_A)
    const reviewButtons = await screen.findAllByText("Review")
    fireEvent.click(reviewButtons[0])

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/A1/review")
    })
    expect(document.querySelector(".ct-overlay")).toBeTruthy()
    expect(screen.getByText("Kneeling")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Train" })).toBeInTheDocument()
  })

  it("confirms before switching from training to review and resets quiz progress", async () => {
    const { router } = await renderWithRouter(HOME_SERIES_A)
    await startFirstDeck()
    await clickOptionWithText(A1_MOVES[0])

    fireEvent.click(screen.getByRole("button", { name: "Review" }))
    expect(screen.getByText(/Switch to review/i)).toBeInTheDocument()

    fireEvent.click(screen.getByText("Keep training"))
    expect(screen.queryByText(/Switch to review/i)).not.toBeInTheDocument()
    expect(document.querySelector(".bl-overlay")).toBeTruthy()
    expect(router.state.location.pathname).toBe("/A1/training")

    fireEvent.click(screen.getByRole("button", { name: "Review" }))
    fireEvent.click(screen.getByText("Go to review"))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/A1/review")
    })
    expect(document.querySelector(".ct-overlay")).toBeTruthy()
    expect(screen.getByText("Kneeling")).toBeInTheDocument()
  })

  it("switches from review to train without a confirm dialog", async () => {
    const { router } = await renderWithRouter(HOME_SERIES_A)
    const reviewButtons = await screen.findAllByText("Review")
    fireEvent.click(reviewButtons[0])
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/A1/review")
    })

    fireEvent.click(screen.getByRole("button", { name: "Train" }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/A1/training")
    })
    expect(document.querySelector(".bl-overlay")).toBeTruthy()
    expect(screen.queryByText(/Switch to review/i)).not.toBeInTheDocument()
  })

  it("returns home from review via Back", async () => {
    const { router } = await renderWithRouter(HOME_SERIES_A)
    const reviewButtons = await screen.findAllByText("Review")
    fireEvent.click(reviewButtons[0])
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/A1/review")
    })

    fireEvent.click(screen.getByRole("button", { name: "Exit review" }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/series/A")
      expect(screen.getByText("10th Planet")).toBeInTheDocument()
    })
  })

  it.each([
    { from: HOME_SERIES_A, first: "Review", switches: ["Train"] },
    { from: HOME_SERIES_A, first: "Train", switches: ["Review"] },
    { from: HOME_SERIES_A, first: "Review", switches: ["Train", "Review"] },
    { from: HOME_ALL, first: "Train", switches: ["Review", "Train"] },
  ])("browser back after $first and switches to $switches returns to $from", async ({ from, first, switches }) => {
    const { router, history } = await renderWithRouter("/progress")
    await act(async () => {
      await router.navigate({ to: from })
    })
    await dismissScheduleOnboarding()
    fireEvent.click((await screen.findAllByText(first))[0])
    if (first === "Train") await waitForCinematicOptions()

    for (const mode of switches) {
      if (mode === "Train") {
        fireEvent.click(await screen.findByRole("button", { name: "Train" }))
        await waitForCinematicOptions()
      } else {
        fireEvent.click(await screen.findByRole("button", { name: "Review" }, { timeout: 15000 }))
        fireEvent.click(screen.getByText("Go to review"))
        await waitFor(() => {
          expect(document.querySelector(".ct-overlay")).toBeInTheDocument()
        })
      }
    }

    await act(async () => {
      history.back()
    })
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(from)
      expect(document.querySelector(".ct-overlay, .bl-overlay")).not.toBeInTheDocument()
      expect(screen.getAllByText("Train").length).toBeGreaterThan(0)
    })

    // A stale step that redirects to the same menu only shows on the next Back.
    await act(async () => {
      history.back()
    })
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/progress")
    })
  }, 60000)

  it.each(["/A1/review", "/B3/review"])("opens %s directly without writing progress", async path => {
    const savedProgress = localStorage.getItem("tp_progress")
    const { router } = await renderWithRouter(path)

    expect(router.state.location.pathname).toBe(path)
    expect(document.querySelector(".ct-overlay")).toBeInTheDocument()
    expect(localStorage.getItem("tp_progress")).toBe(savedProgress)
  })

  it.each([
    { from: HOME_SERIES_A, path: "/A1/review" },
    { from: "/series/B", path: "/B1/review" },
  ])("stays on $path after a reload", async ({ from, path }) => {
    const { router, unmount } = await renderWithRouter(from)
    await dismissScheduleOnboarding()
    fireEvent.click((await screen.findAllByText("Review"))[0])
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(path)
    })

    unmount()
    restartAppActor()
    const reloaded = await renderWithRouter(path)

    expect(reloaded.router.state.location.pathname).toBe(path)
    expect(document.querySelector(".ct-overlay")).toBeInTheDocument()
  })

  it.each([
    { path: "/A1/training", fallback: "/A1" },
    { path: "/B3/training", fallback: "/B3" },
  ])("redirects direct $path visits without a session", async ({ path, fallback }) => {
    const { router } = await renderWithRouter(path)

    expect(router.state.location.pathname).toBe(fallback)
    expect(document.querySelector(".bl-overlay")).not.toBeInTheDocument()
  })

  it("keeps completed results when going back from a train started in review and forward again", async () => {
    const { router, history } = await renderWithRouter(HOME_SERIES_A)
    await dismissScheduleOnboarding()
    fireEvent.click((await screen.findAllByText("Review"))[0])
    fireEvent.click(await screen.findByRole("button", { name: "Train" }))
    await waitForCinematicOptions()
    await answerDeckMoves(A1_MOVES)
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/A1/completed")
    }, { timeout: 15000 })

    await act(async () => {
      history.back()
    })
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/series/A")
      expect(document.querySelector(".ct-overlay")).not.toBeInTheDocument()
    })

    await act(async () => {
      history.forward()
    })
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/A1/completed")
      expect(screen.getByRole("heading", { level: 2 }).textContent).toMatch(/Perfect/)
    }, { timeout: 15000 })
  }, 60000)

  it("browser back from completed returns home, not training", async () => {
    const { router, history } = await renderWithRouter(HOME_SERIES_A)
    await startFirstDeck()
    await answerDeckMoves(A1_MOVES)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/A1/completed")
    }, { timeout: 15000 })

    await act(async () => {
      history.back()
    })

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/series/A")
      expect(screen.getByText("10th Planet")).toBeInTheDocument()
      expect(document.querySelector(".bl-overlay")).toBeFalsy()
    })
  }, 60000)

  it("browser back from deck progress entered via completion returns to completed results", async () => {
    const { router, history } = await renderWithRouter(HOME_SERIES_A)
    await startFirstDeck()
    await answerDeckMoves(A1_MOVES)

    await waitFor(() => {
      expect(screen.getByText("Progress history")).toBeInTheDocument()
    }, { timeout: 15000 })

    fireEvent.click(screen.getByText("Progress history"))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/A1")
      expect(screen.getByText("Summary")).toBeInTheDocument()
    })

    await act(async () => {
      history.back()
    })

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/A1/completed")
      expect(screen.getByRole("heading", { level: 2 }).textContent).toMatch(/Perfect/)
    }, { timeout: 15000 })
  }, 60000)

  it("browser forward from home returns to completed results after backing out of completion", async () => {
    const { router, history } = await renderWithRouter(HOME_SERIES_A)
    await startFirstDeck()
    await answerDeckMoves(A1_MOVES)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/A1/completed")
    }, { timeout: 15000 })

    await act(async () => {
      history.back()
    })

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/series/A")
      expect(screen.getByText("10th Planet")).toBeInTheDocument()
    })

    await act(async () => {
      history.forward()
    })

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/A1/completed")
      expect(screen.getByRole("heading", { level: 2 }).textContent).toMatch(/Perfect/)
    }, { timeout: 15000 })
  }, 60000)

  it("redirects direct completed URL visits to home without an active completed session", async () => {
    const { router } = await renderWithRouter("/A1/completed")

    await waitFor(() => {
      const letter = defaultWeekSeriesLetter()
      expect(router.state.location.pathname).toBe(letter ? `/series/${letter}` : "/")
      expect(screen.getByText("10th Planet")).toBeInTheDocument()
      expect(screen.queryByRole("heading", { level: 2, name: /Perfect|Complete/ })).not.toBeInTheDocument()
    })
  })

  it("navigates home to the completed deck series section", async () => {
    const { router } = await renderWithRouter(HOME_SERIES_A)
    await startFirstDeck()
    await answerDeckMoves(A1_MOVES)

    await waitFor(() => {
      expect(screen.getByText(/← Home/)).toBeInTheDocument()
    }, { timeout: 15000 })

    fireEvent.click(screen.getByText(/← Home/))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/series/A")
      expect(screen.getByText("10th Planet")).toBeInTheDocument()
    })
  }, 60000)

  it("navigates to deck progress when Progress history is clicked from completion", async () => {
    const { router } = await renderWithRouter(HOME_SERIES_A)
    await startFirstDeck()
    await answerDeckMoves(A1_MOVES)

    await waitFor(() => {
      expect(screen.getByText("Progress history")).toBeInTheDocument()
    }, { timeout: 15000 })

    fireEvent.click(screen.getByText("Progress history"))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/A1")
      expect(screen.getByText("Summary")).toBeInTheDocument()
    })
  }, 60000)

  it("shows Special Flows on /all from the catalog fixture", async () => {
    await renderWithRouter(HOME_ALL)
    expect(await screen.findByText("Special Flows")).toBeInTheDocument()
    expect(screen.getByText("Attack Series")).toBeInTheDocument()
    expect(screen.queryByText("Named Flows")).not.toBeInTheDocument()
  })

  it("edits a warmup title and adds a section on the catalog mock", async () => {
    type Warmup = { id: string; sectionId: string; title: string; link: null; note: string; moves: [] }
    type Section = { id: string; name: string }
    let sections: Section[] = [
      { id: "A", name: "Granbys" },
      { id: "B", name: "Sit-Ups & Takedowns" },
    ]
    let warmups: Warmup[] = [
      { id: "A1", sectionId: "A", title: "Kneeling", link: null, note: "", moves: [] },
    ]
    const payload = () => ({ sections, warmups })
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? "GET"
      const body = init?.body ? JSON.parse(String(init.body)) as { id?: string; name?: string; title?: string; sectionId?: string } : {}
      if (url.endsWith("/api/catalog") && method === "GET") {
        return new Response(JSON.stringify(payload()), { status: 200 })
      }
      if (url.endsWith("/api/catalog/sections") && method === "POST") {
        sections = [...sections, { id: String(body.id).toUpperCase(), name: body.name ?? "" }]
        return new Response(JSON.stringify(payload()), { status: 200 })
      }
      if (url.includes("/api/catalog/warmups/") && method === "PATCH") {
        const id = decodeURIComponent(url.split("/").pop() ?? "")
        warmups = warmups.map(warmup => warmup.id === id
          ? { ...warmup, title: body.title ?? warmup.title, sectionId: body.sectionId ?? warmup.sectionId }
          : warmup)
        return new Response(JSON.stringify(payload()), { status: 200 })
      }
      if (url.endsWith("/api/catalog/warmups") && method === "POST") {
        const sectionId = body.sectionId ?? "A"
        warmups = [...warmups, {
          id: `${sectionId}1`,
          sectionId,
          title: body.title ?? "",
          link: null,
          note: "",
          moves: [],
        }]
        return new Response(JSON.stringify(payload()), { status: 200 })
      }
      return new Response(JSON.stringify({ error: "not found" }), { status: 404 })
    }))

    try {
      await renderWithRouter("/admin")

      await screen.findByRole("heading", { name: "Warmups" })
      fireEvent.click(screen.getByRole("button", { name: "Kneeling" }))

      const title = await screen.findByLabelText("A1 title")
      fireEvent.change(title, { target: { value: "Kneeling Roll" } })
      fireEvent.change(screen.getByLabelText("A1 section"), { target: { value: "B" } })
      fireEvent.click(screen.getByRole("button", { name: "Update" }))

      const row = await screen.findByRole("row", { name: /Kneeling Roll/ })
      expect(row).toHaveTextContent("Sit-Ups & Takedowns")
      expect(row).toHaveTextContent("A1")

      fireEvent.click(screen.getByRole("button", { name: "Sections" }))
      fireEvent.change(screen.getByLabelText("New section id"), { target: { value: "I" } })
      fireEvent.change(screen.getByLabelText("New section name"), { target: { value: "Rubber Guard" } })
      fireEvent.click(screen.getByRole("button", { name: "Add section" }))
      expect(await screen.findByLabelText("Section I name")).toHaveValue("Rubber Guard")

      fireEvent.click(screen.getByRole("button", { name: "Add New" }))
      fireEvent.change(await screen.findByLabelText("New entry title"), { target: { value: "New Wave" } })
      fireEvent.change(screen.getByLabelText("Section"), { target: { value: "I" } })
      fireEvent.click(screen.getByRole("button", { name: "Publish" }))

      const created = await screen.findByRole("row", { name: /New Wave/ })
      expect(created).toHaveTextContent("I1")
      expect(created).toHaveTextContent("Rubber Guard")
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("shows the tagger sign-in screen when there is no usable token", async () => {
    const payload = btoa(JSON.stringify({ email: "a@b.c", exp: Date.now() - 1000 }))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "")
    localStorage.setItem("tp_admin_token", `${payload}.sig`)

    await renderWithRouter("/tagger/C4/edit")

    expect(await screen.findByRole("heading", { name: "Video Tagger" })).toBeInTheDocument()
    const link = screen.getByRole("link", { name: "Sign in with Google" })
    expect(link.getAttribute("href") ?? "").toContain("/auth/google")
    expect(localStorage.getItem("tp_admin_token")).toBeNull()
  })

  it("uses a separate app surface for tagger routes", async () => {
    await renderWithRouter("/tagger/A1/edit")

    expect(await screen.findByRole("heading", { name: "Video Tagger" })).toBeInTheDocument()
    expect(document.querySelector(".app-device-stage")).toHaveAttribute("data-app-surface", "tagger")
  })

  it("redirects /tagger to the first video warmup in edit mode", async () => {
    localStorage.setItem("tp_admin_token", "test.token")
    const { router } = await renderWithRouter("/tagger")

    await screen.findByRole("heading", { name: "Video Tagger" })
    expect(router.state.location.pathname).toBe("/tagger/A1/edit")
  })

  it("navigates tagger tabs and warmup via URL", async () => {
    localStorage.setItem("tp_admin_token", "test.token")
    const { router } = await renderWithRouter("/tagger/A1/edit")

    await screen.findByRole("heading", { name: "Video Tagger" })

    fireEvent.click(screen.getByRole("button", { name: "Train" }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/tagger/A1/train")
    })

    fireEvent.click(screen.getByRole("button", { name: "Edit" }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/tagger/A1/edit")
    })

    fireEvent.click(screen.getByRole("button", { name: "Review" }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/tagger/A1/review")
    })

    fireEvent.change(screen.getByLabelText("Video"), { target: { value: "A2" } })
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/tagger/A2/review")
    })
  })

  it("redirects invalid tagger warmup to /tagger", async () => {
    localStorage.setItem("tp_admin_token", "test.token")
    const { router } = await renderWithRouter("/tagger/ZZZ/edit")

    await screen.findByRole("heading", { name: "Video Tagger" })
    expect(router.state.location.pathname).toBe("/tagger/A1/edit")
  })

  it("redirects invalid tagger mode to edit", async () => {
    localStorage.setItem("tp_admin_token", "test.token")
    const { router } = await renderWithRouter("/tagger/A1/bogus")

    await screen.findByRole("heading", { name: "Video Tagger" })
    expect(router.state.location.pathname).toBe("/tagger/A1/edit")
  })

  it.each([
    { old: "/beta-test/B3", path: "/series/B" },
    { old: "/beta-test/B3/", path: "/series/B" },
    { old: "/beta-test/B3/train", path: "/series/B" },
    { old: "/beta-test/B3/completed", path: "/series/B" },
    { old: "/beta-test/B3/review", path: "/B3/review" },
    { old: "/beta-test/B3/review/", path: "/B3/review" },
    { old: "/beta-test/ramey-flow", path: "/all" },
    { old: "/beta-test/ramey-flow/review", path: "/ramey-flow/review" },
  ])("redirects old $old links to $path", async ({ old, path }) => {
    const { router, history } = await renderWithRouter("/progress")
    await act(async () => {
      await router.navigate({ href: old })
    })
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(path)
    })

    await act(async () => {
      history.back()
    })
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/progress")
    })
  })

  it("redirects an old beta link to an unknown warmup to the schedule", async () => {
    const { router } = await renderWithRouter("/beta-test/ZZZ")

    await screen.findByText("10th Planet")
    const letter = defaultWeekSeriesLetter()
    expect(router.state.location.pathname).toBe(letter ? `/series/${letter}` : "/")
  })
})

describe("closing a warmup", () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem(WHATS_NEW_STORAGE_KEY, APP_RELEASE_VERSION)
    localStorage.setItem(SCHEDULE_ONBOARDING_STORAGE_KEY, SCHEDULE_ONBOARDING_VERSION)
    restartAppActor()
  })

  afterEach(() => {
    restartAppActor()
  })

  async function openMenu(menu: string) {
    const rendered = await renderWithRouter("/progress")
    await act(async () => {
      await rendered.router.navigate({ to: menu })
    })
    return rendered
  }

  async function open(mode: string) {
    fireEvent.click((await screen.findAllByText(mode))[0])
    await waitForMode(mode)
  }

  async function waitForMode(mode: string) {
    if (mode === "Train") await waitForCinematicOptions()
    else await waitFor(() => expect(document.querySelector(".ct-overlay")).toBeInTheDocument())
  }

  async function switchTo(mode: string) {
    fireEvent.click(screen.getByRole("button", { name: mode }))
    if (mode === "Review") fireEvent.click(screen.getByText("Go to review"))
    await waitForMode(mode)
  }

  async function finishA1() {
    await answerDeckMoves(A1_MOVES)
    await screen.findByText("Progress history", undefined, { timeout: 15000 })
  }

  async function expectClosedTo(
    { router, history }: Awaited<ReturnType<typeof renderWithRouter>>,
    menu: string,
    before = "/progress",
  ) {
    const settle = async (path: string) => {
      await waitFor(() => {
        expect(router.state.location.pathname).toBe(path)
        expect(document.querySelector(".ct-overlay, .bl-overlay")).not.toBeInTheDocument()
      })
    }
    await settle(menu)
    await act(async () => {
      history.forward()
    })
    await settle(menu)
    await act(async () => {
      history.back()
    })
    // Forward may have had nowhere to go, in which case that Back already left the menu.
    if (router.state.location.pathname === menu) {
      await act(async () => {
        history.back()
      })
    }
    await settle(before)
  }

  it.each([
    { menu: "/series/A", steps: ["Review"] },
    { menu: "/series/A", steps: ["Train"] },
    { menu: "/all", steps: ["Review"] },
    { menu: "/all", steps: ["Train"] },
    { menu: "/series/A", steps: ["Review", "Train"] },
    { menu: "/series/A", steps: ["Train", "Review"] },
    { menu: "/all", steps: ["Review", "Train", "Review"] },
  ])("✕ after $steps leaves $menu once, with nothing of the warmup behind or ahead", async ({ menu, steps }) => {
    const app = await openMenu(menu)
    await open(steps[0])
    for (const mode of steps.slice(1)) await switchTo(mode)

    const closing = steps[steps.length - 1] === "Train" ? "Exit training" : "Exit review"
    fireEvent.click(screen.getByRole("button", { name: closing }))

    await expectClosedTo(app, menu)
  }, 30000)

  it.each(["Train", "Review"])("Escape in %s closes the same way", async mode => {
    const app = await openMenu("/series/A")
    await open(mode)
    fireEvent.keyDown(window, { key: "Escape" })
    await expectClosedTo(app, "/series/A")
  })

  it("a second tap on ✕ doesn't go back twice", async () => {
    const app = await openMenu("/series/A")
    await open("Review")
    const close = screen.getByRole("button", { name: "Exit review" })
    act(() => {
      close.click()
      close.click()
    })
    await expectClosedTo(app, "/series/A")
  })

  it("Home after a tap-out closes the same way", async () => {
    const app = await openMenu("/series/A")
    await open("Train")
    fireEvent.click(await screen.findByText("← Home", undefined, { timeout: 9000 }))
    await expectClosedTo(app, "/series/A")
  }, 20000)

  it.each(["/series/A", "/all"])("Home on Completed from %s closes the same way", async menu => {
    const app = await openMenu(menu)
    await open("Train")
    await finishA1()
    fireEvent.click(screen.getByText("← Home"))
    await expectClosedTo(app, menu)
  }, 60000)

  it.each(["Try again", "Next:"])("%s, then ✕, closes the same way", async action => {
    const app = await openMenu("/series/A")
    await open("Train")
    await finishA1()
    fireEvent.click(screen.getByText(new RegExp(`^${action}`)))
    await waitForCinematicOptions()
    fireEvent.click(screen.getByRole("button", { name: "Exit training" }))
    await expectClosedTo(app, "/series/A")
  }, 60000)

  it("Home after Progress history and Back closes the same way", async () => {
    const app = await openMenu("/series/A")
    await open("Train")
    await finishA1()
    fireEvent.click(screen.getByText("Progress history"))
    await screen.findByText("Summary")
    await act(async () => {
      app.history.back()
    })
    fireEvent.click(await screen.findByText("← Home"))
    await waitFor(() => {
      expect(app.router.state.location.pathname).toBe("/series/A")
    })
    await act(async () => {
      app.history.back()
    })
    await waitFor(() => {
      expect(app.router.state.location.pathname).toBe("/progress")
    })
  }, 60000)

  describe("Review returns to the view it was opened from", () => {
    const otherWeek = getWeekNumber(new Date()) === 3 ? 4 : 3
    let scrolledTo: number | undefined

    beforeEach(() => {
      scrolledTo = undefined
      vi.spyOn(window, "scrollTo").mockImplementation(((options: ScrollToOptions) => {
        scrolledTo = options.top
      }) as typeof window.scrollTo)
      vi.spyOn(window, "scrollY", "get").mockReturnValue(240)
    })

    afterEach(() => {
      vi.restoreAllMocks()
    })

    async function viewOtherWeek() {
      fireEvent.click(screen.getByRole("button", { name: /choose week/ }))
      fireEvent.click(screen.getByRole("option", { name: new RegExp(`^Week ${otherWeek}`) }))
      // Let the menu's own scroll to the top land first.
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 50))
      })
    }

    async function searchFor(move: string, deckId: string) {
      fireEvent.change(screen.getByRole("combobox", { name: /search by move/i }), { target: { value: move } })
      const options = await screen.findAllByRole("option")
      fireEvent.click(options.find(option => option.textContent?.includes(deckId))!)
      await waitForMode("Review")
    }

    async function leave(how: string, history: Awaited<ReturnType<typeof renderWithRouter>>["history"]) {
      await act(async () => {
        if (how === "Back") history.back()
        else if (how === "Escape") fireEvent.keyDown(window, { key: "Escape" })
        else fireEvent.click(screen.getByRole("button", { name: "Exit review" }))
      })
    }

    async function expectView(path: string, router: Awaited<ReturnType<typeof renderWithRouter>>["router"], week: number, top: number) {
      await waitFor(() => {
        expect(router.state.location.pathname).toBe(path)
        expect(document.querySelector(".ct-overlay, .bl-overlay")).not.toBeInTheDocument()
        expect(scrolledTo).toBe(top)
      })
      // A later scroll to the top would undo the restore.
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 50))
      })
      expect(scrolledTo).toBe(top)
      expect(screen.getByRole("button", { name: /choose week/ })).toHaveTextContent(`Week ${week} of 8`)
      expect(screen.getByRole("combobox", { name: /search by move/i })).toHaveValue("")
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument()
    }

    it.each([
      { menu: "/series/E", how: "✕", move: "Kneeling Granby", deckId: "A1" },
      { menu: "/series/E", how: "Escape", move: "Kneeling Granby", deckId: "A1" },
      { menu: "/series/E", how: "Back", move: "Kneeling Granby", deckId: "A1" },
      { menu: "/series/E", how: "✕", move: "Wheelbarrow", deckId: "ramey-flow" },
      { menu: "/series/E", how: "Back", move: "Wheelbarrow", deckId: "ramey-flow" },
      { menu: "/all", how: "✕", move: "Kneeling Granby", deckId: "A1" },
      { menu: "/all", how: "Back", move: "Kneeling Granby", deckId: "A1" },
    ])("$how on $deckId found by search from $menu", async ({ menu, how, move, deckId }) => {
      const app = await openMenu(menu)
      await viewOtherWeek()
      await searchFor(move, deckId)
      expect(app.router.state.location.pathname).toBe(`/${deckId}/review`)
      scrolledTo = undefined
      await leave(how, app.history)

      await expectView(menu, app.router, otherWeek, 240)
      if (how !== "Back") {
        await expectClosedTo(app, menu)
        return
      }
      await act(async () => {
        app.history.back()
      })
      await waitFor(() => expect(app.router.state.location.pathname).toBe("/progress"))
    })

    it("after Review, Train, Review", async () => {
      const app = await openMenu("/series/E")
      await viewOtherWeek()
      await searchFor("Kneeling Granby", "A1")
      await switchTo("Train")
      await switchTo("Review")
      await leave("✕", app.history)
      await expectView("/series/E", app.router, otherWeek, 240)
      await expectClosedTo(app, "/series/E")
    }, 30000)

    it("after Back, then Forward into Review again", async () => {
      const app = await openMenu("/series/E")
      await viewOtherWeek()
      await searchFor("Kneeling Granby", "A1")
      await leave("Back", app.history)
      await expectView("/series/E", app.router, otherWeek, 240)
      await act(async () => {
        app.history.forward()
      })
      await waitForMode("Review")
      scrolledTo = undefined
      await leave("✕", app.history)
      await expectView("/series/E", app.router, otherWeek, 240)
      await expectClosedTo(app, "/series/E")
    })

    it("a second tap on ✕ stays there", async () => {
      const app = await openMenu("/series/E")
      await viewOtherWeek()
      await searchFor("Kneeling Granby", "A1")
      const close = screen.getByRole("button", { name: "Exit review" })
      act(() => {
        close.click()
        close.click()
      })
      await expectView("/series/E", app.router, otherWeek, 240)
      await expectClosedTo(app, "/series/E")
    })

    it("but closing Train still goes to the deck's own series, at the top", async () => {
      const app = await openMenu("/series/E")
      await viewOtherWeek()
      await searchFor("Kneeling Granby", "A1")
      await switchTo("Train")
      scrolledTo = undefined
      fireEvent.click(screen.getByRole("button", { name: "Exit training" }))
      await expectView("/series/A", app.router, getWeekNumber(new Date()), 0)
      await act(async () => {
        app.history.back()
      })
      await waitFor(() => expect(app.router.state.location.pathname).toBe("/series/E"))
    }, 30000)

    it.each(["/series/E", "/all"])("but after a reload of Review from %s, ✕ goes to the deck's own series", async menu => {
      const app = await openMenu(menu)
      // A browser keeps history state over a reload. Only the page load differs.
      await act(async () => {
        await app.router.navigate({
          to: "/$deckId/review",
          params: { deckId: "A1" },
          state: { menu, menuView: { week: otherWeek, scrollY: 240, pageLoad: performance.timeOrigin - 1 } },
        })
      })
      await waitForMode("Review")
      scrolledTo = undefined
      await leave("✕", app.history)
      await expectView("/series/A", app.router, getWeekNumber(new Date()), 0)
      await act(async () => {
        app.history.back()
      })
      await waitFor(() => {
        expect(app.router.state.location.pathname).toBe(menu)
        expect(document.querySelector(".ct-overlay")).not.toBeInTheDocument()
      })
    })
  })

  it.each([
    { link: "/A1/review", switches: [] },
    { link: "/A1/review", switches: ["Train"] },
  ])("✕ from a direct $link link ($switches) leaves nothing to go back to", async ({ link, switches }) => {
    const { router, history } = await renderWithRouter(link)
    await waitForMode("Review")
    for (const mode of switches) await switchTo(mode)
    fireEvent.click(screen.getByRole("button", { name: switches.length ? "Exit training" : "Exit review" }))
    await waitFor(() => expect(router.state.location.pathname).toBe("/series/A"))

    expect(history.canGoBack()).toBe(false)
    await act(async () => {
      history.back()
    })
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/series/A")
      expect(document.querySelector(".ct-overlay, .bl-overlay")).not.toBeInTheDocument()
    })
  })
})
