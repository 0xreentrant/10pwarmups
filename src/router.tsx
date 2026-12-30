import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"
import {
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
  useRouter,
  useRouterState,
} from "@tanstack/react-router"
import { useSelector } from "@xstate/react"
import AppOverlayPortal, { AppOverlayLayerProvider } from "./components/AppOverlayPortal"
import ScheduleHomeScreen from "./components/ScheduleHomeScreen"
import ProgressScreen from "./components/ProgressScreen"
import CatalogMockView from "./components/admin/CatalogMockView"
import LegalPage from "./components/LegalPage"
import TaggerView from "./components/tagger/TaggerView"
import type { TaggerTab } from "./components/tagger/taggerTypes"
import CinemaReviewView from "./components/training/CinemaReviewView"
import TrainingSessionView from "./components/training/TrainingSessionView"
import WhatsNewPopover from "./components/WhatsNewPopover"
import { appActor, getAppSnapshot } from "./appActor"
import { hasRestorableCompletion } from "./appMachine"
import { getCatalogRevision, subscribeCatalog } from "./data/catalog"
import { DECKS } from "./data/decks"
import type { SeriesId } from "./data/warmupSchedule"
import { useWhatsNew } from "./hooks/useWhatsNew"
import { consumePopNavigation, trackRouterHistoryActions } from "./navigationHistory"
import { nextDeckId } from "./utils/deckUtils"
import { getAppScrollTop, portraitViewportScale, scrollAppTo } from "./utils/appViewport"
import {
  clearMenuReturn,
  consumeAllScrollY,
  peekReviewReturn,
  rememberAllMenuReturn,
  sessionHomePathForDeck,
  sessionHomePathForDeckId,
  setReviewReturn,
} from "./utils/menuReturn"
import { defaultWeekSeriesLetter, homePathForDeck, homePathForDeckId, isSeriesLetter } from "./utils/seriesRoute"
import { listVideoDeckIds } from "./utils/deckVideo"

const TAGGER_MODES: readonly TaggerTab[] = ["edit", "train", "review"]

function isTaggerMode(mode: string): mode is TaggerTab {
  return (TAGGER_MODES as readonly string[]).includes(mode)
}

function defaultTaggerWarmup(): string {
  return listVideoDeckIds()[0] ?? ""
}

/** A warmup's history entry remembers the menu under it. Every replace inside the warmup keeps that. */
function warmupEntryState(routerInstance: ReturnType<typeof useRouter>, week: number, scrollY: number) {
  return {
    menu: routerInstance.history.location.href,
    menuView: { week, scrollY, pageLoad: performance.timeOrigin },
  }
}

/** The view Review was opened from. Null for a direct link, and after a reload, which keeps history state. */
function reviewOpenedFrom(routerInstance: ReturnType<typeof useRouter>) {
  const { menu, menuView } = routerInstance.history.location.state
  if (!menu || menuView?.pageLoad !== performance.timeOrigin) return null
  return { path: menu.split(/[?#]/)[0], week: menuView.week, scrollY: menuView.scrollY }
}

/**
 * Leaves no warmup entry in history, behind or ahead, and no second copy of the menu behind.
 * Review passes `toMenu`. Without it, only All and the deck's own series count as the menu.
 */
function closeWarmup(
  routerInstance: ReturnType<typeof useRouter>,
  home: ReturnType<typeof sessionHomePathForDeckId>,
  toMenu?: boolean,
) {
  const { history } = routerInstance
  const { menu } = history.location.state
  const menuPath = menu?.split(/[?#]/)[0]
  if (menu && ((toMenu ?? menuPath === "/all") || menuPath === routerInstance.buildLocation(home).pathname)) {
    // Back alone would leave the warmup ahead, so turn its entry into the menu first.
    history.replace(menu)
    // Browser history queues the replace, and it has to land before the back.
    history.flush()
    history.back()
    return
  }
  routerInstance.navigate({ ...home, replace: true })
}

function trainingPathMatches(path: string, deckId: string): boolean {
  return path === `/${deckId}/training`
}

function reviewPathMatches(path: string, deckId: string): boolean {
  return path === `/${deckId}/review`
}

const rootRoute = createRootRoute({
  component: RootLayout,
})

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    const letter = defaultWeekSeriesLetter()
    if (letter) {
      throw redirect({ to: "/series/$letter", params: { letter } })
    }
  },
  component: HomeRoute,
})

const seriesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/series/$letter",
  beforeLoad: ({ params }) => {
    if (!isSeriesLetter(params.letter)) {
      throw redirect({ to: "/" })
    }
  },
  component: SeriesHomeRoute,
})

const allDecksRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/all",
  component: AllDecksHomeRoute,
})

const allProgressRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/progress",
  component: AllProgressRoute,
})

const privacyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/privacy",
  component: () => <LegalPage kind="privacy" />,
})

const termsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/terms",
  component: () => <LegalPage kind="terms" />,
})

// Beta test is gone, but people still have its links.
const oldBetaTestRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/beta-test/$",
  beforeLoad: ({ params }) => {
    const [warmup, page] = (params._splat ?? "").split("/")
    const deck = DECKS.find(d => d.id === warmup)
    if (!deck) throw redirect({ to: "/" })
    if (page === "review") throw redirect({ to: "/$deckId/review", params: { deckId: deck.id } })
    throw redirect(homePathForDeck(deck))
  },
})

const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/admin",
  component: CatalogMockView,
})

const taggerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/tagger",
})

const taggerIndexRoute = createRoute({
  getParentRoute: () => taggerRoute,
  path: "/",
  beforeLoad: () => {
    const warmup = defaultTaggerWarmup()
    if (!warmup) throw redirect({ to: "/" })
    throw redirect({ to: "/tagger/$warmup/$mode", params: { warmup, mode: "edit" } })
  },
})

const taggerWarmupRoute = createRoute({
  getParentRoute: () => taggerRoute,
  path: "/$warmup",
  beforeLoad: ({ params }) => {
    if (!listVideoDeckIds().includes(params.warmup)) {
      throw redirect({ to: "/tagger" })
    }
  },
})

const taggerWarmupIndexRoute = createRoute({
  getParentRoute: () => taggerWarmupRoute,
  path: "/",
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/tagger/$warmup/$mode",
      params: { warmup: params.warmup, mode: "edit" },
    })
  },
})

const taggerModeRoute = createRoute({
  getParentRoute: () => taggerWarmupRoute,
  path: "/$mode",
  beforeLoad: ({ params }) => {
    if (!isTaggerMode(params.mode)) {
      throw redirect({
        to: "/tagger/$warmup/$mode",
        params: { warmup: params.warmup, mode: "edit" },
      })
    }
  },
  component: TaggerRoute,
})

const deckRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/$deckId",
  beforeLoad: ({ params }) => {
    if (!DECKS.some(d => d.id === params.deckId)) {
      throw redirect({ to: "/" })
    }
  },
})

const deckIndexRoute = createRoute({
  getParentRoute: () => deckRoute,
  path: "/",
  component: DeckProgressRoute,
})

const trainingRoute = createRoute({
  getParentRoute: () => deckRoute,
  path: "/training",
  beforeLoad: ({ params }) => {
    const snap = getAppSnapshot()
    if (snap.value !== "training" || snap.context.currentDeckId !== params.deckId) {
      throw redirect({ to: "/$deckId", params: { deckId: params.deckId } })
    }
  },
  component: TrainingRoute,
})

const reviewRoute = createRoute({
  getParentRoute: () => deckRoute,
  path: "/review",
  component: ReviewRoute,
})

const completedRoute = createRoute({
  getParentRoute: () => deckRoute,
  path: "/completed",
  beforeLoad: ({ params }) => {
    const snap = getAppSnapshot()
    const deckId = params.deckId
    if (snap.value === "completed" && snap.context.currentDeckId === deckId) {
      return
    }
    if (hasRestorableCompletion(snap, deckId)) {
      if (consumePopNavigation()) {
        appActor.send({ type: "RESTORE_COMPLETED" })
        return
      }
      throw redirect({ to: "/" })
    }
    if (
      snap.value === "training" &&
      snap.context.currentDeckId === deckId &&
      snap.context.session &&
      !snap.context.session.locked
    ) {
      throw redirect({ to: "/$deckId/training", params: { deckId } })
    }
    throw redirect({ to: "/" })
  },
  component: CompletedRoute,
})

export const routeTree = rootRoute.addChildren([
  indexRoute,
  seriesRoute,
  allDecksRoute,
  allProgressRoute,
  privacyRoute,
  termsRoute,
  oldBetaTestRoute,
  adminRoute,
  taggerRoute.addChildren([
    taggerIndexRoute,
    taggerWarmupRoute.addChildren([taggerWarmupIndexRoute, taggerModeRoute]),
  ]),
  deckRoute.addChildren([
    deckIndexRoute,
    trainingRoute,
    reviewRoute,
    completedRoute,
  ]),
])

