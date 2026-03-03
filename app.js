(function () {
  'use strict';

  const API_BASE = 'https://open.er-api.com/v6/latest/USD';

  // Currencies quoted as XXX/USD (inverse)
  const INVERSE_CURRENCIES = new Set(['GBP', 'EUR', 'AUD', 'NZD']);

  // Flag mappings
  const FLAGS = {
    EUR: '🇪🇺', CNY: '🇨🇳', SGD: '🇸🇬', THB: '🇹🇭', KRW: '🇰🇷',
    PHP: '🇵🇭', JPY: '🇯🇵', MYR: '🇲🇾', CHF: '🇨🇭', AUD: '🇦🇺',
    BND: '🇧🇳', CAD: '🇨🇦', HKD: '🇭🇰', TWD: '🇹🇼', INR: '🇮🇳',
    AED: '🇦🇪', GBP: '🇬🇧', NZD: '🇳🇿', OMR: '🇴🇲', ARS: '🇦🇷',
    COP: '🇨🇴', JOD: '🇯🇴', KES: '🇰🇪', KWD: '🇰🇼', KZT: '🇰🇿',
    MAD: '🇲🇦', MXN: '🇲🇽', SAR: '🇸🇦', TRY: '🇹🇷', ZAR: '🇿🇦'
  };

  // Exact column order
  const LEFT_COL = ['EUR', 'GBP', 'CHF', 'JPY', 'CNY', 'HKD', 'TWD', 'KRW', 'SGD', 'MYR', 'THB', 'PHP', 'AUD', 'NZD', 'INR'];
  const RIGHT_COL = ['AED', 'SAR', 'KWD', 'OMR', 'JOD', 'CAD', 'MXN', 'ARS', 'COP', 'BND', 'TRY', 'ZAR', 'KES', 'MAD', 'KZT'];

  // Currencies where rate > 100 → show 2 decimals
  const LOW_PRECISION = new Set(['JPY', 'KRW', 'COP', 'ARS', 'KZT', 'KES']);

  const colLeftEl = document.getElementById('col-left');
  const colRightEl = document.getElementById('col-right');
  const updatedTimeEl = document.getElementById('updated-time');
  const refreshBtn = document.getElementById('refresh-btn');
  const errorOverlay = document.getElementById('error-overlay');
  const retryBtn = document.getElementById('retry-btn');

  function formatRate(code, rawRate) {
    let rate;
    if (INVERSE_CURRENCIES.has(code)) {
      rate = 1 / rawRate;
    } else {
      rate = rawRate;
    }

    // Decide decimal places
    if (LOW_PRECISION.has(code) && rate >= 100) {
      return rate.toFixed(2);
    }
    return rate.toFixed(4);
  }

  function createRow(code, rawRate) {
    const row = document.createElement('div');
    row.className = 'rate-row';

    const isInverse = INVERSE_CURRENCIES.has(code);

    const flag = document.createElement('span');
    flag.className = 'flag';
    flag.textContent = FLAGS[code] || '';

    const codeEl = document.createElement('span');
    codeEl.className = 'code';
    codeEl.textContent = code;

    const asterisk = document.createElement('span');
    asterisk.className = 'asterisk';
    asterisk.textContent = isInverse ? '*' : '';

    const rateEl = document.createElement('span');
    rateEl.className = 'rate';

    if (rawRate !== null && rawRate !== undefined) {
      rateEl.textContent = formatRate(code, rawRate);
    } else {
      rateEl.textContent = '—';
      row.classList.add('loading');
    }

    row.appendChild(flag);
    row.appendChild(codeEl);
    row.appendChild(asterisk);
    row.appendChild(rateEl);

    return row;
  }

  function renderColumns(rates) {
    colLeftEl.innerHTML = '';
    colRightEl.innerHTML = '';

    LEFT_COL.forEach(code => {
      colLeftEl.appendChild(createRow(code, rates ? rates[code] : null));
    });

    RIGHT_COL.forEach(code => {
      colRightEl.appendChild(createRow(code, rates ? rates[code] : null));
    });
  }

  function formatUpdateTime(timestamp) {
    const now = Date.now();
    const diff = now - timestamp;
    const mins = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);

    if (mins < 1) return 'Updated: just now';
    if (mins < 60) return 'Updated: ' + mins + 'min ago';
    if (hours < 24) return 'Updated: ' + hours + 'h ago';
    return 'Updated: ' + Math.floor(hours / 24) + 'd ago';
  }

  let lastFetchTime = null;

  function updateTimeDisplay() {
    if (lastFetchTime) {
      updatedTimeEl.textContent = formatUpdateTime(lastFetchTime);
    }
  }

  async function fetchRates() {
    refreshBtn.classList.add('spinning');
    errorOverlay.classList.add('hidden');

    try {
      const res = await fetch(API_BASE + '?_=' + Date.now());
      if (!res.ok) throw new Error('API error');
      const data = await res.json();

      if (!data.rates) throw new Error('No rates in response');

      lastFetchTime = Date.now();
      renderColumns(data.rates);

      // Show the API's own "last updated" time if available
      if (data.time_last_update_utc) {
        const apiDate = new Date(data.time_last_update_utc);
        const opts = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' };
        updatedTimeEl.textContent = 'Rates: ' + apiDate.toLocaleString(undefined, opts);
      } else {
        updateTimeDisplay();
      }

    } catch (err) {
      console.error('Failed to fetch rates:', err);
      // Only show error if we have no data at all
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

  // Auto-refresh when page becomes visible (e.g. switching back to the app)
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && lastFetchTime) {
      // Re-fetch if data is older than 5 minutes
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
