import { clapContact } from './character-arms'
import devSettings from './dev-settings.html?raw'
import devFormats from './dev-formats.html?raw'
import { createLesson } from './mobile-lesson'
import { garlandLayout } from './garland'
import { paintSky } from './portrait-sky'
import { CameraPresence, waitingMessage, type CameraTask } from './presence'
import { setupRecording } from './record'
import { Magic } from './magic'
import { makeShowcase, demoPointingFrames, demoExamples, demoChapter, type Effect } from './showcase'
import { WinterView } from './winter-view'
import { AvatarPose } from './avatar'
import { resolveCharacter, resolveLanguage, translate } from './language'
import type { PoseLandmarker, MPMask } from '@mediapipe/tasks-vision'
import { frameMs } from './gestures'
import { replayGesture } from './gesture-replay'
import { drawFestiveDancer, prepareCostume } from './festive-dancer'
import { waitingLight, hipLightStrength, idleHipLights, stepHipLights, bulbHue, dimmerBackground, handLightLevel, shoulderLightLevel, idleHandLight, idleShoulderLights, idlePair, idleTrail, mapLedIndex, wireWaveOffset,
  initialDimmerState, initialIdleFade, initialRenderedBrightness, ledCount, bulbCounts, setLedCount, treeLayout, pairLightLevel, stepHandLight,
  stepHorizontalEffects, stepIdleFade, stepRenderedBrightness, sideLightLevel, type FirstLedSide, type RenderedBrightness } from './lighting'
import { idle, MotionTracker, type Point } from './motion'
import { bodyOutlineVisibility, overlaySampleHeight, overlaySampleWidth, PoseOverlayStabilizer } from './pose-overlay'
import { GesturePractice } from './practice'
import { PointingPractice, pointingTutorials, pointingLessons, pointingPracticeFrames, type PointingLesson } from './pointing-practice'
import { initialPointingControls, initialPointingGesture, idlePointingAim, pointingAim, pointingColors, paletteHue, paletteSwatch, effectCycle,
  stepPointingColor, stepPointingControls, stepPointingLights } from './pointing'
import './style.css'

paintSky(document.querySelector<HTMLCanvasElement>('#portrait-sky')!)
const magic = new Magic()
if (import.meta.env.DEV) {
  document.querySelector('#settings-menu .settings-popover')!.insertAdjacentHTML('beforeend', devSettings)
  document.body.insertAdjacentHTML('beforeend', devFormats)
}
const countSelect = document.querySelector<HTMLSelectElement>('#bulb-count')!
const countKey = 'dance-lights-bulb-count'
if (import.meta.env.DEV) {
  try { setLedCount(Number(localStorage.getItem(countKey))) } catch { /* storage unavailable */ }
  for (const count of bulbCounts) countSelect.add(new Option(String(count), String(count)))
  countSelect.value = String(ledCount)
}

let showcase: ReturnType<typeof makeShowcase> | undefined
let autoDemo = true
let autoStart = 0
let lastClip = -1
const video = document.querySelector('video')!
const stage = document.querySelector<HTMLElement>('.stage')!
const languagePicker = document.querySelector<HTMLFieldSetElement>('#language')!
const languageOptions = languagePicker.querySelectorAll<HTMLInputElement>('input')
const languageKey = 'dancelights.language'
let language = resolveLanguage(null, navigator.language)
const t = (message: string) => translate(language, message)
const character = document.querySelector<HTMLSelectElement>('#demo-character')!
const hatHeight = document.querySelector<HTMLInputElement>('#hat-height')!
const settingsMenu = document.querySelector<HTMLDetailsElement>('#settings-menu')!
const helpMenu = document.querySelector<HTMLDetailsElement>('#help-menu')!
const pointingFeedback = document.querySelector<HTMLElement>('#pointing-feedback')!
const pose = document.querySelector<HTMLCanvasElement>('#pose')!
const lights = document.querySelector<HTMLCanvasElement>('#lights')!
const treeCanvas = document.querySelector<HTMLCanvasElement>('#tree-lights')!
const status = document.querySelector<HTMLParagraphElement>('#status')!

const cameraButton = document.querySelector<HTMLButtonElement>('#camera')!
const pointingHint = document.querySelector<HTMLElement>('#pointing-hint')!
const pointingColorName = document.querySelector<HTMLElement>('#pointing-color-name')!
const pointingColorSwatch = document.querySelector<HTMLElement>('#pointing-color-swatch')!
const practiceGuide = document.querySelector<HTMLElement>('#practice-guide')!
const lessonUI = createLesson(practiceGuide, t, () => language)
const practiceTitle = document.querySelector<HTMLHeadingElement>('#practice-title')!
const practiceHint = document.querySelector<HTMLParagraphElement>('#practice-hint')!
const practiceStatus = document.querySelector<HTMLParagraphElement>('#practice-status')!
const practiceNext = document.querySelector<HTMLButtonElement>('#practice-next')!
const practiceClose = document.querySelector<HTMLButtonElement>('#practice-close')!
const practiceCanvas = document.querySelector<HTMLCanvasElement>('#practice-pose')!
const practiceDancer = practiceCanvas.getContext('2d')!
const practiceLightsCanvas = document.querySelector<HTMLCanvasElement>('#practice-lights')!
const practiceLights = practiceLightsCanvas.getContext('2d')!
const demoControls = document.querySelector<HTMLDivElement>('#demo-controls')!
const demoTitle = document.querySelector<HTMLElement>('#demo-title')!
const stopButton = document.querySelector<HTMLButtonElement>('#stop')!
const brightness = document.querySelector<HTMLInputElement>('#brightness')!
const sensitivity = document.querySelector<HTMLInputElement>('#sensitivity')!
const sensitivityValue = document.querySelector<HTMLOutputElement>('#sensitivity-value')!
const calibration = document.querySelector<HTMLDivElement>('#calibration')!
const calibrateButton = document.querySelector<HTMLButtonElement>('#calibrate')!
const calibrateLeft = document.querySelector<HTMLButtonElement>('#calibrate-left')!
const calibrationStatus = document.querySelector<HTMLParagraphElement>('#calibration-status')!
const calibrationKey = 'dancelights.firstLedSide'

const sensitivityKey = 'dancelights.sensitivity'
const characterKey = 'dancelights.demoCharacter'


const hatHeightKey = 'dancelights.hatHeight'
const skeleton = pose.getContext('2d')!
const leds = lights.getContext('2d')!
const treeLeds = treeCanvas.getContext('2d')!
let treeBulbs = treeLayout(ledCount, treeCanvas.width, treeCanvas.height)
if (import.meta.env.DEV) {
  countSelect.onchange = () => {
    setLedCount(Number(countSelect.value))
    try { localStorage.setItem(countKey, String(ledCount)) } catch { /* session only */ }
    treeBulbs = treeLayout(ledCount, treeCanvas.width, treeCanvas.height)
    darkZones = Array<number>(ledCount).fill(0)
    pointingLights = darkZones
    aim = idlePointingAim
    magic.bulbs.length = 0
    showcase = undefined
    if (pointingPractice) {
      pointingGuideFrames = pointingPracticeFrames(pointingPractice.lesson, pointingControls.pattern, pointingControls.color.index)
      pointingPractice = new PointingPractice(pointingPractice.lesson)
    }
    if (mode === 'demo' && !autoDemo) playSelectedDemo()
    drawnGlow = -1
  }
}
const availableGestures = { shoulderSteps: false }
const tracker = new MotionTracker(availableGestures)

// Keep the previously calibrated clap threshold in the demo.
try {
  const saved = Number(localStorage.getItem('dance-lights.clapTravel.v1'))
  if (saved >= .05 && saved <= .55) tracker.minimumTravel = saved
} catch { /* Use the default threshold when storage is unavailable. */ }
const presence = new CameraPresence()
const avatar = document.querySelector<HTMLCanvasElement>('#avatar')!
const avatarContext = avatar.getContext('2d')!
const avatarPose = new AvatarPose()
const viewSwitch = document.querySelector<HTMLButtonElement>('#view-switch')!
const cameraTile = stage.querySelector<HTMLElement>('.live-preview')!
cameraTile.addEventListener('pointerdown', event => {
  if (!stage.hasAttribute('data-avatar') || !event.isPrimary || event.button !== 0) return
  const tile = cameraTile.getBoundingClientRect()
  const offsetX = event.clientX - tile.left
  const offsetY = event.clientY - tile.top
  cameraTile.setPointerCapture(event.pointerId)
  cameraTile.onpointermove = move => {
    if (move.pointerId !== event.pointerId) return
    const area = stage.getBoundingClientRect()
    const x = Math.max(0, Math.min(area.width - tile.width, move.clientX - area.left - offsetX))
    const y = Math.max(0, Math.min(area.height - tile.height, move.clientY - area.top - offsetY))
    cameraTile.style.setProperty('--preview-x', (x + tile.width / 2) / area.width * 100 + '%')
    cameraTile.style.setProperty('--preview-y', y / area.height * 100 + '%')
  }
  cameraTile.onlostpointercapture = () => { cameraTile.onpointermove = null }
})
cameraTile.ondblclick = () => {
  cameraTile.style.removeProperty('--preview-x')
  cameraTile.style.removeProperty('--preview-y')
}
const previewSwitch = document.querySelector<HTMLButtonElement>('#preview-switch')!
const winter = new WinterView()
const views = ['Character', 'Winter scene'] as const
let view: typeof views[number] = 'Character'
let changingView = false
let previewEnabled = true

