import preview from "../../../../.storybook/preview"
import { expect, fn } from "storybook/test"
import CinemaStyles from "./CinemaStyles"
import MoveProgressBar from "./MoveProgressBar"

const meta = preview.meta({
  component: MoveProgressBar,
  decorators: [
    Story => (
      <div style={{ background: "#000", padding: 24, width: 390 }}>
        <CinemaStyles />
        <Story />
      </div>
    ),
  ],
  args: {
    playableIndices: [0, 1, 2, 3, 4],
    currentIndex: 0,
    onSeek: fn(),
  },
})

export const Start = meta.story({
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.getByRole("button", { name: "Move 1" })).toHaveAttribute("aria-current", "step")
    await userEvent.click(canvas.getByRole("button", { name: "Move 3" }))
    await expect(args.onSeek).toHaveBeenCalledWith(2)
  },
})

export const Middle = meta.story({
  args: { currentIndex: 2 },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Move 3" })).toHaveAttribute("aria-current", "step")
  },
})

export const Last = meta.story({
  args: { currentIndex: 4 },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Move 5" })).toHaveAttribute("aria-current", "step")
  },
})

export const UntaggedGaps = meta.story({
  args: {
    playableIndices: [0, 2, 4],
    currentIndex: 2,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Move 1" })).toBeVisible()
    await expect(canvas.getByRole("button", { name: "Move 3" })).toHaveAttribute("aria-current", "step")
    await expect(canvas.queryByRole("button", { name: "Move 2" })).not.toBeInTheDocument()
  },
})

export const Empty = meta.story({
  args: { playableIndices: [], currentIndex: 0 },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).not.toBeInTheDocument()
  },
})
