import type { ExposedSheet } from '../../../shared/document'
import type {
  BathComparison, BathEvent, BathEventKind, BathMode, BathResult, BathSheetResult,
  BathWarning, PlanCheck, PlanMap, PendingSheet, SheetComparison, SheetPlan, WaterChange,
} from './types'

/** Litres of clean water reserved for every sheet sharing a tray. */
export const waterPerSheet = 0.75
export const minTrayLitres = 0.5
export const maxTrayLitres = 12
export const baseDevelopSeconds = 3.2
/** Litres of developing liquid that stay on a sheet when it is lifted. */
export const carryLitres = 0.012
/** Integration step of the shared-water clock, in seconds. */
const stepSeconds = 0.01
/** Developer released by one sheet over one full development. */
const releasePerProgress = 0.55
/** Absorption of dissolved developer by the pale and the deeply exposed areas. */
const absorbLight = 0.5
const absorbDeep = 0.13
/** Extra pickup from the film of liquid carried out on the lifted sheet itself. */
const carryPickup = 0.06
/** Maps absorbed developer to a visible stain, 0–1. */
const stainGain = 1.8

interface RunSheet {
  id: string
  title: string
  exposed: ExposedSheet
  entry: number
  develop: number
  lift: number
  order: number
}

interface SheetState {
  progress: number
  light: number
  deep: number
}

interface Tray {
  key: string
  volume: number
  solute: number
  occupants: Set<string>
}

interface PlannedEvent {
  at: number
  kind: BathEventKind
  sheet?: RunSheet
  change?: WaterChange
}

function finite(value: number, fallback: number) {
  return Number.isFinite(value) ? value : fallback
}

export function sanitizeVolume(volume: number) {
  return Math.min(maxTrayLitres, Math.max(minTrayLitres, finite(volume, 4.5)))
}

export function sheetCapacity(volume: number) {
  return Math.max(0, Math.floor(sanitizeVolume(volume) / waterPerSheet + 1e-9))
}

export function defaultPlan(): SheetPlan {
  return { entry: 0, develop: baseDevelopSeconds, earlyLift: 0 }
}

export function planOf(plans: PlanMap, id: string): SheetPlan {
  return plans[id] ?? defaultPlan()
}

export function liftTime(plan: SheetPlan) {
  const entry = Math.max(0, finite(plan.entry, 0))
  const develop = Math.max(0.2, finite(plan.develop, baseDevelopSeconds))
  const early = Math.min(develop, Math.max(0, finite(plan.earlyLift, 0)))
  return { entry, develop, lift: entry + develop - early }
}

/** Unique, stable run order: earliest entry first, then batch order. */
function toRunSheets(sheets: PendingSheet[], plans: PlanMap): RunSheet[] {
  return sheets
    .map((sheet, order) => ({ ...sheet, ...liftTime(planOf(plans, sheet.id)), order }))
    .sort((a, b) => a.entry - b.entry || a.order - b.order)
}

function stainOf(absorbed: number) {
  return 1 - Math.exp(-stainGain * Math.max(0, absorbed))
}

function resultFor(sheet: RunSheet, entryOrder: number, state: SheetState, carriedOut: number): BathSheetResult {
  return {
    id: sheet.id,
    title: sheet.title,
    entryOrder,
    entry: sheet.entry,
    lift: sheet.lift,
    develop: sheet.develop,
    progress: state.progress,
    soaked: Math.max(0, sheet.lift - sheet.entry),
    contaminationLight: state.light,
    contaminationDeep: state.deep,
    stainLight: stainOf(state.light),
    stainDeep: stainOf(state.deep),
    carriedOut,
  }
}

/**
 * Integrates every sheet on one clock. All sheets active in a step read the same
 * concentration and release into the same volume, so a sheet that enters while
 * another is still washing meets that sheet's residue; finishing one sheet before
 * starting the next is deliberately not modelled here.
 */