const previewCamera = document.querySelector<HTMLButtonElement>('#preview-camera')!
const previewWinter = document.querySelector<HTMLButtonElement>('#preview-winter')!
const previewCharacter = document.querySelector<HTMLButtonElement>('#preview-character')!
if (import.meta.env.DEV) {
  previewWinter.onclick = () => selectView('Winter scene')
  previewCharacter.onclick = () => selectView('Character')
  previewCamera.onclick = async () => {
    finishRecording()
    const previous = view
    view = 'Winter scene'
    await startCamera(false)
    if (mode === 'demo') {
      view = previous
      updateView()
    }
    if (mode === 'camera') document.getElementById('preview-formats')!.click()
  }
}

function updateView() {
  const live = mode === 'camera' || mode === 'loading'
  document.getElementById('scene-note')!.textContent = t(sceneHints[view])
  const group = document.querySelector('.mode-group')!
  if (mode === 'camera') {
    if (helpMenu.parentElement !== group) group.append(helpMenu)
  } else if (helpMenu.parentElement === group) settingsMenu.before(helpMenu)
  for (const [name, button] of sceneButtons) {
    button.setAttribute('aria-pressed', String(view === name))
    button.disabled = changingView || mode === 'loading'
  }
  if (import.meta.env.DEV) {
    previewCamera.hidden = live
    previewCamera.disabled = mode === 'loading'
    for (const button of [previewWinter, previewCharacter]) {
      button.hidden = !live
      button.disabled = changingView || mode === 'loading'
      button.setAttribute('aria-pressed', String(view === (button === previewWinter ? 'Winter scene' : 'Character')))
    }
  }
  const active = live && view === 'Character'
  stage.toggleAttribute('data-winter', live && view === 'Winter scene')
  stage.toggleAttribute('data-avatar', active)
  stage.toggleAttribute('data-no-preview', active && !previewEnabled)
  avatar.hidden = !active
  viewSwitch.hidden = !live
  viewSwitch.disabled = changingView || mode === 'loading'
  viewSwitch.textContent = t(views[(views.indexOf(view) + 1) % views.length])
  previewSwitch.hidden = !active
  previewSwitch.textContent = t('Preview')
  previewSwitch.title = t(previewEnabled ? 'Hide preview' : 'Show preview')
  previewSwitch.setAttribute('aria-label', previewSwitch.title)
  previewSwitch.setAttribute('aria-pressed', String(previewEnabled))
}
viewSwitch.onclick = () => selectView(views[(views.indexOf(view) + 1) % views.length])
async function selectView(next: typeof view) {
  if (changingView || next === view || mode === 'loading') return
  if (!landmarker) {
    view = next
    updateView()
    return
  }
  const request = generation
  changingView = viewSwitch.disabled = true
  updateView()
  try {
    await landmarker.setOptions({ outputSegmentationMasks: next === 'Winter scene' })
    if (request !== generation) return
    detectorMasks = next === 'Winter scene'
    view = next
    magic.reset()
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      stage.animate([{ opacity: .15 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' })
    }
    skeleton.clearRect(0, 0, pose.width, pose.height)
    avatarPose.reset()
    updateView()
  } catch {
    if (request === generation) startDemo('Pose tracking stopped. Restart the camera or try the demo.')
  } finally {
    if (request === generation) {
      changingView = viewSwitch.disabled = false
      updateView()
    }
  }
}
previewSwitch.onclick = () => {
  previewEnabled = !previewEnabled
  updateView()
}

const poseOverlay = new PoseOverlayStabilizer()
const overlaySample = document.createElement('canvas')
overlaySample.width = overlaySampleWidth
overlaySample.height = overlaySampleHeight
const overlayPixels = overlaySample.getContext('2d', { willReadFrequently: true })!
const bodyConnections = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]]
let mode: 'idle' | 'loading' | 'camera' | 'demo' = 'idle'
let generation = 0
let cameraMessage = ''
let calibrationMessage = ''
let landmarker: PoseLandmarker | undefined
// One detector per page. Warming it up never opens a camera or runs inference.
let detector: Promise<PoseLandmarker> | undefined
let detectorMasks = false

async function createDetector(masks: boolean) {
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision')
  const files = await FilesetResolver.forVisionTasks(new URL('wasm', document.baseURI).href)
  return PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: new URL('models/pose_landmarker_lite.task', document.baseURI).href },
    runningMode: 'VIDEO',
    numPoses: 1,
    outputSegmentationMasks: masks,
  })
}

function prepareDetector() {
  if (!detector) {
    // The first camera session starts with the lesson's winter scene.
    detectorMasks = true
    const loading = createDetector(detectorMasks)
    detector = loading
    // A failed background request can be retried when the user starts the camera.
    void loading.catch(() => {
      if (detector === loading) detector = undefined
    })
  }
  return detector
}

function releaseDetector() {
  const pending = detector
  detector = undefined
  void pending?.then(model => model.close(), () => {})
}
let motion = idle
// currentTime can advance between decoded camera frames. Consume each frame once,
// dropping stale frames when inference is slower than the camera.
let cameraFrame: number | undefined
let cameraCallback: number | undefined
let lastCameraFrame = -1

function watchCameraFrames() {
  if (typeof video.requestVideoFrameCallback !== 'function') return
  cameraFrame = lastCameraFrame = 0
  const onFrame: VideoFrameRequestCallback = (_, metadata) => {
    cameraFrame = metadata.presentedFrames
    cameraCallback = video.requestVideoFrameCallback(onFrame)
  }
  cameraCallback = video.requestVideoFrameCallback(onFrame)
}
let lastInference = -Infinity
let glow = 0
let drawnGlow = -1
let trail = idleTrail
let pair = idlePair
let handLight = idleHandLight
let hipLights = idleHipLights
let shoulderLights = idleShoulderLights
let dimmer = initialDimmerState
let renderedBrightness = initialRenderedBrightness
let drawnBrightness = initialRenderedBrightness
let idleFade = initialIdleFade
let drawnFade = -1
let demoFrames: (ReturnType<typeof replayGesture>[number] & { palette?: number })[] | undefined
let demoStartedAt: number | undefined
let demoIndex = 0
let practice: GesturePractice | undefined
let practiceAdvanceAt: number | undefined
let practiceLessonsLeft = 0
let lastFrame = 0
let pointingPractice: PointingPractice | undefined
let lessonMode: Effect = 'steady'
let modesLeft = 3
let pointingGuideFrames: ReturnType<typeof pointingPracticeFrames> = []
let pointingDemoFrames: ReturnType<typeof pointingPracticeFrames> = []
let aim = idlePointingAim
let darkZones = Array<number>(ledCount).fill(0)
let pointingLights = darkZones
let pointingControls = initialPointingControls
let pointingAimStarted = 0
let firstLedSide: FirstLedSide = 'left'
let calibrating = false
try {
  language = resolveLanguage(localStorage.getItem(languageKey), navigator.language)
  const savedCharacter = localStorage.getItem(characterKey)
  if (savedCharacter === 'santa' || savedCharacter === 'ded-moroz' || savedCharacter === 'snow-maiden') character.value = savedCharacter
  if (import.meta.env.DEV) {
    const savedSensitivity = Number(localStorage.getItem(sensitivityKey))
    if (savedSensitivity >= Number(sensitivity.min) && savedSensitivity <= Number(sensitivity.max)) {
      sensitivity.valueAsNumber = savedSensitivity
    }
    const savedHatHeight = localStorage.getItem(hatHeightKey)
    if (savedHatHeight !== null && Number.isFinite(Number(savedHatHeight))) hatHeight.value = savedHatHeight
    const saved = localStorage.getItem(calibrationKey)
    if (saved === 'left' || saved === 'right') {
      firstLedSide = saved
      calibrationMessage = `First LED set to the ${saved}.`
    }
  }
} catch {
  // Settings still work for this session if browser storage is blocked.
}

function gestureSensitivity() {
  return import.meta.env.DEV ? sensitivity.valueAsNumber : 1
}

function showSensitivity() {
  const label = `${Math.round(sensitivity.valueAsNumber * 100)}%`
  sensitivityValue.value = label
  sensitivity.setAttribute('aria-valuetext', label)
}

if (import.meta.env.DEV) {
  showSensitivity()
  hatHeight.addEventListener('change', () => {
    try { localStorage.setItem(hatHeightKey, hatHeight.value) } catch { /* session only */ }
  })
}

character.addEventListener('change', () => {
  try {
    localStorage.setItem(characterKey, character.value)
  } catch {
    // The choice still applies to this session if storage is blocked.
  }
})

