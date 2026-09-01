const { getSupabase } = require('../lib/supabase');
const config = require('../lib/config');

// Public: confirmed players only, and only non-sensitive fields — never
// mobile number/DOB/Cric Heroes link/payment info on a public endpoint.
module.exports = async (req, res) => {
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('rpl_registrations')
      .select('full_name, skillset, jersey_name, jersey_number, jersey_size, photo_path')
      .eq('status', 'Confirmed')
      .order('full_name', { ascending: true });

    if (error) throw error;

    const players = data.map((p) => ({
      full_name: p.full_name,
      skillset: p.skillset,
      jersey_name: p.jersey_name,
      jersey_number: p.jersey_number,
      jersey_size: p.jersey_size,
      photo_url: p.photo_path
        ? `${config.supabaseUrl}/storage/v1/object/public/rpl-photos/${p.photo_path}`
        : '',
    }));

    res.status(200).json(players);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load players.' });
  }
};