export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
})

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router
  }
  interface HistoryState {
    /** The menu's href, on an entry opened from a menu. */
    menu?: string
    /** What that menu showed, and the page load it was opened in. */
    menuView?: { week: number; scrollY: number; pageLoad: number }
  }
}

function RootLayout() {
  useSyncExternalStore(subscribeCatalog, getCatalogRevision)
  const [overlayLayer] = useState(() => {
    const layer = document.createElement("div")
    layer.className = "app-overlay-layer"
    return layer
  })
  const screenRef = useRef<HTMLDivElement>(null)
  const routerInstance = useRouter()
  const pathname = useRouterState({ select: s => s.location.pathname })
  const hash = useRouterState({ select: s => s.location.hash })
  const onTagger = pathname.startsWith("/tagger")
  const onAdmin = pathname.startsWith("/admin")
  const { open: whatsNewOpen, dismiss: dismissWhatsNew } = useWhatsNew()

  useLayoutEffect(() => {
    const screen = screenRef.current
    if (!screen) return
    screen.appendChild(overlayLayer)
    return () => overlayLayer.remove()
  }, [overlayLayer])

  useLayoutEffect(() => {
    const updateScale = () => {
      const screen = screenRef.current
      if (screen) {
        screen.style.setProperty(
          "--app-scale",
          String(portraitViewportScale(window.innerWidth, window.innerHeight)),
        )
      }
    }

    updateScale()
    window.addEventListener("resize", updateScale, { passive: true })
    return () => window.removeEventListener("resize", updateScale)
  }, [])

  useEffect(() => {
    return trackRouterHistoryActions(routerInstance.history)
  }, [routerInstance])

  useEffect(() => {
    if (pathname === "/all" || hash || peekReviewReturn(pathname)) return
    const frame = requestAnimationFrame(() => scrollAppTo(0))
    return () => cancelAnimationFrame(frame)
  }, [hash, pathname])

  useEffect(() => {
    return routerInstance.subscribe("onResolved", () => {
      const path = routerInstance.state.location.pathname
      const snap = getAppSnapshot()
      if (
        snap.value === "training" &&
        snap.context.currentDeckId &&
        snap.context.session &&
        !snap.context.session.locked
      ) {
        const deckId = snap.context.currentDeckId
        if (!trainingPathMatches(path, deckId)) {
          appActor.send({ type: "REQUEST_EXIT" })
          return
        }
      }
      if (snap.value === "review" && snap.context.currentDeckId) {
        const deckId = snap.context.currentDeckId
        if (!reviewPathMatches(path, deckId)) {
          appActor.send({ type: "REQUEST_EXIT" })
          return
        }
      }
      if (path === "/" && snap.value === "completed") {
        appActor.send({ type: "GO_HOME" })
      }
    })
  }, [routerInstance])

  return (
    <AppOverlayLayerProvider layer={overlayLayer}>
      <div
        className={`app-device-stage${onTagger ? " app-device-stage--tagger" : ""}`}
        data-app-surface={onTagger ? "tagger" : "main"}
      >
        <div className="app-device-screen" ref={screenRef}>
          {onAdmin ? (
            <AppOverlayPortal>
              <Outlet />
            </AppOverlayPortal>
          ) : (
            <div
              className={
                onTagger
                  ? "app-scroll-region app-scroll-region--tagger"
                  : "app-scroll-region mx-auto max-w-[520px] px-4"
              }
              data-app-scroll
            >
              <Outlet />
              {!onTagger && (
                <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
                  <span>(c) 0xreentrant 2026</span>
                  <a href="/updates.html" className="text-muted no-underline">Latest Updates</a>
                  <a href="/privacy" className="text-muted no-underline">Privacy Policy</a>
                  <a href="/terms" className="text-muted no-underline">Terms of Service</a>
                </div>
              )}
            </div>
          )}
          <WhatsNewPopover
            open={whatsNewOpen && !onAdmin && !onTagger}
            onDismiss={dismissWhatsNew}
          />
        </div>
      </div>
    </AppOverlayLayerProvider>
  )
}

