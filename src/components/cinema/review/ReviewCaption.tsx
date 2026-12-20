import MoveLabel from "../../MoveLabel"
import PartnerTags from "../../PartnerTags"
import type { Move } from "../../../types/domain"
import MoveProgressBar from "./MoveProgressBar"

export default function ReviewCaption({
  review,
  move,
  currentIndex,
  moveCount,
  playableIndices,
  onSeek,
}: {
  review: boolean
  move: Move
  currentIndex: number
  moveCount: number
  playableIndices: readonly number[]
  onSeek: (moveIndex: number) => void
}) {
  return (
    <div className={`ct-caption${review ? " ct-caption--review" : ""}`}>
      <PartnerTags players={move.players} classPrefix="ct" />
      {!review && (
        <div className="ct-caption-index">Move {currentIndex + 1} / {moveCount}</div>
      )}
      <MoveLabel move={move} className="ct-caption-text" />
      <MoveProgressBar
        playableIndices={playableIndices}
        currentIndex={currentIndex}
        onSeek={onSeek}
      />
    </div>
  )
}
