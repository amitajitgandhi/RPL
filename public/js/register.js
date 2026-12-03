let supabaseClient = null;
let tournamentDate = '2026-12-26';
let categoryFees = { MENS: 2000, WOMENS: 1000, BOYS: 1000 };

// RPL registration accepts QR payment only. Active QR codes are managed in Admin → QR Codes.
const QR_ONLY = true;

async function loadConfig() {
  const res = await fetch('/api/config');
  const cfg = await res.json();

  document.getElementById('metaDates').textContent = cfg.eventDates;
  tournamentDate = cfg.tournamentDate || tournamentDate;
  document.getElementById('metaVenue').textContent = cfg.venue;
  document.getElementById('metaDeadline').textContent = cfg.registrationDeadline;
  categoryFees = cfg.categoryFees || categoryFees;
  updateRegistrationFee();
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

// QR-only payment: the selected QR label is stored with the registration so
// the admin dashboard can identify which account received the payment.
let selectedPaymentMethod = 'qr';
let selectedPaymentLabel = '';
let selectedCashCollector = '';
let qrCodesLoaded = false;
let paymentIdAutoDetected = null;

function toggleDigitalFields(show) {
  const fields = document.getElementById('digitalPaymentFields');
  const screenshot = document.getElementById('paymentScreenshot');
  const paymentId = document.getElementById('paymentId');
  if (fields) fields.style.display = show ? '' : 'none';
  if (screenshot) screenshot.required = show;
  if (paymentId) paymentId.required = show;
}

function syncPaymentMethod(value) {
  selectedPaymentMethod = value;
  selectedPaymentLabel = '';
  selectedCashCollector = '';
  const isCash = value === 'cash';
  document.querySelectorAll('input[name="cashCollector"]').forEach((r) => {
    r.checked = false;
    r.required = isCash;
  });
  document.querySelectorAll('input[name="qrChoice"]').forEach((r) => { r.required = !isCash; });
  const qrSection = document.getElementById('onlineQrSection');
  const cashOptions = document.getElementById('cashOptions');
  if (qrSection) qrSection.style.display = isCash ? 'none' : '';
  if (cashOptions) cashOptions.style.display = isCash ? '' : 'none';
  toggleDigitalFields(false);
}

function setQrPaymentAvailability(available) {
  const qrRadio = document.querySelector('input[name="paymentMethodChoice"][value="qr"]');
  const qrLabel = qrRadio?.closest('label');
  if (qrRadio) qrRadio.disabled = !available;
  if (qrLabel) {
    qrLabel.style.opacity = available ? '1' : '.45';
    qrLabel.style.cursor = available ? 'pointer' : 'not-allowed';
    qrLabel.setAttribute('aria-disabled', String(!available));
    const text = qrLabel.querySelector('span');
    if (text) text.textContent = available ? 'Pay Online (QR Code)' : 'Pay Online (QR Code) — currently unavailable';
  }

  if (!available) {
    const cashRadio = document.querySelector('input[name="paymentMethodChoice"][value="cash"]');
    if (cashRadio) cashRadio.checked = true;
    syncPaymentMethod('cash');
  } else {
    const selected = document.querySelector('input[name="paymentMethodChoice"]:checked');
    if (!selected || selected.value === 'qr') {
      const qrChoice = document.querySelector('input[name="paymentMethodChoice"][value="qr"]');
      if (qrChoice) qrChoice.checked = true;
      syncPaymentMethod('qr');
    }
  }
}

function loadMethodTiles() {
  document.querySelectorAll('input[name="paymentMethodChoice"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      if (radio.value === 'qr' && radio.disabled) return;
      syncPaymentMethod(radio.value);
    });
  });
  document.querySelectorAll('input[name="cashCollector"]').forEach((radio) => {
    radio.addEventListener('change', () => { selectedCashCollector = radio.value; });
  });
  if (!qrCodesLoaded) { qrCodesLoaded = true; loadQrCodes(); }
}

