import { characterArms, clapContact } from './character-arms.ts'
import type { Point } from './motion'

const moroz = new Image()

const santa = new Image()
const snowMaiden = new Image()

// Bake the flared silhouette once. The upper and lower sections meet at the hips.
let coatTexture: HTMLCanvasElement | undefined
function morozCoat() {
  if (coatTexture) return coatTexture
  const texture = document.createElement('canvas')
  texture.width = 720
  texture.height = 640
  const ctx = texture.getContext('2d')!
  for (let row = 0; row < texture.height; row++) {
    const t = row / texture.height
    const breadth = 2.28 + 1.95 * Math.exp(-(((t - 0.27) / 0.36) ** 2))
    const w = texture.width * breadth / 4.23
    ctx.drawImage(moroz, 650, row, 576, 1, (texture.width-w)/2, row, w, 1)
  }
  coatTexture = texture
  return texture
}

let redCoat: HTMLCanvasElement | undefined

function santaCoat() {
  if (redCoat) return redCoat
  const sheet = document.createElement('canvas')
  sheet.width = santa.naturalWidth
  sheet.height = santa.naturalHeight
  const ctx = sheet.getContext('2d')!
  ctx.drawImage(santa, 0, 0)
  // Lift burgundy fabric in the coat and sleeves, leaving the face untouched.
  for (const [x, y, w, h] of [[640, 0, 640, 640], [0, 640, 1280, 640]]) {
    const pixels = ctx.getImageData(x, y, w, h)
    const data = pixels.data
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i+1], b = data[i+2]
      const fabric = Math.min(1, (r - Math.max(g, b) - 10) / 40, (b - g + 12) / 22)
      if (fabric > 0) data[i] += fabric * r * (1 - r / 255) * 1.05
    }
    ctx.putImageData(pixels, x, y)
  }
  return redCoat = sheet
}

// Shape the belt once, keeping the shoulders, hem and boots at their original width.
let fittedCoat: HTMLCanvasElement | undefined
function maidenCoat() {
  if (fittedCoat) return fittedCoat
  const sheet = document.createElement('canvas')
  sheet.width = 602
  sheet.height = 652
  const ctx = sheet.getContext('2d')!
  for (let row = 0; row < sheet.height; row++) {
    const width = sheet.width * (1 - .18 * Math.exp(-(((row - 185) / 110) ** 2)))
    ctx.drawImage(snowMaiden, 637, row, sheet.width, 1, (sheet.width - width) / 2, row, width, 1)
  }
  return fittedCoat = sheet
}

type Costume = 'santa' | 'ded-moroz' | 'snow-maiden'

export function prepareCostume(costume: Costume) {
  const sprite = costume === 'snow-maiden' ? snowMaiden : costume === 'santa' ? santa : moroz
  if (!sprite.src) sprite.src = new URL(costume + '.webp', document.baseURI).href
  return sprite
}

