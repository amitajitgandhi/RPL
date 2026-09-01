let authToken = null;
let allEntries = [];

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function fmtDate(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

function authHeaders(extra) {
  return Object.assign({ Authorization: 'Bearer ' + authToken }, extra || {});
}

function showLogin(message) {
  document.getElementById('loginView').hidden = false;
  document.getElementById('dashboardView').hidden = true;
  if (message) {
    const el = document.getElementById('loginMsg');
    el.textContent = message;
    el.className = 'msg error';
  }
}

function showDashboard() {
  document.getElementById('loginView').hidden = true;
  document.getElementById('dashboardView').hidden = false;
}

async function handleLogin(e) {
  e.preventDefault();
  const username = document.getElementById('loginUser').value;
  const password = document.getElementById('loginPass').value;

  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const result = await res.json();

  if (!res.ok) {
    showLogin(result.error || 'Login failed.');
    return;
  }

  authToken = result.token;
  sessionStorage.setItem('rpl_admin_token', authToken);
  showDashboard();
  initDashboard();
}

function handleLogout() {
  authToken = null;
  sessionStorage.removeItem('rpl_admin_token');
  showLogin();
}

// ---------- registrations ----------

function renderStats(entries) {
  const total = entries.length;
  const confirmed = entries.filter((e) => e.status === 'Confirmed').length;
  const pending = total - confirmed;
  const fees = entries.filter((e) => e.status === 'Confirmed').reduce((sum, e) => sum + (Number(e.fee_paid) || 0), 0);

  document.getElementById('statTotal').textContent = total;
  document.getElementById('statVerified').textContent = confirmed;
  document.getElementById('statPending').textContent = pending;
  document.getElementById('statFees').textContent = '₹' + fees.toLocaleString('en-IN');
}

function renderTable(entries) {
  const holder = document.getElementById('tableHolder');
  document.getElementById('countLabel').textContent = `${entries.length} shown`;

  if (!entries.length) {
    holder.innerHTML = '<div class="empty-state">No registrations match.</div>';
    return;
  }

  const rows = entries
    .slice()
    .sort((a, b) => new Date(b.registered_at) - new Date(a.registered_at))
    .map((e) => `
      <tr>
        <td>${fmtDate(e.registered_at)}</td>
        <td>${escapeHtml(e.full_name)}</td>
        <td>${escapeHtml(e.dob)}</td>
        <td>${escapeHtml(e.gender)}</td>
        <td>${escapeHtml(e.playing_role)}</td>
        <td>${escapeHtml(e.phone)}</td>
        <td>${escapeHtml(e.email)}</td>
        <td>${escapeHtml(e.tshirt_size)}</td>
        <td>${escapeHtml(e.upi_ref)}</td>
        <td>₹${e.fee_paid}</td>
        <td>${e.screenshot_path ? `<button class="btn small view-screenshot" data-id="${e.id}">View</button>` : '—'}</td>
        <td>
          <select class="status-select ${e.status === 'Confirmed' ? 'pill-green' : 'pill-gold'}" data-id="${e.id}" style="background:transparent; border:1px solid var(--border); border-radius:8px; padding:4px 8px; font-family:var(--font-ui); font-size:.72rem; font-weight:700; color:${e.status === 'Confirmed' ? '#86efac' : 'var(--gold)'};">
            <option value="Pending" ${e.status !== 'Confirmed' ? 'selected' : ''}>Pending</option>
            <option value="Confirmed" ${e.status === 'Confirmed' ? 'selected' : ''}>Confirmed</option>
          </select>
        </td>
      </tr>
    `)
    .join('');

  holder.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Registered</th><th>Name</th><th>DOB</th><th>Gender</th><th>Role</th>
          <th>Phone</th><th>Email</th><th>Size</th><th>UPI Ref</th><th>Fee</th><th>Screenshot</th><th>Status</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;

  holder.querySelectorAll('.status-select').forEach((sel) => {
    sel.addEventListener('change', async () => {
      const id = sel.dataset.id;
      await fetch(`/api/admin/registrations/${id}/status`, {
        method: 'PATCH',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ status: sel.value }),
      });
      await loadRegistrations();
    });
  });

  holder.querySelectorAll('.view-screenshot').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const res = await fetch(`/api/admin/registrations/${btn.dataset.id}/screenshot`, { headers: authHeaders() });
      const result = await res.json();
      if (res.ok && result.url) {
        window.open(result.url, '_blank', 'noopener');
      } else {
        alert(result.error || 'Could not load screenshot.');
      }
    });
  });
}

