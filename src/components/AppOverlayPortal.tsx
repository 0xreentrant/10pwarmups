import { createContext, useContext } from "react"
import type { ReactNode } from "react"
import { createPortal } from "react-dom"

const AppOverlayLayerContext = createContext<HTMLElement | null>(null)

export function AppOverlayLayerProvider({
  children,
  layer,
}: {
  children: ReactNode
  layer: HTMLElement | null
}) {
  return <AppOverlayLayerContext.Provider value={layer}>{children}</AppOverlayLayerContext.Provider>
}

export default function AppOverlayPortal({ children }: { children: ReactNode }) {
  const layer = useContext(AppOverlayLayerContext)
  return layer ? createPortal(children, layer) : children
}
