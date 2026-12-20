import preview from "../../.storybook/preview"
import { expect } from "storybook/test"
import MoveLabel from "./MoveLabel"

const meta = preview.meta({
  component: MoveLabel,
  decorators: [
    Story => (
      <div style={{ background: "#000", padding: 16, fontSize: 28 }}>
        <Story />
      </div>
    ),
  ],
  args: {
    move: { text: "Seated Granby", players: ["A"] },
  },
})

export const PartnerA = meta.story({
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Seated Granby")).toBeVisible()
  },
})

export const PartnerB = meta.story({
  args: { move: { text: "¼ Z", players: ["B"] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("¼ Z")).toBeVisible()
  },
})

export const Both = meta.story({
  args: { move: { text: "Z Guard & Z Stuff", players: ["A", "B"] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Z Guard & Z Stuff")).toBeVisible()
  },
})
