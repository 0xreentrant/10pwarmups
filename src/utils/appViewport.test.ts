import { describe, expect, it } from "vitest"
import { portraitViewportScale } from "./appViewport"

describe("portraitViewportScale", () => {
  it("fits the 430×932 portrait surface to both window dimensions", () => {
    expect(portraitViewportScale(1440, 1080)).toBeCloseTo(1080 / 932)
    expect(portraitViewportScale(1440, 768)).toBeCloseTo(768 / 932)
    expect(portraitViewportScale(320, 1000)).toBeCloseTo(320 / 430)
  })
})
