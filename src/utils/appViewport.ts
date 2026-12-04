const DESKTOP_VIEWPORT_QUERY = "(min-width: 768px)"

export function portraitViewportScale(width: number, height: number): number {
  return Math.min(width / 430, height / 932)
}

function getDesktopAppScreen(): HTMLElement | null {
  if (typeof window === "undefined" || !window.matchMedia?.(DESKTOP_VIEWPORT_QUERY).matches) {
    return null
  }
  return document.querySelector<HTMLElement>("[data-app-scroll]")
}

export function getAppScrollTop(): number {
  return getDesktopAppScreen()?.scrollTop ?? window.scrollY
}

export function scrollAppTo(top: number): void {
  const screen = getDesktopAppScreen()
  if (screen) screen.scrollTop = top
  else window.scrollTo({ top })
}

export function subscribeToAppScroll(listener: () => void): () => void {
  const target = getDesktopAppScreen() ?? window
  target.addEventListener("scroll", listener, { passive: true })
  return () => target.removeEventListener("scroll", listener)
}
