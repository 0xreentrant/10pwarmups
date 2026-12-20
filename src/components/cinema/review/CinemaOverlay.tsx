import { useEffect, useRef, useState, type PointerEvent } from "react"
import MoveList from "../../MoveList"
import { usePersistedMediaVolume } from "../../../hooks/usePersistedMediaVolume"
import type { Deck } from "../../../types/domain"
import {
  clampNextPlayable,
  clampPrevPlayable,
  isFiniteTimestamp,
  playableIndicesFromTimestamps,
  resolveMoveTimestamps,
} from "../../../data/moveTimestamps"
import { useMoveTimeline } from "../useMoveTimeline"
import { useAwaitingVideoFrame, useSnapMediaOpacity } from "../useAwaitingVideoFrame"
import { VideoFrameCover } from "../VideoFrameCover"
import { PausedOverlay } from "../PausedOverlay"
import { posterSrcForDeck } from "../../../utils/deckVideo"
import CinemaStyles from "./CinemaStyles"
import ReviewCaption from "./ReviewCaption"

interface CinemaOverlayProps {
  deck: Deck
  videoSrc: string | null
  /** Full sequence on the scrubber with Train affordance, no quiz. */
  review?: boolean
  /** Optional in-memory timestamps (e.g. tagger preview). */
  timestamps?: (number | null)[] | null
  onClose: () => void
  onTrain?: () => void
}

