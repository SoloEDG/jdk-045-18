import type { ExposedSheet } from '../../../shared/document'
import { clamp } from '../../../shared/paper'

const wet = [119, 118, 72]
const paper = [240, 236, 214]
const blue = [8, 42, 87]
/**
 * Yellow-brown cast that dissolved developer leaves on the pale, less exposed
 * wash. The pale areas take the full cast because their own blue is thinnest;
 * deep areas keep most of theirs, so the stain shows first where the print is
 * lightest. The coefficients are a display tint, not part of the water tally.
 */
const stainWarm = [96, 62, -118]
const stainDeepWarm = [26, 14, -34]

export interface Stain {
  light: number
  deep: number
}

/**
 * Fills the canvas with a sheet at a given development progress. Stain from the
 * shared tray is applied after the blue tone: pale areas take most of it because
 * their own blue is thin, exactly where co-washing is visible first.
 */
export function renderDevelopment(sheet: ExposedSheet, progress: number, canvas: HTMLCanvasElement, stain?: Stain) {
  const context = canvas.getContext('2d')!
  const image = context.createImageData(sheet.width, sheet.height)
  const pale = clamp(stain?.light ?? 0)
  const deep = clamp(stain?.deep ?? 0)
  for (let pixel = 0; pixel < sheet.dose.length; pixel++) {
    const x = pixel % sheet.width
    const y = Math.floor(pixel / sheet.width)
    const spread = clamp(progress * 1.65 - 0.55 * y / sheet.height - 0.10 * x / sheet.width)
    const depth = 1 - Math.exp(-sheet.dose[pixel] / 5.7)
    const grain = (Math.imul(pixel + 513, 1597334677) >>> 25) % 11 - 5
    const stainStrength = pale + (deep - pale) * depth
    for (let channel = 0; channel < 3; channel++) {
      const finished = paper[channel] + (blue[channel] - paper[channel]) * depth + grain
      const latent = wet[channel] - depth * 27 + grain
      const base = latent + (finished - latent) * spread
      const warm = channel === 2 ? stainDeepWarm[channel] : stainWarm[channel]
      image.data[pixel * 4 + channel] = clamp(base + warm * stainStrength, 0, 255)
    }
    image.data[pixel * 4 + 3] = 255
  }
  context.putImageData(image, 0, 0)
}