function applyFilter() {
  const q = document.getElementById('searchBox').value.trim().toLowerCase();
  if (!q) return renderTable(allEntries);
  const filtered = allEntries.filter((e) =>
    [e.full_name, e.phone, e.email, e.upi_ref].some((f) => String(f || '').toLowerCase().includes(q))
  );
  renderTable(filtered);
}

async function loadRegistrations() {
  const res = await fetch('/api/admin/registrations', { headers: authHeaders() });
  if (res.status === 401) return handleLogout();
  allEntries = await res.json();
  renderStats(allEntries);
  applyFilter();
}

async function handleExport() {
  const res = await fetch('/api/admin/export', { headers: authHeaders() });
  if (!res.ok) return alert('Export failed.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'rpl-registrations.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ---------- QR code management ----------

async function loadQrAdmin() {
  const res = await fetch('/api/admin/qr-codes', { headers: authHeaders() });
  if (res.status === 401) return handleLogout();
  const codes = await res.json();
  const grid = document.getElementById('qrAdminGrid');

  if (!codes.length) {
    grid.innerHTML = '<div class="empty-state" style="padding:12px 0;">No QR codes uploaded yet.</div>';
    return;
  }

  grid.innerHTML = codes
    .map(
      (q) => `
      <div class="qr-admin-card ${q.active ? 'active' : ''}">
        <img src="${q.url}" alt="${escapeHtml(q.label || 'QR code')}" />
        <div class="qr-admin-label">${escapeHtml(q.label || 'Untitled')}</div>
        <div class="qr-admin-actions">
          <button class="btn small ${q.active ? 'gold' : ''}" data-toggle="${q.id}" data-active="${q.active}">
            ${q.active ? 'Shown ✓' : 'Show on page'}
          </button>
          <button class="btn small danger" data-delete="${q.id}">Delete</button>
        </div>
      </div>
    `
    )
    .join('');

  grid.querySelectorAll('[data-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.toggle;
      const newVal = btn.dataset.active !== 'true';
      await fetch(`/api/admin/qr-codes/${id}`, {
        method: 'PATCH',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ active: newVal }),
      });
      await loadQrAdmin();
    });
  });

  grid.querySelectorAll('[data-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Delete this QR code?')) return;
      await fetch(`/api/admin/qr-codes/${btn.dataset.delete}`, { method: 'DELETE', headers: authHeaders() });
      await loadQrAdmin();
    });
  });
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function handleQrUpload(e) {
  e.preventDefault();
  const fileInput = document.getElementById('qrFile');
  if (!fileInput.files.length) return;
  const file = fileInput.files[0];

  const imageBase64 = await fileToBase64(file);
  const res = await fetch('/api/admin/qr-codes', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ label: document.getElementById('qrLabel').value, imageBase64, mimeType: file.type }),
  });

  if (res.ok) {
    document.getElementById('qrUploadForm').reset();
    await loadQrAdmin();
  } else {
    const result = await res.json().catch(() => ({}));
    alert(result.error || 'Upload failed.');
  }
}

// ---------- init ----------

function initDashboard() {
  loadRegistrations();
  loadQrAdmin();
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('loginForm').addEventListener('submit', handleLogin);
  document.getElementById('logoutBtn').addEventListener('click', handleLogout);
  document.getElementById('searchBox').addEventListener('input', applyFilter);
  document.getElementById('qrUploadForm').addEventListener('submit', handleQrUpload);
  document.getElementById('exportBtn').addEventListener('click', (e) => { e.preventDefault(); handleExport(); });

  const saved = sessionStorage.getItem('rpl_admin_token');
  if (saved) {
    authToken = saved;
    showDashboard();
    initDashboard();
  } else {
    showLogin();
  }
});
