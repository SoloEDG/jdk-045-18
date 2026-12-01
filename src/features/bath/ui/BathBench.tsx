import { useMemo, useRef, useState } from 'react'
import { Archive, Droplets, Plus, Trash2, Waves } from 'lucide-react'
import type { PendingSheet, PlanMap, WaterChange } from '../model/types'
import { capacityCheck, planOf, waterPerSheet } from '../model/simulate'
import { formatClock, percent } from './BathParts'
import type { BathComparison } from '../model/types'
import { BathResultPanel } from './BathResultPanel'
import type { RenderPayload } from './BathResultPanel'
import { BathTimeline } from './BathTimeline'

interface Props {
  pending: PendingSheet[]
  volume: number
  capacity: number
  plans: PlanMap
  changes: WaterChange[]
  blockedIds: string[]
  blocked: boolean
  view: 'idle' | 'separate' | 'combined' | 'both'
  setVolume: (volume: number) => void
  setPlan: (id: string, patch: { entry?: number; develop?: number; earlyLift?: number }) => void
  addChange: (at: number) => void
  updateChange: (id: string, patch: Partial<WaterChange>) => void
  removeChange: (id: string) => void
  runSeparate: () => void
  runCombined: () => void
  runBoth: () => void
  showPlan: () => void
  removePending: (id: string) => void
  renamePending: (id: string, title: string) => void
  clearPending: () => void
  comparison: BathComparison
  saveBath: (title: string, images: RenderPayload | null) => boolean
  saveError: string
}