function useScheduleHomeHandlers() {
  const routerInstance = useRouter()
  const progress = useSelector(appActor, s => s.context.progress)
  const [reviewReturn] = useState(() => peekReviewReturn(routerInstance.history.location.pathname))

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (reviewReturn) scrollAppTo(reviewReturn.scrollY)
      setReviewReturn(null)
    })
    return () => cancelAnimationFrame(frame)
  }, [reviewReturn])

  return {
    progress,
    initialWeek: reviewReturn?.week,
    scrollToSectionId: routerInstance.state.location.hash || undefined,
    onDeckClick: (deckId: string, viewWeek: number) => {
      const fromPath = routerInstance.state.location.pathname
      const scrollY = getAppScrollTop()
      if (fromPath === "/all") rememberAllMenuReturn(scrollY)
      else clearMenuReturn()
      appActor.send({ type: "START_DECK", deckId })
      routerInstance.navigate({
        to: "/$deckId/training",
        params: { deckId },
        state: warmupEntryState(routerInstance, viewWeek, scrollY),
      })
    },
    onReviewClick: (deckId: string, viewWeek: number) => {
      const fromPath = routerInstance.state.location.pathname
      const scrollY = getAppScrollTop()
      if (fromPath === "/all") rememberAllMenuReturn(scrollY)
      else clearMenuReturn()
      appActor.send({ type: "START_REVIEW", deckId })
      routerInstance.navigate({
        to: "/$deckId/review",
        params: { deckId },
        state: warmupEntryState(routerInstance, viewWeek, scrollY),
      })
    },
    onStats: () => routerInstance.navigate({ to: "/progress" }),
    onSeriesSelect: (letter: string) => {
      clearMenuReturn()
      routerInstance.navigate({ to: "/series/$letter", params: { letter } })
    },
    onAllSelect: () => routerInstance.navigate({ to: "/all" }),
    onWeekSchedule: () => {
      clearMenuReturn()
      const letter = defaultWeekSeriesLetter()
      if (letter) {
        routerInstance.navigate({ to: "/series/$letter", params: { letter } })
      } else {
        routerInstance.navigate({ to: "/" })
      }
    },
  }
}

function HomeRoute() {
  const handlers = useScheduleHomeHandlers()

  return (
    <ScheduleHomeScreen
      view="week"
      seriesLetter={null}
      {...handlers}
    />
  )
}

function SeriesHomeRoute() {
  const { letter } = seriesRoute.useParams()
  const handlers = useScheduleHomeHandlers()

  return (
    <ScheduleHomeScreen
      view="week"
      seriesLetter={letter as SeriesId}
      {...handlers}
    />
  )
}

function AllDecksHomeRoute() {
  const handlers = useScheduleHomeHandlers()
  useEffect(() => {
    const savedY = consumeAllScrollY() ?? peekReviewReturn("/all")?.scrollY
    requestAnimationFrame(() => scrollAppTo(savedY ?? 0))
  }, [handlers.scrollToSectionId])

  return (
    <ScheduleHomeScreen
      view="all"
      seriesLetter={null}
      {...handlers}
    />
  )
}

function deckSessionHandlers(
  routerInstance: ReturnType<typeof useRouter>,
  deck: (typeof DECKS)[number],
  deckId: string,
) {
  return {
    onExit: () => {
      const target = sessionHomePathForDeckId(deckId)
      appActor.send({ type: "REQUEST_EXIT" })
      closeWarmup(routerInstance, target)
    },
    onSwitchToReview: () => {
      appActor.send({ type: "START_REVIEW", deckId })
      routerInstance.navigate({ to: "/$deckId/review", params: { deckId }, replace: true, state: true })
    },
    onRestart: () => {
      appActor.send({ type: "START_DECK", deckId })
      routerInstance.navigate({ to: "/$deckId/training", params: { deckId }, replace: true, state: true })
    },
    onTryAgain: () => {
      appActor.send({ type: "START_DECK", deckId: deck.id })
      routerInstance.navigate({ to: "/$deckId/training", params: { deckId: deck.id }, replace: true, state: true })
    },
    onNext: () => {
      const nid = nextDeckId(deck.id)
      if (nid) {
        appActor.send({ type: "START_DECK", deckId: nid })
        routerInstance.navigate({ to: "/$deckId/training", params: { deckId: nid }, replace: true, state: true })
      } else {
        appActor.send({ type: "GO_HOME" })
        closeWarmup(routerInstance, sessionHomePathForDeck(deck))
      }
    },
    onHome: () => {
      appActor.send({ type: "GO_HOME" })
      closeWarmup(routerInstance, sessionHomePathForDeck(deck))
    },
    onStats: () => routerInstance.navigate({ to: "/$deckId", params: { deckId } }),
  }
}

