import type { Language } from './language'
import { waitingMessage } from './presence'

export function createLesson(guide: HTMLElement, translate: (key: string) => string, locale: () => Language) {
  const dialog = document.querySelector<HTMLDialogElement>('#lesson')!
  dialog.append(guide)
  const phase = guide.querySelector<HTMLElement>('#lesson-phase')!
  const timeBar = guide.querySelector<HTMLElement>('#lesson-time')!
  let started: number | undefined
  let announcement = ''
  const title = guide.querySelector<HTMLElement>('#practice-title')!
  const hint = guide.querySelector<HTMLElement>('#practice-hint')!
  const sound = guide.querySelector<HTMLButtonElement>('#lesson-sound')!
  const action = guide.querySelector<HTMLButtonElement>('#lesson-action')!
  const bars = guide.querySelectorAll('#lesson-meter i')
  const close = guide.querySelector<HTMLButtonElement>('#practice-close')!
  const camera = guide.querySelector<HTMLCanvasElement>('#lesson-camera')!
  const pixels = camera.getContext('2d')!
  let setup = false
  let lowerHand = false
  let intro = false
  let voice = false
  let heading = '', last = ''
  let waiting = '', reps = 0, switchTo = ''

  function speak(text: string) {
    if (!voice) return
    speechSynthesis.cancel()
    const line = new SpeechSynthesisUtterance(text)
    line.lang = { ru: 'ru-RU', en: 'en-US', th: 'th-TH' }[locale()]
    speechSynthesis.speak(line)
  }

  function update(missing: string, repetitions: number) {
    if (!dialog.open) return
    waiting = missing
    reps = repetitions
    if (setup && !missing) {
      setup = false
      intro = true
    }
    const state = intro ? 'preview' : missing ? 'paused' : 'active'
    const key = state + missing + repetitions + setup
    if (last === key) return
    last = key
    if (state !== 'preview') started = undefined
    if (state !== dialog.dataset.state) pixels.clearRect(0, 0, camera.width, camera.height)
    dialog.dataset.state = state
    dialog.toggleAttribute('data-success', state === 'active' && reps >= bars.length)
    const confirmed = state === 'active' && reps >= bars.length
    phase.textContent = intro ? translate('Watch the character') : missing ? '' :
      translate(confirmed ? 'You got it!' : reps ? 'One more time' : 'Now you try')
    if (intro) timeBar.style.transform = 'scaleX(0)'
    dialog.toggleAttribute('data-setup', setup)
    const paused = state === 'paused'
    const command = missing.startsWith('Step back') ? 'Step back' : 'Get in frame'
    title.textContent = paused ? translate(command) : intro ? switchTo :
      confirmed ? '' : reps && lowerHand ? translate('Lower your hand and repeat') : heading
    hint.textContent = paused ? translate(missing) : ''
    action.textContent = translate(setup ? 'Watch example' : paused ? 'Watch again' : 'Start now')
    bars.forEach((bar, i) => bar.classList.toggle('done', i < reps))
    announcement = paused ? hint.textContent! : [phase.textContent, title.textContent].filter(Boolean).join(". ")
    speak(announcement)
  }

  function open(preview: boolean, destination = '', aim = false) {
    heading = title.textContent!
    switchTo = destination
    dialog.toggleAttribute('data-switch', Boolean(destination))
    sound.hidden = !('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window)
    sound.ariaLabel = translate('Voice hints')
    setup = preview
    lowerHand = aim
    intro = !setup
    started = undefined
    last = ''
    if (!dialog.open) {
      dialog.showModal()
    }
    update(setup ? waitingMessage : '', 0)
  }

  function previewTime(now: number, duration: number) {
    started ??= now
    const elapsed = now - started
    timeBar.style.transform = `scaleX(${Math.min(1, elapsed / duration)})`
    if (elapsed >= duration) {
      intro = false
      update('', reps)
    }
    return elapsed
  }

  action.onclick = () => {
    setup = false
    intro = !intro
    update(intro ? waiting : '', reps)
  }
  sound.onclick = () => {
    voice = !voice
    sound.setAttribute('aria-pressed', String(voice))
    if (!voice) speechSynthesis.cancel()
    else speak(announcement)
  }
  dialog.oncancel = event => {
    event.preventDefault()
    close.click()
  }
  function finish() {
    if (!dialog.open) return
    dialog.removeAttribute('data-success')
    dialog.dataset.state = 'finished'
    phase.textContent = ''
    announcement = title.textContent!
    speak(announcement)
  }
  function hide() {
    if (!dialog.open) return
    if (voice) speechSynthesis.cancel()
    setup = false
    camera.width = 0
    dialog.close()
    intro = false
  }
  function personCanvas(video: HTMLVideoElement) {
    const w = video.videoWidth, h = video.videoHeight
    if (camera.width !== w || camera.height !== h) {
      camera.width = w
      camera.height = h
    }
    return pixels
  }

  function drawFraming(video: HTMLVideoElement) {
    if (dialog.dataset.state !== 'paused') return false
    if (video.readyState >= 2 && video.videoWidth) {
      personCanvas(video).drawImage(video, 0, 0)
      const { width: w, height: h } = camera
      pixels.save()
      pixels.scale(w, h)
      pixels.strokeStyle = '#fff'
      pixels.lineWidth = .006
      pixels.shadowColor = '#10162e'
      pixels.shadowBlur = 4
      pixels.beginPath()
      pixels.ellipse(.5, .24, .075, .105, 0, 0, Math.PI * 2)
      pixels.moveTo(.32, .73)
      pixels.lineTo(.32, .45)
      pixels.quadraticCurveTo(.5, .31, .68, .45)
      pixels.lineTo(.68, .73)
      pixels.stroke()
      pixels.setLineDash([.025, .018])
      pixels.strokeRect(.05, .06, .9, .88)
      pixels.restore()
    }
    return true
  }
  return { open, update, finish, hide, drawFraming, personCanvas, previewTime, get settingUp() { return setup }, get visible() { return dialog.open }, get preview() { return intro } }
}