settingsMenu.addEventListener('toggle', () => {
  if (!settingsMenu.open && calibrating) {
    closeCalibration()
    drawnGlow = -1
  }
})
for (const menu of [helpMenu, settingsMenu]) {
  menu.addEventListener('toggle', () => {
    if (!menu.open) return
    const other = menu === helpMenu ? settingsMenu : helpMenu
    other.open = false
    pointingFeedback.hidden = true
    if (menu === helpMenu) {
      menu.querySelector('.help-popover')!.scrollTop = 0
      if (mode === 'demo' && autoDemo) selectEffect(displayedEffect, displayedStep)
    }
  })
}
document.addEventListener('pointerdown', event => {
  if (!(event.target instanceof Node)) return
  for (const menu of [helpMenu, settingsMenu]) {
    if (menu.open && !menu.contains(event.target)) menu.open = false
  }
})
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return
  for (const menu of [helpMenu, settingsMenu]) {
    if (!menu.open) continue
    menu.open = false
    menu.querySelector('summary')?.focus()
  }
})

if (import.meta.env.DEV) {
  sensitivity.addEventListener('input', () => {
    showSensitivity()
    if (mode === 'demo' && pointingControls.dancing) playDemoExample()
    try {
      localStorage.setItem(sensitivityKey, sensitivity.value)
    } catch {
      // The slider still applies to this session if storage is blocked.
    }
  })
}

function stop(message = '') {
  activeMode.hidden = true
  finishRecording()
  autoDemo = false
  magic.reset()
  magic.hands = magic.raw = []
  generation++
  if (changingView) releaseDetector()
  changingView = viewSwitch.disabled = false
  mode = 'idle'
  aim = idlePointingAim
  pointingLights = darkZones
  pointingControls = { ...pointingControls, ...initialPointingGesture, color: { ...pointingControls.color, lastClap: -Infinity } }
  pointingFeedback.hidden = true
  helpMenu.open = false
  avatarPose.reset()
  avatarContext.clearRect(0, 0, avatar.width, avatar.height)
  presence.reset()
  delete stage.dataset.waiting
  delete stage.dataset.camera
  delete stage.dataset.demo
  updateView()
  demoControls.hidden = true
  dismissPractice()
  stopButton.textContent = t('Stop camera')
  const stream = video.srcObject as MediaStream | null
  stream?.getTracks().forEach(track => track.stop())
  video.srcObject = null
  video.hidden = true
  landmarker = undefined
  tracker.reset()
  poseOverlay.reset()
  motion = idle
  trail = idleTrail
  pair = idlePair
  handLight = idleHandLight
  shoulderLights = idleShoulderLights
  hipLights = idleHipLights
  drawnGlow = -1
  if (cameraCallback !== undefined) video.cancelVideoFrameCallback(cameraCallback)
  cameraCallback = cameraFrame = undefined
  lastCameraFrame = -1
  lastInference = -Infinity
  skeleton.clearRect(0, 0, pose.width, pose.height)
  showCameraMessage(message)
  cameraButton.disabled = false
  stopButton.hidden = true
}

async function startCamera(teach = true) {
  if (mode === 'demo' && autoDemo) selectEffect(displayedEffect, displayedStep)
  stop()
  const request = generation
  // Release the demo timeline while the camera is active.
  showcase = undefined
  demoFrames = undefined
  pointingDemoFrames = []
  mode = 'loading'
  stage.dataset.camera = ''
  stage.dataset.waiting = ''
  updateView()
  cameraButton.disabled = true
  stopButton.hidden = false
  showPointingPattern()
  showCameraMessage('Allow camera access to continue…')
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Camera access requires HTTPS or localhost.')
    }
    const ready = prepareDetector()
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', frameRate: { ideal: 30 }, width: { ideal: 640 }, height: { ideal: 480 } },
    })
    if (request !== generation) {
      stream.getTracks().forEach(track => track.stop())
      return
    }
    video.srcObject = stream
    stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => {
      if (request === generation) startDemo('Camera disconnected.')
    }))
    showCameraMessage('')
    await video.play()
    if (request !== generation) return
    video.hidden = false
    watchCameraFrames()
    const model = await ready
    if (request !== generation) return
    const masks = teach || view === 'Winter scene'
    if (masks !== detectorMasks) {
      changingView = true
      await model.setOptions({ outputSegmentationMasks: masks })
      if (request !== generation) return
      changingView = false
      detectorMasks = masks
    }
    landmarker = model
    mode = 'camera'
    showCameraMessage(waitingMessage)
    updateView()
    showPointingPattern()
    if (teach) startTutorial()
  } catch (error) {
    if (request !== generation) return
    if (error instanceof DOMException && error.name === 'NotAllowedError') {
      startDemo('Camera permission was denied. You can allow it in your browser or try the demo.')
      return
    }
    startDemo(error instanceof Error && error.message === 'Camera access requires HTTPS or localhost.'
      ? error.message : 'Could not start the camera.')
  }
}

function drawBodyOutline(points: Point[], landmarks = points) {
  const visible = bodyOutlineVisibility(landmarks)
  const weight = mode === 'camera' ? Math.max(1.6, pose.width / 320) : 1
  skeleton.save()
  skeleton.lineCap = 'round'
  skeleton.beginPath()
  for (const [from, to] of bodyConnections) {
    if (!visible[from] || !visible[to]) continue
    const a = points[from]
    const b = points[to]
    skeleton.moveTo(a.x * pose.width, a.y * pose.height)
    skeleton.lineTo(b.x * pose.width, b.y * pose.height)
  }
  skeleton.strokeStyle = '#21162e'
  skeleton.lineWidth = 7 * weight
  skeleton.stroke()
  skeleton.strokeStyle = '#b2fff1'
  skeleton.lineWidth = 3 * weight
  skeleton.stroke()
  for (const [offset, point] of points.slice(11, 33).entries()) {
    if (!visible[offset + 11]) continue
    const x = point.x * pose.width
    const y = point.y * pose.height
    const wrist = offset === 4 || offset === 5
    skeleton.beginPath()
    skeleton.arc(x, y, (wrist ? 7 : 3.5) * weight, 0, Math.PI * 2)
    skeleton.fillStyle = offset === 4 ? '#ffd16d' : offset === 5 ? '#ff9de3' : '#d5fff5'
    skeleton.fill()
    skeleton.lineWidth = 2.5 * weight
    skeleton.strokeStyle = '#21162e'
    skeleton.stroke()
  }
  skeleton.restore()
}

function drawCameraOverlay(points: Point[], mask?: MPMask) {
  const renderAvatar = (landmarks: Point[]) => {
    magic.hands = view === 'Character' ? avatarPose.update(landmarks, pose.width / pose.height) : landmarks
    if (view === 'Character') drawFestiveDancer(avatarContext, magic.hands, demoCostume(), clapContact(landmarks, pose.width / pose.height))
  }
  skeleton.clearRect(0, 0, pose.width, pose.height)
  if (!points.length) {
    poseOverlay.reset()
    renderAvatar([])
    return
  }
  overlayPixels.drawImage(video, 0, 0, overlaySampleWidth, overlaySampleHeight)
  const sample = overlayPixels.getImageData(0, 0, overlaySampleWidth, overlaySampleHeight).data
  const displayed = poseOverlay.update(points, sample)
  renderAvatar(displayed)
  if (view === 'Character') {
    if (previewEnabled) drawBodyOutline(points)
    return
  }
  if (mask) drawWinterPerson(skeleton, displayed, mask)
}

