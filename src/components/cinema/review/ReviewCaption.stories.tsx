import preview from "../../../../.storybook/preview"
import { expect, fn } from "storybook/test"
import CinemaStyles from "./CinemaStyles"
import ReviewCaption from "./ReviewCaption"

const meta = preview.meta({
  component: ReviewCaption,
  parameters: { layout: "fullscreen" },
  decorators: [
    Story => (
      <div style={{ position: "relative", height: 480, width: 390, background: "#000" }}>
        <CinemaStyles />
        <Story />
      </div>
    ),
  ],
  args: {
    review: true,
    move: { text: "Seated Granby", players: ["A"] },
    currentIndex: 0,
    moveCount: 5,
    playableIndices: [0, 1, 2, 3, 4],
    onSeek: fn(),
  },
})

export const PartnerA = meta.story({
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Person A")).toBeVisible()
    await expect(canvas.getByText("Seated Granby")).toBeVisible()
    await expect(canvas.queryByText(/Move 1 \/ 5/)).not.toBeInTheDocument()
  },
})

export const PartnerB = meta.story({
  args: {
    move: { text: "¼ Z", players: ["B"] },
    currentIndex: 1,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Person B")).toBeVisible()
    await expect(canvas.getByText("¼ Z")).toBeVisible()
  },
})

export const Both = meta.story({
  args: {
    move: { text: "Z Guard & Z Stuff", players: ["A", "B"] },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Person A")).toBeVisible()
    await expect(canvas.getByText("Person B")).toBeVisible()
    await expect(canvas.getByText("Z Guard & Z Stuff")).toBeVisible()
  },
})

export const WithMoveIndex = meta.story({
  args: { review: false },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Move 1 / 5")).toBeVisible()
  },
})
