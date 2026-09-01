const { getSupabase } = require('../lib/supabase');
const config = require('../lib/config');

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone) {
  return /^[0-9+\-\s()]{7,20}$/.test(phone);
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const b = req.body || {};
  const required = [
    'fullName', 'dob', 'gender', 'phone', 'email', 'address', 'tshirtSize',
    'playingRole', 'emergencyName', 'emergencyPhone', 'upiRef', 'screenshotPath',
  ];
  const missing = required.filter((f) => !String(b[f] || '').trim());
  if (missing.length) {
    return res.status(400).json({ error: `Missing required field(s): ${missing.join(', ')}` });
  }
  if (!isValidEmail(b.email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (!isValidPhone(b.phone)) {
    return res.status(400).json({ error: 'Please enter a valid phone number.' });
  }
  if (b.confirmCorrect !== true) {
    return res.status(400).json({ error: 'Please confirm your details are correct.' });
  }
  if (b.agreeTC !== true) {
    return res.status(400).json({ error: 'You must agree to the terms & conditions to register.' });
  }

  try {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('rpl_registrations')
      .insert({
        full_name: String(b.fullName).trim(),
        dob: String(b.dob).trim(),
        gender: String(b.gender).trim(),
        phone: String(b.phone).trim(),
        email: String(b.email).trim(),
        address: String(b.address).trim(),
        tshirt_size: String(b.tshirtSize).trim(),
        playing_role: String(b.playingRole).trim(),
        previous_team: String(b.previousTeam || '').trim(),
        emergency_name: String(b.emergencyName).trim(),
        emergency_phone: String(b.emergencyPhone).trim(),
        upi_ref: String(b.upiRef).trim(),
        fee_paid: config.fee,
        screenshot_path: String(b.screenshotPath).trim(),
        status: 'Pending',
      })
      .select('id')
      .single();

    if (error) throw error;

    res.status(201).json({ success: true, id: data.id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error. Please try again.' });
  }
};