function drawWinterPerson(ctx: CanvasRenderingContext2D, displayed: Point[], mask: MPMask) {
  const { width, height } = ctx.canvas
  ctx.clearRect(0, 0, width, height)
  winter.draw(ctx, video, mask)
  const [firstEye, secondEye] = [displayed[2], displayed[5]]
  if (!firstEye || !secondEye || Math.min(firstEye.visibility ?? 1, secondEye.visibility ?? 1) < 0.5) return
  const [left, right] = firstEye.x < secondEye.x ? [firstEye, secondEye] : [secondEye, firstEye]
  const dx = (right.x - left.x) * width
  const dy = (right.y - left.y) * height
  const eyeSpan = Math.hypot(dx, dy)
  if (eyeSpan < 3) return
  const tilt = Math.atan2(dy, dx)
  const size = eyeSpan * 2.65
  ctx.save()
  ctx.translate((left.x + right.x) * width / 2, (left.y + right.y) * height / 2)
  ctx.rotate(tilt)
  ctx.translate(0, -size * (0.28 + (import.meta.env.DEV ? hatHeight.valueAsNumber : 10) / 100))
  ctx.scale(size, size)
  const felt = ctx.createLinearGradient(-0.45, -0.45, 0.5, 0.04)
  const [highlight, shadow] = ['#fb525e', '#a70e35']
  felt.addColorStop(0, highlight)
  felt.addColorStop(1, shadow)
  ctx.fillStyle = felt
  ctx.beginPath()
  ctx.moveTo(-0.47, 0)
  ctx.bezierCurveTo(-0.35, -0.49, -0.03, -0.82, 0.33, -0.61)
  ctx.quadraticCurveTo(0.49, -0.53, 0.63, -0.36)
  ctx.quadraticCurveTo(0.39, -0.42, 0.44, 0)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#fff7eb'
  ctx.beginPath()
  ctx.roundRect(-0.52, -0.06, 1.04, 0.18, 0.09)
  ctx.moveTo(0.735, -0.36)
  ctx.arc(0.63, -0.36, 0.105, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawLights(level: number, displayed: RenderedBrightness, fade: number, previewPalette?: number, dancePalette?: number, waitingTime?: number) {
  const background = dimmerBackground(displayed, brightness.valueAsNumber) * fade
  const width = lights.clientWidth
  const height = lights.clientHeight
  if (!width || !height) return
  const pixelRatio = Math.min(devicePixelRatio, 2)
  const pixelWidth = Math.round(width * pixelRatio)
  const pixelHeight = Math.round(height * pixelRatio)
  if (lights.width !== pixelWidth || lights.height !== pixelHeight) {
    lights.width = pixelWidth
    lights.height = pixelHeight
  }
  leds.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
  leds.clearRect(0, 0, width, height)
  treeLeds.clearRect(0, 0, treeCanvas.width, treeCanvas.height)
  treeLeds.strokeStyle = '#223c39'
  treeLeds.lineWidth = 3
  treeLeds.beginPath()
  for (const point of treeBulbs) {
    if (point.start) treeLeds.moveTo(point.x, point.y)
    else treeLeds.lineTo(point.x, point.y)
  }
  treeLeds.stroke()
  const activeScene = stage.dataset.camera !== undefined || mode === 'demo'
  const wire = activeScene ? garlandLayout(width, height) : null
  const inset = wire?.inset ?? .05
  const position = (x: number) => inset + (1 - 2 * inset) * x
  const restingY = (x: number) => wire ? wire.y(position(x)) : height * (.55 + .18 * Math.sin(x * Math.PI))
  const waveHeight = Math.min(36, height * 0.078)
  const inPointingMode = waitingTime !== undefined || pointingActive() || previewPalette !== undefined
  const y = (x: number) => restingY(x) + (inPointingMode ? 0 : waveHeight * wireWaveOffset(x, trail))
  const bulbScale = Math.min(1.7, width / 470, width * 0.043 / (ledCount - 1))
  const treeScale = Math.min(1, 19 / ledCount)
  const festiveGlow = activeScene && level > 0 ? 0.22 * brightness.valueAsNumber : 0
  const alongWire = (x: number) => wire ? wire.x(position(x)) : width * position(x)
  leds.strokeStyle = '#cabbd2'
  leds.lineWidth = activeScene ? 3.5 : 2.5
  leds.beginPath()
  if (wire) leds.moveTo(wire.x(0), wire.y(0))
  for (let index = 0; index <= 60; index++) leds.lineTo(alongWire(index / 60), y(index / 60))
  if (wire) leds.lineTo(wire.x(1), wire.y(1))
  leds.stroke()
  for (let screenIndex = 0; screenIndex < ledCount; screenIndex++) {
    const index = mapLedIndex(screenIndex, firstLedSide)
    const wiringX = index / (ledCount - 1)
    const x = screenIndex / (ledCount - 1)
    const hipGlow = hipLightStrength(x, hipLights) * level
    const palette = previewPalette ?? dancePalette ?? pointingControls.color.index
    const hue = !inPointingMode && trail.rainbow && palette === 5
      ? bulbHue(index, trail, firstLedSide) : paletteHue(palette, screenIndex)
    const tint = (saturation: number) => `${hue ?? 0} ${hue === null ? 0 : saturation}%`
    const effectLevel = pair.visibility >= 0.01 ? pairLightLevel(x, pair, level * fade, background)
      : shoulderLights.visible ? shoulderLightLevel(index, shoulderLights, level, firstLedSide, background, fade)
      : sideLightLevel(wiringX, trail.position, trail.direction, level * trail.visibility * fade, firstLedSide, background)
    const bulbLevel = calibrating ? (index === 0 ? 0.85 : 0.025)
      : waitingTime !== undefined ? level * waitingLight(x, waitingTime, reducedMotion.matches)
      : inPointingMode ? 0.025 + pointingLights[screenIndex] * level * 0.975
      : Math.max(festiveGlow, effectLevel, background + hipGlow * (1 - background), handLightLevel(wiringX, displayed, level * fade, firstLedSide, background))
    const bulbX = alongWire(x)
    const bulbY = y(x) + 9 * bulbScale
    magic.bulbs[screenIndex] = { x: bulbX, y: bulbY }
    const bulbColor = `hsl(${tint(56 + bulbLevel * 40)} ${22 + Math.sqrt(bulbLevel) * 54}%)`
    if (bulbLevel > 0.08) {
      const glowRadius = bulbScale * (15 + bulbLevel * 29)
      const halo = leds.createRadialGradient(bulbX, bulbY, 0, bulbX, bulbY, glowRadius)
      halo.addColorStop(0, `hsl(${tint(100)} 68% / ${bulbLevel * 0.63})`)
      halo.addColorStop(1, `hsl(${tint(100)} 68% / 0)`)
      leds.fillStyle = halo
      leds.fillRect(bulbX - glowRadius, bulbY - glowRadius, glowRadius * 2, glowRadius * 2)
    }
    leds.fillStyle = bulbColor
    leds.shadowColor = `hsl(${tint(95)} 60%)`
    leds.shadowBlur = bulbLevel * 33 * treeScale
    leds.beginPath()
    leds.ellipse(bulbX, bulbY, 8 * bulbScale, 12 * bulbScale, 0, 0, Math.PI * 2)
    leds.fill()
    leds.shadowBlur = 0
    leds.strokeStyle = '#382b47'
    leds.lineWidth = Math.min(1.3, bulbScale * 2)
    leds.stroke()
    leds.fillStyle = '#382b47'
    leds.fillRect(bulbX - 4 * bulbScale, bulbY - 13 * bulbScale, 8 * bulbScale, 4 * bulbScale)
    leds.fillStyle = `rgba(255, 249, 228, ${0.18 + bulbLevel * 0.64})`
    leds.beginPath()
    leds.ellipse(bulbX - 2.5 * bulbScale, bulbY - 3 * bulbScale, 1.7 * bulbScale, 3.3 * bulbScale, 0, 0, Math.PI * 2)
    leds.fill()

    const treeBulb = treeBulbs[screenIndex]
    treeLeds.fillStyle = bulbColor
    treeLeds.shadowColor = leds.shadowColor
    treeLeds.shadowBlur = bulbLevel * 44 * treeScale
    treeLeds.beginPath()
    treeLeds.ellipse(treeBulb.x, treeBulb.y, 8 * treeScale, 10 * treeScale, 0, 0, Math.PI * 2)
    treeLeds.fill()
    treeLeds.shadowBlur = 0
    treeLeds.strokeStyle = '#312635'
    treeLeds.lineWidth = 2 * treeScale
    treeLeds.stroke()
  }
  leds.shadowBlur = 0
}

new ResizeObserver(() => { drawnGlow = -1 }).observe(lights)

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let waitingFrame = -Infinity
function cameraTask(): CameraTask {
  if (pointingPractice && !pointingPractice.complete && pointingPractice.lesson.goal !== 'aim') return 'two-arms'
  if (practice && !practice.complete) {
    const gesture = demoExamples[demoIndex][0]
    if (gesture === 'hip-weight-shift') return 'hips'
    if (gesture !== 'across-chest-sweep') return 'two-arms'
  }
  return 'one-arm'
}

function pauseCameraScene() {
  showCameraMessage(presence.hint)
  if (stage.hasAttribute('data-waiting')) return
  stage.dataset.waiting = ''
  clearEffectState()
  practice?.pause(dimmer.level)
  pointingPractice?.pause()
  avatarPose.reset()
  avatarContext.clearRect(0, 0, avatar.width, avatar.height)
  skeleton.clearRect(0, 0, pose.width, pose.height)
  poseOverlay.reset()
  magic.reset()
  magic.hands = magic.raw = []
  demoStartedAt = undefined
  practiceAdvanceAt = undefined
  pointingFeedback.hidden = true
}

let lastGuideFrame = -Infinity
function renderLesson(time: number) {
  // Keep prerecorded examples at 20 fps, but show each fresh camera result immediately.
  const interval = lessonUI.preview ? frameMs - 1 : 28
  if (time !== lastInference && time - lastGuideFrame < interval) return
  lastGuideFrame = time
  if (lessonUI.drawFraming(video)) return
  if (lessonUI.preview) {
    const frames = pointingPractice ? pointingGuideFrames : demoFrames
    if (!frames?.length) return
    const duration = frames.length * frameMs
    const elapsed = lessonUI.previewTime(time, 2 * duration) % duration
    if (lessonUI.preview) {
      const index = Math.floor(elapsed / frameMs)
      if (pointingPractice) {
        const guide = pointingGuideFrames[index]
        drawFestiveDancer(practiceDancer, guide.pose, demoCostume())
        drawPracticeLights(guide.lights, guide.palette)
      } else if (demoFrames) {
        drawFestiveDancer(practiceDancer, demoFrames[index].pose, demoCostume())
        drawGestureLights(demoFrames[index])
      }
      return
    }
  }
  if (!practice && !pointingPractice) return
  if (pointingPractice) drawPracticeLights(pointingLights, pointingControls.color.index)
  else drawGestureLights({ pair, trail, hipLights, renderedBrightness })
}

// Change only the detector output. The user's free-play scene stays selected.
async function syncLessonMasks(model: PoseLandmarker, enabled: boolean) {
  const request = generation
  changingView = true
  try {
    await model.setOptions({ outputSegmentationMasks: enabled })
    if (request === generation) detectorMasks = enabled
  } catch {
    if (request === generation) startDemo('Pose tracking stopped. Restart the camera or try the demo.')
  } finally {
    if (request === generation) changingView = false
  }
}

function frame(time: number) {
  const showingPreviewOrFinish = lessonUI.visible && (lessonUI.preview || (!practice && !pointingPractice))
  const liveAvatar = mode === 'camera' && view === 'Character'
  const drawMagic = (pattern?: keyof typeof pointingLabels, hue = 46) => {
    const handEffects = mode !== 'demo' && !liveAvatar
    magic.draw(time, liveAvatar ? avatar : pose, true, pattern, hue, handEffects)
  }
  if (mode === 'demo' && autoDemo) {
    if (!autoStart) autoStart = time
    showcase ??= makeShowcase()
    const clip = showcase(time - autoStart, document.body.classList.contains('filming'))
    const { current, index } = clip
    if (current.palette !== pointingControls.color.index) {
      pointingControls = { ...pointingControls, color: { index: current.palette, lastClap: -Infinity } }
      showPointingPattern()
    }
    if (lastClip !== index) {
      lastClip = index
      showChapter(clip.effect, clip.step)
    }
    if (magic.hands === current.pose && drawnGlow === brightness.valueAsNumber) {
      if ('lights' in current) drawMagic(current.aim.centers.length ? current.pattern : undefined, current.hue)
      else drawMagic()
      requestAnimationFrame(frame)
      return
    }
    drawnGlow = brightness.valueAsNumber
    magic.raw = magic.hands = current.pose
    drawFestiveDancer(skeleton, current.pose, demoCostume())
    if ('lights' in current) {
      pointingLights = current.lights
      drawLights(brightness.valueAsNumber, initialRenderedBrightness, 1, current.palette)
      magic.react(time, current.clap, current.patternChanged, false)
      drawMagic(current.aim.centers.length ? current.pattern : undefined, current.hue)
    } else {
      trail = current.trail
      pair = current.pair
      hipLights = current.hipLights
      drawLights(brightness.valueAsNumber, current.renderedBrightness, current.idleFade.level, undefined, current.palette)
      magic.react(time, Boolean(current.motion.clap), false, Boolean(current.motion.hipStep))
      drawMagic()
    }
    lastFrame = time
    requestAnimationFrame(frame)
    return
  }
  let verticalDelta = 0
  let replayFrame: NonNullable<typeof demoFrames>[number] | undefined
  if (mode === 'demo' && !pointingControls.dancing && pointingDemoFrames.length) {
    demoStartedAt ??= time
    const guide = pointingDemoFrames[Math.floor((time - demoStartedAt) / frameMs) % pointingDemoFrames.length]
    if (magic.hands === guide.pose && drawnGlow === brightness.valueAsNumber) {
      drawMagic(guide.aim.centers.length ? guide.pattern : undefined, guide.hue)
      requestAnimationFrame(frame)
      return
    }
    drawnGlow = brightness.valueAsNumber
    drawFestiveDancer(skeleton, guide.pose, demoCostume())
    pointingLights = guide.lights
    drawLights(brightness.valueAsNumber, initialRenderedBrightness, 1, guide.palette)
    magic.hands = magic.raw = guide.pose
    magic.react(time, guide.clap, guide.patternChanged, false)
    drawMagic(guide.aim.centers.length ? guide.pattern : undefined, guide.hue)
    lastFrame = time
    requestAnimationFrame(frame)
    return
  }
  if (mode === 'demo' && demoFrames) {
    demoStartedAt ??= time
    const demoTime = time - demoStartedAt
    replayFrame = demoFrames[Math.floor(demoTime / frameMs) % demoFrames.length]
    if (magic.hands === replayFrame.pose && drawnGlow >= 0) {
      drawMagic()
      requestAnimationFrame(frame)
      return
    }
    magic.hands = magic.raw = replayFrame.pose
    motion = replayFrame.motion
    drawFestiveDancer(skeleton, replayFrame.pose, demoCostume())
  } else if (mode === 'camera' && landmarker && !changingView && video.readyState >= 2) {
    const masks = lessonUI.visible || view === 'Winter scene'
    if (detectorMasks !== masks) {
      void syncLessonMasks(landmarker, masks)
      requestAnimationFrame(frame)
      return
    }
    const currentFrame = cameraFrame ?? video.currentTime
    if (!showingPreviewOrFinish && currentFrame !== lastCameraFrame && time - lastInference >= 28) {
      lastCameraFrame = currentFrame
      lastInference = time
      if (pose.width !== video.videoWidth || pose.height !== video.videoHeight) {
        pose.width = video.videoWidth
        pose.height = video.videoHeight
        tracker.reset()
        poseOverlay.reset()
      }
      try {
        let points: Point[] = []
        let ready = false
        landmarker.detectForVideo(video, time, result => {
          points = result.landmarks[0] ?? []
          const state = presence.update(points, time, cameraTask())
          if (state === 'waiting') pauseCameraScene()
          if (state !== 'track' || lessonUI.settingUp) {
            motion = idle
            return
          }
          ready = true
          showCameraMessage('')
          delete stage.dataset.waiting
          const mask = result.segmentationMasks?.[0]
          if (lessonUI.visible) {
            // The mask belongs to this callback. Never show an unmasked camera frame during practice.
            if (mask) drawWinterPerson(lessonUI.personCanvas(video), points, mask)
          } else drawCameraOverlay(points, mask)
        })
        if (ready) {
          magic.raw = points
          const sample = tracker.update(points, time, pose.width / pose.height, gestureSensitivity())
          const next = stepPointingControls(pointingControls, points, Boolean(sample.clap), time, pose.width / pose.height)
          const modeChanged = next.dancing !== pointingControls.dancing
          const patternChanged = modeChanged || next.pattern !== pointingControls.pattern
          if (patternChanged || !next.dancing) {
            const colorChanged = next.color.index !== pointingControls.color.index
            magic.react(time, Boolean(sample.clap), patternChanged, false)
            pointingControls = next
            if (patternChanged) {
              chosenEffect = next.dancing ? undefined : next.pattern === 'span' ? 'span' : 'steady'
              if (next.dancing) demoIndex = 0
              if (lessonUI.visible) {
                enterMode(nextLessonMode())
                lastFrame = time
                requestAnimationFrame(frame)
                return
              }
              if (modeChanged) resetCameraEffects()
            }
            if (patternChanged || colorChanged) {
              drawnGlow = -1
              showPointingPattern()
              if (colorChanged) flashPointingStatus(pointingColorName.textContent)
            }
            const nextAim = next.overhead ? idlePointingAim : pointingAim(points, ledCount, pointingControls.pattern)
            if (nextAim.centers.length !== aim.centers.length || patternChanged) pointingAimStarted = time
            aim = nextAim
            pointingPractice?.advance(aim, colorChanged, patternChanged)
          } else {
            const changed = next.color.index !== pointingControls.color.index
            pointingControls = next
            if (changed) {
              drawnGlow = -1
              showPointingPattern()
              flashPointingStatus(pointingColorName.textContent)
            }
            motion = sample
          }
          verticalDelta = motion.verticalDelta ?? 0
        }
      } catch {
        releaseDetector()
        startDemo('Pose tracking stopped. Restart the camera or try the demo.')
      }
    }
  }
  if (showingPreviewOrFinish) {
    if (lessonUI.visible && lessonUI.preview) renderLesson(time)
    lastFrame = time
    requestAnimationFrame(frame)
    return
  }
  if (mode === 'camera' && lastInference !== -Infinity && time - lastInference > 350) {
    presence.reset()
    pauseCameraScene()
    lastInference = -Infinity
  }
  const currentLesson = practice ?? pointingPractice
  if (lessonUI.visible && currentLesson) {
    lessonUI.update(presence.active ? '' : presence.hint, currentLesson.repetitions)
    if (pointingPractice && presence.active && !lessonUI.preview) {
      pointingLights = stepPointingLights(pointingLights, aim.centers, Math.min(time - lastFrame, 100),
        pointingControls.pattern, Math.max(0, time - pointingAimStarted), aim.singleHand)
    }
    if (lessonUI.preview || !presence.active || pointingPractice) {
      renderLesson(time)
      if (!lessonUI.preview && presence.active && pointingPractice) advancePointingLesson(time)
      lastFrame = time
      requestAnimationFrame(frame)
      return
    }
  }
  if (mode === 'loading' || (mode === 'camera' && !presence.active)) {
    if (drawnGlow === -1 || time - waitingFrame >= 1000 / 30) {
      drawLights(brightness.valueAsNumber, initialRenderedBrightness, 0, undefined, undefined, time)
      waitingFrame = time
      drawnGlow = 0
    }
    lastFrame = time
    requestAnimationFrame(frame)
    return
  }

  if (waitingFrame !== -Infinity) {
    waitingFrame = -Infinity
    drawnGlow = -1
  }
  const target = brightness.valueAsNumber
  const elapsed = Math.min(time - lastFrame, 100)
  const blend = 1 - Math.exp(-elapsed / 65)
  glow += (target - glow) * blend
  if (pointingActive()) {
    const effectTime = Math.max(0, time - pointingAimStarted)
    const next = stepPointingLights(pointingLights, aim.centers, elapsed, pointingControls.pattern, effectTime, aim.singleHand)
    if (next.some((level, index) => level !== pointingLights[index]) || Math.abs(glow - drawnGlow) >= 0.003) {
      pointingLights = next
      drawLights(glow, initialRenderedBrightness, 1)
      drawnGlow = glow
    }
    drawMagic(aim.centers.length ? pointingControls.pattern : undefined, paletteHue(pointingControls.color.index, 0) ?? 0)
    lastFrame = time
    requestAnimationFrame(frame)
    return
  }
  handLight = replayFrame?.handLight ?? stepHandLight(handLight, motion.raisedHand, elapsed)
  const acceptsGestures = !motion.raisedHand && !handLight.active
  const velocity = (acceptsGestures ? motion.sweepVelocity : motion.horizontalWristVelocity) ?? 0
  const pairVelocity = acceptsGestures ? motion.pairVelocity ?? 0 : 0
  const clap = acceptsGestures && Boolean(motion.clap)
  const wasVisible = trail.visibility > 0.005 || pair.visibility >= 0.01 || hipLights.pulses.length > 0
  const previousShoulderLights = shoulderLights
  const horizontal = replayFrame ?? (handLight.active && Math.abs(velocity) <= 0.2 && !trail.speed && !motion.wave
    ? { trail: idleTrail, pair: idlePair, shoulderLights: { ...shoulderLights, visible: false } }
    : stepHorizontalEffects(trail, pair, shoulderLights, velocity, pairVelocity, elapsed, clap,
      acceptsGestures ? motion.shoulderStep : 0, motion.wave,
      motion.horizontalWristVelocity))
  trail = horizontal.trail
  pair = horizontal.pair
  shoulderLights = horizontal.shoulderLights
  const paired = Boolean(pairVelocity) || pair.visibility >= 0.01
  hipLights = replayFrame?.hipLights ?? stepHipLights(hipLights, motion.hipStep ?? 0, elapsed,
    !acceptsGestures || paired || Boolean(trail.speed || motion.wavePreparing) ||
    Math.abs(motion.horizontalWristVelocity ?? 0) > 0.2)
  if (practice && demoFrames && !presence.holding) {
    practice.advance({ motion, trail, pair, hipLights, hands: handLight.active, brightness: dimmer.level })
    if (practice.complete && practiceAdvanceAt === undefined) {
      practiceAdvanceAt = time + 3000
      practiceGuide.setAttribute('data-complete', '')
    }
    showPracticeProgress()
    if (practiceAdvanceAt !== undefined && time >= practiceAdvanceAt) nextPracticeExample()
  }
  if (lessonUI.visible) {
    renderedBrightness = stepRenderedBrightness(renderedBrightness, dimmer.level, trail.speed ? undefined : handLight.active, elapsed)
    renderLesson(time)
    lastFrame = time
    requestAnimationFrame(frame)
    return
  }
  const displayed = replayFrame?.renderedBrightness ??
    (renderedBrightness = stepRenderedBrightness(renderedBrightness, dimmer.level,
      trail.speed ? undefined : handLight.active, elapsed))
  const brightnessChanged = Math.max(Math.abs(drawnBrightness.dimmer - displayed.dimmer),
    Math.abs(drawnBrightness.left - displayed.left), Math.abs(drawnBrightness.right - displayed.right)) >= 0.003
  const moving = motion.intensity > 0.035 || verticalDelta !== 0 || Math.abs(velocity) > 0.2 ||
    trail.speed > 0 || paired || Boolean(handLight.active || motion.shoulderStep || hipLights.pulses.length)
  idleFade = replayFrame?.idleFade ?? stepIdleFade(idleFade, moving, elapsed)
  lastFrame = time
  if (replayFrame || Math.abs(glow - drawnGlow) >= 0.003 || Math.abs(idleFade.level - drawnFade) >= 0.003 ||
      Math.abs(velocity) > 0.2 || wasVisible || hipLights.pulses.length > 0 || paired || brightnessChanged ||
      previousShoulderLights.center !== shoulderLights.center || previousShoulderLights.visible !== shoulderLights.visible ||
      previousShoulderLights.radius !== shoulderLights.radius) {
    drawLights(glow, displayed, idleFade.level, undefined, replayFrame?.palette)
    drawnGlow = glow
    drawnFade = idleFade.level
    drawnBrightness = displayed
  }
  magic.react(time, clap, false, Boolean(motion.hipStep))
  drawMagic()
  requestAnimationFrame(frame)
}

function pointingActive() {
  return mode === 'camera' && !pointingControls.dancing
}

function resetCameraEffects() {
  dismissPractice()
  if (mode !== 'camera') return
  clearEffectState()
}

function clearEffectState() {
  tracker.reset()
  motion = idle
  trail = idleTrail
  pair = idlePair
  hipLights = idleHipLights
  shoulderLights = idleShoulderLights
  handLight = idleHandLight
  aim = idlePointingAim
  pointingLights = darkZones
  pointingControls = { ...pointingControls, ...initialPointingGesture, color: { ...pointingControls.color, lastClap: -Infinity } }
  renderedBrightness = { ...initialRenderedBrightness, dimmer: dimmer.level }
  drawnGlow = -1
}

const pointingLabels = {
  steady: ['Light pointer', 'Three bulbs light up wherever you point.'],
  spark: ['Spark trail', 'Sweep your hand to leave a trail of light.'],
  ripple: ['Ripple', 'One hand sends a ripple outward. Two hands send a light between them.'],
  span: ['Light ribbon', 'Two hands set the ends. One hand lights from the opposite end to where you point.'],
} as const

function helpChoice(container: string, name: string, hint: string, select: () => void) {
  const button = document.createElement('button')
  button.type = 'button'
  for (const [tag, label] of [['strong', name], ['small', hint]]) {
    const text = document.createElement(tag)
    text.dataset.translate = ''
    text.textContent = label
    button.append(text)
  }
  button.onclick = select
  document.getElementById(container)!.append(button)
  return button
}

const sceneHints = {
  Character: 'Your character mirrors your movements.',
  'Winter scene': 'See yourself in the snow without the room behind you.',
}
const sceneButtons = views.map(key =>
  [key, helpChoice('scene-options', key, sceneHints[key], () => selectView(key))] as const)

let chosenEffect: 'steady' | 'span' | undefined
const effectLabels = {
  ...pointingLabels,
  dance: ['Gestures', 'Five gestures in one mode. Try a wave, a clap, a sweep, raised hands or a hip shift.'],
} as const
function selectEffect(key: Effect, step = 0) {
  chosenEffect = key === 'dance' ? undefined : key
  pointingControls = { ...pointingControls, ...initialPointingGesture, color: { ...pointingControls.color, lastClap: -Infinity }, dancing: key === 'dance',
    pattern: chosenEffect ?? 'steady', patternStarted: performance.now() }
  resetCameraEffects()
  pointingFeedback.hidden = true
  if (key === 'dance') demoIndex = step
  if (mode === 'demo') {
    showCameraMessage('')
    playSelectedDemo()
  }
  showPointingPattern()
}

const effectButtons = effectCycle.map(key =>
  [key, helpChoice('effect-options', effectLabels[key][0], effectLabels[key][1], () => {
    selectEffect(key)
    helpMenu.open = false
    if (mode === 'camera') startTutorial()
  })] as const)

const tabLabels = { steady: 'Pointer', span: 'Ribbon', dance: 'Gestures' }
const modeButtons = effectCycle.map(key => {
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.translate = ''
  button.textContent = tabLabels[key]
  button.onclick = () => selectEffect(key)
  document.getElementById('demo-modes')!.append(button)
  return [key, button] as const
})

const colorButtons = pointingColors.map(({ name }, index) => {
  const button = document.createElement('button')
  button.type = 'button'
  button.title = name
  button.setAttribute('aria-label', name)
  button.style.setProperty('--swatch', paletteSwatch(index))
  button.onclick = () => {
    pointingControls = { ...pointingControls, color: { index, lastClap: -Infinity } }
    drawnGlow = -1
    if (mode === 'demo') playSelectedDemo()
    if (practice) playDemoExample()
    if (pointingPractice) pointingGuideFrames = pointingPracticeFrames(pointingPractice.lesson, pointingControls.pattern, index)
    showPointingPattern()
  }
  document.getElementById('color-options')!.append(button)
  return button
})

function showPointingPattern() {
  pointingHint.hidden = false
  const demo = mode === 'demo' && autoDemo
  const dancing = demo ? displayedEffect === 'dance' : pointingControls.dancing
  document.getElementById('dance-clap')!.hidden = !dancing
  colorButtons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === pointingControls.color.index)))
  const pattern = mode === 'demo' ? chosenEffect ?? 'steady' : pointingControls.pattern
  const selected = demo ? displayedEffect : dancing ? 'dance' : pattern
  activeMode.hidden = mode !== 'camera'
  const current = selected === 'dance' || selected === 'span' ? selected : 'steady'
  for (const [key, button] of cameraTabs) {
    button.setAttribute('aria-pressed', String(key === current))
  }
  document.getElementById('help-intro')!.textContent = mode === 'camera'
    ? t(effectLabels[current][1])
    : t('Choose a demo, then press “Start with camera” to follow along with the camera.')
  document.getElementById('switch-hint')!.textContent = mode === 'camera'
    ? t('Tap a mode above or clap overhead to switch to {mode}.')
      .replace('{mode}', t(tabLabels[effectCycle[(effectCycle.indexOf(current) + 1) % effectCycle.length]]))
    : t('Clap overhead to cycle through the effects in order.')
  for (const [key, button] of effectButtons) {
    button.disabled = mode === 'loading'
    button.setAttribute('aria-pressed', String(key === selected))
  }
  const color = pointingColors[pointingControls.color.index]
  const colorName = t(color.name)
  if (pointingColorName.textContent !== colorName) pointingColorName.textContent = colorName
  pointingColorSwatch.style.background = paletteSwatch(pointingControls.color.index)
}

