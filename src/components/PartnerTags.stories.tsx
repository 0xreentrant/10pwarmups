import preview from "../../.storybook/preview"
import { expect } from "storybook/test"
import CinemaStyles from "./cinema/review/CinemaStyles"
import PartnerTags from "./PartnerTags"

const meta = preview.meta({
  component: PartnerTags,
  decorators: [
    Story => (
      <div style={{ background: "#000", padding: 16 }}>
        <CinemaStyles />
        <Story />
      </div>
    ),
  ],
  args: {
    players: ["A"],
    classPrefix: "ct",
  },
})

export const PartnerA = meta.story({
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Person A")).toBeVisible()
  },
})

export const PartnerB = meta.story({
  args: { players: ["B"] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Person B")).toBeVisible()
  },
})

export const Both = meta.story({
  args: { players: ["A", "B"] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Person A")).toBeVisible()
    await expect(canvas.getByText("Person B")).toBeVisible()
  },
})
