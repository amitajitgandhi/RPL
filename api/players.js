const { getSupabase } = require('../lib/supabase');

// Public: confirmed players only, and only non-sensitive fields — never
// phone/email/address/emergency contact/UPI ref on a public endpoint.
module.exports = async (req, res) => {
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('rpl_registrations')
      .select('full_name, playing_role, tshirt_size, previous_team')
      .eq('status', 'Confirmed')
      .order('full_name', { ascending: true });

    if (error) throw error;
    res.status(200).json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load players.' });
  }
};