const activeMode = document.getElementById('active-mode')!
function flashPointingStatus(label: string | null) {
  if (helpMenu.open || settingsMenu.open || !practiceGuide.hidden) return
  for (const animation of pointingFeedback.getAnimations()) animation.cancel()
  pointingFeedback.textContent = label
  pointingFeedback.hidden = false
  const animation = pointingFeedback.animate([
    { opacity: 1 },
    { opacity: 1, offset: 0.7 },
    { opacity: 0 },
  ], { duration: 1150, easing: 'ease-out' })
  animation.onfinish = () => { pointingFeedback.hidden = true }
}

cameraButton.addEventListener('click', () => void startCamera())

function demoCostume() {
  const costume = resolveCharacter(character.value, language)
  if (stage.dataset.costume !== costume) stage.dataset.costume = costume
  return costume}

function createModeTabs(container: HTMLElement, select: (key: Effect) => void) {
  return effectCycle.map(key => {
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.translate = ''
    button.textContent = tabLabels[key]
    button.onclick = () => select(key)
    container.append(button)
    return [key, button] as const
  })
}

const cameraTabs = createModeTabs(activeMode, key => {
  if (mode === 'camera') selectEffect(key)
})
const lessonTabs = createModeTabs(document.getElementById('lesson-modes')!, key => {
  if (key !== lessonMode) enterMode(key)
})

