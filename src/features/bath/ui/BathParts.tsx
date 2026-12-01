
export function percent(value: number, digits = 0) {
  return `${(value * 100).toFixed(digits)}%`
}

export function signedPercent(value: number, digits = 1) {
  const shown = Math.abs(value * 100).toFixed(digits)
  return `${value > 0.00005 ? '+' : value < -0.00005 ? '−' : '±'}${shown}%`
}

export function formatClock(seconds: number) {
  return `${seconds.toFixed(2)} s`
}

export function stainLabel(value: number) {
  if (value < 0.02) return '几乎无痕'
  if (value < 0.08) return '极浅'
  if (value < 0.16) return '可见'
  if (value < 0.3) return '明显'
  return '偏重'
}
