import { useMemo, useState } from 'react'
import type { BathViewMode, PlanMap, PendingSheet, SheetPlan, WaterChange } from './types'
import { compareBaths, planOf, sanitizeVolume, sheetCapacity } from './simulate'

function normalize(batch: PendingSheet[], plans: PlanMap): PlanMap {
  const next: PlanMap = {}
  for (const sheet of batch) next[sheet.id] = planOf(plans, sheet.id)
  return next
}

export function useBath(batch: PendingSheet[]) {
  const [volume, setVolumeState] = useState(3)
  const [plans, setPlans] = useState<PlanMap>({})
  const [changes, setChanges] = useState<WaterChange[]>([])
  const [view, setView] = useState<BathViewMode>('idle')

  const normalized = useMemo(() => normalize(batch, plans), [batch, plans])
  const comparison = useMemo(
    () => compareBaths(batch, normalized, changes, volume),
    [batch, normalized, changes, volume],
  )

  function invalidate() {
    setView('idle')
  }

  return {
    volume,
    capacity: sheetCapacity(volume),
    plans: normalized,
    changes,
    comparison,
    check: comparison.check,
    view,
    setVolume: (next: number) => {
      setVolumeState(sanitizeVolume(next))
      invalidate()
    },
    setPlan: (id: string, patch: Partial<SheetPlan>) => {
      setPlans(current => ({ ...current, [id]: { ...planOf(current, id), ...patch } }))
      invalidate()
    },
    addChange: (at: number) => {
      setChanges(current => [...current, { id: crypto.randomUUID(), at: Math.max(0, at), fraction: 0.5 }])
      invalidate()
    },
    updateChange: (id: string, patch: Partial<WaterChange>) => {
      setChanges(current => current.map(item => item.id === id ? { ...item, ...patch } : item))
      invalidate()
    },
    removeChange: (id: string) => {
      setChanges(current => current.filter(item => item.id !== id))
      invalidate()
    },
    runSeparate: () => setView('separate'),
    runCombined: () => setView(comparison.check.blocked ? 'idle' : 'combined'),
    runBoth: () => setView(comparison.check.blocked ? 'idle' : 'both'),
    showPlan: () => setView('idle'),
  }
}
