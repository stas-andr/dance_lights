import { chimneySmoke, garlandLayout } from './garland.ts'
import type { Point } from './motion.ts'
import { pointingAim, type PointingPattern } from './pointing.ts'
import { ledCount } from './lighting.ts'

export function handTargets(points: Point[], pattern: PointingPattern, avatar = false) {
  return [15, 16].flatMap(i => {
    const arm = points.slice()
    delete arm[i === 15 ? 16 : 15]
    const target = pointingAim(arm, ledCount, pattern).centers[0]
    // AvatarPose orders shoulders by x, whereas MediaPipe uses anatomical sides.
    const swap = avatar && points[11]?.x > points[12]?.x
    return target === undefined ? [] : [{ i: swap ? 31 - i : i, target }]
  })
}

export function fitted(rect: DOMRect, aspect: number, bottom: boolean) {
  const w = Math.min(rect.width, rect.height * aspect)
  const h = w / aspect
  return { x: rect.x + (rect.width - w) / 2, y: rect.y + (rect.height - h) * (bottom ? 1 : .5), w, h }
}

export class Magic {
  canvas = document.querySelector<HTMLCanvasElement>('#magic')!
  ctx = this.canvas.getContext('2d')!
  bulbs: Point[] = []
  hands: Point[] = []
  raw: Point[] = []
  private burst = -Infinity
  private wave = -Infinity
  private hop = -Infinity
  private snowman = document.querySelector<HTMLElement>('.snowman')!
  private reduced = matchMedia('(prefers-reduced-motion: reduce)')
  private nextFrame = 0
  private textures = new Map<number, HTMLCanvasElement>()

  private glow(hue: number) {
    let image = this.textures.get(hue)
    if (!image) {
      image = document.createElement('canvas')
      image.width = image.height = 64
      const ctx = image.getContext('2d')!
      const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
      gradient.addColorStop(0, `hsl(${hue} 100% 90%)`)
      gradient.addColorStop(.18, `hsl(${hue} 100% 70% / .82)`)
      gradient.addColorStop(.42, `hsl(${hue} 100% 60% / .3)`)
      gradient.addColorStop(1, `hsl(${hue} 100% 50% / 0)`)
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, 64, 64)
      this.textures.set(hue, image)
    }
    return image
  }

  reset() {
    this.nextFrame = 0
    this.burst = this.wave = this.hop = -Infinity
    this.snowman.style.transform = ''
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
  }

  react(time: number, clap: boolean, change: boolean, hip: boolean) {
    if (clap && time - this.burst > 450) this.burst = time
    if (change && time - this.wave > 450) this.wave = time
    if (hip && time - this.hop > 350) this.hop = time
  }

  draw(time: number, subject: HTMLCanvasElement, bottom: boolean, pattern: PointingPattern | undefined, hue: number, handEffects: boolean) {
    const canvas = this.canvas
    const c = this.ctx
    if (time < this.nextFrame) return
    this.nextFrame = (Math.floor(time * .03) + 1) / .03
    const still = this.reduced.matches
    const hop = (time - this.hop) / 430
    if (!still && hop < 1) {
      this.snowman.style.transform = 'translateY(' + (-18 * Math.sin(hop * Math.PI)) + '%)'
    } else if (this.snowman.style.transform) this.snowman.style.transform = ''
    const active = (handEffects && pattern) || (!still &&
      ((handEffects && time - this.burst < 640) || time - this.wave < 550 || time % 8700 < 1100))
    const area = canvas.getBoundingClientRect()
    const { width: w, height: h } = area
    if (!w || !h) return
    const ratio = Math.min(1, Math.sqrt(1000000 / (w * h)))
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio)
      canvas.height = Math.round(h * ratio)
    }
    c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0)
    c.clearRect(0, 0, w, h)
    const { chimney, unit, top, originX } = garlandLayout(w, h)
    if (chimney) {
      c.save()
      c.translate(originX, top)
      c.scale(unit, unit)
      for (const { x, y, radius, opacity } of chimneySmoke(still ? 0 : time)) {
        const puff = c.createRadialGradient(x, y, 0, x, y, radius)
        puff.addColorStop(0, '#ffeede')
        puff.addColorStop(1, '#d3e3ff00')
        c.globalAlpha = opacity
        c.fillStyle = puff
        c.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
      }
      c.restore()
    }
    if (!active) return
    const box = fitted(subject.getBoundingClientRect(), subject.width / subject.height, bottom)
    const position = (p: Point) => ({ x: box.x - area.x + (1 - p.x) * box.w, y: box.y - area.y + p.y * box.h })
    const dot = (x: number, y: number, r: number, alpha: number, color = hue) => {
      c.globalAlpha = alpha
      const size = r * 3.2
      c.drawImage(this.glow(color), x-size, y-size, size*2, size*2)
    }
    c.save()
    c.globalCompositeOperation = 'lighter'
    if (handEffects && pattern) {
      for (const { i } of handTargets(this.raw, pattern, subject.id === 'avatar')) {
        if (!this.hands[i]) continue
        const a = position(this.hands[i])
        const radius = Math.min(26, Math.max(12, box.w * .045))
        c.drawImage(this.glow(hue), a.x-radius, a.y-radius, radius*2, radius*2)
      }
    }
    if (!still) {
      const age = (time-this.burst)/640
      if (handEffects && age < 1 && this.hands[15] && this.hands[16]) {
        const a = position(this.hands[15]), b = position(this.hands[16])
        for (let i=0;i<36;i++) {
          const distance = (1-(1-age)**3)*(30+i%7*10)
          dot((a.x+b.x)/2+distance*Math.cos(i*2.4),(a.y+b.y)/2+distance*Math.sin(i*2.4)+age*age*36, 1+i%3, 1-age, 45)
        }
      }
      const wave = (time-this.wave)/550
      if (wave < 1) this.bulbs.forEach((p,i) => {
        const k = Math.max(0,1-Math.abs(i/(ledCount-1)-wave)*6)
        if (k) dot(p.x,p.y,12*k,k*.9)
      })
      const star = (time % 8700)/1100
      if (star < 1) {
        for (let i=0;i<30;i++) dot(w*(.72-star*.36)+i*2,h*(.2+star*.19)-i,2-i*.06,(1-i/30)*Math.sin(Math.PI*star),195)
      }
    }
    c.restore()
  }
}
