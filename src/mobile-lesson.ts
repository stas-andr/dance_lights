import type { Language } from './language'

export function mobileLesson(guide: HTMLElement, translate: (key: string) => string, locale: () => Language) {
  const dialog = document.querySelector<HTMLDialogElement>('#lesson')!
  const home = document.createComment('practice guide')
  guide.before(home)
  const phone = matchMedia('(max-width: 700px), (max-height: 500px) and (pointer: coarse)')
  const title = guide.querySelector<HTMLElement>('#practice-title')!
  const hint = guide.querySelector<HTMLElement>('#practice-hint')!
  const count = guide.querySelector<HTMLElement>('#lesson-count')!
  const feedback = guide.querySelector<HTMLElement>('#lesson-feedback')!
  const sound = guide.querySelector<HTMLButtonElement>('#lesson-sound')!
  const action = guide.querySelector<HTMLButtonElement>('#lesson-action')!
  const bars = guide.querySelectorAll('#lesson-meter i')
  const close = guide.querySelector<HTMLButtonElement>('#practice-close')!
  let intro = false
  let voice = false
  let heading = '', description = '', step = '', last = ''
  let waiting = '', reps = 0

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
    const state = intro ? 'preview' : missing ? 'paused' : 'active'
    const key = state + missing + repetitions
    if (last === key) return
    last = key
    dialog.dataset.state = state
    const paused = state === 'paused'
    const command = missing.startsWith('Step back') ? 'Step back' : 'Get in frame'
    title.textContent = paused ? translate(command) : heading
    hint.textContent = paused ? translate(missing) : description
    count.textContent = paused ? translate('Pause') : step
    action.textContent = translate(paused ? 'Watch again' : 'Try now')
    feedback.textContent = translate(reps >= bars.length ? 'You got it!' : reps ? 'Once more!' : 'Your turn')
    bars.forEach((bar, i) => bar.classList.toggle('done', i < reps))
    speak(paused ? hint.textContent : intro || !reps ? heading : feedback.textContent)
  }

  function open(index: number, total: number, preview: boolean) {
    if (!phone.matches) return
    heading = title.textContent === translate('Raise your hands') ? translate('Hands up') : title.textContent!
    description = hint.textContent!
    step = translate('Gesture {n} of {total}').replace('{n}', String(index)).replace('{total}', String(total))
    sound.hidden = !('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window)
    sound.ariaLabel = translate('Voice hints')
    intro = preview
    last = ''
    if (!dialog.open) {
      dialog.append(guide)
      dialog.showModal()
    }
    update('', 0)
  }

  action.onclick = () => {
    intro = !intro
    update(waiting, reps)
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
    dialog.dataset.state = 'finished'
    count.textContent = ''
    speak(title.textContent!)
  }
  function hide() {
    if (!dialog.open) return
    if (voice) speechSynthesis.cancel()
    dialog.close()
    home.after(guide)
    intro = false
  }
  return { open, update, finish, hide, get visible() { return dialog.open }, get preview() { return intro } }
}
