import type { BathComparison, WaterChange } from '../model/types'
import { formatClock } from './BathParts'

export function BathTimeline({ comparison, changes }: { comparison: BathComparison; changes: WaterChange[] }) {
  const { separate, combined, check } = comparison
  const duration = Math.max(0.2, combined?.duration ?? separate.duration)
  const sheets = combined?.sheets ?? separate.sheets
  const order = [...sheets].sort((a, b) => a.entry - b.entry || a.entryOrder - b.entryOrder)
  if (!order.length) return null
  const changeEvents = combined?.events.filter(event => event.kind === 'change') ?? []

  return <div className="bath-timeline" aria-label="同槽进出顺序">
    <div className="bath-sheet-head"><strong>槽内实际顺序</strong><span className="bath-meta">先入水 / 先起纸；换水点按真实时间标出</span></div>
    <div className="bath-ruler"><span>0 s</span><span>{formatClock(duration)}</span></div>
    <div className="bath-lanes">
      {order.map(sheet => {
        const left = (sheet.entry / duration) * 100
        const width = Math.max(2, (Math.max(0.1, sheet.lift - sheet.entry) / duration) * 100)
        return <div className="bath-lane" key={sheet.id}>
          <span className="bath-lane-label">{sheet.title}</span>
          <div className="bath-lane-track">
            <span className="bath-bar" style={{ left: `${left}%`, width: `${width}%` }} title={`${formatClock(sheet.entry)} 入槽 → ${formatClock(sheet.lift)} 起纸`}/>
            <span className="bath-bar-label" style={{ left: `${left}%` }}>{formatClock(sheet.entry)} → {formatClock(sheet.lift)}</span>
          </div>
        </div>
      })}
    </div>
    {changes.length > 0 && <ol className="bath-marks">
      {changeEvents.length > 0
        ? changeEvents.map((event, index) => <li key={`${event.at}-${index}`}><span className="bath-mark-dot"/>{formatClock(event.at)} · {event.detail}</li>)
        : [...changes].sort((a, b) => a.at - b.at).map(change => <li key={change.id}><span className="bath-mark-dot"/>{formatClock(change.at)} 换水 {Math.round(change.fraction * 100)}%</li>)}
    </ol>}
    <p className="bath-hint">槽内同时最多 {combined?.peakSheets ?? 0} 张；本槽水量上限 {check.capacity} 张。换水与进出水都按上面的时间顺序执行。</p>
  </div>
}
