import type { MPMask } from '@mediapipe/tasks-vision'

// Keep fine edges translucent and suppress low-confidence room pixels.
export function writeAlpha(confidence: Float32Array, rgba: Uint8ClampedArray) {
  for (let i = 0; i < confidence.length; i++) {
    const t = Math.min(1, Math.max(0, (confidence[i] - 0.22) / 0.58))
    rgba[i * 4 + 3] = 255 * t * t * (3 - 2 * t)
  }
}

export class WinterView {
  private matte?: ImageData

  draw(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, mask: MPMask) {
    const { width, height } = mask
    if (this.matte?.width !== width || this.matte.height !== height) {
      this.matte = new ImageData(width, height)
    }
    writeAlpha(mask.getAsFloat32Array(), this.matte.data)
    const canvas = ctx.canvas
    if (width === canvas.width && height === canvas.height) {
      ctx.putImageData(this.matte, 0, 0)
    } else {
      const buffer = this.buffer
      if (buffer.width !== width || buffer.height !== height) {
        buffer.width = width
        buffer.height = height
      }
      buffer.getContext('2d')!.putImageData(this.matte, 0, 0)
      ctx.drawImage(buffer, 0, 0, canvas.width, canvas.height)
    }
    ctx.save()
    ctx.globalCompositeOperation = 'source-in'
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    ctx.restore()
  }

  private buffer = document.createElement('canvas')
}
