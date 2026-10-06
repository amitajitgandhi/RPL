function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

async function loadPlayers() {
  const holder = document.getElementById('playersHolder');
  try {
    const res = await fetch('/api/players');
    const players = await res.json();

    document.getElementById('playerCount').textContent = players.length ? `(${players.length})` : '';

    if (!players.length) {
      holder.innerHTML = '<div class="empty-state">No players confirmed yet — check back soon.</div>';
      return;
    }

    const rows = players
      .map(
        (p, i) => `
        <tr>
          <td>${i + 1}</td>
          <td>${escapeHtml(p.full_name)}</td>
          <td>${p.mobile_masked ? escapeHtml(p.mobile_masked) : '—'}</td>
          <td>${p.cricheroes_link ? `<a href="${escapeHtml(p.cricheroes_link)}" target="_blank" rel="noopener">Profile</a>` : '—'}</td>
          <td>${escapeHtml(p.jersey_name)} #${escapeHtml(p.jersey_number)}</td>
          <td>${escapeHtml(p.jersey_size)}</td>
        </tr>
      `
      )
      .join('');

    holder.innerHTML = `
      <table class="data-table">
        <thead>
          <tr><th>#</th><th>Name</th><th>Mobile</th><th>Cric Heroes</th><th>Jersey</th><th>Size</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  } catch (err) {
    holder.innerHTML = '<div class="empty-state">Could not load players — please refresh.</div>';
  }
}

document.addEventListener('DOMContentLoaded', loadPlayers);
