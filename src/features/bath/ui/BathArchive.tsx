import { Archive, Trash2 } from 'lucide-react'
import type { BathRecord } from '../../../shared/document'
import { percent, signedPercent } from './BathParts'

export function BathArchive({ records, error, remove }: { records: BathRecord[]; error: string; remove: (id: string) => void }) {
  return <section className="bath-archive" aria-labelledby="bath-archive-title">
    <div className="panel-heading">
      <span className="sequence">07</span><h2 id="bath-archive-title">同槽记录</h2><Archive size={17}/>
      <span className="bath-count">{records.length} 条</span>
    </div>
    {error && <p role="alert" className="bath-blocked">{error}</p>}
    {records.length === 0 && <p className="bath-empty">对照两版后可以收进这里；每条记录都带着中途换水与纸件进出的实际顺序。</p>}
    <div className="bath-archive-list">
      {records.map(record => <article className="bath-archive-card" key={record.id}>
        <header>
          <div><strong>{record.title}</strong><span>{new Date(record.date).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></div>
          <button type="button" className="icon-button" aria-label={`移除同槽记录：${record.title}`} title="移除记录" onClick={() => remove(record.id)}><Trash2 size={14}/></button>
        </header>
        <p className="bath-archive-meta">{record.volume.toFixed(1)} L 槽 · 用水 {record.waterUsed.toFixed(1)} L · {record.sheets.length} 张 · 峰值污染指数 {Math.round(record.maxConcentration * 100)}</p>
        <div className="bath-archive-sheets">
          {record.sheets.map(sheet => <figure key={sheet.id}>
            <div className="bath-archive-pair">
              <img src={sheet.soloImage} alt={`${sheet.title}分开冲洗`}/>
              <img src={sheet.image} alt={`${sheet.title}同槽冲洗`}/>
            </div>
            <figcaption>
              <strong>{sheet.title}</strong>
              <span>入 {sheet.entry.toFixed(1)} s · 起 {sheet.lift.toFixed(1)} s</span>
              <span>浅部 {percent(sheet.stainLight, 1)}（{signedPercent(sheet.deltaLight)}）· 深部 {percent(sheet.stainDeep, 1)}（{signedPercent(sheet.deltaDeep)}）</span>
            </figcaption>
          </figure>)}
        </div>
        <details>
          <summary>中途换水与进出顺序（{record.events.length} 步）</summary>
          <ol className="bath-archive-events">
            {record.events.map((event, index) => <li key={index}>
              <time>{event.at.toFixed(2)} s</time>
              <span className={`bath-log-kind log-${event.kind}`}>{event.kind === 'fill' ? '注水' : event.kind === 'enter' ? '入槽' : event.kind === 'lift' ? '起纸' : '换水'}</span>
              <span>{event.title ? `${event.title}：` : ''}{event.detail}</span>
            </li>)}
          </ol>
        </details>
      </article>)}
    </div>
  </section>
}
