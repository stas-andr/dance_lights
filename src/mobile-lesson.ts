import type { Language } from './language'
import { waitingMessage } from './presence'

export function createLesson(guide: HTMLElement, translate: (key: string) => string, locale: () => Language) {
  const dialog = document.querySelector<HTMLDialogElement>('#lesson')!
  dialog.append(guide)
  const phase = guide.querySelector<HTMLElement>('#lesson-phase')!
  let started: number | undefined
  const title = guide.querySelector<HTMLElement>('#practice-title')!
  const hint = guide.querySelector<HTMLElement>('#practice-hint')!
  const count = guide.querySelector<HTMLElement>('#lesson-count')!
  const feedback = guide.querySelector<HTMLElement>('#lesson-feedback')!
  const sound = guide.querySelector<HTMLButtonElement>('#lesson-sound')!
  const action = guide.querySelector<HTMLButtonElement>('#lesson-action')!
  const next = guide.querySelector<HTMLButtonElement>('#practice-next')!
  const clapHint = guide.querySelector<HTMLElement>('#clap-hint')!
  let clapButton: HTMLButtonElement | undefined
  let lastConfirmation = -Infinity

  function offerClap(button?: HTMLButtonElement) {
    clapButton?.removeAttribute('aria-describedby')
    clapButton = button
    clapHint.hidden = !button
    button?.setAttribute('aria-describedby', clapHint.id)
  }

  function confirmClap(time: number) {
    if (!dialog.open || !clapButton) return false
    // Don't advance two screens on a double clap.
    if (time - lastConfirmation < 850) return true
    lastConfirmation = time
    clapButton.click()
    return true
  }

  const bars = guide.querySelectorAll('#lesson-meter i')
  const close = guide.querySelector<HTMLButtonElement>('#practice-close')!
  const camera = guide.querySelector<HTMLCanvasElement>('#lesson-camera')!
  const pixels = camera.getContext('2d')!
  let setup = false
  let lowerHand = false
  let intro = false
  let voice = false
  let heading = '', step = '', last = ''
  let waiting = '', reps = 0, example = '', switchTo = ''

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
    dialog.dataset.state = state
    dialog.toggleAttribute('data-success', state === 'active' && reps >= bars.length)
    const confirmed = state === 'active' && reps >= bars.length
    phase.textContent = intro ? translate('Watch first') : missing ? '' :
      translate(reps >= bars.length ? 'You got it!' : 'Your turn')
    dialog.toggleAttribute('data-setup', setup)
    const paused = state === 'paused'
    const command = missing.startsWith('Step back') ? 'Step back' : 'Get in frame'
    title.textContent = paused ? translate(command) : intro ? example : heading
    hint.textContent = paused ? translate(missing) : switchTo
    count.textContent = paused ? translate(setup ? 'Camera setup' : 'Pause') : step
    if (clapHint.parentElement === action) guide.append(clapHint)
    action.textContent = translate(setup ? 'Watch example' : paused ? 'Watch again' : 'Start practice')
    clapHint.textContent = translate(intro ? 'Tap or clap at chest level' : 'Or clap once at chest level')
    if (intro) action.append(clapHint)
    offerClap(intro ? action : confirmed ? next : undefined)
    feedback.textContent = switchTo || (reps === 1 ? translate(lowerHand ? 'Lower your hand and repeat' : 'Once more!') :
      translate('You control the lights'))
    bars.forEach((bar, i) => bar.classList.toggle('done', i < reps))
    speak(paused ? hint.textContent : intro ? phase.textContent + '. ' + example :
      reps === 1 ? feedback.textContent : reps ? phase.textContent : phase.textContent + '. ' + heading)
  }

  function open(index: number, total: number, preview: boolean, caption: string, destination = '', aim = false) {
    heading = title.textContent === translate('Raise your hands') ? translate('Hands up') : title.textContent!
    example = translate(caption)
    switchTo = destination
    dialog.toggleAttribute('data-switch', Boolean(destination))
    step = total > 1 ? translate('Gesture {n} of {total}').replace('{n}', String(index)).replace('{total}', String(total)) : ''
    if (step) camera.before(phase)
    else count.after(phase)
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
    else speak(dialog.dataset.state === 'paused' ? hint.textContent! : title.textContent!)
  }
  dialog.oncancel = event => {
    event.preventDefault()
    close.click()
  }
  function finish() {
    if (!dialog.open) return
    dialog.removeAttribute('data-success')
    dialog.dataset.state = 'finished'
    offerClap(next)
    phase.textContent = ''
    count.textContent = ''
    speak(title.textContent!)
  }
  function hide() {
    if (!dialog.open) return
    if (voice) speechSynthesis.cancel()
    setup = false
    offerClap()
    camera.width = 0
    dialog.close()
    intro = false
  }
  // Reuse the existing stream without introducing another video player or cropping the frame.
  function drawCamera(video: HTMLVideoElement) {
    const framing = dialog.dataset.state === 'paused'
    if (intro || dialog.dataset.state === 'finished') return false
    if (video.readyState < 2 || !video.videoWidth) return framing
    const w = video.videoWidth, h = video.videoHeight
    if (camera.width !== w || camera.height !== h) {
      camera.width = w
      camera.height = h
    }
    pixels.drawImage(video, 0, 0)
    if (framing) {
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
    return framing
  }
  return { open, update, finish, hide, drawCamera, previewTime, confirmClap, get settingUp() { return setup }, get visible() { return dialog.open }, get preview() { return intro } }
}
