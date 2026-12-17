// Coordinates on winter-village.webp, measured in a 1080 × 608 reference frame.
export function garlandLayout(w: number, h: number) {
  const base = Math.max(w / 1080, h / 608)
  const chimney = w >= 1072 * base && h >= 488 * base
  const unit = chimney ? h / 608 * 1.34 : base
  const top = h - 608 * unit
  const originX = chimney ? w - 1080 * unit : 0
  const leftX = 9 * base
  const rightX = chimney ? originX + 1012 * unit : w - leftX
  const anchorY = chimney ? top + 217 * unit : 76 * base
  const gap = Math.min(w * .055, 32 * base)
  const span = rightX - leftX
  return {
    chimney, base, unit, top, originX,
    x: (t: number) => leftX + t * span,
    y: (t: number) => anchorY + Math.min(h * .065, w * .067) * 4 * t * (1 - t),
    inset: gap / span,
  }
}

// Drift from the open side of the chimney, above the snow cap.
export function chimneySmoke(time: number) {
  return Array.from({ length: 18 }, (_, i) => {
    const age = (time / 4600 + i / 18) % 1
    return {
      x: 1057 - 46 * age ** 2 + 9 * age * Math.sin(11 * age - time / 1200),
      y: 206 - 130 * age,
      radius: 7 + 25 * age,
      opacity: .29 * (1 - age) ** 1.5,
    }
  })
}