export function drawFestiveDancer(context: CanvasRenderingContext2D, points: Point[], costume: Costume, contact = clapContact(points, 4/3)) {
  const { width, height } = context.canvas
  context.clearRect(0, 0, width, height)
  const joint = (index: number) => ({ x: points[index].x * width, y: points[index].y * height })
  const head = joint(0)
  const left = joint(11)
  const right = joint(12)
  const leftHip = joint(23)
  const rightHip = joint(24)
  const center = (left.x + right.x) / 2
  const scale = Math.max(22, Math.abs(left.x - right.x))
  const russian = costume !== 'santa'
  const maiden = costume === 'snow-maiden'
  const coat = maiden ? '#99def5' : russian ? '#327ca3' : '#bb3d50'
  const shadow = maiden ? '#496ea0' : russian ? '#17536f' : '#862738'
  const fur = '#fff6e2'
  const skin = '#eba487'

  function ellipse(x: number, y: number, rx: number, ry: number, color: string) {
    context.beginPath()
    context.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI)
    context.fillStyle = color
    context.fill()
  }

  function line(from: number, to: number, size: number, color: string) {
    const a = joint(from)
    const b = joint(to)
    context.beginPath()
    context.moveTo(a.x, a.y)
    context.lineTo(b.x, b.y)
    context.lineWidth = size
    context.strokeStyle = color
    context.lineCap = 'round'
    context.stroke()
  }

  const sprite = prepareCostume(costume)
  // Only fall back to the drawn costume if the image actually failed to load.
  if (!sprite.complete) return
  if (sprite.naturalWidth) {
    const shoulderY = (left.y + right.y) / 2
    const hem = (joint(27).y + joint(28).y) / 2 + scale * 0.12
    const coatTop = shoulderY - scale * 0.14
    const hipShift = (leftHip.x + rightHip.x) / 2 - center
    // The boots end slightly above the transparent edge of the coat sprite.
    const ground = hem - (hem - coatTop) * 0.035
    drawWinterGround(context, width / 2, ground, scale, center + hipShift)
    if (maiden) {
      // The atlas is 1254 square. Keep the hem upright and bend the bodice at the belt.
      const w = scale * 2.58
      const waist = coatTop + (hem - coatTop) * 0.36
      context.save()
      context.translate(center, coatTop)
      context.transform(1, 0, hipShift / Math.max(1, waist - coatTop), 1, 0, 0)
      context.drawImage(maidenCoat(), 0, 0, 602, 235, -w/2, 0, w, waist - coatTop)
      context.restore()
      context.drawImage(maidenCoat(), 0, 235, 602, 417, center + hipShift - w/2, waist, w, hem - waist)
    } else if (!russian) {
      const hipY = (leftHip.y + rightHip.y) / 2
      const waist = center + hipShift
      for (const side of [-1, 1]) {
        const x = waist + side * scale * 0.30
        const ankle = center + side * scale * 0.38
        context.save()
        context.translate(ankle, ground)
        context.scale(side * scale, scale)
        const thigh = (x - ankle) / (side * scale)
        const top = (hipY - ground) / scale
        const pants = context.createLinearGradient(-0.33, 0, 0.3, 0)
        pants.addColorStop(0, '#5d0c1e')
        pants.addColorStop(0.52, '#c41931')
        pants.addColorStop(0.85, '#a51126')
        pants.addColorStop(1, '#670c1d')
        context.fillStyle = pants
        context.beginPath()
        context.moveTo(thigh - 0.3, top)
        context.bezierCurveTo(thigh - 0.3, top + 0.43, -0.3, -0.78, -0.19, -0.44)
        context.lineTo(0.19, -0.44)
        context.bezierCurveTo(0.33, -0.65, thigh + 0.33, top + 0.35, thigh + 0.31, top)
        context.fill()
        const leather = context.createLinearGradient(-0.22, 0, 0.24, 0)
        leather.addColorStop(0, '#110e17')
        leather.addColorStop(0.65, '#403747')
        leather.addColorStop(1, '#110d15')
        context.fillStyle = leather
        context.beginPath()
        context.moveTo(-0.21, -0.53)
        context.lineTo(0.21, -0.53)
        context.lineTo(0.17, -0.24)
        context.bezierCurveTo(0.39, -0.21, 0.43, -0.05, 0.34, -0.025)
        context.lineTo(-0.18, -0.025)
        context.quadraticCurveTo(-0.22, -0.09, -0.21, -0.53)
        context.fill()
        context.fillStyle = '#100f19'
        context.beginPath()
        context.roundRect(-0.21, -0.075, 0.6, 0.075, 0.035)
        context.fill()
        context.fillStyle = '#e9dcc9'
        context.beginPath()
        context.roundRect(-0.24, -0.56, 0.48, 0.105, 0.047)
        context.fill()
        context.restore()
      }
      context.save()
      context.translate(center, coatTop)
      context.transform(1, 0, hipShift / Math.max(1, hipY - coatTop), 1, 0, 0)
      context.drawImage(santaCoat(), 640, 0, 640, 640, -scale * 0.92, 0, scale * 1.84, hipY - coatTop + scale * 0.47)
      context.restore()
    } else {
      const texture = morozCoat()
      const w = scale * 4.23
      const top = Math.round(coatTop)
      const bottom = Math.max(top + 2, Math.round(hem))
      const waist = Math.round(top + (bottom - top) * .45)
      context.save()
      context.translate(center, top)
      context.transform(1, 0, hipShift / (waist - top), 1, 0, 0)
      context.drawImage(texture, 0, 0, 720, 288, -w/2, 0, w, waist-top)
      context.restore()
      context.drawImage(texture, 0, 288, 720, 352, center+hipShift-w/2, waist, w, bottom-waist)
    }

    // Retarget only the drawing. Gesture recognition still uses the original landmarks.
    const arms = characterArms(joint, scale, maiden, contact)

    function sleeve(from: number, to: number, mitten: boolean) {
      const start = arms[from]
      const end = arms[to]
      const length = Math.hypot(end.x - start.x, end.y - start.y)
      const thickness = scale * (maiden ? 0.344 : mitten ? 0.48 : 0.55)
      context.save()
      context.translate(start.x, start.y)
      context.rotate(Math.atan2(start.x - end.x, end.y - start.y))
      if (from % 2 === 0) context.scale(-1, 1)
      if (maiden) {
        const top = -scale * .146
        const full = length + scale * .275
        if (mitten) {
          const cuff = Math.min(full * .7, scale * .48)
          context.drawImage(sprite, 780, 654, 304, 294, -thickness / 2, top, thickness, full - cuff + .4)
          context.drawImage(sprite, 780, 948, 304, 306, -thickness / 2, top + full - cuff, thickness, cuff)
        } else {
          context.drawImage(sprite, 182, 654, 264, 600, -thickness / 2, top, thickness, full)
        }
      } else context.drawImage(russian ? moroz : santaCoat(), mitten ? 805 : russian ? 190 : 164, russian ? 648 : 642,
        mitten || russian ? 256 : 290, russian ? 610 : 616,
        -thickness / 2, -scale * 0.17, thickness, length + scale * 0.32)
      context.restore()
    }

    sleeve(11, 13, false)
    sleeve(12, 14, false)
    const faceWidth = scale * (russian ? 0.96 : 1.12)
    if (maiden) {
      const w = scale * .85
      context.drawImage(sprite, 78, 0, 470, 636,
        center + (head.x - center) * .32 - w/2, shoulderY - scale * .98, w, scale * 1.15)
    } else context.drawImage(sprite, russian ? 52 : 0, 0, russian ? 524 : 624, 640, center + (head.x - center) * 0.32 - faceWidth * (russian ? 0.5 : 0.59),
      head.y - scale * 0.45, faceWidth, scale * 1.16)
    sleeve(13, 15, true)
    sleeve(14, 16, true)
    return
  }

  for (const [hip, knee, foot] of [[23, 25, 27], [24, 26, 28]]) {
    line(hip, knee, scale * 0.24, shadow)
    line(knee, foot, scale * 0.21, '#30344a')
    const ankle = joint(foot)
    ellipse(ankle.x, ankle.y, scale * 0.17, scale * 0.10, '#252734')
  }

  if (maiden) {
    context.beginPath()
    context.moveTo(head.x, head.y)
    context.lineTo(center, (left.y + right.y) / 2 + scale * 0.08)
    context.lineWidth = scale * 0.12
    context.strokeStyle = skin
    context.stroke()
  }

  context.beginPath()
  context.moveTo(left.x - scale * 0.12, left.y)
  context.lineTo(right.x + scale * 0.12, right.y)
  const hipY = (leftHip.y + rightHip.y) / 2
  const hemY = russian ? (joint(27).y + joint(28).y) / 2 - scale * 0.13 : hipY + scale * 0.10
  const flare = scale * (russian ? 0.53 : 0.37)
  context.lineTo(rightHip.x + flare, hemY)
  context.quadraticCurveTo(center, hemY + scale * 0.09, leftHip.x - flare, hemY)
  context.closePath()
  const cloth = context.createLinearGradient(left.x, left.y, right.x, rightHip.y)
  cloth.addColorStop(0, coat)
  cloth.addColorStop(1, shadow)
  context.fillStyle = cloth
  context.fill()
  context.strokeStyle = fur
  context.lineWidth = scale * 0.08
  context.stroke()

  if (russian) {
    context.beginPath()
    context.moveTo(center, left.y + scale * 0.18)
    context.lineTo((leftHip.x + rightHip.x) / 2, hemY)
    context.lineWidth = scale * 0.062
    context.stroke()
  }

  for (const [shoulder, elbow, wrist] of [[11, 13, 15], [12, 14, 16]]) {
    line(shoulder, elbow, scale * 0.26, coat)
    line(elbow, wrist, scale * 0.22, coat)
    const hand = joint(wrist)
    ellipse(hand.x, hand.y, scale * 0.115, scale * 0.11, fur)
    ellipse(hand.x, hand.y, scale * 0.078, scale * 0.082, skin)
  }

  if (!russian) {
    const belt = (leftHip.y + rightHip.y) / 2 - scale * 0.15
    context.fillStyle = '#333044'
    context.fillRect(leftHip.x - scale * 0.24, belt, rightHip.x - leftHip.x + scale * 0.48, scale * 0.085)
    context.strokeStyle = '#f4c979'
    context.lineWidth = scale * 0.035
    context.strokeRect(center - scale * 0.062, belt - scale * 0.015, scale * 0.124, scale * 0.115)
  }

  const r = scale * 0.24
  if (maiden) {
    const braidX = head.x + r * 0.75
    for (let segment = 0; segment < 6; segment++) {
      ellipse(braidX + (segment % 2) * r * 0.13, head.y + r * (0.12 + segment * 0.27), r * 0.24, r * 0.25, '#e9bb6b')
    }
  } else {
    ellipse(head.x, head.y + r * 0.12, r * 0.88, r * (russian ? 1.35 : 1), fur)
  }
  ellipse(head.x, head.y - r * 0.32, r * 0.71, r * 0.63, skin)
  ellipse(head.x - r * 0.25, head.y - r * 0.32, r * 0.07, r * 0.075, '#383040')
  ellipse(head.x + r * 0.25, head.y - r * 0.32, r * 0.07, r * 0.075, '#383040')
  if (!maiden) ellipse(head.x, head.y + r * 0.13, r * 0.61, r * 0.55, fur)
  ellipse(head.x, head.y - r * 0.06, r * 0.16, r * 0.11, '#e48779')
  context.beginPath()
  context.moveTo(head.x - r * 0.75, head.y - r * 0.7)
  if (maiden) {
    context.quadraticCurveTo(head.x - r * 0.77, head.y - r * 1.42, head.x, head.y - r * 1.9)
    context.quadraticCurveTo(head.x + r * 0.77, head.y - r * 1.42, head.x + r * 0.75, head.y - r * 0.7)
  } else if (russian) {
    context.quadraticCurveTo(head.x - r * 0.62, head.y - r * 1.64, head.x, head.y - r * 1.61)
    context.quadraticCurveTo(head.x + r * 0.62, head.y - r * 1.64, head.x + r * 0.75, head.y - r * 0.7)
  } else {
    context.quadraticCurveTo(head.x - r * 0.25, head.y - r * 1.95, head.x + r * 1.06, head.y - r * 1.35)
    context.lineTo(head.x + r * 0.75, head.y - r * 0.7)
  }
  context.fillStyle = coat
  context.fill()
  ellipse(head.x, head.y - r * 0.72, r * 0.78, r * 0.16, fur)
  if (maiden) ellipse(head.x, head.y - r * 1.32, r * 0.14, r * 0.22, fur)
  if (!russian) ellipse(head.x + r * 1.06, head.y - r * 1.34, r * 0.19, r * 0.19, fur)
}

function drawWinterGround(ctx: CanvasRenderingContext2D, x: number, y: number, unit: number, feet: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(unit, unit)
  function patch(cx: number, cy: number, w: number, h: number, color: string) {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(w, h)
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    gradient.addColorStop(0, color)
    gradient.addColorStop(1, 'transparent')
    ctx.fillStyle = gradient
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  patch(0, 0.04, 2.4, 0.35, '#e3f4ff')
  patch(0, 0.08, 1.85, 0.2, '#bbd6ff')
  const boots = (feet - x) / unit
  patch(boots, 0, 1.12, 0.095, '#061634')
  for (const side of [-1, 1]) patch(boots + side * 0.27, 0, 0.25, 0.05, '#02091b')

  ctx.restore()
}
