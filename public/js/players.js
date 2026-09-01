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
          <td>${p.photo_url ? `<img src="${p.photo_url}" alt="${escapeHtml(p.full_name)}" style="width:36px;height:36px;border-radius:50%;object-fit:cover;vertical-align:middle;" />` : ''}</td>
          <td>${escapeHtml(p.full_name)}</td>
          <td>${escapeHtml(p.skillset)}</td>
          <td>${escapeHtml(p.jersey_name)} #${escapeHtml(p.jersey_number)}</td>
          <td>${escapeHtml(p.jersey_size)}</td>
        </tr>
      `
      )
      .join('');

    holder.innerHTML = `
      <table class="data-table">
        <thead>
          <tr><th>#</th><th></th><th>Name</th><th>Skillset</th><th>Jersey</th><th>Size</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  } catch (err) {
    holder.innerHTML = '<div class="empty-state">Could not load players — please refresh.</div>';
  }
}

document.addEventListener('DOMContentLoaded', loadPlayers);
