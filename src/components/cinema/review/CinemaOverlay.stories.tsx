import preview from "../../../../.storybook/preview"
import { expect, fn } from "storybook/test"
import { DECKS } from "../../../data/decks"
import { videoSrcForDeck } from "../../../utils/deckVideo"
import CinemaOverlay from "./CinemaOverlay"

function deckById(id: string) {
  const deck = DECKS.find(item => item.id === id)
  if (!deck) throw new Error(`${id} missing from Storybook catalog`)
  return deck
}

const a1 = deckById("A1")
const ramey = deckById("ramey-flow")

const meta = preview.meta({
  component: CinemaOverlay,
  parameters: { layout: "fullscreen" },
  args: {
    deck: a1,
    videoSrc: videoSrcForDeck(a1.id),
    review: true,
    onClose: fn(),
    onTrain: fn(),
  },
})

export const Review = meta.story({
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("Kneeling")).toBeVisible()
    await expect(canvas.getByRole("button", { name: "Train" })).toBeEnabled()
    await expect(canvas.getByRole("button", { name: "Show moves" })).toBeVisible()
    await expect(canvas.getByRole("button", { name: "Exit review" })).toBeVisible()
    await expect(canvas.getByText("Seated Granby")).toBeVisible()
    await userEvent.click(canvas.getByRole("button", { name: "Show moves" }))
    await expect(canvas.getByRole("dialog", { name: "Move sequence" })).toBeVisible()
    await expect(canvas.getByText("Sequence")).toBeVisible()
    await userEvent.click(canvas.getByRole("button", { name: "Close" }))
    await expect(canvas.queryByRole("dialog", { name: "Move sequence" })).not.toBeInTheDocument()
  },
})

export const TrainDisabled = meta.story({
  args: {
    deck: ramey,
    videoSrc: videoSrcForDeck(ramey.id),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Ramey Flow")).toBeVisible()
    await expect(canvas.getByRole("button", { name: "Train" })).toBeDisabled()
  },
})

export const NoClip = meta.story({
  args: {
    videoSrc: null,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Kneeling")).toBeVisible()
    await expect(canvas.getByRole("button", { name: "Show moves" })).toBeVisible()
  },
})
