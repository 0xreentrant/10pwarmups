import { getSeriesName, type ScheduleState, type SeriesId } from "../../data/warmupSchedule"

const PILL_BASE = "px-2 py-1 text-[10px] tracking-wide uppercase border"
const BOX_BASE = "mb-4 px-2 py-2 border text-[11px] tracking-wide uppercase"

function TodayBanner({
  isTrainingDay,
  featuredGroup,
  featuredDeckId,
  weekSummary,
}: {
  isTrainingDay: boolean
  featuredGroup: SeriesId | null
  featuredDeckId: string | null
  weekSummary: string
}) {
  if (isTrainingDay && featuredGroup) {
    return (
      <div className={`${BOX_BASE} border-accent`}>
        Today · <span className="text-accent font-disp font-bold">{featuredDeckId ?? featuredGroup}</span> · {getSeriesName(featuredGroup)}
      </div>
    )
  }

  return (
    <div className="mb-4 pb-4 border-b border-border">
      <p className="text-[0.65rem] tracking-[0.18em] uppercase text-muted mb-2">Today</p>
      <p className="font-disp font-bold text-[0.95rem] uppercase tracking-wide mb-1">No scheduled warmup</p>
      <p className="text-muted text-[11px]">This week&apos;s warmups were {weekSummary}.</p>
    </div>
  )
}

function WeekPills({
  weekDays,
  onGroupSelect,
  onRestSelect,
}: {
  weekDays: ScheduleState["weekDays"]
  onGroupSelect: (group: SeriesId) => void
  onRestSelect: () => void
}) {
  return (
    <div className="flex flex-wrap gap-1 mb-4">
      {weekDays.map(day => {
        const className = [
          PILL_BASE,
          day.isToday ? "border-accent text-accent" : "border-border text-muted",
          "hover:text-accent transition-colors cursor-pointer",
        ].join(" ")
        const label = `${day.label}${day.deckId ? ` ${day.deckId}` : day.group ? ` ${day.group}` : " rest"}`

        return (
          <button
            key={day.label}
            type="button"
            className={className}
            onClick={() => day.group ? onGroupSelect(day.group) : onRestSelect()}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}

interface WarmupScheduleTrackerProps {
  state: ScheduleState
  weekSummary: string
  onGroupSelect: (group: SeriesId) => void
  onRestSelect: () => void
  demo?: boolean
}

export default function WarmupScheduleTracker({
  state,
  weekSummary,
  onGroupSelect,
  onRestSelect,
  demo = false,
}: WarmupScheduleTrackerProps) {
  const isCurrentWeek = state.weekNumber === state.currentWeekNumber

  return (
    <div data-beta-demo={demo ? "tracker" : undefined}>
      <p className="text-[0.65rem] tracking-[0.18em] uppercase text-muted mb-2">
        {isCurrentWeek ? "This week's schedule" : `Week ${state.weekNumber} schedule`}
      </p>
      <WeekPills weekDays={state.weekDays} onGroupSelect={onGroupSelect} onRestSelect={onRestSelect} />
      {isCurrentWeek ? (
        <TodayBanner
          isTrainingDay={state.isTrainingDay}
          featuredGroup={state.featuredGroup}
          featuredDeckId={state.featuredDeckId}
          weekSummary={weekSummary}
        />
      ) : (
        <div className={`${BOX_BASE} border-border text-muted`}>
          {`Viewing week ${state.weekNumber} · Current week is ${state.currentWeekNumber}`}
        </div>
      )}
    </div>
  )
}
