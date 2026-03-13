(function () {
  'use strict';

  const API_BASE = 'https://open.er-api.com/v6/latest/USD';
  const STORAGE_KEY = 'fxrates_prev';

  // Currencies quoted as XXX/USD (inverse)
  const INVERSE_CURRENCIES = new Set(['GBP', 'EUR', 'AUD', 'NZD']);

  // Color indicators per currency (CSS-only flag replacement)
  // Each entry: [color1, color2] representing the country's primary flag colors
  const FLAG_COLORS = {
    AED: ['#00732f', '#ff0000'],
    ARS: ['#74acdf', '#f6b40e'],
    AUD: ['#00008b', '#ffffff'],
    BND: ['#f7e017', '#000000'],
    CAD: ['#ff0000', '#ffffff'],
    CHF: ['#ff0000', '#ffffff'],
    CNY: ['#de2910', '#ffde00'],
    COP: ['#fcd116', '#003893'],
    EUR: ['#003399', '#ffcc00'],
    GBP: ['#00247d', '#cf142b'],
    HKD: ['#de2910', '#ffffff'],
    INR: ['#ff9933', '#138808'],
    JOD: ['#000000', '#007a3d'],
    JPY: ['#ffffff', '#bc002d'],
    KES: ['#000000', '#bb0000'],
    KRW: ['#003478', '#c60c30'],
    KWD: ['#007a3d', '#ce1126'],
    KZT: ['#00afca', '#fec50c'],
    MAD: ['#c1272d', '#006233'],
    MXN: ['#006847', '#ce1126'],
    MYR: ['#010066', '#cc0001'],
    NZD: ['#00247d', '#cc142b'],
    OMR: ['#db161b', '#ffffff'],
    PHP: ['#0038a8', '#ce1126'],
    SAR: ['#006c35', '#ffffff'],
    SGD: ['#ef3340', '#ffffff'],
    THB: ['#a51931', '#2d2a4a'],
    TRY: ['#e30a17', '#ffffff'],
    TWD: ['#fe0000', '#000095'],
    ZAR: ['#007a4d', '#ffb612']
  };

  // All 30 currencies sorted alphabetically, split into two columns of 15
  const ALL_CURRENCIES = Object.keys(FLAG_COLORS).sort();
  const LEFT_COL = ALL_CURRENCIES.slice(0, 15);
  const RIGHT_COL = ALL_CURRENCIES.slice(15);

  // Currencies where rate > 100 → show 2 decimals
  const LOW_PRECISION = new Set(['JPY', 'KRW', 'COP', 'ARS', 'KZT', 'KES']);

  // Movement threshold (1%)
  const MOVEMENT_THRESHOLD = 0.01;

  const colLeftEl = document.getElementById('col-left');
  const colRightEl = document.getElementById('col-right');
  const updatedTimeEl = document.getElementById('updated-time');
  const refreshBtn = document.getElementById('refresh-btn');
  const errorOverlay = document.getElementById('error-overlay');
  const retryBtn = document.getElementById('retry-btn');

  // Load previous rates from localStorage
  function loadPrevRates() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch (e) {
      return null;
    }
  }

  // Save current rates to localStorage
  function savePrevRates(rates) {
    try {
      const toStore = {};
      ALL_CURRENCIES.forEach(function (code) {
        if (rates[code] != null) toStore[code] = rates[code];
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
    } catch (e) {
      // ignore storage errors
    }
  }

  // Compute movements: returns map of code -> 'up' | 'down' | null
  function computeMovements(newRates, prevRates) {
    var movements = {};
    if (!prevRates) return movements;
    ALL_CURRENCIES.forEach(function (code) {
      var oldVal = prevRates[code];
      var newVal = newRates[code];
      if (oldVal == null || newVal == null || oldVal === 0) return;
      var pctChange = (newVal - oldVal) / oldVal;
      if (Math.abs(pctChange) > MOVEMENT_THRESHOLD) {
        movements[code] = pctChange > 0 ? 'up' : 'down';
      }
    });
    return movements;
  }

  function formatRate(code, rawRate) {
    var rate;
    if (INVERSE_CURRENCIES.has(code)) {
      rate = 1 / rawRate;
    } else {
      rate = rawRate;
    }

    if (LOW_PRECISION.has(code) && rate >= 100) {
      return rate.toFixed(2);
    }
    return rate.toFixed(4);
  }

  function createRow(code, rawRate, movement) {
    var row = document.createElement('div');
    row.className = 'rate-row';

    var isInverse = INVERSE_CURRENCIES.has(code);
    var colors = FLAG_COLORS[code];

    // CSS-only flag indicator: two small colored dots
    var indicator = document.createElement('span');
    indicator.className = 'flag-indicator';
    if (colors) {
      indicator.innerHTML =
        '<span class="dot" style="background:' + colors[0] + '"></span>' +
        '<span class="dot" style="background:' + colors[1] + '"></span>';
    }

    var codeEl = document.createElement('span');
    codeEl.className = 'code';
    codeEl.textContent = code;

    var asterisk = document.createElement('span');
    asterisk.className = 'asterisk';
    asterisk.textContent = isInverse ? '*' : '';

    // Movement arrow
    var arrow = document.createElement('span');
    arrow.className = 'movement';
    if (movement === 'up') {
      arrow.textContent = '\u25B2';
      arrow.classList.add('move-up');
    } else if (movement === 'down') {
      arrow.textContent = '\u25BC';
      arrow.classList.add('move-down');
    }

    var rateEl = document.createElement('span');
    rateEl.className = 'rate';

    if (rawRate !== null && rawRate !== undefined) {
      rateEl.textContent = formatRate(code, rawRate);
    } else {
      rateEl.textContent = '\u2014';
      row.classList.add('loading');
    }

    row.appendChild(indicator);
    row.appendChild(codeEl);
    row.appendChild(asterisk);
    row.appendChild(arrow);
    row.appendChild(rateEl);

    return row;
  }

  function renderColumns(rates, movements) {
    colLeftEl.innerHTML = '';
    colRightEl.innerHTML = '';
    movements = movements || {};

    LEFT_COL.forEach(function (code) {
      colLeftEl.appendChild(createRow(code, rates ? rates[code] : null, movements[code]));
    });

    RIGHT_COL.forEach(function (code) {
      colRightEl.appendChild(createRow(code, rates ? rates[code] : null, movements[code]));
    });
  }

  function formatUpdateTime(timestamp) {
    var now = Date.now();
    var diff = now - timestamp;
    var mins = Math.floor(diff / 60000);
    var hours = Math.floor(diff / 3600000);

    if (mins < 1) return 'Updated: just now';
    if (mins < 60) return 'Updated: ' + mins + 'min ago';
    if (hours < 24) return 'Updated: ' + hours + 'h ago';
    return 'Updated: ' + Math.floor(hours / 24) + 'd ago';
  }

  var lastFetchTime = null;

  function updateTimeDisplay() {
    if (lastFetchTime) {
      updatedTimeEl.textContent = formatUpdateTime(lastFetchTime);
    }
  }

  async function fetchRates() {
    refreshBtn.classList.add('spinning');
    errorOverlay.classList.add('hidden');

    try {
      var res = await fetch(API_BASE + '?_=' + Date.now());
      if (!res.ok) throw new Error('API error');
      var data = await res.json();

      if (!data.rates) throw new Error('No rates in response');

      // Compare with previous rates for movement detection
      var prevRates = loadPrevRates();
      var movements = computeMovements(data.rates, prevRates);

      // Save new rates as baseline for next comparison
      savePrevRates(data.rates);

      lastFetchTime = Date.now();
      renderColumns(data.rates, movements);

      // Show the API's own "last updated" time if available
      if (data.time_last_update_utc) {
        var apiDate = new Date(data.time_last_update_utc);
        var opts = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' };
        updatedTimeEl.textContent = 'Rates: ' + apiDate.toLocaleString(undefined, opts);
      } else {
        updateTimeDisplay();
      }

    } catch (err) {
      console.error('Failed to fetch rates:', err);
      if (!lastFetchTime) {
        errorOverlay.classList.remove('hidden');
      }
      updatedTimeEl.textContent = 'Update failed';
    } finally {
      refreshBtn.classList.remove('spinning');
    }
  }

  // Render skeleton immediately
  renderColumns(null);

  // Fetch on load
  fetchRates();

  // Auto-refresh when page becomes visible
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && lastFetchTime) {
      if (Date.now() - lastFetchTime > 5 * 60 * 1000) {
        fetchRates();
      }
    }
  });

  // Also refresh on focus (belt and suspenders for iOS PWA)
  window.addEventListener('focus', function () {
    if (lastFetchTime && Date.now() - lastFetchTime > 5 * 60 * 1000) {
      fetchRates();
    }
  });

  // Update relative time display every 30s
  setInterval(updateTimeDisplay, 30000);

  // Manual refresh
  refreshBtn.addEventListener('click', fetchRates);
  retryBtn.addEventListener('click', fetchRates);

})();
