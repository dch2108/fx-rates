// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: chart-line;

// FX Rates — Scriptable Widget
// Displays 30 currency rates vs USD in a compact two-column large widget.
// Uses Keychain for rate movement detection (>1% change shows ▲/▼).

const API_URL = "https://open.er-api.com/v6/latest/USD"
const KEYCHAIN_KEY = "fx_rates_previous"

// Inverse currencies (quoted as XXX/USD — show 1/rate)
const INVERSE = new Set(["GBP", "EUR", "AUD", "NZD"])

// High-value currencies get 2 decimal places
const LOW_PRECISION = new Set(["JPY", "KRW", "COP", "ARS", "KZT", "KES"])

// Movement threshold
const THRESHOLD = 0.01

// All 30 currencies
const ALL_CURRENCIES = [
  "AED","ARS","AUD","BND","CAD","CHF","CNY","COP","EUR","GBP",
  "HKD","INR","JOD","JPY","KES","KRW","KWD","KZT","MAD","MXN",
  "MYR","NZD","OMR","PHP","SAR","SGD","THB","TRY","TWD","ZAR"
]

// Primary flag color per currency (used to tint the currency code text)
const FLAG_COLORS = {
  AED: "#00732f", ARS: "#74acdf", AUD: "#00008b", BND: "#f7e017",
  CAD: "#ff0000", CHF: "#ff0000", CNY: "#de2910", COP: "#fcd116",
  EUR: "#003399", GBP: "#00247d", HKD: "#de2910", INR: "#ff9933",
  JOD: "#007a3d", JPY: "#bc002d", KES: "#bb0000", KRW: "#003478",
  KWD: "#007a3d", KZT: "#00afca", MAD: "#c1272d", MXN: "#006847",
  MYR: "#010066", NZD: "#00247d", OMR: "#db161b", PHP: "#0038a8",
  SAR: "#006c35", SGD: "#ef3340", THB: "#a51931", TRY: "#e30a17",
  TWD: "#fe0000", ZAR: "#007a4d"
}

// -- Theme colors --
const BG_COLOR = new Color("#0a0e14")
const TEXT_PRIMARY = new Color("#e0e0e0")
const TEXT_DIM = new Color("#6b7280")
const TEXT_HEADER = new Color("#ffffff")
const ACCENT = new Color("#3b82f6")
const GREEN = new Color("#22c55e")
const RED = new Color("#ef4444")

// -- Helpers --

function formatRate(code, rawRate) {
  let rate = INVERSE.has(code) ? 1 / rawRate : rawRate
  return (LOW_PRECISION.has(code) && rate >= 100) ? rate.toFixed(2) : rate.toFixed(4)
}

function loadPrevRates() {
  if (Keychain.contains(KEYCHAIN_KEY)) {
    try {
      return JSON.parse(Keychain.get(KEYCHAIN_KEY))
    } catch (e) {
      return null
    }
  }
  return null
}

function savePrevRates(rates) {
  let store = {}
  for (let code of ALL_CURRENCIES) {
    if (rates[code] != null) store[code] = rates[code]
  }
  Keychain.set(KEYCHAIN_KEY, JSON.stringify(store))
}

function computeMovements(newRates, prevRates) {
  let moves = {}
  if (!prevRates) return moves
  for (let code of ALL_CURRENCIES) {
    let oldVal = prevRates[code]
    let newVal = newRates[code]
    if (oldVal == null || newVal == null || oldVal === 0) continue
    let pct = (newVal - oldVal) / oldVal
    if (Math.abs(pct) > THRESHOLD) {
      moves[code] = pct > 0 ? "up" : "down"
    }
  }
  return moves
}

// -- Fetch rates --

async function fetchRates() {
  let req = new Request(API_URL)
  let data = await req.loadJSON()
  if (!data || !data.rates) throw new Error("No rates in response")
  return data
}

// -- Build widget --

