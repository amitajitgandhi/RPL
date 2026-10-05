const { getSupabase } = require('../../lib/supabase');
const { rejectUnlessAdmin } = require('../../lib/auth');

// The fixed set of placeholder codes the schedule page can show, so the
// admin UI always lists every one of them even before any row exists.
const KNOWN_PLACEHOLDERS = [
  'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8',
  'A9', 'A10', 'A11', 'A12', 'A13', 'A14', 'A15', 'A16',
];

module.exports = async (req, res) => {
  if (rejectUnlessAdmin(req, res)) return;
  const supabase = getSupabase();

  if (req.method === 'GET') {
    try {
      const { data, error } = await supabase
        .from('rpl_team_names')
        .select('placeholder, team_name');
      if (error) throw error;

      const byPlaceholder = {};
      (data || []).forEach((row) => { byPlaceholder[row.placeholder] = row.team_name || ''; });

      const result = KNOWN_PLACEHOLDERS.map((placeholder) => ({
        placeholder,
        teamName: byPlaceholder[placeholder] || '',
      }));
      return res.status(200).json(result);
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: 'Could not load team names.' });
    }
  }

  if (req.method === 'POST') {
    const { teams } = req.body || {};
    if (!Array.isArray(teams)) {
      return res.status(400).json({ error: 'Expected a list of team name updates.' });
    }

    try {
      const toUpsert = [];
      const placeholdersToClear = [];

      teams.forEach((t) => {
        const placeholder = String((t && t.placeholder) || '').trim();
        if (!placeholder || !KNOWN_PLACEHOLDERS.includes(placeholder)) return;
        const teamName = String((t && t.teamName) || '').trim();
        if (teamName) {
          toUpsert.push({ placeholder, team_name: teamName, updated_at: new Date().toISOString() });
        } else {
          placeholdersToClear.push(placeholder);
        }
      });

      if (toUpsert.length) {
        const { error: upsertErr } = await supabase
          .from('rpl_team_names')
          .upsert(toUpsert, { onConflict: 'placeholder' });
        if (upsertErr) throw upsertErr;
      }

      if (placeholdersToClear.length) {
        const { error: delErr } = await supabase
          .from('rpl_team_names')
          .delete()
          .in('placeholder', placeholdersToClear);
        if (delErr) throw delErr;
      }

      return res.status(200).json({ success: true });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: 'Could not save team names.' });
    }
  }

  res.status(405).json({ error: 'Method not allowed.' });
};
