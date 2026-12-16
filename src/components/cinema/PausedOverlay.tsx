/** Shown over a clip the user or the browser paused. Taps around the button reach the player. */
export function PausedOverlay({ label, onPlay }: { label: string, onPlay: () => void }) {
  return (
    <div className="clip-paused">
      <button type="button" className="clip-play-btn" aria-label={label} onClick={onPlay}>
        <svg className="clip-play-icon" viewBox="0 0 24 24" aria-hidden>
          <path d="M8 5v14l11-7z" fill="currentColor" />
        </svg>
      </button>
      <span className="clip-paused-label" role="status">Paused</span>
    </div>
  )
}

/** The round play button, shared by Paused and Play again. */
export const clipPlayCss = `
  .clip-play-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 96px;
    height: 96px;
    border-radius: 50%;
    border: none;
    background: rgba(0, 0, 0, 0.65);
    color: #fff;
    box-shadow: 0 4px 24px rgba(0, 0, 0, 0.5);
    cursor: pointer;
  }
  .clip-play-btn:hover {
    background: rgba(255, 255, 255, 0.22);
  }
  .clip-play-btn:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 3px;
  }
  .clip-play-icon {
    width: 52px;
    height: 52px;
  }
  .clip-paused {
    position: absolute;
    inset: 0;
    z-index: 12;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
  }
  .clip-paused .clip-play-btn {
    pointer-events: auto;
  }
  .clip-paused-label {
    position: absolute;
    top: calc(50% + 60px);
    font-family: var(--font-family-disp);
    font-weight: 800;
    font-size: 0.85rem;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--color-text);
    background: rgba(0, 0, 0, 0.65);
    padding: 3px 8px;
  }
`