async function loadQrCodes() {
  const holder = document.getElementById('qrGallery');
  try {
    const res = await fetch('/api/qr-active');
    const codes = await res.json();

    if (!codes.length) {
      holder.innerHTML = '<div class="qr-loading">No active QR codes are available right now. Please contact the organizers before submitting your registration.</div>';
      setQrPaymentAvailability(false);
      return;
    }

    holder.innerHTML = codes
      .map(
        (q) => `
        <label class="qr-item qr-selectable">
          <input type="radio" name="qrChoice" value="qr" data-label="${escapeHtml(q.label || 'QR Code')}" required />
          <img src="${q.url}" alt="${q.label ? escapeHtml(q.label) : 'Payment QR code'}" />
          <div class="qr-label">${q.label ? escapeHtml(q.label) : 'QR Code'}</div>
        </label>
      `
      )
      .join('');

    setQrPaymentAvailability(true);

    holder.querySelectorAll('input[name="qrChoice"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        selectedPaymentMethod = 'qr';
        selectedPaymentLabel = radio.dataset.label || '';
        toggleDigitalFields(true);
      });
    });
  } catch (err) {
    holder.innerHTML = '<div class="qr-loading">Could not load QR codes — please contact the organizers or choose cash payment.</div>';
    setQrPaymentAvailability(false);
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
  paymentIdAutoDetected = false;
  if (typeof Tesseract === 'undefined') {
    setOcrStatus('Auto-detect unavailable — please enter the payment ID manually.', 'warn');
    return;
  }
  setOcrStatus('Scanning screenshot for a payment ID…', 'busy');
  try {
    const { data } = await Tesseract.recognize(file, 'eng');
    const txnId = extractTxnId(data.text || '');
    if (txnId) {
      const paymentIdInput = document.getElementById('paymentId');
      if (paymentIdInput) paymentIdInput.value = txnId;
      paymentIdAutoDetected = true;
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

// Same as showMsg(), but renders a clickable link for the players-list URL
// instead of plain text -- built with DOM nodes (not innerHTML) so nothing
// in `prefix` can ever be interpreted as markup.
function showSuccessMsg(prefix, linkUrl, linkText) {
  const el = document.getElementById('formMsg');
  el.textContent = '';
  el.appendChild(document.createTextNode(prefix + ' '));
  const a = document.createElement('a');
  a.href = linkUrl;
  a.target = '_blank';
  a.rel = 'noopener';
  a.textContent = linkText;
  el.appendChild(a);
  el.className = 'msg success';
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

function calculateAgeOnDate(dob, referenceDate) {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  const birth = new Date(dob + 'T00:00:00Z');
  const reference = new Date(referenceDate + 'T00:00:00Z');
  if (Number.isNaN(birth.getTime()) || Number.isNaN(reference.getTime()) || birth > reference) return null;
  let age = reference.getUTCFullYear() - birth.getUTCFullYear();
  const beforeBirthday = reference.getUTCMonth() < birth.getUTCMonth() ||
    (reference.getUTCMonth() === birth.getUTCMonth() && reference.getUTCDate() < birth.getUTCDate());
  if (beforeBirthday) age--;
  return age;
}

function updateRegistrationFee() {
  const category = document.getElementById('category')?.value || 'MENS';
  const fee = categoryFees[category] ?? categoryFees.MENS ?? 2000;
  const feeElement = document.getElementById('feeAmount');
  if (feeElement) feeElement.textContent = '₹' + Number(fee).toLocaleString('en-IN');
}

function validateCategoryAge(showMessage = true) {
  const category = document.getElementById('category').value;
  const dob = document.getElementById('dob').value;
  const hint = document.getElementById('categoryAgeHint');
  if (!category) { hint.textContent = 'Choose a category to see its age eligibility.'; return false; }
  if (category === 'MENS') { hint.textContent = 'MENS: No age restriction.'; return true; }
  if (!dob) {
    hint.textContent = category === 'WOMENS' ? 'WOMENS: 10 years and above as of 26 December 2026.' : 'BOYS: 10 to 14 years as of 26 December 2026.';
    return true;
  }
  const age = calculateAgeOnDate(dob, tournamentDate);
  const eligible = age !== null && (category === 'WOMENS' ? age >= 10 : age >= 10 && age <= 14);
  hint.textContent = age === null ? 'Please enter a valid date of birth.' :
    (eligible ? 'Age on 26 December 2026: ' + age + ' years — eligible.' : 'Age on 26 December 2026: ' + age + ' years — not eligible for ' + category + '.');
  if (!eligible && showMessage) showMsg(category === 'WOMENS' ? 'WOMENS category requires players to be at least 10 years old on 26 December 2026.' : 'BOYS category is for players aged 10 to 14 years on 26 December 2026.', 'error');
  return eligible;
}
function toggleSonInLawField() {
  const choice = document.getElementById('ramseenSonInLaw');
  const wrapper = document.getElementById('fatherInLawField');
  const nameInput = document.getElementById('fatherInLawFullName');
  const isSonInLaw = choice && choice.value === 'Yes';
  if (wrapper) wrapper.hidden = !isSonInLaw;
  if (nameInput) {
    nameInput.required = Boolean(isSonInLaw);
    if (!isSonInLaw) nameInput.value = '';
  }
}

function isValidCricheroesLink(url) {
  return /^https:\/\/chshare\.link\/player\/[A-Za-z0-9_-]+\/?(\?.*)?$/i.test(String(url || '').trim());
}

async function handleSubmit(e) {
  e.preventDefault();
  const form = e.target;
  const btn = document.getElementById('submitBtn');

  if (!validateCategoryAge()) return;

  const photoInput = document.getElementById('photoUpload');
  const photoErr = validatePhotoFile(photoInput.files[0]);
  if (photoErr) {
    setPhotoStatus(photoErr, 'error');
    showMsg(photoErr, 'error');
    return;
  }

  if (selectedPaymentMethod === 'cash' && !selectedCashCollector) {
    showMsg('Please select where you will pay the cash registration fee.', 'error');
    return;
  }
  if (selectedPaymentMethod === 'qr' && !selectedPaymentLabel) {
    showMsg('Please select the QR code you paid to.', 'error');
    return;
  }

  const fileInput = document.getElementById('paymentScreenshot');
  let paymentIdValue = '';
  if (selectedPaymentMethod === 'qr') {
    if (!fileInput.files.length) {
      showMsg('Please upload your payment screenshot.', 'error');
      return;
    }
    paymentIdValue = document.getElementById('paymentId').value.trim();
    if (!paymentIdValue) {
      showMsg('Please enter your payment ID.', 'error');
      return;
    }
    if (fileInput.files[0].size > MAX_PHOTO_BYTES) {
      showMsg('Payment screenshot is larger than 10MB — please choose a smaller file.', 'error');
      return;
    }
  }

  const ramseenSonInLaw = document.getElementById('ramseenSonInLaw').value;
  const fatherInLawFullName = document.getElementById('fatherInLawFullName').value.trim();
  if (!['Yes', 'No'].includes(ramseenSonInLaw)) {
    showMsg('Please select whether you are a Ramseen Son-in-Law.', 'error');
    return;
  }
  if (ramseenSonInLaw === 'Yes' && !fatherInLawFullName) {
    showMsg('Please enter your Father-in-Law full name.', 'error');
    document.getElementById('fatherInLawFullName').focus();
    return;
  }

  const cricheroesLink = form.cricheroesLink.value.trim();
  if (cricheroesLink && !isValidCricheroesLink(cricheroesLink)) {
    showMsg('Please enter a valid Cric Heroes link, e.g. https://chshare.link/player/nhh1FI', 'error');
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Uploading photo…';

  let photoPath;
  try {
    photoPath = await uploadToBucket('rpl-photos', photoInput.files[0]);
  } catch (err) {
    console.error(err);
    showMsg('Could not upload your photo (' + (err.message || 'please check your connection') + '). Please try again.', 'error');
    btn.disabled = false;
    btn.textContent = 'Submit Registration';
    return;
  }

  let screenshotPath = '';
  if (selectedPaymentMethod === 'qr') {
    btn.textContent = 'Uploading screenshot…';
    try {
      screenshotPath = await uploadToBucket('rpl-screenshots', fileInput.files[0]);
    } catch (err) {
      console.error(err);
      showMsg('Could not upload your payment screenshot (' + (err.message || 'please check your connection') + '). Please try again.', 'error');
      btn.disabled = false;
      btn.textContent = 'Submit Registration';
      return;
    }
  }

  btn.textContent = 'Submitting…';

  const payload = {
    category: form.category.value,
    fullName: form.fullName.value,
    mobileNumber: form.mobileNumber.value,
    dob: form.dob.value,
    skillset: form.skillset.value,
    bowlingArm: form.bowlingArm.value,
    battingStyle: form.battingStyle.value,
    ramseenSonInLaw,
    fatherInLawFullName: ramseenSonInLaw === 'Yes' ? fatherInLawFullName : '',
    cricheroesLink,
    jerseyName: form.jerseyName.value,
    jerseyNumber: form.jerseyNumber.value,
    jerseySize: form.jerseySize.value,
    paymentId: paymentIdValue,
    paymentMethod: selectedPaymentMethod,
    qrLabel: selectedPaymentMethod === 'cash' ? 'Cash - ' + selectedCashCollector : selectedPaymentLabel,
    paymentIdAutoDetected,
    confirmCorrect: document.getElementById('confirmCorrect').checked,
    agreeTC: document.getElementById('agreeTC').checked,
    photoPath,
    screenshotPath,
  };

  try {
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

    const followUp = 'We will verify your payment shortly.';
    const successPrefix = 'Registration submitted! Your reference ID is ' + result.id + '. ' + followUp + ' Once your payment is verified, you will appear in the confirmed players list at';
    showSuccessMsg(successPrefix, 'https://ramseen-premier-league.vercel.app/players', 'ramseen-premier-league.vercel.app/players');
    form.reset();
    selectedPaymentMethod = 'qr';
    selectedPaymentLabel = '';
    selectedCashCollector = '';
    document.getElementById('cashOptions').style.display = 'none';
    document.getElementById('onlineQrSection').style.display = '';
    document.querySelectorAll('input[name="cashCollector"]').forEach((r) => { r.checked = false; r.required = false; });
    toggleDigitalFields(false);
    setOcrStatus('', '');
    setPhotoStatus('', '');
    btn.textContent = 'Submitted ✓';
  } catch (err) {
    console.error(err);
    showMsg('Your file(s) uploaded, but the registration could not be submitted (' + (err.message || 'please check your connection') + '). Please try again — you will need to reselect your files.', 'error');
    btn.disabled = false;
    btn.textContent = 'Submit Registration';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  loadConfig();
  loadMethodTiles();
  document.getElementById('regForm').addEventListener('submit', handleSubmit);
  document.getElementById('ramseenSonInLaw').addEventListener('change', toggleSonInLawField);
  document.getElementById('category').addEventListener('change', () => {
    updateRegistrationFee();
    validateCategoryAge(false);
  });
  document.getElementById('dob').addEventListener('change', () => validateCategoryAge(false));
  toggleSonInLawField();
  document.getElementById('paymentScreenshot')?.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) runOcr(file);
  });
  document.getElementById('paymentId')?.addEventListener('input', () => {
    paymentIdAutoDetected = false;
  });
  document.getElementById('mobileNumber').addEventListener('input', (e) => {
    // Keep only digits and cap at 10 -- the backend also rejects anything
    // else, but stripping live avoids a confusing "invalid format" message
    // after someone pastes a number with spaces, dashes, or a +91 prefix.
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
  });
  document.getElementById('photoUpload').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const err = validatePhotoFile(file);
    setPhotoStatus(err || `Selected: ${file.name}`, err ? 'error' : 'ok');
  });
});
