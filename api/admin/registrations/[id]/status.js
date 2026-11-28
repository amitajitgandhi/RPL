const { getSupabase } = require('../../../../lib/supabase');
const { rejectUnlessAdmin } = require('../../../../lib/auth');

const VALID_STATUSES = ['Pending', 'Confirmed'];
const VALID_CATEGORIES = ['MENS', 'WOMENS', 'BOYS'];
const VALID_SKILLSET = ['Batsman', 'Bowler', 'All Rounder'];
const VALID_BOWLING_ARM = ['Left Arm', 'Right Arm'];
const VALID_BATTING_STYLE = ['Left Handed', 'Right Handed'];

// Editable registration-detail fields an admin can correct after the fact
// (e.g. a typo in the name or mobile number) -- maps the request body key to
// its DB column. Fields in REQUIRED_EDITABLE must not be blanked out.
const EDITABLE_FIELD_MAP = {
  category: 'category',
  fullName: 'full_name',
  mobileNumber: 'mobile_number',
  dob: 'dob',
  skillset: 'skillset',
  bowlingArm: 'bowling_arm',
  battingStyle: 'batting_style',
  ramseenSonInLaw: 'ramseen_son_in_law',
  fatherInLawFullName: 'father_in_law_full_name',
  jerseyName: 'jersey_name',
  jerseyNumber: 'jersey_number',
  jerseySize: 'jersey_size',
  cricheroesLink: 'cricheroes_link',
  paymentId: 'payment_id',
  qrLabel: 'qr_label',
};
const REQUIRED_EDITABLE = [
  'fullName', 'mobileNumber', 'dob', 'skillset', 'bowlingArm', 'battingStyle',
  'jerseyName', 'jerseyNumber', 'jerseySize',
];

// Handles the Confirmations tab's row-level admin actions for a single
// registration:
//   PATCH  -- update status and/or any of the editable fields above (the
//             admin's Edit button)
//   DELETE -- permanently remove the registration (the admin's Delete
//             button), best-effort cleaning up its uploaded photo/screenshot
// Both live on this one route rather than being split into more serverless
// functions, since the Vercel Hobby plan caps a deployment at 12.
module.exports = async (req, res) => {
  if (rejectUnlessAdmin(req, res)) return;

  const { id } = req.query;

  if (req.method === 'DELETE') {
    try {
      const supabase = getSupabase();
      const { data: existing, error: fetchError } = await supabase
        .from('rpl_registrations')
        .select('photo_path, screenshot_path')
        .eq('id', id)
        .single();
      if (fetchError) throw fetchError;

      const { error: deleteError } = await supabase
        .from('rpl_registrations')
        .delete()
        .eq('id', id);
      if (deleteError) throw deleteError;

      // Best-effort: also remove the uploaded files. A failure here doesn't
      // undo the row deletion -- an orphaned storage object is a much
      // smaller problem than a registration the admin can't get rid of.
      if (existing) {
        const removals = [];
        if (existing.photo_path) {
          removals.push(supabase.storage.from('rpl-photos').remove([existing.photo_path]));
        }
        if (existing.screenshot_path) {
          removals.push(supabase.storage.from('rpl-screenshots').remove([existing.screenshot_path]));
        }
        await Promise.allSettled(removals);
      }

      return res.status(200).json({ success: true });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: 'Could not delete registration.' });
    }
  }

  if (req.method !== 'PATCH') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const body = req.body || {};
  const updates = {};

  if (body.status !== undefined) {
    if (!VALID_STATUSES.includes(body.status)) {
      return res.status(400).json({ error: `Status must be one of: ${VALID_STATUSES.join(', ')}` });
    }
    updates.status = body.status;
  }

  if (body.category !== undefined && !VALID_CATEGORIES.includes(String(body.category).trim())) {
    return res.status(400).json({ error: 'Category must be MENS, WOMENS, or BOYS.' });
  }
  if (body.category !== undefined || body.dob !== undefined) {
    const category = String(body.category || '').trim();
    const dob = String(body.dob || '').trim();
    if (category && dob && category !== 'MENS') {
      const birth = new Date(dob + 'T00:00:00Z');
      const reference = new Date('2026-12-26T00:00:00Z');
      if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(dob) || Number.isNaN(birth.getTime()) || birth > reference) {
        return res.status(400).json({ error: 'Please enter a valid date of birth.' });
      }
      let age = reference.getUTCFullYear() - birth.getUTCFullYear();
      if (reference.getUTCMonth() < birth.getUTCMonth() || (reference.getUTCMonth() === birth.getUTCMonth() && reference.getUTCDate() < birth.getUTCDate())) age--;
      if (category === 'WOMENS' && age < 10) return res.status(400).json({ error: 'WOMENS category requires players to be at least 10 years old on 26 December 2026.' });
      if (category === 'BOYS' && (age < 10 || age > 14)) return res.status(400).json({ error: 'BOYS category is for players aged 10 to 14 years on 26 December 2026.' });
    }
  }
  if (body.ramseenSonInLaw !== undefined) {
    if (!['Yes', 'No'].includes(String(body.ramseenSonInLaw))) {
      return res.status(400).json({ error: 'Ramseen Son-in-Law must be Yes or No.' });
    }
    if (body.ramseenSonInLaw === 'No') {
      updates.father_in_law_full_name = null;
    }
  }
  if (body.ramseenSonInLaw === 'Yes' && !String(body.fatherInLawFullName || '').trim()) {
    return res.status(400).json({ error: 'Father-in-Law full name is required when Ramseen Son-in-Law is Yes.' });
  }

  for (const [bodyKey, column] of Object.entries(EDITABLE_FIELD_MAP)) {
    if (body[bodyKey] === undefined) continue;
    const value = String(body[bodyKey]).trim();
    if (!value && REQUIRED_EDITABLE.includes(bodyKey)) {
      return res.status(400).json({ error: `${bodyKey} cannot be empty.` });
    }
    if (bodyKey === 'category' && value && !VALID_CATEGORIES.includes(value)) {
      return res.status(400).json({ error: 'Category must be MENS, WOMENS, or BOYS.' });
    }
    if (bodyKey === 'skillset' && value && !VALID_SKILLSET.includes(value)) {
      return res.status(400).json({ error: `Skillset must be one of: ${VALID_SKILLSET.join(', ')}` });
    }
    if (bodyKey === 'bowlingArm' && value && !VALID_BOWLING_ARM.includes(value)) {
      return res.status(400).json({ error: `Bowling arm must be one of: ${VALID_BOWLING_ARM.join(', ')}` });
    }
    if (bodyKey === 'battingStyle' && value && !VALID_BATTING_STYLE.includes(value)) {
      return res.status(400).json({ error: `Batting style must be one of: ${VALID_BATTING_STYLE.join(', ')}` });
    }
    updates[column] = value;
  }

  if (!Object.keys(updates).length) {
    return res.status(400).json({ error: 'No valid fields to update.' });
  }

  try {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('rpl_registrations')
      .update(updates)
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