export function simulate(
  mode: BathMode,
  sheets: PendingSheet[],
  plans: PlanMap,
  changes: WaterChange[],
  volume: number,
): BathResult {
  const trayVolume = sanitizeVolume(volume)
  const runs = toRunSheets(sheets, plans)
  const changeList = changes
    .filter(item => Number.isFinite(item.at))
    .map(item => ({ ...item, at: Math.max(0, item.at), fraction: Math.min(1, Math.max(0, finite(item.fraction, 0))) }))
    .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))

  const trays = new Map<string, Tray>()
  const state = new Map<string, SheetState>()
  const carriedById = new Map<string, number>()
  const events: BathEvent[] = []
  let eventOrder = 0
  let waterUsed = 0
  let carriedTotal = 0
  let peakSheets = 0
  let maxConcentration = 0

  const log = (at: number, kind: BathEventKind, detail: string, sheet?: RunSheet) => {
    events.push({ order: eventOrder++, at, kind, sheetId: sheet?.id, title: sheet?.title, detail })
  }

  const trayKey = (sheet: RunSheet) => mode === 'combined' ? 'shared' : `solo:${sheet.id}`
  const concentration = (tray: Tray) => tray.solute / tray.volume
  const allOccupancy = () => new Set([...trays.values()].flatMap(tray => [...tray.occupants])).size

  function enter(sheet: RunSheet) {
    const key = trayKey(sheet)
    let tray = trays.get(key)
    if (!tray) {
      tray = { key, volume: trayVolume, solute: 0, occupants: new Set() }
      trays.set(key, tray)
      waterUsed += trayVolume
    }
    tray.occupants.add(sheet.id)
    state.set(sheet.id, { progress: 0, light: 0, deep: 0 })
    peakSheets = Math.max(peakSheets, allOccupancy())
    const label = mode === 'combined' ? '注水' : sheet.title
    if (mode === 'separate') log(sheet.entry, 'fill', `为「${label}」注入 ${trayVolume.toFixed(1)} L 清水`, sheet)
    log(sheet.entry, 'enter', mode === 'combined'
      ? `入槽；此刻槽内 ${tray.occupants.size} 张共用 ${tray.volume.toFixed(1)} L 水，污染指数 ${(concentration(tray) * 100).toFixed(0)}`
      : `入单张槽；只接触本槽 ${tray.volume.toFixed(1)} L 水，污染指数 0`, sheet)
  }

  function lift(sheet: RunSheet) {
    const tray = trays.get(trayKey(sheet))
    const current = state.get(sheet.id)
    if (!tray || !current) return
    // The concentration is read for every sheet lifted at this instant before
    // any of them removes liquid, so sheets leaving together see one water.
    const load = concentration(tray)
    const carried = load * carryLitres
    current.light += load * carryPickup
    current.deep += load * carryPickup * 0.22
    carriedById.set(sheet.id, carried)
    carriedTotal += carried
    log(sheet.lift, 'lift', mode === 'combined'
      ? `起纸，带走 ${(carryLitres * 1000).toFixed(0)} mL 残液（污染指数 ${(load * 100).toFixed(0)}）；槽内还剩 ${tray.occupants.size} 张`
      : `起纸，带走 ${(carryLitres * 1000).toFixed(0)} mL 残液（本槽污染指数 ${(load * 100).toFixed(0)}）`, sheet)
    liftPending.push({ sheet, tray, carried })
  }

  function change(item: WaterChange) {
    // Only a tray that still holds a sheet is actually emptied and refilled;
    // a tray whose sheet has already been lifted adds no water to the tally.
    const active = [...trays.values()].filter(tray => tray.occupants.size > 0)
    for (const tray of active) {
      tray.solute *= 1 - item.fraction
      waterUsed += tray.volume * item.fraction
    }
    if (!active.length) {
      log(item.at, 'change', `换水 ${Math.round(item.fraction * 100)}% 时槽内没有纸，这次换水不生效`)
      return
    }
    const titles = active.flatMap(tray => [...tray.occupants])
      .map(id => runs.find(sheet => sheet.id === id)?.title)
      .filter((title): title is string => Boolean(title))
      .join('、')
    const poured = active.reduce((sum, tray) => sum + tray.volume, 0) * item.fraction
    const after = Math.max(0, ...active.map(concentration))
    log(item.at, 'change', `换水 ${Math.round(item.fraction * 100)}%，倒入 ${poured.toFixed(1)} L 清水；污染指数降至 ${(after * 100).toFixed(0)}；槽内：${titles}`)
  }

  const timeline: PlannedEvent[] = []
  for (const sheet of runs) {
    timeline.push({ at: sheet.entry, kind: 'enter', sheet })
    timeline.push({ at: sheet.lift, kind: 'lift', sheet })
  }
  for (const item of changeList) timeline.push({ at: item.at, kind: 'change', change: item })
  timeline.sort((a, b) => a.at - b.at || rank(a.kind) - rank(b.kind))

  const duration = runs.reduce((longest, sheet) => Math.max(longest, sheet.lift), 0)
  const steps = Math.max(1, Math.ceil(duration / stepSeconds - 1e-9))
  let cursor = 0

  const liftPending: { sheet: RunSheet; tray: Tray; carried: number }[] = []

  function commitLifts() {
    while (liftPending.length) {
      const pending = liftPending.shift()!
      pending.tray.solute = Math.max(0, pending.tray.solute - pending.carried)
      pending.tray.occupants.delete(pending.sheet.id)
    }
  }

  function applyEvents(at: number) {
    // One instant is one water: all entries first read the tray, all lifts read
    // the same concentration, then lifts remove their liquid, then a change
    // dilutes whatever is left. Sheet order inside the log never changes the
    // chemistry for sheets sharing an instant.
    const due: PlannedEvent[] = []
    while (cursor < timeline.length && timeline[cursor].at <= at + 1e-9) due.push(timeline[cursor++])
    for (const event of due) if (event.kind === 'enter' && event.sheet) enter(event.sheet)
    for (const event of due) if (event.kind === 'lift' && event.sheet) lift(event.sheet)
    commitLifts()
    for (const event of due) if (event.kind === 'change' && event.change) change(event.change)
  }

  applyEvents(0)
  for (const tray of trays.values()) maxConcentration = Math.max(maxConcentration, concentration(tray))
  peakSheets = Math.max(peakSheets, allOccupancy())

  for (let step = 1; step <= steps; step++) {
    const at = Math.min(duration, step * stepSeconds)
    const from = at - stepSeconds
    // The interval (from, at] is integrated before the events stamped at `at`:
    // a sheet lifted at t has soaked right up to t, and a change at t dilutes
    // the water the remaining sheets meet from t onward.
    const released = new Map<string, number>()
    for (const sheet of runs) {
      const current = state.get(sheet.id)
      if (!current || current.progress >= 1) continue
      if (sheet.entry > from + 1e-9 || sheet.lift < at - 1e-9) continue
      const tray = trays.get(trayKey(sheet))
      if (!tray) continue
      const load = concentration(tray)
      const increment = Math.min(1 - current.progress, stepSeconds / sheet.develop)
      if (increment <= 0) continue
      current.light += load * absorbLight * increment
      current.deep += load * absorbDeep * increment
      current.progress = Math.min(1, current.progress + increment)
      released.set(tray.key, (released.get(tray.key) ?? 0) + increment * releasePerProgress)
    }
    // Release is committed only after every active sheet has read this step's
    // concentration, keeping sheets that entered together exactly in step.
    for (const [key, amount] of released) {
      const tray = trays.get(key)
      if (tray) tray.solute += amount
    }
    for (const tray of trays.values()) maxConcentration = Math.max(maxConcentration, concentration(tray))
    applyEvents(at)
    if (at >= duration) break
  }

  const results = runs.map((sheet, index) => {
    const current = state.get(sheet.id) ?? { progress: 0, light: 0, deep: 0 }
    return resultFor(sheet, index + 1, current, carriedById.get(sheet.id) ?? 0)
  })

  return {
    mode,
    volume: trayVolume,
    capacity: sheetCapacity(trayVolume),
    sheetCount: runs.length,
    waterUsed,
    finalVolume: trayVolume,
    duration,
    peakSheets,
    maxConcentration,
    totalCarriedOut: carriedTotal,
    sheets: results,
    events: events
      .sort((a, b) => a.at - b.at || a.order - b.order)
      .map((event, index) => ({ ...event, order: index })),
  }
}

