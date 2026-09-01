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
          <td>${escapeHtml(p.playing_role)}</td>
          <td>${escapeHtml(p.tshirt_size)}</td>
          <td>${escapeHtml(p.previous_team) || '—'}</td>
        </tr>
      `
      )
      .join('');

    holder.innerHTML = `
      <table class="data-table">
        <thead>
          <tr><th>#</th><th>Name</th><th>Role</th><th>Size</th><th>Previous Team / Experience</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  } catch (err) {
    holder.innerHTML = '<div class="empty-state">Could not load players — please refresh.</div>';
  }
}

document.addEventListener('DOMContentLoaded', loadPlayers);
