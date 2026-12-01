import type { ExposedSheet } from '../../../shared/document'

export type BathMode = 'separate' | 'combined'
export type BathViewMode = 'idle' | 'separate' | 'combined' | 'both'
export type BathEventKind = 'fill' | 'enter' | 'lift' | 'change'

/** Per-sheet timing inside one tray run. All values are seconds from the start of the run. */
export interface SheetPlan {
  entry: number
  develop: number
  /** Seconds cut from the end of the sheet's own development schedule. */
  earlyLift: number
}

export type PlanMap = Record<string, SheetPlan>

export interface WaterChange {
  id: string
  at: number
  /** Fraction of the tray volume replaced with clean water, 0–1. */
  fraction: number
}

/** A sheet waiting to be rinsed, together with the exposure that produced it. */
export interface PendingSheet {
  id: string
  title: string
  exposed: ExposedSheet
}

export interface BathEvent {
  order: number
  at: number
  kind: BathEventKind
  sheetId?: string
  title?: string
  detail: string
}

export interface BathSheetResult {
  id: string
  title: string
  entryOrder: number
  entry: number
  lift: number
  develop: number
  progress: number
  soaked: number
  contaminationLight: number
  contaminationDeep: number
  stainLight: number
  stainDeep: number
  carriedOut: number
  /** Rendered solo control, if the UI has generated it. */
  soloImage?: string
  /** Rendered sheet after the shared tray. */
  image?: string
}

export interface BathResult {
  mode: BathMode
  volume: number
  capacity: number
  sheetCount: number
  waterUsed: number
  finalVolume: number
  duration: number
  peakSheets: number
  maxConcentration: number
  totalCarriedOut: number
  sheets: BathSheetResult[]
  events: BathEvent[]
}

export type WarningKind = 'capacity' | 'timing' | 'lift' | 'change' | 'notice'

export interface BathWarning {
  kind: WarningKind
  message: string
  sheetIds: string[]
}

export interface PlanCheck {
  capacity: number
  volume: number
  warnings: BathWarning[]
  blocked: boolean
  blockedIds: string[]
}

export interface SheetComparison {
  id: string
  title: string
  separate: BathSheetResult
  combined?: BathSheetResult
  deltaLight: number
  deltaDeep: number
}

export interface BathComparison {
  separate: BathResult
  combined: BathResult | null
  check: PlanCheck
  sheets: SheetComparison[]
}