function TrainingRoute() {
  const routerInstance = useRouter()
  const { deckId } = trainingRoute.useParams()
  const deck = DECKS.find(d => d.id === deckId)!
  const snap = useSelector(appActor, s => s)
  const handlers = deckSessionHandlers(routerInstance, deck, deckId)

  useEffect(() => setReviewReturn(null), [])

  useEffect(() => {
    const sub = appActor.subscribe(snapshot => {
      if (snapshot.value === "completed" && snapshot.context.currentDeckId === deckId) {
        routerInstance.navigate({ to: "/$deckId/completed", params: { deckId }, replace: true, state: true })
      }
    })
    return () => sub.unsubscribe()
  }, [deckId, routerInstance])

  return (
    <TrainingSessionView
      snap={snap}
      send={appActor.send}
      deck={deck}
      {...handlers}
      onRestart={() => {
        appActor.send({ type: "START_DECK", deckId })
      }}
    />
  )
}

function ReviewRoute() {
  const routerInstance = useRouter()
  const { deckId } = reviewRoute.useParams()
  const deck = DECKS.find(d => d.id === deckId)!

  useEffect(() => setReviewReturn(reviewOpenedFrom(routerInstance)), [routerInstance])

  return (
    <CinemaReviewView
      deck={deck}
      onBack={() => {
        // A second tap lands after the first has already left Review.
        if (!reviewPathMatches(routerInstance.history.location.pathname, deckId)) return
        appActor.send({ type: "REQUEST_EXIT" })
        closeWarmup(routerInstance, homePathForDeckId(deckId), reviewOpenedFrom(routerInstance) !== null)
      }}
      onSwitchToTrain={() => {
        appActor.send({ type: "START_DECK", deckId })
        routerInstance.navigate({ to: "/$deckId/training", params: { deckId }, replace: true, state: true })
      }}
    />
  )
}

function CompletedRoute() {
  const routerInstance = useRouter()
  const { deckId } = completedRoute.useParams()
  const deck = DECKS.find(d => d.id === deckId)!
  const snap = useSelector(appActor, s => s)

  return (
    <TrainingSessionView
      snap={snap}
      send={appActor.send}
      deck={deck}
      {...deckSessionHandlers(routerInstance, deck, deckId)}
    />
  )
}

function AllProgressRoute() {
  const routerInstance = useRouter()
  const progress = useSelector(appActor, s => s.context.progress)
  const resetConfirm = useSelector(appActor, s => s.context.resetConfirm)

  return (
    <ProgressScreen
      deckId={null}
      progress={progress}
      resetConfirm={resetConfirm}
      onBack={() => routerInstance.history.back()}
      onDeckSelect={id => {
        if (id) routerInstance.navigate({ to: "/$deckId", params: { deckId: id } })
      }}
      onReset={() => appActor.send({ type: "RESET" })}
      onCancelReset={() => appActor.send({ type: "CANCEL_RESET" })}
    />
  )
}

function TaggerRoute() {
  const routerInstance = useRouter()
  const { warmup, mode } = taggerModeRoute.useParams()

  return (
    <TaggerView
      warmup={warmup}
      mode={mode as TaggerTab}
      onWarmupChange={nextWarmup => {
        routerInstance.navigate({
          to: "/tagger/$warmup/$mode",
          params: { warmup: nextWarmup, mode },
        })
      }}
      onModeChange={nextMode => {
        routerInstance.navigate({
          to: "/tagger/$warmup/$mode",
          params: { warmup, mode: nextMode },
        })
      }}
    />
  )
}

function DeckProgressRoute() {
  const routerInstance = useRouter()
  const { deckId } = deckRoute.useParams()
  const progress = useSelector(appActor, s => s.context.progress)
  const resetConfirm = useSelector(appActor, s => s.context.resetConfirm)

  return (
    <ProgressScreen
      deckId={deckId}
      progress={progress}
      resetConfirm={resetConfirm}
      onBack={() => routerInstance.history.back()}
      onDeckSelect={id => {
        if (id) routerInstance.navigate({ to: "/$deckId", params: { deckId: id } })
        else routerInstance.navigate({ to: "/progress" })
      }}
      onReset={() => appActor.send({ type: "RESET" })}
      onCancelReset={() => appActor.send({ type: "CANCEL_RESET" })}
    />
  )
}
