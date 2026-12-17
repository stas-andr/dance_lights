// A transparent, cached layer shared by the preview and the recording.
export function paintSky(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  let seed = 123
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  function glow(x: number, y: number, radius: number, color: string) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius)
    light.addColorStop(0, color)
    light.addColorStop(1, 'transparent')
    ctx.fillStyle = light
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }

  ctx.globalCompositeOperation = 'lighter'
  for (let layer = 0; layer < 2; layer++) {
    const color = layer ? '86,241,209' : '154,107,255'
    for (let x = 0; x < canvas.width; x++) {
      const y = 340 + 72 * Math.sin(x / 168 + layer * 1.5) + 26 * Math.cos(x / 58) + 0.14 * x
      const height = 150 + 70 * Math.sin(x / 45) + random() * 36
      const curtain = ctx.createLinearGradient(0, y - height, 0, y + 55)
      const strength = (0.22 + 0.07 * Math.cos(x / 8) + random() * 0.06) * (layer ? 1 : 0.76)
      curtain.addColorStop(0, 'transparent')
      curtain.addColorStop(0.54, `rgba(${color},${strength * 0.36})`)
      curtain.addColorStop(height / (height + 55), `rgba(${color},${strength})`)
      curtain.addColorStop(1, 'transparent')
      ctx.fillStyle = curtain
      ctx.fillRect(x, y - height, 1, height + 55)
    }
  }
  for (let i = 0; i < 135; i++) {
    const x = random() * 720, y = 95 + random() * 440
    const r = 0.6 + random() * 1.45
    ctx.fillStyle = 'rgba(226,246,255,' + (random() * 0.55 + 0.2) + ')'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 2 * Math.PI)
    ctx.fill()
    if (i % 19 === 0) {
      glow(x, y, 14, '#b7e8ff80')
      ctx.fillRect(x - 6, y, 12, 1)
      ctx.fillRect(x, y - 8, 1, 16)
    }
  }
  glow(536, 259, 150, '#b5deff70')
  glow(536, 259, 73, '#fff3c680')
  ctx.globalCompositeOperation = 'source-over'
  const moon = ctx.createRadialGradient(526, 247, 10, 536, 259, 43)
  moon.addColorStop(0, '#fffdeb')
  moon.addColorStop(1, '#c8e5fa')
  ctx.fillStyle = moon
  ctx.beginPath()
  ctx.arc(536, 259, 42, 0, Math.PI * 2)
  ctx.fill()
}
