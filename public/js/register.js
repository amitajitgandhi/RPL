let supabaseClient = null;

async function loadConfig() {
  const res = await fetch('/api/config');
  const cfg = await res.json();

  document.getElementById('metaDates').textContent = cfg.eventDates;
  document.getElementById('metaVenue').textContent = cfg.venue;
  document.getElementById('metaDeadline').textContent = cfg.registrationDeadline;
  document.getElementById('feeAmount').textContent = '₹' + cfg.fee;
  document.getElementById('orgName').textContent = cfg.organizerName;
  document.getElementById('orgPhone').textContent = cfg.organizerPhone;

  if (cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase) {
    supabaseClient = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  }

  return cfg;
}

async function loadQrCodes() {
  const holder = document.getElementById('qrGallery');
  try {
    const res = await fetch('/api/qr-active');
    const codes = await res.json();

    if (!codes.length) {
      holder.innerHTML = '<div class="qr-loading">Payment QR code coming soon — please contact the organizer.</div>';
      return;
    }

    holder.innerHTML = codes
      .map(
        (q) => `
        <div class="qr-item">
          <img src="${q.url}" alt="${q.label ? escapeHtml(q.label) : 'Payment QR code'}" />
          ${q.label ? `<div class="qr-label">${escapeHtml(q.label)}</div>` : ''}
        </div>
      `
      )
      .join('');
  } catch (err) {
    holder.innerHTML = '<div class="qr-loading">Could not load QR code — please refresh.</div>';
  }
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function extractTxnId(text) {
  const lines = text.split(/\n+/);
  const keyLine = lines.find((l) => /utr|txn|transaction|ref(erence)?/i.test(l) && /\d{9,}/.test(l));
  if (keyLine) {
    const m = keyLine.match(/\d{9,}/);
    if (m) return m[0];
  }
  const all = text.match(/\d{9,}/g);
  if (all && all.length) return all.sort((a, b) => b.length - a.length)[0];
  return '';
}

function setOcrStatus(text, cls) {
  const el = document.getElementById('ocrStatus');
  el.textContent = text;
  el.className = 'ocr-status' + (cls ? ' ' + cls : '');
}

async function runOcr(file) {
  if (!file) return;
  if (typeof Tesseract === 'undefined') {
    setOcrStatus('Auto-detect unavailable — please enter the transaction ID manually.', 'warn');
    return;
  }
  setOcrStatus('Scanning screenshot for a transaction ID…', 'busy');
  try {
    const { data } = await Tesseract.recognize(file, 'eng');
    const txnId = extractTxnId(data.text || '');
    if (txnId) {
      document.getElementById('upiRef').value = txnId;
      setOcrStatus('Detected reference "' + txnId + '" — please double-check it against your screenshot.', 'ok');
    } else {
      setOcrStatus('Could not auto-detect a transaction ID — please enter it manually below.', 'warn');
    }
  } catch (err) {
    setOcrStatus('Auto-detect failed — please enter the transaction ID manually.', 'warn');
  }
}

function showMsg(text, type) {
  const el = document.getElementById('formMsg');
  el.textContent = text;
  el.className = 'msg ' + type;
}

async function uploadScreenshot(file) {
  if (!supabaseClient) throw new Error('Upload service is not configured yet.');
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
  const path = `${crypto.randomUUID()}.${ext}`;
  const { error } = await supabaseClient.storage
    .from('rpl-screenshots')
    .upload(path, file, { contentType: file.type || 'image/jpeg' });
  if (error) throw error;
  return path;
}

async function handleSubmit(e) {
  e.preventDefault();
  const form = e.target;
  const btn = document.getElementById('submitBtn');

  const fileInput = document.getElementById('paymentScreenshot');
  if (!fileInput.files.length) {
    showMsg('Please upload your payment screenshot.', 'error');
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Uploading screenshot…';

  try {
    const screenshotPath = await uploadScreenshot(fileInput.files[0]);

    btn.textContent = 'Submitting…';

    const payload = {
      fullName: form.fullName.value,
      dob: form.dob.value,
      gender: form.gender.value,
      playingRole: form.playingRole.value,
      phone: form.phone.value,
      email: form.email.value,
      address: form.address.value,
      tshirtSize: form.tshirtSize.value,
      previousTeam: form.previousTeam.value,
      emergencyName: form.emergencyName.value,
      emergencyPhone: form.emergencyPhone.value,
      upiRef: document.getElementById('upiRef').value,
      confirmCorrect: document.getElementById('confirmCorrect').checked,
      agreeTC: document.getElementById('agreeTC').checked,
      screenshotPath,
    };

    const res = await fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const result = await res.json();

    if (!res.ok) {
      showMsg(result.error || 'Something went wrong. Please try again.', 'error');
      btn.disabled = false;
      btn.textContent = 'Submit Registration';
      return;
    }

    showMsg('Registration submitted! Your reference ID is ' + result.id + '. We will verify your payment shortly.', 'success');
    form.reset();
    setOcrStatus('', '');
    btn.textContent = 'Submitted ✓';
  } catch (err) {
    console.error(err);
    showMsg('Something went wrong uploading your screenshot or submitting the form. Please try again.', 'error');
    btn.disabled = false;
    btn.textContent = 'Submit Registration';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  loadConfig();
  loadQrCodes();
  document.getElementById('regForm').addEventListener('submit', handleSubmit);
  document.getElementById('paymentScreenshot').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) runOcr(file);
  });
});
