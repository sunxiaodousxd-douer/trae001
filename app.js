const chooseBtn = document.getElementById('chooseBtn')
const fileInput = document.getElementById('fileInput')
const fileName = document.getElementById('fileName')
const fontColor = document.getElementById('fontColor')
const fontColorHex = document.getElementById('fontColorHex')
const strokeColor = document.getElementById('strokeColor')
const strokeColorHex = document.getElementById('strokeColorHex')
const fontFamily = document.getElementById('fontFamily')
const fontWeight = document.getElementById('fontWeight')
const subtitleHeight = document.getElementById('subtitleHeight')
const fontSize = document.getElementById('fontSize')
const linesInput = document.getElementById('lines')
const previewArea = document.getElementById('previewArea')
const generateBtn = document.getElementById('generateBtn')
const saveBtn = document.getElementById('saveBtn')
let imageBitmap = null
let imageName = ''
let results = []
chooseBtn.addEventListener('click', () => fileInput.click())
fileInput.addEventListener('change', async () => {
  const f = fileInput.files && fileInput.files[0]
  if (!f) return
  imageName = f.name.replace(/\.[^/.]+$/, '')
  fileName.textContent = f.name
  const blob = await f.arrayBuffer()
  const uint = new Uint8Array(blob)
  const b = new Blob([uint])
  const url = URL.createObjectURL(b)
  const img = new Image()
  img.src = url
  await img.decode()
  imageBitmap = await createImageBitmap(img)
  URL.revokeObjectURL(url)
  previewArea.innerHTML = ''
  const ph = document.createElement('div')
  ph.className = 'placeholder'
  const t = document.createElement('div')
  t.className = 'ph-text'
  t.textContent = '已上传图片，请输入字幕并生成'
  const i = document.createElement('div')
  i.className = 'ph-icon'
  i.textContent = '🖼'
  ph.appendChild(i)
  ph.appendChild(t)
  previewArea.appendChild(ph)
})
function syncColorInputs(a, b) {
  a.addEventListener('input', () => {
    b.value = a.value.toLowerCase()
  })
  b.addEventListener('input', () => {
    const v = b.value.trim()
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) a.value = v.toLowerCase()
  })
}
syncColorInputs(fontColor, fontColorHex)
syncColorInputs(strokeColor, strokeColorHex)
function parseSettings() {
  const h = Math.max(20, parseInt(subtitleHeight.value || '40', 10))
  const s = Math.max(12, parseInt(fontSize.value || '20', 10))
  return {
    subtitleHeight: h,
    fontSize: s,
    fontColor: fontColorHex.value.toLowerCase(),
    strokeColor: strokeColorHex.value.toLowerCase(),
    fontFamily: fontFamily.value,
    fontWeight: fontWeight.value,
    minFontSize: 12,
    paddingX: 16,
    paddingY: 8,
    bgColor: 'rgba(0,0,0,0.6)'
  }
}
function fitText(ctx, text, maxWidth, baseSize, minSize, fontWeight, fontFamily) {
  let size = baseSize
  ctx.font = `${fontWeight} ${size}px ${fontFamily}`
  let w = ctx.measureText(text).width
  while (w > maxWidth && size > minSize) {
    size = Math.max(minSize, Math.floor(size * 0.9))
    ctx.font = `${fontWeight} ${size}px ${fontFamily}`
    w = ctx.measureText(text).width
  }
  let out = text
  if (w > maxWidth) {
    while (ctx.measureText(out + '…').width > maxWidth && out.length > 0) {
      out = out.slice(0, -1)
    }
    out = out + '…'
  }
  return { size, text: out }
}
function fitMultiline(ctx, lines, maxWidth, baseSize, minSize, fontWeight, fontFamily, maxHeight) {
  let size = baseSize
  let lineHeight = Math.round(size * 1.2)
  function measure() {
    ctx.font = `${fontWeight} ${size}px ${fontFamily}`
    const widths = lines.map(l => ctx.measureText(l).width)
    const widest = widths.length ? Math.max(...widths) : 0
    lineHeight = Math.round(size * 1.2)
    const blockH = lines.length * lineHeight
    return { widest, blockH, lineHeight }
  }
  let m = measure()
  while ((m.widest > maxWidth || m.blockH > maxHeight) && size > minSize) {
    size = Math.max(minSize, Math.floor(size * 0.9))
    m = measure()
  }
  if (m.widest > maxWidth) {
    lines = lines.map(l => {
      let out = l
      while (ctx.measureText(out + '…').width > maxWidth && out.length > 0) out = out.slice(0, -1)
      return out + '…'
    })
    m = measure()
  }
  if (m.blockH > maxHeight) {
    const maxLines = Math.max(1, Math.floor(maxHeight / m.lineHeight))
    if (lines.length > maxLines) {
      const keep = lines.slice(0, maxLines)
      const last = keep[keep.length - 1] || ''
      let out = last
      while (ctx.measureText(out + '…').width > maxWidth && out.length > 0) out = out.slice(0, -1)
      keep[keep.length - 1] = out + '…'
      lines = keep
      m = measure()
    }
  }
  return { size, lines, lineHeight }
}
async function drawOne(text, settings) {
  const w = imageBitmap.width
  const h = imageBitmap.height
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  ctx.drawImage(imageBitmap, 0, 0, w, h)
  const bh = settings.subtitleHeight
  ctx.fillStyle = settings.bgColor
  ctx.beginPath()
  ctx.rect(0, h - bh, w, bh)
  ctx.fill()
  const maxW = w - settings.paddingX * 2
  const rawLines = text.split('\n').map(s => {
    if (s.trim().length === 0) return ' '
    return s.trim()
  })
  ctx.textBaseline = 'top'
  let fit = fitMultiline(ctx, rawLines, maxW, settings.fontSize, settings.minFontSize, settings.fontWeight, settings.fontFamily, bh - settings.paddingY * 2)
  ctx.font = `${settings.fontWeight} ${fit.size}px ${settings.fontFamily}`
  const x = w / 2
  const lw = Math.max(1, Math.round(fit.size * 0.04))
  ctx.lineWidth = lw
  ctx.strokeStyle = settings.strokeColor
  ctx.fillStyle = settings.fontColor
  ctx.textAlign = 'center'
  const blockH = fit.lines.length * fit.lineHeight
  const startY = h - bh + (bh - blockH) / 2
  fit.lines.forEach((ln, i) => {
    const yy = startY + i * fit.lineHeight
    ctx.strokeText(ln, x, yy)
    ctx.fillText(ln, x, yy)
  })
  const blob = await new Promise(resolve => c.toBlob(resolve, 'image/png', 0.92))
  const url = URL.createObjectURL(blob)
  return { url, blob, width: w, height: h }
}
function renderPreview(items) {
  previewArea.innerHTML = ''
  items.forEach((it, idx) => {
    const wrap = document.createElement('div')
    wrap.className = 'preview-item'
    const img = document.createElement('img')
    img.src = it.url
    const bar = document.createElement('div')
    bar.className = 'item-bar'
    const del = document.createElement('button')
    del.className = 'item-btn'
    del.textContent = '删除'
    del.addEventListener('click', () => {
      const r = []
      for (let i = 0; i < results.length; i++) if (i !== idx) r.push(results[i])
      URL.revokeObjectURL(results[idx].url)
      results = r
      renderPreview(results)
      saveBtn.disabled = results.length === 0
    })
    const dl = document.createElement('button')
    dl.className = 'item-btn'
    dl.textContent = '下载'
    dl.addEventListener('click', () => {
      const name = `${imageName}_${String(idx + 1).padStart(2, '0')}.png`
      saveAs(results[idx].blob, name)
    })
    bar.appendChild(dl)
    bar.appendChild(del)
    wrap.appendChild(img)
    wrap.appendChild(bar)
    previewArea.appendChild(wrap)
  })
  if (items.length === 0) {
    const ph = document.createElement('div')
    ph.className = 'placeholder'
    const i = document.createElement('div')
    i.className = 'ph-icon'
    i.textContent = '🖼'
    const t = document.createElement('div')
    t.className = 'ph-text'
    t.textContent = '暂无生成结果'
    ph.appendChild(i)
    ph.appendChild(t)
    previewArea.appendChild(ph)
  }
}
generateBtn.addEventListener('click', async () => {
  if (!imageBitmap) return
  const text = linesInput.value.trim()
  if (text.length === 0) return
  const s = parseSettings()
  const out = await drawOne(text, s)
  results = [out]
  renderPreview(results)
  saveBtn.disabled = results.length === 0
})
saveBtn.addEventListener('click', async () => {
  if (results.length === 0) return
  const zip = new JSZip()
  results.forEach((it, idx) => {
    const name = `${imageName}_${String(idx + 1).padStart(2, '0')}.png`
    zip.file(name, it.blob)
  })
  const blob = await zip.generateAsync({ type: 'blob' })
  saveAs(blob, `${imageName}_字幕图片.zip`)
})