function rank(kind: BathEventKind) {
  // Lifts free tray room and remove liquid before a change dilutes the tray, and
  // only then does a sheet entering at the same instant meet that water.
  return kind === 'lift' ? 0 : kind === 'change' ? 1 : 2
}

/** Sheets that cannot fit in the shared tray at their planned moment of entry. */
export function capacityCheck(sheets: PendingSheet[], plans: PlanMap, volume: number) {
  const capacity = sheetCapacity(volume)
  const runs = toRunSheets(sheets, plans)
  const points = runs
    .flatMap(sheet => [{ at: sheet.entry, sheet, entering: true }, { at: sheet.lift, sheet, entering: false }])
    .sort((a, b) => a.at - b.at || Number(a.entering) - Number(b.entering))
  const occupied = new Set<string>()
  const blocked: RunSheet[] = []
  let peak = 0
  for (const point of points) {
    if (!point.entering) {
      occupied.delete(point.sheet.id)
      continue
    }
    if (occupied.size + 1 > capacity) {
      if (!blocked.some(sheet => sheet.id === point.sheet.id)) blocked.push(point.sheet)
    } else {
      occupied.add(point.sheet.id)
      peak = Math.max(peak, occupied.size)
    }
  }
  return { capacity, blocked, peak }
}

export function checkPlan(
  sheets: PendingSheet[],
  plans: PlanMap,
  changes: WaterChange[],
  volume: number,
  mode: BathMode = 'combined',
): PlanCheck {
  const trayVolume = sanitizeVolume(volume)
  const capacity = sheetCapacity(trayVolume)
  const warnings: BathWarning[] = []
  const runs = toRunSheets(sheets, plans)
  const blocked = mode === 'combined' ? capacityCheck(sheets, plans, trayVolume).blocked : []

  if (blocked.length) {
    warnings.push({
      kind: 'capacity',
      sheetIds: blocked.map(sheet => sheet.id),
      message: `水槽 ${trayVolume.toFixed(1)} L，每张纸需 ${waterPerSheet} L，最多同时容纳 ${capacity} 张。无法同时入槽：${blocked.map(sheet => `「${sheet.title}」`).join('、')}。请错开入水时间、加大水量，或改为分开冲洗。`,
    })
  }
  if (!Number.isFinite(volume) || volume < minTrayLitres || volume > maxTrayLitres) {
    warnings.push({ kind: 'notice', sheetIds: [], message: `水量已按水槽范围调整到 ${trayVolume.toFixed(1)} L（${minTrayLitres}–${maxTrayLitres} L）。` })
  }

  for (const sheet of runs) {
    const plan = plans[sheet.id] ?? defaultPlan()
    if (!Number.isFinite(plan.entry) || plan.entry < 0) {
      warnings.push({ kind: 'timing', sheetIds: [sheet.id], message: `「${sheet.title}」的入水时间需为 0 s 或更晚。` })
    }
    if (!Number.isFinite(plan.develop) || plan.develop <= 0) {
      warnings.push({ kind: 'timing', sheetIds: [sheet.id], message: `「${sheet.title}」的显影时长需大于 0 s。` })
    }
    if (plan.earlyLift > plan.develop) {
      warnings.push({ kind: 'lift', sheetIds: [sheet.id], message: `「${sheet.title}」提前起纸超过自身显影时长，会在显影尚未开始时被提起。` })
    } else if (plan.earlyLift > 0) {
      warnings.push({ kind: 'lift', sheetIds: [sheet.id], message: `「${sheet.title}」将提前 ${plan.earlyLift.toFixed(1)} s 起纸，浅部停留在未显影的淡色。` })
    }
  }

  for (const item of changes) {
    if (!Number.isFinite(item.at) || item.at < 0) {
      warnings.push({ kind: 'change', sheetIds: [], message: '换水时间需为 0 s 或更晚。' })
      continue
    }
    if (!(item.fraction > 0) || item.fraction > 1) {
      warnings.push({ kind: 'change', sheetIds: [], message: `换水比例需在 1%–100% 之间（当前 ${Math.round(item.fraction * 100)}%）。` })
      continue
    }
    if (!runs.some(sheet => item.at >= sheet.entry && item.at < sheet.lift)) {
      warnings.push({ kind: 'notice', sheetIds: [], message: `第 ${item.at.toFixed(1)} s 的换水没有纸在槽内，这次换水不会改变任何纸样。` })
    }
  }

  if (mode === 'combined' && sheets.length > 1 && changes.length === 0 && !blocked.length) {
    warnings.push({
      kind: 'notice',
      sheetIds: sheets.map(sheet => sheet.id),
      message: '同槽水由多张纸共用：后入水的纸会接到先前纸带出的显影液，浅部比深部先显脏；中途换水可以稀释这份残留。',
    })
  }

  return {
    capacity,
    volume: trayVolume,
    warnings,
    blocked: blocked.length > 0,
    blockedIds: blocked.map(sheet => sheet.id),
  }
}

export function compareBaths(
  sheets: PendingSheet[],
  plans: PlanMap,
  changes: WaterChange[],
  volume: number,
): BathComparison {
  const check = checkPlan(sheets, plans, changes, volume, 'combined')
  const separate = simulate('separate', sheets, plans, changes, volume)
  const combined = check.blocked ? null : simulate('combined', sheets, plans, changes, volume)
  const comparisons: SheetComparison[] = separate.sheets.map(alone => {
    const inShared = combined?.sheets.find(sheet => sheet.id === alone.id)
    return {
      id: alone.id,
      title: alone.title,
      separate: alone,
      combined: inShared,
      deltaLight: inShared ? inShared.stainLight - alone.stainLight : 0,
      deltaDeep: inShared ? inShared.stainDeep - alone.stainDeep : 0,
    }
  })
  return { separate, combined, check, sheets: comparisons }
}