function nextLessonMode() {
  return effectCycle[(effectCycle.indexOf(lessonMode) + 1) % effectCycle.length]
}

function startTutorial() {
  modesLeft = effectCycle.length
  enterMode(pointingControls.dancing ? 'dance' : chosenEffect ?? 'steady', true)
}

function enterMode(key: Effect, initial = false) {
  if (!initial) modesLeft = key === nextLessonMode() && modesLeft > 1 ? modesLeft - 1 : effectCycle.length
  lessonMode = key
  for (const [mode, button] of lessonTabs) button.setAttribute('aria-pressed', String(mode === key))
  practice = pointingPractice = undefined
  demoFrames = undefined
  pointingGuideFrames = []
  clearEffectState()
  chosenEffect = key === 'dance' ? undefined : key
  pointingControls = { ...pointingControls, dancing: key === 'dance', pattern: chosenEffect ?? 'steady', patternStarted: performance.now() }
  showPointingPattern()
  if (key === 'dance') {
    if (!initial) demoIndex = 0
    practiceLessonsLeft = demoExamples.length
    startPracticeExample(initial)
  } else {
    startPointingLesson(pointingTutorials[key], initial)
  }
}

function finishMode() {
  if (modesLeft > 1) {
    startPointingLesson(pointingLessons[3])
    return
  }
  practiceCanvas.hidden = true
  practiceLightsCanvas.hidden = true
  showPracticeFinished()
}

