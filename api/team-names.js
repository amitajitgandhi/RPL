const { getSupabase } = require('../lib/supabase');

// Public: real team names an admin has entered for the placeholder codes
// (A1..A16) used on the public schedule page. Returned as a flat
// { placeholder: teamName } object, omitting any placeholder that hasn't
// been named yet — the schedule page just keeps showing the placeholder
// itself in that case.
module.exports = async (req, res) => {
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('rpl_team_names')
      .select('placeholder, team_name');

    if (error) throw error;

    const map = {};
    (data || []).forEach((row) => {
      if (row.team_name && row.team_name.trim()) {
        map[row.placeholder] = row.team_name.trim();
      }
    });

    res.status(200).json(map);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load team names.' });
  }
};
