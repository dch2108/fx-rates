// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: chart-line;

// FX Rates — Scriptable Widget
// 30 currency rates vs USD in a dense two-column large widget.
// Tracks rate movements via Keychain (>1% change shows ▲/▼).

const API_URL = "https://open.er-api.com/v6/latest/USD"
const KEYCHAIN_KEY = "fx_rates_previous"

const INVERSE = new Set(["GBP", "EUR", "AUD", "NZD"])
const LOW_PRECISION = new Set(["JPY", "KRW", "COP", "ARS", "KZT", "KES"])
const THRESHOLD = 0.01

const ALL_CURRENCIES = [
  "AED","ARS","AUD","BND","CAD","CHF","CNY","COP","EUR","GBP",
  "HKD","INR","JOD","JPY","KES","KRW","KWD","KZT","MAD","MXN",
  "MYR","NZD","OMR","PHP","SAR","SGD","THB","TRY","TWD","ZAR"
]

// -- Theme (grayscale-safe: uses brightness + weight, not color) --
const BG        = new Color("#0a0e14")
const CODE_CLR  = new Color("#ffffff")       // bright white — anchor element
const RATE_CLR  = new Color("#9ca3af")       // medium gray — secondary
const DIM       = new Color("#4b5563")       // dim gray — footnotes
const ACCENT    = new Color("#6b7280")       // muted — header badge
const ALERT_HI  = new Color("#d1d5db")       // light gray ▲ (visible in grayscale)
const ALERT_LO  = new Color("#6b7280")       // mid gray ▼

// -- Helpers --

function formatRate(code, raw) {
  let r = INVERSE.has(code) ? 1 / raw : raw
  return (LOW_PRECISION.has(code) && r >= 100) ? r.toFixed(2) : r.toFixed(4)
}

function loadPrev() {
  if (Keychain.contains(KEYCHAIN_KEY)) {
    try { return JSON.parse(Keychain.get(KEYCHAIN_KEY)) }
    catch (e) { return null }
  }
  return null
}

function savePrev(rates) {
  let s = {}
  for (let c of ALL_CURRENCIES) if (rates[c] != null) s[c] = rates[c]
  Keychain.set(KEYCHAIN_KEY, JSON.stringify(s))
}

function getMovements(cur, prev) {
  let m = {}
  if (!prev) return m
  for (let c of ALL_CURRENCIES) {
    let o = prev[c], n = cur[c]
    if (o == null || n == null || o === 0) continue
    let pct = (n - o) / o
    if (Math.abs(pct) > THRESHOLD) m[c] = pct > 0 ? "up" : "down"
  }
  return m
}

async function fetchRates() {
  let req = new Request(API_URL)
  let data = await req.loadJSON()
  if (!data || !data.rates) throw new Error("No rates")
  return data
}

// -- Widget --

function addRow(col, code, raw, move) {
  let row = col.addStack()
  row.layoutHorizontally()
  row.centerAlignContent()

  // Currency code (bright, bold — the visual anchor)
  let inv = INVERSE.has(code)
  let label = code + (inv ? "*" : "")
  let ct = row.addText(label)
  ct.font = Font.boldMonospacedSystemFont(11)
  ct.textColor = CODE_CLR
  ct.lineLimit = 1

  row.addSpacer(null)

  // Movement arrow (if any)
  if (move === "up") {
    let a = row.addText("▲")
    a.font = Font.boldMonospacedSystemFont(7)
    a.textColor = ALERT_HI
    a.lineLimit = 1
    row.addSpacer(2)
  } else if (move === "down") {
    let a = row.addText("▼")
    a.font = Font.boldMonospacedSystemFont(7)
    a.textColor = ALERT_LO
    a.lineLimit = 1
    row.addSpacer(2)
  }

  // Rate value (dimmer, lighter weight)
  let val = raw != null ? formatRate(code, raw) : "——"
  let rt = row.addText(val)
  rt.font = Font.regularMonospacedSystemFont(11)
  rt.textColor = RATE_CLR
  rt.lineLimit = 1
  rt.rightAlignText()
}

function build(rates, moves) {
  let w = new ListWidget()
  w.backgroundColor = BG
  w.setPadding(8, 10, 6, 10)
  w.spacing = 0

  // Header row: "FX RATES" ... "USD · hh:mm"
  let hdr = w.addStack()
  hdr.layoutHorizontally()
  hdr.centerAlignContent()

  let t = hdr.addText("FX RATES")
  t.font = Font.boldMonospacedSystemFont(11)
  t.textColor = CODE_CLR

  hdr.addSpacer(null)

  let ts = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  let sub = hdr.addText("USD · " + ts)
  sub.font = Font.regularMonospacedSystemFont(9)
  sub.textColor = ACCENT

  w.addSpacer(4)

  // Two-column body
  let body = w.addStack()
  body.layoutHorizontally()
  body.spacing = 8

  let left = body.addStack()
  left.layoutVertically()
  left.spacing = 1

  let right = body.addStack()
  right.layoutVertically()
  right.spacing = 1

  let lc = ALL_CURRENCIES.slice(0, 15)
  let rc = ALL_CURRENCIES.slice(15)

  for (let c of lc) addRow(left, c, rates ? rates[c] : null, moves[c])
  for (let c of rc) addRow(right, c, rates ? rates[c] : null, moves[c])

  w.addSpacer(2)

  // Footer
  let ftr = w.addText("* per 1 unit (inverse)")
  ftr.font = Font.regularSystemFont(8)
  ftr.textColor = DIM

  return w
}

// -- Main --

let rates = null
let moves = {}

try {
  let data = await fetchRates()
  rates = data.rates
  let prev = loadPrev()
  moves = getMovements(rates, prev)
  savePrev(rates)
} catch (e) {
  console.error("Fetch failed: " + e.message)
}

let widget = build(rates, moves)

if (config.runsInWidget) {
  Script.setWidget(widget)
} else {
  await widget.presentLarge()
}

Script.complete()