function startPracticeExample(preview = false) {
  const [gesture] = demoExamples[demoIndex]
  tracker.reset()
  motion = idle
  trail = idleTrail
  pair = idlePair
  handLight = idleHandLight
  shoulderLights = idleShoulderLights
  hipLights = idleHipLights
  dimmer = initialDimmerState
  drawnGlow = -1
  playDemoExample()
  practice = new GesturePractice(gesture, dimmer.level)
  practiceAdvanceAt = undefined
  practiceCanvas.hidden = false
  practiceLightsCanvas.hidden = false
  showPracticeInstructions()
  showPracticeProgress()
  practiceGuide.removeAttribute('data-complete')
  practiceGuide.scrollTop = 0
  practiceGuide.querySelector('.practice-heading')!.scrollTop = 0
  practiceGuide.hidden = false
  avatarPose.reset()
  magic.raw = []
  renderedBrightness = initialRenderedBrightness
  lessonUI.open(preview)
}

function nextPracticeExample() {
  if (!practice) {
    dismissPractice()
    return
  }
  practiceLessonsLeft--
  if (practiceLessonsLeft === 0) {
    demoFrames = undefined
    practice = undefined
    practiceAdvanceAt = undefined
    finishMode()
    return
  }
  demoIndex = (demoIndex + 1) % demoExamples.length
  startPracticeExample()
}

function startPointingLesson(lesson: PointingLesson, preview = false) {
  const switching = lesson.goal === 'effect'
  pointingPractice = new PointingPractice(lesson)
  pointingGuideFrames = pointingPracticeFrames(lesson, pointingControls.pattern, pointingControls.color.index, pointingControls.dancing)
  practiceAdvanceAt = undefined
  pointingControls = { ...pointingControls, ...initialPointingGesture, patternStarted: performance.now() }
  aim = idlePointingAim
  pointingLights = darkZones
  drawnGlow = -1
  tracker.reset()
  practiceCanvas.hidden = false
  practiceLightsCanvas.hidden = false
  practiceGuide.scrollTop = 0
  practiceGuide.querySelector('.practice-heading')!.scrollTop = 0
  practiceGuide.hidden = false
  practiceGuide.removeAttribute('data-complete')
  showPointingPattern()
  showPointingLesson()
  avatarPose.reset()
  magic.raw = []
  renderedBrightness = initialRenderedBrightness
  const destination = t(tabLabels[nextLessonMode()])
  const explanation = switching ? t('An overhead clap switches to {mode}').replace('{mode}', destination) : ''
  if (switching) practiceTitle.textContent = t('Clap overhead to switch to {mode}').replace('{mode}', destination)
  lessonUI.open(preview, explanation, lesson.goal === 'aim')
}

function showPointingLesson() {
  if (!pointingPractice) return
  const { title, hint } = pointingPractice.lesson
  practiceTitle.textContent = t(title)
  practiceHint.textContent = t(hint)
  showPointingProgress()
}

function showPointingProgress() {
  if (!pointingPractice) return
  if (pointingPractice.lesson.goal === 'effect') {
    if (practiceNext.textContent !== t('Next mode')) practiceNext.textContent = t('Next mode')
    return
  }
  const progress = `${t('Reps')} ${pointingPractice.repetitions} / ${PointingPractice.target}`
  const message = pointingPractice.complete ? `${progress} · ${t('You got it!')}` : progress
  if (practiceStatus.textContent !== message) practiceStatus.textContent = message
  const button = t(pointingPractice.complete
    ? (modesLeft === 1 ? 'Finish' : 'Next mode') : 'Skip gesture')
  if (practiceNext.textContent !== button) practiceNext.textContent = button
}

function drawPracticeLights(lights: number[], palette: number, wave?: typeof trail) {
  const { width, height } = practiceLightsCanvas
  const x = (index: number) => 22 + index * (width - 44) / (lights.length - 1)
  const y = (index: number) => 22 + 12 * Math.sin(index * Math.PI / (lights.length - 1)) +
    (wave ? 12 * wireWaveOffset(index / (lights.length - 1), wave) : 0)
  practiceLights.clearRect(0, 0, width, height)
  practiceLights.beginPath()
  for (let i = 0; i < lights.length; i++) practiceLights.lineTo(x(i), y(i))
  practiceLights.lineWidth = 3
  practiceLights.strokeStyle = '#9d8bae'
  practiceLights.stroke()
  for (const [index, strength] of lights.entries()) {
    practiceLights.beginPath()
    const size = Math.min(1, (width - 44) / (16 * ledCount))
    practiceLights.ellipse(x(index), y(index) + 11 * size, 7 * size, 10 * size, 0, 0, Math.PI * 2)
    const hue = wave?.rainbow && palette === 5
      ? bulbHue(mapLedIndex(index, firstLedSide), wave, firstLedSide)
      : paletteHue(palette, index)
    const tint = hue === null ? '0 0%' : `${hue} 95%`
    practiceLights.fillStyle = `hsl(${tint} ${22 + 50 * strength}%)`
    practiceLights.shadowColor = `hsl(${tint} 65%)`
    practiceLights.shadowBlur = 22 * strength
    practiceLights.fill()
  }
  practiceLights.shadowBlur = 0
}

function drawGestureLights(guide: Pick<NonNullable<typeof demoFrames>[number],
  'pair' | 'trail' | 'hipLights' | 'renderedBrightness' | 'palette'>) {
  const levels = Array.from({ length: ledCount }, (_, i) => {
    const x = i / (ledCount - 1)
    const wiring = mapLedIndex(i, firstLedSide) / (ledCount - 1)
    const effect = guide.pair.visibility >= .01
      ? pairLightLevel(x, guide.pair, 1, .08)
      : sideLightLevel(wiring, guide.trail.position, guide.trail.direction, guide.trail.visibility, firstLedSide, .08)
    return Math.max(effect, hipLightStrength(x, guide.hipLights), handLightLevel(wiring, guide.renderedBrightness, 1, firstLedSide, .08))
  })
  drawPracticeLights(levels, guide.palette ?? pointingControls.color.index, guide.trail)
}

