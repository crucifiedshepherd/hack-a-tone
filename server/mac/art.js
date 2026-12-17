// The game still works with the Canvas fallback if images cannot be loaded.
const graphics = (() => {
  const loaded = new Map()
  const decoration = { tree: 'pine', flowers: 'sunflowers', fence: 'fence' }
  // Local artwork changes must be visible after a normal page reload.
  const revision = location.origin === 'http://127.0.0.1:8787' ? '?demoArt=' + Date.now() : ''
  let manifest
  const path = (group, key) => {
    const file = manifest?.[group]?.[key]
    return file && '/assets/' + file + revision
  }
  function sprite(b) {
    return decoration[b.kind] ? path('decor', decoration[b.kind]) : path('buildings', b.kind + '-' + b.level)
  }
  function image(src, redraw) {
    if (!src) return
    let img = loaded.get(src)
    if (!img) {
      img = new Image()
      loaded.set(src, img)
      img.src = src
    }
    if (img.complete) return img.naturalWidth ? img : undefined
    img.onload = redraw
  }
  function icon(parent, group, name) {
    const src = path(group, name)
    if (!src) return
    const img = document.createElement('img')
    img.alt = ''
    img.src = src
    img.onerror = () => img.remove()
    parent.prepend(img)
  }
  async function load() {
    const probe = new Image()
    probe.src = '/assets/tiles/grass.webp'
    const source = await probe.decode().then(() => 'manifest.json', () => 'fallback.json')
    const response = await fetch('/assets/' + source)
    if (!response.ok) return
    manifest = await response.json()
    for (const key of ['quiz', 'market', 'return', 'valley']) {
      document.documentElement.style.setProperty('--' + key, 'url("' + path('scenes', key) + '")')
    }
  }
  return { path, sprite, image, icon, ready: load().catch(() => {}) }
})()
