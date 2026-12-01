import type { BathSheetResult, PendingSheet } from '../model/types'
import { renderDevelopment } from '../../rinse'

/**
 * Renders one sheet at the progress it actually reached, with only the stain
 * it actually picked up. Used for both the solo control and the shared-tray
 * result so the two pictures differ only by what the water did.
 */
export function sheetPrint(sheet: PendingSheet, result: BathSheetResult): string {
  const canvas = document.createElement('canvas')
  canvas.width = sheet.exposed.width
  canvas.height = sheet.exposed.height
  renderDevelopment(sheet.exposed, result.progress, canvas, { light: result.stainLight, deep: result.stainDeep })
  return canvas.toDataURL('image/png')
}
