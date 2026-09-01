let supabaseClient = null;

async function loadConfig() {
  const res = await fetch('/api/config');
  const cfg = await res.json();

  document.getElementById('metaDates').textContent = cfg.eventDates;
  document.getElementById('metaVenue').textContent = cfg.venue;
  document.getElementById('metaDeadline').textContent = cfg.registrationDeadline;
  document.getElementById('feeAmount').textContent = '₹' + cfg.fee;
  document.getElementById('orgName').textContent = cfg.organizerName;

  const waDigits = String(cfg.organizerPhone || '').replace(/\D/g, '');
  const waLink = document.getElementById('orgWhatsapp');
  if (waDigits) {
    waLink.href = 'https://wa.me/' + waDigits;
  } else {
    waLink.style.display = 'none';
  }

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

function setPhotoStatus(text, cls) {
  const el = document.getElementById('photoStatus');
  el.textContent = text;
  el.className = 'ocr-status' + (cls ? ' ' + cls : '');
}

async function runOcr(file) {
  if (!file) return;
  if (typeof Tesseract === 'undefined') {
    setOcrStatus('Auto-detect unavailable — please enter the payment ID manually.', 'warn');
    return;
  }
  setOcrStatus('Scanning screenshot for a payment ID…', 'busy');
  try {
    const { data } = await Tesseract.recognize(file, 'eng');
    const txnId = extractTxnId(data.text || '');
    if (txnId) {
      document.getElementById('paymentId').value = txnId;
      setOcrStatus('Detected payment ID "' + txnId + '" — please double-check it against your screenshot.', 'ok');
    } else {
      setOcrStatus('Could not auto-detect a payment ID — please enter it manually below.', 'warn');
    }
  } catch (err) {
    setOcrStatus('Auto-detect failed — please enter the payment ID manually.', 'warn');
  }
}

function showMsg(text, type) {
  const el = document.getElementById('formMsg');
  el.textContent = text;
  el.className = 'msg ' + type;
}

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

function validatePhotoFile(file) {
  if (!file) return 'Please upload your photo.';
  if (file.size > MAX_PHOTO_BYTES) return 'Photo is larger than 10MB — please choose a smaller file.';
  const okType = /^image\/(jpe?g|png|heic|heif)$/i.test(file.type) || /\.(jpe?g|png|heic|heif)$/i.test(file.name);
  if (!okType) return 'Please upload a JPG, JPEG, PNG, or HEIC photo.';
  return '';
}

async function uploadToBucket(bucket, file) {
  if (!supabaseClient) throw new Error('Upload service is not configured yet.');
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
  const path = `${crypto.randomUUID()}.${ext}`;
  const { error } = await supabaseClient.storage
    .from(bucket)
    .upload(path, file, { contentType: file.type || 'application/octet-stream' });
  if (error) throw error;
  return path;
}

function isValidCricheroesLink(url) {
  return /^https:\/\/cricheroes\.(in|com)\/player-profile\/[^/\s]+\/[^/\s]+/i.test(String(url || '').trim());
}

async function handleSubmit(e) {
  e.preventDefault();
  const form = e.target;
  const btn = document.getElementById('submitBtn');

  const photoInput = document.getElementById('photoUpload');
  const photoErr = validatePhotoFile(photoInput.files[0]);
  if (photoErr) {
    setPhotoStatus(photoErr, 'error');
    showMsg(photoErr, 'error');
    return;
  }

  const fileInput = document.getElementById('paymentScreenshot');
  if (!fileInput.files.length) {
    showMsg('Please upload your payment screenshot.', 'error');
    return;
  }

  if (!isValidCricheroesLink(form.cricheroesLink.value)) {
    showMsg('Please enter a valid Cric Heroes link, e.g. https://cricheroes.in/player-profile/12345/your-name', 'error');
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Uploading photo…';

  try {
    const photoPath = await uploadToBucket('rpl-photos', photoInput.files[0]);

    btn.textContent = 'Uploading screenshot…';
    const screenshotPath = await uploadToBucket('rpl-screenshots', fileInput.files[0]);

    btn.textContent = 'Submitting…';

    const payload = {
      fullName: form.fullName.value,
      mobileNumber: form.mobileNumber.value,
      dob: form.dob.value,
      skillset: form.skillset.value,
      bowlingArm: form.bowlingArm.value,
      battingStyle: form.battingStyle.value,
      cricheroesLink: form.cricheroesLink.value,
      jerseyName: form.jerseyName.value,
      jerseyNumber: form.jerseyNumber.value,
      jerseySize: form.jerseySize.value,
      paymentId: document.getElementById('paymentId').value,
      confirmCorrect: document.getElementById('confirmCorrect').checked,
      agreeTC: document.getElementById('agreeTC').checked,
      photoPath,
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
    setPhotoStatus('', '');
    btn.textContent = 'Submitted ✓';
  } catch (err) {
    console.error(err);
    showMsg('Something went wrong uploading your files or submitting the form. Please try again.', 'error');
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
  document.getElementById('photoUpload').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const err = validatePhotoFile(file);
    setPhotoStatus(err || `Selected: ${file.name}`, err ? 'error' : 'ok');
  });
});
