const { getSupabase } = require('../../../../lib/supabase');
const { rejectUnlessAdmin } = require('../../../../lib/auth');

const VALID_STATUSES = ['Pending', 'Confirmed'];

// The administrator manually sets this once they've confirmed the player's
// payment — there's no automatic verification.
module.exports = async (req, res) => {
  if (rejectUnlessAdmin(req, res)) return;
  if (req.method !== 'PATCH') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const { id } = req.query;
  const status = req.body && req.body.status;
  if (!VALID_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Status must be one of: ${VALID_STATUSES.join(', ')}` });
  }

  try {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('rpl_registrations')
      .update({ status })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Registration not found.' });

    res.status(200).json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not update registration.' });
  }
};
