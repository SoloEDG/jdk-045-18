import { useEffect, useState } from 'react'
import type { BathComparison, BathViewMode, PendingSheet } from '../model/types'
import { sheetPrint } from '../lib/bathImage'
import { percent, signedPercent, stainLabel } from './BathParts'

interface Rendered {
  solo: string
  mixed: string
}

export interface RenderPayload {
  sheets: { id: string; title: string; soloImage: string; image: string }[]
}

export function BathResultPanel({ comparison, view, sheets, onRendered }: { comparison: BathComparison; view: BathViewMode; sheets: PendingSheet[]; onRendered?: (payload: RenderPayload) => void }) {
  const [rendered, setRendered] = useState<Record<string, Rendered>>({})

  useEffect(() => {
    let cancelled = false
    const next: Record<string, Rendered> = {}
    for (const sheet of sheets) {
      const row = comparison.sheets.find(candidate => candidate.id === sheet.id)
      if (!row) continue
      const solo = sheetPrint(sheet, row.separate)
      next[sheet.id] = { solo, mixed: row.combined ? sheetPrint(sheet, row.combined) : solo }
    }
    if (!cancelled) {
      setRendered(next)
      onRendered?.({ sheets: sheets.map(sheet => ({ id: sheet.id, title: sheet.title, soloImage: next[sheet.id]?.solo ?? '', image: next[sheet.id]?.mixed ?? '' })) })
    }
    return () => { cancelled = true }
  }, [comparison, sheets])

  const maxDelta = Math.max(0.001, ...comparison.sheets.map(row => Math.max(row.deltaLight, row.deltaDeep)))
  const sharedMissing = !comparison.combined

  return <div className="bath-results">
    <div className="bath-sheet-head">
      <strong>{view === 'both' ? '分开洗与合在一起洗' : view === 'separate' ? '分开洗（每张独享一槽水）' : '合在一起洗（同槽共用水）'}</strong>
      <span className="bath-meta">同槽用水 {comparison.combined?.waterUsed.toFixed(1) ?? '—'} L · 单张合计 {comparison.separate.waterUsed.toFixed(1)} L</span>
    </div>
    {sharedMissing && <p className="bath-blocked" role="alert">{comparison.check.warnings.find(warning => warning.kind === 'capacity')?.message}</p>}
    {view === 'both' && <p className="bath-hint">浅部是纸上透光多、显影后最淡的区域；深部是被物件压住、几乎未曝光的边框与叶脉。残留先让浅部发黄。</p>}
    {view === 'both' && <Verdict comparison={comparison}/>}
    {view === 'both' && comparison.sheets.length > 1 && <div className="bath-diff" aria-label="浅部与深部污染差">
      <div className="bath-diff-legend"><span>纸样</span><span>浅部差</span><span>深部差</span></div>
      {comparison.sheets.map(row => <div className="bath-diff-row" key={row.id}>
        <span>{row.title}</span>
        <span className="bath-diff-bar"><i style={{ width: `${Math.min(100, (Math.abs(row.deltaLight) / maxDelta) * 100)}%` }}/><b>{row.combined ? signedPercent(row.deltaLight) : '—'}</b></span>
        <span className="bath-diff-bar deep"><i style={{ width: `${Math.min(100, (Math.abs(row.deltaDeep) / maxDelta) * 100)}%` }}/><b>{row.combined ? signedPercent(row.deltaDeep) : '—'}</b></span>
      </div>)}
    </div>}
    <div className={`bath-compare-grid ${view === 'both' ? 'both' : 'single'}`}>
      {comparison.sheets.map(row => {
        const pair = rendered[row.id]
        const shown = view === 'separate' ? row.separate : row.combined
        if (!shown) return null
        return <figure className="bath-card" key={row.id}>
          <div className="bath-card-images">
            {(view === 'both' || view === 'separate') && <div>
              {pair?.solo ? <img src={pair.solo} alt={`${row.title}分开冲洗`}/> : <span className="bath-rendering">生成中…</span>}
              <figcaption>分开洗</figcaption>
            </div>}
            {(view === 'both' || view === 'combined') && <div>
              {pair?.mixed ? <img src={pair.mixed} alt={`${row.title}同槽冲洗`}/> : <span className="bath-rendering">生成中…</span>}
              <figcaption>同槽洗</figcaption>
            </div>}
          </div>
          <div className="bath-card-meta">
            <strong>{row.title}</strong>
            <span>入 {shown.entry.toFixed(1)} s · 起 {shown.lift.toFixed(1)} s · 显影 {percent(shown.progress)}</span>
            {view === 'both' && row.combined
              ? <span>浅部 {percent(row.combined.stainLight, 1)}（{signedPercent(row.deltaLight)}）· 深部 {percent(row.combined.stainDeep, 1)}（{signedPercent(row.deltaDeep)}）</span>
              : <span>浅部 {percent(shown.stainLight, 1)} · 深部 {percent(shown.stainDeep, 1)} · {stainLabel(Math.max(shown.stainLight, shown.stainDeep))}</span>}
          </div>
        </figure>
      })}
    </div>
    <BathEventLog comparison={comparison} view={view}/>
  </div>
}

function Verdict({ comparison }: { comparison: BathComparison }) {
  if (!comparison.combined) return null
  const rows = comparison.sheets.filter(row => row.combined)
  if (!rows.length) return null
  const worst = rows.reduce((most, row) => Math.max(most, Math.abs(row.deltaLight), Math.abs(row.deltaDeep)), 0)
  const firstDirtied = rows.reduce((worstRow, row) => (row.combined!.stainLight > worstRow.combined!.stainLight ? row : worstRow), rows[0])
  const sameWater = comparison.combined.peakSheets > 1
  const reuse = comparison.combined.waterUsed < comparison.separate.waterUsed - 0.001
  const verdict = worst < 0.02
    ? '两版差别极小：这批纸按当前时间入水时，共用一槽几乎看不出额外污染。'
    : `浅部最多相差 ${(worst * 100).toFixed(1)} 个百分点；同槽里颜色最重的浅部出现在「${firstDirtied.title}」，因为它接到的残留最多。`
  return <div className="bath-verdict">
    <div className="bath-sheet-head"><strong>结论</strong>{sameWater && <span className="bath-meta">同槽时最多同时 {comparison.combined.peakSheets} 张</span>}</div>
    <p>{verdict}</p>
    <p className="bath-hint">
      深部吸收的残留只有浅部的约四分之一，所以深部几乎是完好的蓝，脏的是浅部与未曝光边框。
      {reuse ? `同槽共用 ${comparison.combined.waterUsed.toFixed(1)} L，分开洗要 ${comparison.separate.waterUsed.toFixed(1)} L。` : ''}
    </p>
  </div>
}

function BathEventLog({ comparison, view }: { comparison: BathComparison; view: BathViewMode }) {
  const result = view === 'separate' ? comparison.separate : comparison.combined
  if (!result) return null
  return <div className="bath-log">
    <div className="bath-sheet-head"><strong>实际进出的顺序</strong><span className="bath-meta">{view === 'separate' ? '单张槽' : '共用槽'} · {result.events.length} 步</span></div>
    <ol>
      {result.events.map(event => <li key={event.order} className={`bath-log-${event.kind}`}>
        <time>{event.at.toFixed(2)} s</time>
        <span className="bath-log-kind">{event.kind === 'fill' ? '注水' : event.kind === 'enter' ? '入槽' : event.kind === 'lift' ? '起纸' : '换水'}</span>
        <span>{event.title ? `${event.title}：` : ''}{event.detail}</span>
      </li>)}
    </ol>
  </div>
}
