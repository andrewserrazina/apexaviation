// Appended to the released web controller in place of browser-only hooks.
// Native owns identity, storage, timestamps, analytics and attempt IDs.
let sequence = 0
let initialStep = 0
let resume = false
let started = false
let active = false
let lastStep = -1
function post(type, fields = {}) {
  window.ReactNativeWebView.postMessage(JSON.stringify({
    v: 2, lab: 'pitot-static', version: '0.1.0', seq: ++sequence, type, ...fields,
  }))
}
function startGuide() {
  if (initialStep) {
    $('guide-resume').hidden = false
    $('guide-resume').textContent = 'Welcome back · Step ' + (initialStep + 1) + ' of 8'
  }
  ui.guide.show(initialStep)
}
function onGuideStep(step) {
  if (step === lastStep) return
  lastStep = step
  post('step', { step })
}
function recordLabAttempt(_lab, _version, result) {
  post('quiz', { results: result.results })
}

// Suspend both animation producers, including a model load finishing after blur.
// Paused callbacks retain their closures so restoration does not reset flight state.
const schedule = window.requestAnimationFrame.bind(window)
const cancel = window.cancelAnimationFrame.bind(window)
const frames = new Map()
let serial = 0
function arm(id, frame) {
  if (!active || document.hidden || frame.handle) return
  frame.handle = schedule(now => {
    frames.delete(id)
    frame.callback(now)
  })
}
window.requestAnimationFrame = callback => {
  const id = ++serial
  const frame = { callback, handle: 0 }
  frames.set(id, frame)
  arm(id, frame)
  return id
}
window.cancelAnimationFrame = id => {
  cancel(frames.get(id)?.handle)
  frames.delete(id)
}
function sync() {
  for (const [id, frame] of frames) {
    if (active && !document.hidden) arm(id, frame)
    else { cancel(frame.handle); frame.handle = 0 }
  }
}
document.addEventListener('visibilitychange', sync)
window.addEventListener('pagehide', () => {
  active = false
  sync()
  ui.loop?.stop()
  ui.viewer?.dispose()
  frames.clear()
})
window.labActive = value => { active = value === true; sync() }
window.labStart = (step, learn) => {
  if (started || !Number.isInteger(step) || step < 0 || step > 7) return
  started = true
  initialStep = step
  resume = learn === true
  boot().then(() => post('ready')).catch(() => post('failed'))
}
post('loaded')
