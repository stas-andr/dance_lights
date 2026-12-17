import { garlandLayout } from './garland'
import { fitted } from './magic'

export function setupRecording(t: (label: string) => string, begin: () => void) {
  const scene = document.querySelector<HTMLElement>('.light-scene')!
  const stage = scene.querySelector<HTMLElement>('.stage')!
  const video = scene.querySelector('video')!
  const pose = document.querySelector<HTMLCanvasElement>('#pose')!
  const avatar = document.querySelector<HTMLCanvasElement>('#avatar')!
  const sky = document.querySelector<HTMLCanvasElement>('#portrait-sky')!
  const tree = document.querySelector<HTMLCanvasElement>('#tree-lights')!
  const snowman = document.querySelector<HTMLElement>('.snowman')!
  const layers = ['lights','magic'].map(id => document.getElementById(id) as HTMLCanvasElement)
  const note = document.getElementById('record-note')!
  const dialog = document.querySelector<HTMLDialogElement>('#clip')!
  const preview = dialog.querySelector('video')!
  const share = dialog.querySelector<HTMLButtonElement>('#share-clip')!
  const download = dialog.querySelector('a')!
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const load = (name: string) => {
    const image = new Image()
    image.src = new URL(name + '.webp', document.baseURI).href
    return image
  }
  const background = load('winter-village')
  // Blend the house or the reflected edge of the fir into the village.
  const house = scene.querySelector<HTMLCanvasElement>('#house')!
  function updateHouse() {
    const w = scene.clientWidth, h = scene.clientHeight
    const { chimney, base, originX, top, unit } = garlandLayout(w, h)
    house.hidden = !background.naturalWidth
    if (house.hidden) return
    house.width = w
    house.height = h
    const layer = house.getContext('2d')!
    if (!chimney) {
      layer.translate(w, 0)
      layer.scale(-1, 1)
    }
    layer.drawImage(background, originX, top, 1080 * unit, 608 * unit)
    const mask = chimney ? layer.createLinearGradient(w * .55, 0, w * .72, 0)
      : layer.createLinearGradient(94 * base, 0, 48 * base, 0)
    mask.addColorStop(0, 'transparent')
    mask.addColorStop(1, 'black')
    layer.globalCompositeOperation = 'destination-in'
    layer.fillStyle = mask
    layer.fillRect(0, 0, w, h)
  }
  background.onload = updateHouse
  new ResizeObserver(updateHouse).observe(scene)
  const decor = load('winter-decor')
  const sleigh = load('reindeer')
  const horses = load('troika')
  let active = false
  let finish = () => {}
  function paint(ms: number) {
    const w = canvas.width, h = canvas.height
    const area = scene.getBoundingClientRect()
    const scale = Math.max(w/background.width, h/background.height)
    const bw = background.width*scale, bh = background.height*scale
    const portraitDemo = w < h && stage.hasAttribute('data-demo')
    ctx.drawImage(background, 0, h-bh, bw,bh)
    if (portraitDemo) ctx.drawImage(sky, 0, 0, w, w * sky.height / sky.width)
    if (!house.hidden) ctx.drawImage(house, 0, 0, w, h)
    const character = stage.hasAttribute('data-avatar') || stage.hasAttribute('data-demo')
    const winter = stage.hasAttribute('data-winter')
    if (!portraitDemo && character && stage.dataset.costume !== 'snow-maiden') {
      const team = stage.dataset.costume === 'santa' ? sleigh : horses
      const sw = w * (w<h ? .31 : .26)
      const sh = sw*team.height/team.width
      ctx.drawImage(team, w*(w<h ? .98 : .85)-sw, h*(w<h ? .9 : .905)-sh, sw, sh)
    }
    function decoration(i: number, element: HTMLElement) {
      const box = element.getBoundingClientRect()
      if (!box.width) return
      const x = box.x-area.x, y = box.y-area.y
      ctx.drawImage(decor, i*decor.width/2,0,decor.width/2,decor.height,x,y,box.width,box.height)
      if (!i) ctx.drawImage(tree,x,y,box.width,box.height)
    }
    if (w < h && (character || winter)) {
      const box = tree.parentElement!.getBoundingClientRect()
      ctx.save()
      ctx.translate(box.x-area.x+box.width/2, box.y-area.y+box.height*.985)
      ctx.scale(box.width*.46 || 1, box.height*.045 || 1)
      const shadow = ctx.createRadialGradient(0,0,0,0,0,1)
      shadow.addColorStop(0, '#071632cc')
      shadow.addColorStop(1, '#07163200')
      ctx.fillStyle = shadow
      if (box.width) ctx.fillRect(-1,-1,2,2)
      ctx.restore()
    }
    // Composite the segmented camera image or character over the tree and its lights.
    if (character || winter) decoration(0, tree.parentElement!)
    const subject = stage.hasAttribute('data-avatar') ? avatar : pose
    const rect = fitted(subject.getBoundingClientRect(),subject.width/subject.height,character || winter)
    ctx.save()
    ctx.translate(rect.x-area.x+rect.w,rect.y-area.y)
    ctx.scale(-1,1)
    if (!character && !winter && video.readyState >= 2) ctx.drawImage(video,0,0,rect.w,rect.h)
    ctx.drawImage(subject,0,0,rect.w,rect.h)
    ctx.restore()
    if (!character && !winter) decoration(0, tree.parentElement!)
    decoration(1, snowman)
    if (winter || portraitDemo) {
      ctx.fillStyle = winter ? '#ffffff99' : '#ffffff63'
      for(let i=0;i<100;i++) {
        ctx.beginPath()
        ctx.arc((i*347)%w,(i*235+ms*(.025+i%4*.01))%h,1+i%3,0,Math.PI*2)
        ctx.fill()
      }
    }
    for(const layer of layers) ctx.drawImage(layer,0,0,w,h)
    ctx.fillStyle = '#ffffffd9'
    ctx.font = 'bold 19px system-ui'
    ctx.fillText('Dance Lights',24,h-24)
  }

  dialog.onclose = () => {
    share.onclick = null
    preview.pause()
    URL.revokeObjectURL(download.href)
    preview.removeAttribute('src')
    download.removeAttribute('href')
  }
  const formats = { linkedin: [1080, 1350], portrait: [720, 1280], landscape: [1280, 720] } as const
  type Format = keyof typeof formats
  const bar = document.getElementById('format-bar')!
  const shell = document.querySelector<HTMLElement>('.app-shell')!
  const options = [...document.querySelectorAll<HTMLButtonElement>('#format-bar [data-format]')]
  type Selection = Format | 'auto'
  const landscape = window.matchMedia('(orientation: landscape)')
  let selected: Selection = window.matchMedia('(pointer: coarse)').matches ? 'auto' : 'linkedin'
  function applyPreview() {
    resize(selected === 'auto' ? (landscape.matches ? 'landscape' : 'portrait') : selected)
    for (const button of options) button.setAttribute('aria-pressed', String(button.dataset.format === selected))
  }
  if (import.meta.env.DEV) {
    landscape.addEventListener('change', () => {
      if (!bar.hidden && selected === 'auto') applyPreview()
    })
  }

  function resize(format: Format) {
    const [width, height] = formats[format]
    canvas.width = width
    canvas.height = height
    scene.style.setProperty('--clip-width', width+'px')
    scene.style.setProperty('--clip-height', height+'px')
  }
  if (import.meta.env.DEV) {
    for (const button of options) button.onclick = () => {
      selected = button.dataset.format as Selection
      applyPreview()
    }
    document.getElementById('exit-format')!.onclick = () => finish()
  }

  function fail(previewOnly = false) {
    document.querySelector<HTMLDetailsElement>('#settings-menu')!.open = true
    note.textContent = t(previewOnly ? 'Preview unavailable' : 'Recording unavailable')
  }
  async function show(format?: Format) {
    const previewOnly = format === undefined
    if (active) return
    active = true
    let stream: MediaStream | undefined
    let timer = 0
    let raf = 0
    const cleanup = () => {
      cancelAnimationFrame(raf)
      clearTimeout(timer)
      stream?.getTracks().forEach(track=>track.stop())
      document.body.classList.remove('filming')
      canvas.onclick = null
      if (previewOnly) bar.hidden = true
      shell.inert = false
      canvas.remove()
      active = false
      finish = () => {}
    }
    try {
      if (!previewOnly && (!window.MediaRecorder || !canvas.captureStream)) throw Error()
      await Promise.all([background,decor,sleigh,horses].map(image=>image.decode()))
      if (previewOnly) applyPreview()
      else resize(format)
      document.querySelector<HTMLDetailsElement>('#settings-menu')!.open = false
      shell.inert = true
      document.body.classList.add('filming')
      document.body.append(canvas)
      updateHouse()
      if (!previewOnly) begin()
      await new Promise(requestAnimationFrame)
      if (!stage.hasAttribute('data-camera') && !stage.hasAttribute('data-demo')) throw Error()
      if (previewOnly) {
        finish = cleanup
        bar.hidden = false
        options.find(button => button.dataset.format === selected)?.focus()
        const render = (now: number) => {
          try {
            paint(now)
            raf = requestAnimationFrame(render)
          } catch {
            cleanup()
            fail(true)
          }
        }
        render(performance.now())
        return
      }
      const mp4 = canvas.width === 1080 ? 'video/mp4;codecs=avc1.42E028' : 'video/mp4;codecs=avc1.42E01F'
      const mimeType = [mp4,'video/webm;codecs=vp8','video/webm','video/mp4'].find(type=>MediaRecorder.isTypeSupported(type))
      stream = canvas.captureStream(30)
      const recorder = new MediaRecorder(stream,{mimeType,videoBitsPerSecond:5000000})
      const chunks: Blob[] = []
      recorder.ondataavailable = event => { if(event.data.size) chunks.push(event.data) }
      let failed = false
      recorder.onstop = () => {
        cleanup()
        if (!chunks.length || failed) return fail()
        const type = chunks[0].type || recorder.mimeType
        download.download = 'Dance-Lights.' + (type.includes('mp4') ? 'mp4' : 'webm')
        const file = new File(chunks, download.download, {type: type.split(';')[0]})
        preview.src = download.href = URL.createObjectURL(file)
        const data = { files: [file] }
        share.hidden = !navigator.canShare?.(data)
        share.onclick = () => navigator.share(data).catch(error => {
          if (error.name !== 'AbortError') share.hidden = true
        })
        dialog.showModal()
      }
      recorder.onerror = () => { failed = true }
      const start = performance.now()
      finish = () => { if (recorder.state === 'recording') recorder.stop() }
      canvas.onclick = finish
      const tick = (now: number) => {
        if (recorder.state !== 'recording') return
        try {
          paint(now-start)
          raf = requestAnimationFrame(tick)
        } catch { failed = true; finish() }
      }
      recorder.start()
      tick(start)
      timer = window.setTimeout(finish,15000)
    } catch {
      cleanup()
      fail(previewOnly)
    }
  }
  document.getElementById('record-video')!.onclick = () => show(landscape.matches ? 'landscape' : 'portrait')
  if (import.meta.env.DEV) {
    document.getElementById('preview-formats')!.onclick = () => show()
    for (const format of Object.keys(formats) as Format[]) {
      document.getElementById(format)!.onclick = () => show(format)
    }
  }

  window.addEventListener('keydown', e => { if (e.key === 'Escape') finish() })
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish() })
  return () => finish()
}