export default function CinemaOverlay({
  deck,
  videoSrc,
  review = false,
  timestamps: timestampOverrides = null,
  onClose,
  onTrain,
}: CinemaOverlayProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const seekSyncRef = useRef({ active: false, resume: false })
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null)
  const [time, setTime] = useState(0)
  const [movesOpen, setMovesOpen] = useState(false)
  const [reviewEnded, setReviewEnded] = useState(false)
  const [paused, setPaused] = useState(false)
  const [cue, setCue] = useState<{ role: "open" | number, sec: number }>({ role: "open", sec: 0 })
  const deckKey = `${deck.id}:${videoSrc ?? ""}`
  const [cueDeck, setCueDeck] = useState(deckKey)
  if (cueDeck !== deckKey) {
    setCueDeck(deckKey)
    setCue({ role: "open", sec: 0 })
  }
  const awaitingFrame = useAwaitingVideoFrame(
    videoEl,
    videoSrc ? cue.sec : null,
    String(cue.role),
  )
  useSnapMediaOpacity(videoEl, awaitingFrame)
  const posterSrc = posterSrcForDeck(deck.id, cue.role)
  const timeline = useMoveTimeline(deck.id, deck.moves.length, videoEl, undefined, timestampOverrides)
  const currentIndex = timeline ? timeline.moveIndexAt(time) : 0
  const playableIndices = timeline
    ? playableIndicesFromTimestamps(timeline.timestamps)
    : Array.from({ length: deck.moves.length }, (_, i) => i)
  const canTrain = playableIndicesFromTimestamps(
    timeline?.timestamps
      ?? timestampOverrides
      ?? resolveMoveTimestamps(deck.id, deck.moves.length, 0),
  ).length > 0

  useEffect(() => {
    setVideoEl(videoSrc ? videoRef.current : null)
    setReviewEnded(false)
    setPaused(false)
  }, [videoSrc])

  usePersistedMediaVolume(videoEl)

  // Not video.paused: that is also true while autoplay is still loading.
  const playVideo = (video: HTMLVideoElement) => {
    video.play().catch((error: DOMException) => {
      if (error.name === "NotAllowedError") setPaused(true)
    })
  }

  useEffect(() => {
    if (!videoEl) return
    // autoPlay fails silently when the browser refuses it. play() reports it.
    playVideo(videoEl)
  }, [videoEl, videoSrc])

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => { document.body.style.overflow = previous }
  }, [])

  useEffect(() => {
    if (!movesOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMovesOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [movesOpen])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !movesOpen) onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose, movesOpen])

  const seekToIndex = (i: number) => {
    setReviewEnded(false)
    if (!timeline) return
    if (!isFiniteTimestamp(timeline.timestamps[i])) return
    const clamped = Math.min(deck.moves.length - 1, Math.max(0, i))
    const t = timeline.timestamps[clamped]
    if (!isFiniteTimestamp(t)) return
    const video = videoRef.current
    const near = !!video && video.readyState >= 2 && Math.abs(video.currentTime - t) < 0.05
    if (!near) setCue({ role: clamped, sec: t })
    if (!video) {
      setTime(t)
      return
    }
    const resume = !video.paused
    if (near) {
      setTime(t)
      if (resume) playVideo(video)
      return
    }
    seekSyncRef.current = { active: true, resume }
    video.currentTime = t
  }

  const syncTimeFromVideo = () => {
    const video = videoRef.current
    if (video) setTime(video.currentTime)
  }

  const handleSeeked = () => {
    const video = videoRef.current
    if (!video) return
    const { resume } = seekSyncRef.current
    seekSyncRef.current.active = false
    syncTimeFromVideo()
    if (resume) playVideo(video)
  }

  const handleTimeUpdate = (next: number) => {
    if (seekSyncRef.current.active) return
    setTime(next)
  }

  const togglePlay = () => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      setReviewEnded(false)
      playVideo(video)
    } else {
      video.pause()
    }
  }

  const handleEnded = () => {
    setPaused(true)
    if (!review) return
    syncTimeFromVideo()
    setReviewEnded(true)
  }

  const handlePlayAgain = () => {
    setReviewEnded(false)
    setPaused(false)
    const first = playableIndices[0] ?? 0
    seekToIndex(first)
    if (videoRef.current) playVideo(videoRef.current)
  }

  const move = deck.moves[Math.max(0, currentIndex)]
  const handleTrain = onTrain ?? onClose
  const seekPrev = () => {
    if (!timeline) return
    seekToIndex(clampPrevPlayable(timeline.timestamps, currentIndex))
  }
  const seekNext = () => {
    if (!timeline) return
    seekToIndex(clampNextPlayable(timeline.timestamps, currentIndex))
  }
  const flashNavPress = (e: PointerEvent<HTMLButtonElement>) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const el = e.currentTarget
    const rect = el.getBoundingClientRect()
    const ripple = document.createElement("span")
    ripple.className = "ct-ripple"
    ripple.style.setProperty("--tap-x", `${e.clientX - rect.left}px`)
    ripple.style.setProperty("--tap-y", `${e.clientY - rect.top}px`)
    ripple.addEventListener("animationend", () => ripple.remove(), { once: true })
    el.appendChild(ripple)
  }

  return (
    <div className="ct-overlay">
      <CinemaStyles />

      <VideoFrameCover show={awaitingFrame && !!videoSrc} src={posterSrc} paused={paused} />
      {videoSrc ? (
        <video
          ref={videoRef}
          src={videoSrc}
          className="ct-video"
          style={awaitingFrame ? { opacity: 0 } : undefined}
          autoPlay
          preload="auto"
          playsInline
          onSeeked={handleSeeked}
          onTimeUpdate={e => handleTimeUpdate(e.currentTarget.currentTime)}
          onEnded={handleEnded}
          onPlay={() => setPaused(false)}
          // The end also pauses. handleEnded covers that, so Play again doesn't follow a flash of Paused.
          onPause={e => {
            if (!e.currentTarget.ended) setPaused(true)
          }}
        />
      ) : (
        <div className="ct-video ct-video--empty" aria-hidden />
      )}

      <div className="ct-scrim-top" />
      <div className="ct-scrim-bottom" />

      {review && (
        <div className="ct-review-bar">
          <div className="ct-review-head">
            <div className="ct-review-title-row">
              {deck.series && <span className="ct-review-id">{deck.id}</span>}
              <span className="ct-review-name">{deck.name}</span>
            </div>
            <div className="ct-review-actions">
              <button
                type="button"
                className="ct-review-moves-btn"
                onClick={() => setMovesOpen(true)}
              >
                Show moves
              </button>
              <button type="button" className="ct-review-train" onClick={handleTrain} disabled={!canTrain}>Train</button>
            </div>
          </div>
        </div>
      )}

      <button type="button" className="ct-close" onClick={onClose} aria-label="Exit review">✕</button>

      {!reviewEnded && (
        <div className="ct-tapzones">
          <button
            type="button"
            className="ct-tapzone ct-tapzone--nav"
            aria-label="Previous move"
            onPointerDown={flashNavPress}
            onClick={seekPrev}
          />
          <button type="button" className="ct-tapzone" aria-label="Play or pause" onClick={togglePlay} />
          <button
            type="button"
            className="ct-tapzone ct-tapzone--nav"
            aria-label="Next move"
            onPointerDown={flashNavPress}
            onClick={seekNext}
          />
        </div>
      )}

      {paused && videoSrc && !reviewEnded && (
        <PausedOverlay label="Play video" onPlay={togglePlay} />
      )}

      {review && reviewEnded && (
        <div className="ct-play-again">
          <button type="button" className="clip-play-btn" aria-label="Play again" onClick={handlePlayAgain}>
            <span className="ct-play-again-icon" aria-hidden>↺</span>
          </button>
        </div>
      )}

      <ReviewCaption
        review={review}
        move={move}
        currentIndex={currentIndex}
        moveCount={deck.moves.length}
        playableIndices={playableIndices}
        onSeek={seekToIndex}
      />

      {review && movesOpen && (
        <>
          <button
            type="button"
            className="ct-drawer-backdrop"
            aria-label="Close moves list"
            onClick={() => setMovesOpen(false)}
          />
          <div className="ct-drawer" role="dialog" aria-label="Move sequence">
            <div className="ct-drawer-head">
              <span className="ct-drawer-title">Sequence</span>
              <button type="button" className="ct-drawer-close" onClick={() => setMovesOpen(false)}>
                Close
              </button>
            </div>
            <div className="ct-drawer-body">
              <div className="ct-drawer-legend">
                <span className="ct-review-legend-a">■ Person A</span>
                <span className="ct-review-legend-b">■ Person B</span>
              </div>
              <div className="ct-drawer-moves">
                <MoveList
                  deck={deck}
                  moveSequence={[]}
                  visibleThroughIndex={deck.moves.length - 1}
                  moveIndices={playableIndices}
                  onMoveClick={seekToIndex}
                />
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

