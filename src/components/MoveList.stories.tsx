import preview from "../../.storybook/preview"
import { expect, fn } from "storybook/test"
import { DECKS } from "../data/decks"
import { playableIndicesFromTimestamps, resolveMoveTimestamps } from "../data/moveTimestamps"
import CinemaStyles from "./cinema/review/CinemaStyles"
import MoveList from "./MoveList"

function deckById(id: string) {
  const deck = DECKS.find(item => item.id === id)
  if (!deck) throw new Error(`${id} missing from Storybook catalog`)
  return deck
}

const a1 = deckById("A1")
const a2 = deckById("A2")
const a1Playable = playableIndicesFromTimestamps(resolveMoveTimestamps(a1.id, a1.moves.length, 0))
const a2Playable = playableIndicesFromTimestamps(resolveMoveTimestamps(a2.id, a2.moves.length, 0))

const meta = preview.meta({
  component: MoveList,
  decorators: [
    Story => (
      <div className="ct-drawer-moves" style={{ background: "#1a1a1a", padding: 16, maxWidth: 390 }}>
        <CinemaStyles />
        <Story />
      </div>
    ),
  ],
  args: {
    deck: a1,
    moveSequence: [],
    visibleThroughIndex: a1.moves.length - 1,
    moveIndices: a1Playable,
    onMoveClick: fn(),
  },
})

export const AllTagged = meta.story({
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.getByText("Seated Granby")).toBeVisible()
    await expect(canvas.getByText("Granby Flow")).toBeVisible()
    await userEvent.click(canvas.getByRole("button", { name: "Kneeling Granby" }))
    await expect(args.onMoveClick).toHaveBeenCalledWith(1)
  },
})

export const SubsetTagged = meta.story({
  args: {
    deck: a2,
    visibleThroughIndex: a2.moves.length - 1,
    moveIndices: a2Playable,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("button").length).toBe(a2Playable.length)
    await expect(canvas.queryByText("3 Calf Cranks")).not.toBeInTheDocument()
  },
})