export function BathBench(props: Props) {
  const { pending, volume, capacity, plans, changes, blocked, blockedIds, view } = props
  const [nextChange, setNextChange] = useState(1.6)
  const rendered = useRef<RenderPayload | null>(null)
  const occupancy = useMemo(() => capacityCheck(pending, plans, volume), [pending, plans, volume])

  if (!pending.length) {
    return <section className="bath-bench" aria-labelledby="bath-title">
      <div className="panel-heading"><span className="sequence">06</span><h2 id="bath-title">同槽冲洗</h2><Waves size={17}/></div>
      <p className="bath-empty">曝好的纸可以直接「加入待洗组」，再在同一槽水里比较分开冲洗与合在一起冲洗的差别。</p>
    </section>
  }

  return <section className="bath-bench" aria-labelledby="bath-title">
    <div className="panel-heading">
      <span className="sequence">06</span><h2 id="bath-title">同槽冲洗</h2><Waves size={17}/>
      <span className="bath-count">{pending.length} 张待洗</span>
    </div>

    <div className="bath-body">
      <div className="bath-tray-config">
        <label className="bath-slider">
          <span>水槽水量</span>
          <output>{volume.toFixed(1)} L</output>
          <input aria-label="水槽水量" type="range" min={0.5} max={12} step={0.5} value={volume}
            onChange={event => props.setVolume(Number(event.target.value))}/>
        </label>
        <p className="bath-hint">每张纸按 {waterPerSheet} L 计，本槽可同时容纳 <strong>{capacity}</strong> 张；当前计划同时最多 {Math.min(capacity, occupancy.peak)} 张。</p>
      </div>

      <ol className="bath-sheets" aria-label="待洗纸样">
        {pending.map(sheet => {
          const plan = planOf(plans, sheet.id)
          const liftAt = Math.max(plan.entry, plan.entry + plan.develop - plan.earlyLift)
          const blockedHere = blockedIds.includes(sheet.id)
          return <li key={sheet.id} className={`bath-sheet ${blockedHere ? 'is-blocked' : ''}`}>
            <div className="bath-sheet-head">
              <input className="bath-title-input" aria-label={`纸样名称：${sheet.title}`} defaultValue={sheet.title}
                onBlur={event => props.renamePending(sheet.id, event.target.value)}/>
              {blockedHere && <span className="bath-tag warn">无法同时入槽</span>}
              <button type="button" className="icon-button" aria-label={`移出待洗组：${sheet.title}`} title="移出待洗组" onClick={() => props.removePending(sheet.id)}><Trash2 size={14}/></button>
            </div>
            <div className="bath-sheet-times">
              <label><span>入水</span><input aria-label={`${sheet.title}入水时间`} type="number" min={0} step={0.1} value={plan.entry}
                onChange={event => props.setPlan(sheet.id, { entry: Number(event.target.value) })}/><em>s</em></label>
              <label><span>显影</span><input aria-label={`${sheet.title}显影时长`} type="number" min={0.2} step={0.1} value={plan.develop}
                onChange={event => props.setPlan(sheet.id, { develop: Number(event.target.value) })}/><em>s</em></label>
              <label><span>提前起纸</span><input aria-label={`${sheet.title}提前起纸`} type="number" min={0} step={0.1} value={plan.earlyLift}
                onChange={event => props.setPlan(sheet.id, { earlyLift: Number(event.target.value) })}/><em>s</em></label>
              <span className="bath-lift">起于 {formatClock(liftAt)}</span>
            </div>
          </li>
        })}
      </ol>

      <div className="bath-changes">
        <div className="bath-sheet-head"><strong>中途换水</strong><span className="bath-meta">可从槽中提起一张、换水，或加下一张</span></div>
        {changes.length === 0 && <p className="bath-hint">尚未安排换水；同槽残留会一直累积到纸离水。</p>}
        {changes.map(change => <div className="bath-change" key={change.id}>
          <label><span>时间</span><input aria-label="换水时间" type="number" min={0} step={0.1} value={change.at}
            onChange={event => props.updateChange(change.id, { at: Number(event.target.value) })}/><em>s</em></label>
          <label><span>换水比例</span><input aria-label="换水比例" type="range" min={5} max={100} step={5} value={Math.round(change.fraction * 100)}
            onChange={event => props.updateChange(change.id, { fraction: Number(event.target.value) / 100 })}/><span>{percent(change.fraction)}</span></label>
          <button type="button" className="icon-button" aria-label="移除这次换水" title="移除换水" onClick={() => props.removeChange(change.id)}><Trash2 size={14}/></button>
        </div>)}
        <div className="bath-add-change">
          <label><span>换水时间</span><input aria-label="新的换水时间" type="number" min={0} step={0.1} value={nextChange} onChange={event => setNextChange(Number(event.target.value))}/><em>s</em></label>
          <button type="button" className="secondary" onClick={() => { props.addChange(nextChange); setNextChange(Math.round((nextChange + 1) * 10) / 10) }}><Plus size={14}/>加入换水</button>
        </div>
      </div>

      <div className="bath-actions">
        <button type="button" className="secondary" onClick={props.runSeparate} aria-pressed={view === 'separate'}><Droplets size={15}/>分开洗一次</button>
        <button type="button" className="primary" onClick={props.runCombined} disabled={blocked} aria-pressed={view === 'combined'} title={blocked ? '水槽无法同时容纳所有纸样' : '同槽洗一次'}>
          <Waves size={15}/>合在一起洗一次
        </button>
        <button type="button" className="secondary" onClick={props.runBoth} disabled={blocked}>对照两版</button>
        <button type="button" className="icon-button wide" onClick={props.showPlan} aria-pressed={view === 'idle'}>只调计划</button>
      </div>

      {blocked && <p className="bath-blocked" role="alert">{props.comparison.check.warnings.find(warning => warning.kind === 'capacity')?.message}</p>}

      {view !== 'idle' && <BathResultPanel comparison={props.comparison} view={view} sheets={pending} onRendered={payload => { rendered.current = payload }}/>}
      {view === 'idle' && <BathTimeline comparison={props.comparison} changes={changes}/>}
      {view === 'both' && <div className="bath-save">
        <form onSubmit={event => {
          event.preventDefault()
          const form = event.currentTarget
          const title = String(new FormData(form).get('bathTitle') ?? '')
          if (props.saveBath(title, rendered.current)) form.reset()
        }}>
          <input aria-label="同槽记录名称" name="bathTitle" placeholder="记录名称，如 午后两纸" maxLength={36}/>
          <button type="submit" className="secondary"><Archive size={15}/>收进同槽记录</button>
        </form>
        {props.saveError && <p role="alert">{props.saveError}</p>}
        <p className="bath-hint">记录会保存两版的浅部 / 深部污染、用水量与完整进出水顺序。</p>
      </div>}
    </div>
  </section>
}
