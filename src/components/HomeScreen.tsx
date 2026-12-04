import { useEffect, useState } from "react"
import AppOverlayPortal from "./AppOverlayPortal"
import DeckRow from "./DeckRow"
import { DECKS, SERIES } from "../data/decks"
import type { ProgressMap } from "../types/domain"
import * as analytics from "../utils/analytics"
import { getAppScrollTop, scrollAppTo, subscribeToAppScroll } from "../utils/appViewport"
import { isLetterSeriesId, SPECIAL_FLOW_SECTION_ID } from "../utils/deckUtils"

function letterSeriesList() {
  return SERIES.filter(series => isLetterSeriesId(series.id))
}

function specialFlowDecks() {
  return DECKS.filter(d => d.series === SPECIAL_FLOW_SECTION_ID || !d.series)
}

const SERIES_NAV_LINK = "font-disp font-bold text-[0.85rem] tracking-widest uppercase text-muted no-underline transition-colors hover:text-accent"

const SCROLL_TOP_BTN = [
  "fixed z-50 bottom-6 w-11 h-11 rounded-full border-0 bg-surface shadow-[0_4px_16px_rgba(0,0,0,0.4)]",
  "flex items-center justify-center origin-center",
  "right-[max(16px,calc(50%-260px+16px))]",
  "transition-[opacity,transform] duration-300 ease-in-out",
  "hover:bg-[color-mix(in_srgb,var(--color-surface),white_8%)]",
].join(" ")

interface HomeScreenProps {
  progress: ProgressMap
  scrollToSectionId?: string
  onDeckClick: (deckId: string) => void
  onReviewClick: (deckId: string) => void
  onStats: () => void
}

export default function HomeScreen({ progress, scrollToSectionId, onDeckClick, onReviewClick, onStats }: HomeScreenProps) {
  const [showScrollTop, setShowScrollTop] = useState(false)

  useEffect(() => {
    analytics.pageview('/home')
  }, [])

  useEffect(() => {
    if (!scrollToSectionId) return
    const section = document.getElementById(scrollToSectionId)
    if (section && typeof section.scrollIntoView === "function") {
      section.scrollIntoView()
    }
  }, [scrollToSectionId])

  useEffect(() => {
    const updateScrollTopVisibility = () => {
      setShowScrollTop(getAppScrollTop() > 260)
    }

    updateScrollTopVisibility()
    return subscribeToAppScroll(updateScrollTopVisibility)
  }, [])

  const letters = letterSeriesList()
  const specialFlows = specialFlowDecks()

  return (
    <div className="pt-7 pb-12">
      <h1 className="mb-1">10th Planet</h1>
      <h1 className="mb-1.5 text-accent">Warmup Trainer</h1>
      <p className="text-[11px] text-muted mt-0.5 mb-5 tracking-wide">openthesystem.app</p>
      <p className="text-[11px] text-muted mt-0.5 mb-8 tracking-widest uppercase">{DECKS.length} decks · {letters.length} series</p>

      <nav className="flex justify-between items-center gap-1 mb-7 border-y border-border py-2">
        {letters.map(series => (
          <a key={series.id} href={`#series-${series.id}`} className={SERIES_NAV_LINK}>{series.id}</a>
        ))}
        {specialFlows.length > 0 && <a href={`#${SPECIAL_FLOW_SECTION_ID}`} className={SERIES_NAV_LINK}>Special Flows</a>}
      </nav>

      {letters.map(series => {
        const seriesDecks = DECKS.filter(d => d.series === series.id)
        return (
          <div key={series.id} id={`series-${series.id}`} className="scroll-mt-3 mb-7">
            <div className="font-disp font-bold text-[0.7rem] tracking-[0.18em] uppercase text-muted pt-1 pb-1.5 border-b border-border mb-1">
              Series {series.id} — {series.name}
            </div>
            <table className="w-full table-fixed border-collapse">
              <tbody>
                {seriesDecks.map(d => (
                  <DeckRow key={d.id} deck={d} progress={progress} onDeckClick={onDeckClick} onReviewClick={onReviewClick} />
                ))}
              </tbody>
            </table>
          </div>
        )
      })}

      {specialFlows.length > 0 && (
        <div id={SPECIAL_FLOW_SECTION_ID} className="scroll-mt-3 mb-7">
          <div className="font-disp font-bold text-[0.7rem] tracking-[0.18em] uppercase text-muted pt-1 pb-1.5 border-b border-border mb-1">
            Special Flows
          </div>
          <table className="w-full table-fixed border-collapse">
            <tbody>
              {specialFlows.map(d => (
                <DeckRow key={d.id} deck={d} progress={progress} onDeckClick={onDeckClick} onReviewClick={onReviewClick} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <hr />
      <div className="flex gap-2 mt-3 flex-wrap">
        <button className="btn" onClick={onStats}>Stats</button>
      </div>
      <AppOverlayPortal>
        <button
          type="button"
          aria-label="Scroll to top"
          aria-hidden={!showScrollTop}
          tabIndex={showScrollTop ? 0 : -1}
          onClick={() => scrollAppTo(0)}
          className={[
            SCROLL_TOP_BTN,
            showScrollTop
              ? "opacity-100 scale-100 pointer-events-auto"
              : "opacity-0 scale-90 pointer-events-none",
          ].join(" ")}
        >
          <span
            aria-hidden
            className="block w-2.5 h-2.5 border-t-2 border-l-2 border-text translate-y-0.5 rotate-45"
          />
        </button>
      </AppOverlayPortal>
    </div>
  )
}
