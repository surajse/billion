const scanForm = document.getElementById('scan-form');
const urlInput = document.getElementById('url-input');
const scanBtn = document.getElementById('scan-btn');
const statusMsg = document.getElementById('status-msg');
const resultsEl = document.getElementById('results');

const scoreRing = document.getElementById('score-ring');
const scoreValue = document.getElementById('score-value');
const scoreGrade = document.getElementById('score-grade');
const resultHost = document.getElementById('result-host');
const resultMeta = document.getElementById('result-meta');
const checksList = document.getElementById('checks-list');
const botsGrid = document.getElementById('bots-grid');
const fixesList = document.getElementById('fixes-list');
const llmsOutput = document.getElementById('llms-output');
const checkoutMsg = document.getElementById('checkout-msg');

let latestLlmsTxt = '';
let latestHost = 'site';

function showStatus(el, text, isError = false) {
  el.textContent = text;
  el.classList.remove('hidden', 'error');
  if (isError) el.classList.add('error');
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderReport(data) {
  latestLlmsTxt = data.llmsTxt?.generated || '';
  latestHost = data.hostname || 'site';

  scoreValue.textContent = String(data.score);
  scoreGrade.textContent = `Grade ${data.grade}`;
  scoreRing.style.borderColor =
    data.score >= 80 ? 'var(--good)' :
    data.score >= 60 ? 'var(--warn)' : 'var(--bad)';

  resultHost.textContent = data.hostname;
  resultMeta.textContent = `HTTP ${data.httpStatus} • ${data.meta.wordCount} SSR words • ${data.meta.linkCount} internal links`;

  checksList.innerHTML = (data.checks || [])
    .map((c) => {
      const pct = Math.round((c.score / Math.max(c.max, 1)) * 100);
      return `
        <div class="check-row">
          <div class="check-top">
            <span>${escapeHtml(c.label)}</span>
            <span class="muted">${c.score}/${c.max}</span>
          </div>
          <div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div>
        </div>
      `;
    })
    .join('');

  botsGrid.innerHTML = (data.robots?.bots || [])
    .map((b) => `
      <div class="bot-item">
        <div><strong>${escapeHtml(b.name)}</strong></div>
        <div class="muted small">${escapeHtml(b.role)}</div>
        <div class="bot-status ${b.allowed ? 'allow' : 'block'}">${b.allowed ? 'Allowed' : 'Blocked'}</div>
      </div>
    `)
    .join('');

  if (data.fixes && data.fixes.length) {
    fixesList.innerHTML = data.fixes
      .map((f) => `
        <div class="fix-item ${escapeHtml(f.priority)}">
          <strong>[${escapeHtml(f.priority.toUpperCase())}] ${escapeHtml(f.title)}</strong>
          <div class="muted small">${escapeHtml(f.detail)}</div>
        </div>
      `)
      .join('');
  } else {
    fixesList.innerHTML = '<div class="fix-item low"><strong>Strong AI Traffic Gravity!</strong> No critical crawlability gaps detected.</div>';
  }

  llmsOutput.textContent = latestLlmsTxt;
  resultsEl.classList.remove('hidden');
  resultsEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

scanForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = urlInput.value.trim();
  if (!url) return;

  scanBtn.disabled = true;
  scanBtn.textContent = 'Scanning...';
  statusMsg.classList.add('hidden');

  try {
    const res = await fetch('/api/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Scan failed.');
    renderReport(data);
  } catch (err) {
    showStatus(statusMsg, err.message || 'Could not scan that URL.', true);
  } finally {
    scanBtn.disabled = false;
    scanBtn.textContent = 'Run Gravity Scan';
  }
});

document.getElementById('copy-llms').addEventListener('click', async () => {
  if (!latestLlmsTxt) return;
  await navigator.clipboard.writeText(latestLlmsTxt);
  showStatus(statusMsg, 'Copied generated /llms.txt to clipboard.');
});

document.getElementById('download-llms').addEventListener('click', () => {
  if (!latestLlmsTxt) return;
  const blob = new Blob([latestLlmsTxt], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${latestHost}-llms.txt`;
  a.click();
  URL.revokeObjectURL(a.href);
});

document.getElementById('copy-snippet').addEventListener('click', async () => {
  const code = document.getElementById('snippet-code').textContent;
  await navigator.clipboard.writeText(code);
  showStatus(statusMsg, 'Copied gravity-track.js snippet to clipboard.');
});

document.querySelectorAll('.checkout-btn').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const plan = btn.getAttribute('data-plan');
    btn.disabled = true;
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan })
      });
      const data = await res.json();
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }
      showStatus(checkoutMsg, data.message || data.error || 'Dodo checkout preview active.');
    } catch (err) {
      showStatus(checkoutMsg, err.message || 'Checkout request failed.', true);
    } finally {
      btn.disabled = false;
    }
  });
});
