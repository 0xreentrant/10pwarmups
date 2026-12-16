import { expect, it } from "vitest"
import { createTestRouter } from "./test/renderWithRouter"
import { isSeriesLetter } from "./utils/seriesRoute"
import { routeShellPaths } from "../vite/routeShells"

const shells = routeShellPaths(["A1"])

it("has a static shell for every route", () => {
  const routes = Object.values(createTestRouter().router.routesByPath).map(route => route.fullPath as string)
  const links = routes.map(route => route
    .replace(/^\/|\/$/g, "")
    .replace(/\$deckId|\$warmup/g, "A1")
    .replace("$letter", "A")
    .replace("$mode", "edit")
    .replace(/\$$/, "A1/review"))
  expect(links.length).toBeGreaterThan(10)
  expect(links.filter(link => link && !shells.includes(link))).toEqual([])
})

it("has a static shell for every series", () => {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").filter(isSeriesLetter)
  expect(shells.filter(link => link.startsWith("series/"))).toEqual(letters.map(letter => `series/${letter}`))
})