function addRateRow(parent, code, rawRate, movement) {
  let row = parent.addStack()
  row.layoutHorizontally()
  row.centerAlignContent()
  row.spacing = 0

  // Currency code — colored by flag
  let codeText = row.addText(code)
  codeText.font = Font.semiboldMonospacedSystemFont(10)
  codeText.textColor = new Color(FLAG_COLORS[code] || "#e0e0e0")
  codeText.lineLimit = 1

  // Inverse marker
  let marker = row.addText(INVERSE.has(code) ? "*" : " ")
  marker.font = Font.regularMonospacedSystemFont(8)
  marker.textColor = TEXT_DIM
  marker.lineLimit = 1

  row.addSpacer(null)

  // Movement indicator
  if (movement === "up") {
    let arrow = row.addText("▲")
    arrow.font = Font.regularMonospacedSystemFont(7)
    arrow.textColor = GREEN
    arrow.lineLimit = 1
    row.addSpacer(2)
  } else if (movement === "down") {
    let arrow = row.addText("▼")
    arrow.font = Font.regularMonospacedSystemFont(7)
    arrow.textColor = RED
    arrow.lineLimit = 1
    row.addSpacer(2)
  }

  // Rate value
  let rateStr = rawRate != null ? formatRate(code, rawRate) : "——"
  let rateText = row.addText(rateStr)
  rateText.font = Font.regularMonospacedSystemFont(10)
  rateText.textColor = TEXT_PRIMARY
  rateText.lineLimit = 1
  rateText.rightAlignText()
}

function buildWidget(rates, movements) {
  let w = new ListWidget()
  w.backgroundColor = BG_COLOR
  w.setPadding(10, 12, 8, 12)

  // -- Header --
  let header = w.addStack()
  header.layoutHorizontally()
  header.centerAlignContent()

  let title = header.addText("FX RATES")
  title.font = Font.boldSystemFont(13)
  title.textColor = TEXT_HEADER

  header.addSpacer(null)

  let badge = header.addText("USD BASE")
  badge.font = Font.mediumMonospacedSystemFont(9)
  badge.textColor = ACCENT

  w.addSpacer(6)

  // -- Separator line --
  let sep = w.addStack()
  sep.layoutHorizontally()
  sep.addSpacer(null)
  sep.size = new Size(0, 1)
  sep.backgroundColor = new Color("#1e2530")

  w.addSpacer(4)

  // -- Two-column body --
  let body = w.addStack()
  body.layoutHorizontally()
  body.spacing = 10

  let leftCol = body.addStack()
  leftCol.layoutVertically()
  leftCol.spacing = 3

  let rightCol = body.addStack()
  rightCol.layoutVertically()
  rightCol.spacing = 3

  let leftCurrencies = ALL_CURRENCIES.slice(0, 15)
  let rightCurrencies = ALL_CURRENCIES.slice(15)

  for (let code of leftCurrencies) {
    addRateRow(leftCol, code, rates ? rates[code] : null, movements[code])
  }

  for (let code of rightCurrencies) {
    addRateRow(rightCol, code, rates ? rates[code] : null, movements[code])
  }

  w.addSpacer(null)

  // -- Footer --
  let footer = w.addStack()
  footer.layoutHorizontally()
  footer.centerAlignContent()

  let note = footer.addText("* = per 1 unit (inverse)")
  note.font = Font.lightSystemFont(8)
  note.textColor = TEXT_DIM

  footer.addSpacer(null)

  let ts = footer.addText(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }))
  ts.font = Font.lightSystemFont(8)
  ts.textColor = TEXT_DIM

  return w
}

// -- Main --

let rates = null
let movements = {}

try {
  let data = await fetchRates()
  rates = data.rates

  let prevRates = loadPrevRates()
  movements = computeMovements(rates, prevRates)
  savePrevRates(rates)
} catch (e) {
  console.error("Failed to fetch rates: " + e.message)
}

let widget = buildWidget(rates, movements)

if (config.runsInWidget) {
  Script.setWidget(widget)
} else {
  await widget.presentLarge()
}

Script.complete()