function advancePointingLesson(time: number) {
  showPointingProgress()
  if (pointingPractice?.complete && practiceAdvanceAt === undefined) {
    practiceAdvanceAt = time + 3000
    practiceGuide.setAttribute('data-complete', '')
  }
  if (practiceAdvanceAt !== undefined && time >= practiceAdvanceAt) nextPointingLesson()
}

function nextPointingLesson() {
  practiceAdvanceAt = undefined
  if (pointingPractice?.lesson.goal === 'effect') {
    enterMode(nextLessonMode())
    return
  }
  pointingPractice = undefined
  pointingGuideFrames = []
  finishMode()
}

function dismissPractice() {
  lessonUI.hide()
  if (practice) demoFrames = undefined
  practice = undefined
  pointingPractice = undefined
  pointingGuideFrames = []
  practiceAdvanceAt = undefined
  practiceGuide.hidden = true
  practiceLightsCanvas.hidden = true
}

practiceClose.addEventListener('click', () => {
  dismissPractice()
  stopButton.focus()
})

practiceNext.addEventListener('click', () => {
  if (pointingPractice) nextPointingLesson()
  else nextPracticeExample()
})
function playDemoExample() {
  const [example] = demoExamples[demoIndex]
  if (example === 'clap-and-spread') {
    let color = { ...pointingControls.color, lastClap: -Infinity }
    demoFrames = replayGesture('double-clap', gestureSensitivity(), false, availableGestures).map((frame, i) => {
      color = stepPointingColor(color, Boolean(frame.motion.clap), i * frameMs)
      return { ...frame, palette: color.index }
    })
  } else {
    demoFrames = replayGesture(example, gestureSensitivity(), false, availableGestures)
  }
  demoStartedAt = undefined
  showDemoInstructions()
}

function playSelectedDemo() {
  autoDemo = false
  if (!pointingControls.dancing) {
    const effect = chosenEffect ?? 'steady'
    pointingDemoFrames = demoPointingFrames(effect, pointingControls.color.index)
    showPointingPattern()
    demoStartedAt = undefined
    showDemoInstructions()
  } else {
    playDemoExample()
  }
}

let displayedEffect: Effect = 'steady'
let displayedStep = 0

function moveDemo(step: number) {
  const next = demoChapter(displayedEffect, displayedStep + step)
  if (next.total > 1) selectEffect(next.effect, next.step)
}

document.querySelector('#demo-prev')!.addEventListener('click', () => moveDemo(-1))
document.querySelector('#demo-next')!.addEventListener('click', () => moveDemo(1))
document.addEventListener('keydown', event => {
  if (helpMenu.open || settingsMenu.open || document.body.classList.contains('filming') || document.querySelector('dialog[open]')) return
  if (mode !== 'demo' || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
  if (event.target instanceof HTMLElement && event.target.closest('input, select, textarea, [contenteditable]')) return
  event.preventDefault()
  moveDemo(event.key === 'ArrowLeft' ? -1 : 1)
})

function startDemo(message = '') {
  stop(message)
  pose.width = 640
  pose.height = 480
  mode = 'demo'
  stage.dataset.demo = ''
  demoControls.hidden = false
  playSelectedDemo()
  showPointingPattern()
}
stopButton.addEventListener('click', () => startDemo())
function closeCalibration() {
  calibrating = false
  calibration.hidden = true
  calibrateButton.setAttribute('aria-expanded', 'false')
}

function finishCalibration(side?: FirstLedSide) {
  closeCalibration()
  if (side) {
    firstLedSide = side
    try {
      localStorage.setItem(calibrationKey, side)
      calibrationMessage = `First LED set to the ${side}.`
    } catch {
      calibrationMessage = `First LED set to the ${side} for this session.`
    }
  }
  calibrationStatus.textContent = t(calibrationMessage)
  drawnGlow = -1
  calibrateButton.focus()
}

if (import.meta.env.DEV) {
  calibrateButton.addEventListener('click', () => {
    calibrating = true
    calibration.hidden = false
    calibrateButton.setAttribute('aria-expanded', 'true')
    drawnGlow = -1
    calibrateLeft.focus()
  })
  calibrateLeft.addEventListener('click', () => finishCalibration('left'))
  document.querySelector('#calibrate-right')!.addEventListener('click', () => finishCalibration('right'))
  document.querySelector('#calibrate-cancel')!.addEventListener('click', () => finishCalibration())
}

const framingStatus = document.getElementById('framing-status')!
function showCameraMessage(message: string) {
  if (cameraMessage === message) return
  cameraMessage = message
  framingStatus.textContent = status.textContent = t(message)
}

function showChapter(effect: Effect, step: number) {
  const chapter = demoChapter(effect, step)
  displayedEffect = effect
  if (autoDemo) showPointingPattern()
  displayedStep = chapter.step
  for (const [key, button] of modeButtons) button.setAttribute('aria-pressed', String(key === effect))
  demoTitle.textContent = t(chapter.caption)
  const dots = document.getElementById('demo-steps')!
  dots.replaceChildren()
  demoControls.classList.toggle('single-example', chapter.total === 1)
  if (chapter.total === 1) return
  for (let i = 0; i < chapter.total; i++) {
    const dot = document.createElement('i')
    if (i === chapter.step) dot.className = 'current'
    dots.append(dot)
  }
}

function showDemoInstructions() {
  if (autoDemo) { lastClip = -1; return }
  const effect = pointingControls.dancing ? 'dance' : chosenEffect ?? 'steady'
  const chapter = demoChapter(effect, effect === 'dance' ? demoIndex : 0)
  showChapter(effect, chapter.step)
}

function showPracticeInstructions() {
  const [gesture, title, hint] = demoExamples[demoIndex]
  practiceTitle.textContent = t(title)
  practiceHint.textContent = t(gesture === 'hip-weight-shift'
    ? 'Shift left and right. Move back to the middle between steps.' : hint)
}

function showPracticeProgress() {
  if (!practice) return
  const progress = `${t('Reps')} ${practice.repetitions} / ${GesturePractice.target}`
  const message = practice.complete ? `${progress} · ${t('You got it!')}`
    : demoExamples[demoIndex][0] === 'hip-weight-shift'
      ? `${progress} · ${t('Left')} ${practice.hipSideDone('left') ? '✓' : '○'} · ${t('Right')} ${practice.hipSideDone('right') ? '✓' : '○'}`
      : progress
  if (practiceStatus.textContent !== message) practiceStatus.textContent = message
  const button = t(practice.complete ? (practiceLessonsLeft > 1 || modesLeft > 1 ? 'Next gesture' : 'Finish') : 'Skip gesture')
  if (practiceNext.textContent !== button) practiceNext.textContent = button
}

function showPracticeFinished() {
  practiceTitle.textContent = t('Practice finished')
  practiceHint.textContent = ''
  practiceStatus.textContent = t('Keep dancing with the lights.')
  practiceNext.textContent = t('Continue with camera')
  lessonUI.finish()
}

const staticLabels = [...document.querySelectorAll('[data-translate], [aria-label], [title]')]
  .flatMap(element => [
    ...(element.hasAttribute('data-translate') ? [{ element, name: null, source: element.textContent ?? '' }] : []),
    ...['aria-label', 'title'].flatMap(name => {
      const source = element.getAttribute(name)
      return source ? [{ element, name, source }] : []
    }),
  ])

function applyLanguage() {
  pointingFeedback.hidden = true
  updateView()
  document.documentElement.lang = language
  for (const option of languageOptions) option.checked = option.value === language
  for (const { element, name, source } of staticLabels) {
    if (name) element.setAttribute(name, t(source))
    else element.textContent = t(source)
  }
  stopButton.textContent = t('Stop camera')
  framingStatus.textContent = status.textContent = t(cameraMessage)
  if (import.meta.env.DEV) calibrationStatus.textContent = t(calibrationMessage)
  if (mode === 'demo') showDemoInstructions()
  showPointingPattern()
  if (pointingPractice) {
    showPointingLesson()
  } else if (practice) {
    showPracticeInstructions()
    showPracticeProgress()
  } else if (!practiceGuide.hidden) {
    showPracticeFinished()
  }
}

languagePicker.addEventListener('change', event => {
  if (!(event.target instanceof HTMLInputElement) || !event.target.checked) return
  language = resolveLanguage(event.target.value, navigator.language)
  character.value = 'auto'
  applyLanguage()
  try {
    localStorage.removeItem(characterKey)
    localStorage.setItem(languageKey, language)
  } catch {
    // The selected language stays active for this session.
  }
})
const finishRecording = setupRecording(t, () => {
  if (autoDemo) { autoStart = 0; lastClip = -1 }
  demoStartedAt = undefined
  drawnGlow = -1
})
applyLanguage()

function warmCameraTools() {
  requestAnimationFrame(() => {
    if (typeof navigator.mediaDevices?.getUserMedia === 'function' && mode === 'demo') prepareDetector()
  })
}
window.addEventListener('pagehide', () => {
  stop()
  releaseDetector()
})
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    startDemo()
    warmCameraTools()
  }
})
prepareCostume(resolveCharacter(character.value, language))
startDemo()
autoDemo = !matchMedia('(prefers-reduced-motion: reduce)').matches
requestAnimationFrame(frame)
warmCameraTools()
