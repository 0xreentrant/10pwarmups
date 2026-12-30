import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, screen, within } from "@testing-library/react"
import { APP_RELEASE_VERSION, WHATS_NEW_STORAGE_KEY } from "../data/whatsNew"
import { renderWithRouter } from "../test/renderWithRouter"
import { markScheduleOnboardingSeenInTests } from "../test/trainingHelpers"

const WEDNESDAY_WEEK_8 = new Date(2026, 11, 30, 12)
const FRIDAY_WEEK_8 = new Date(2027, 0, 1, 12)

function chooseWeek(week: number) {
  fireEvent.click(screen.getByRole("button", { name: /choose week/ }))
  fireEvent.click(screen.getByRole("option", { name: new RegExp(`^Week ${week}\\b`) }))
}

function pill(name: string) {
  return screen.getByRole("button", { name })
}

function jumpLink(name: string) {
  return within(screen.getByRole("navigation")).getByRole("button", { name })
}

function expectViewingWeek1() {
  expect(screen.getByText("Week 1 schedule")).toBeInTheDocument()
  expect(screen.queryByText("This week's schedule")).not.toBeInTheDocument()
  const box = screen.getByText("Viewing week 1 · Current week is 8")
  expect(box).toHaveClass("border-border", "text-muted")
  expect(box.closest("button")).toBeNull()
}

describe("Today on the schedule home", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] })
    localStorage.setItem(WHATS_NEW_STORAGE_KEY, APP_RELEASE_VERSION)
    markScheduleOnboardingSeenInTests()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("shows only for the current week on a training day", async () => {
    vi.setSystemTime(WEDNESDAY_WEEK_8)
    await renderWithRouter("/")

    const expectToday = () => {
      expect(screen.getByText("This week's schedule")).toBeInTheDocument()
      expect(screen.getByText(/^Today/)).toHaveTextContent("Today · E4 · Half Guard")
      expect(screen.queryByText(/^Viewing week/)).not.toBeInTheDocument()
      expect(pill("Wed E4")).toHaveClass("border-accent")
      expect(jumpLink("E")).toHaveClass("text-accent")
      expect(jumpLink("E")).not.toHaveClass("border-accent")
    }
    expectToday()

    chooseWeek(1)
    expectViewingWeek1()
    expect(screen.queryByText(/^Today/)).not.toBeInTheDocument()
    expect(pill("Wed C1")).not.toHaveClass("border-accent")
    expect(jumpLink("C")).not.toHaveClass("text-accent")
    // The open series keeps its own outline.
    expect(jumpLink("E")).toHaveClass("border-accent")
    expect(screen.getByText("Series E - Half Guard")).toBeInTheDocument()

    chooseWeek(8)
    expectToday()
  })

  it("shows the rest-day message only for the current week", async () => {
    vi.setSystemTime(FRIDAY_WEEK_8)
    await renderWithRouter("/")

    const expectRestDay = () => {
      expect(screen.getByText("This week's schedule")).toBeInTheDocument()
      expect(screen.queryByText(/^Viewing week/)).not.toBeInTheDocument()
      expect(screen.getByText("Today")).toBeInTheDocument()
      expect(screen.getByText("No scheduled warmup")).toBeInTheDocument()
      expect(screen.getByText(/^This week's warmups were/)).toHaveTextContent("Mon G4 · Tue H4 · Wed E4 · Thu F4")
      expect(pill("Fri rest")).toHaveClass("border-accent")
    }
    expectRestDay()

    chooseWeek(1)
    expectViewingWeek1()
    expect(screen.queryByText("Today")).not.toBeInTheDocument()
    expect(screen.queryByText("No scheduled warmup")).not.toBeInTheDocument()
    expect(screen.queryByText(/^This week's warmups were/)).not.toBeInTheDocument()
    expect(pill("Fri rest")).not.toHaveClass("border-accent")

    chooseWeek(8)
    expectRestDay()
  })
})
