export default function MoveProgressBar({
  playableIndices,
  currentIndex,
  onSeek,
}: {
  playableIndices: readonly number[]
  currentIndex: number
  onSeek: (moveIndex: number) => void
}) {
  return (
    <div
      className="ct-progress"
      onPointerDown={e => e.stopPropagation()}
      onClick={e => e.stopPropagation()}
    >
      {playableIndices.map(moveIdx => (
        <button
          key={moveIdx}
          type="button"
          className={`ct-progress-seg ${moveIdx <= currentIndex ? "ct-progress-seg--filled" : ""}`}
          aria-label={`Move ${moveIdx + 1}`}
          aria-current={moveIdx === currentIndex ? "step" : undefined}
          onPointerDown={e => e.stopPropagation()}
          onClick={e => {
            e.stopPropagation()
            onSeek(moveIdx)
          }}
        />
      ))}
    </div>
  )
}
