const { getSupabase } = require('../lib/supabase');
const config = require('../lib/config');

function isValidMobile(mobile) {
  return /^[0-9]{10}$/.test(String(mobile || '').trim());
}

function isValidCricheroesLink(url) {
  return /^https:\/\/chshare\.link\/player\/[A-Za-z0-9_-]+\/?(\?.*)?$/i.test(String(url || '').trim());
}

const VALID_CATEGORIES = ['MENS', 'WOMENS', 'BOYS'];
const VALID_SKILLSET = ['Batsman', 'Bowler', 'All Rounder'];
const VALID_BOWLING_ARM = ['Left Arm', 'Right Arm'];
const VALID_BATTING_STYLE = ['Left Handed', 'Right Handed'];

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const b = req.body || {};
  const required = [
    'category', 'fullName', 'mobileNumber', 'dob', 'skillset', 'bowlingArm', 'battingStyle',
    'photoPath', 'jerseyName', 'jerseyNumber', 'jerseySize',
    'ramseenSonInLaw',
  ];
  const missing = required.filter((f) => !String(b[f] || '').trim());
  if (missing.length) {
    return res.status(400).json({ error: `Missing required field(s): ${missing.join(', ')}` });
  }

  const category = String(b.category || '').trim();
  if (!VALID_CATEGORIES.includes(category)) return res.status(400).json({ error: 'Please select a valid player category.' });
  const dob = String(b.dob || '').trim();
  const tournamentDate = config.tournamentDate || '2026-12-26';
  const birthDate = new Date(dob + 'T00:00:00Z');
  const referenceDate = new Date(tournamentDate + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || Number.isNaN(birthDate.getTime()) || birthDate > referenceDate) {
    return res.status(400).json({ error: 'Please enter a valid date of birth.' });
  }
  let age = referenceDate.getUTCFullYear() - birthDate.getUTCFullYear();
  if (referenceDate.getUTCMonth() < birthDate.getUTCMonth() || (referenceDate.getUTCMonth() === birthDate.getUTCMonth() && referenceDate.getUTCDate() < birthDate.getUTCDate())) age--;
  if (category === 'WOMENS' && age < 10) return res.status(400).json({ error: 'WOMENS category requires players to be at least 10 years old on 26 December 2026.' });
  if (category === 'BOYS' && (age < 10 || age > 14)) return res.status(400).json({ error: 'BOYS category is for players aged 10 to 14 years on 26 December 2026.' });
  const ramseenSonInLaw = String(b.ramseenSonInLaw || '').trim();
  const fatherInLawFullName = String(b.fatherInLawFullName || '').trim();
  if (!['Yes', 'No'].includes(ramseenSonInLaw)) {
    return res.status(400).json({ error: 'Please select whether you are a Ramseen Son-in-Law.' });
  }
  if (ramseenSonInLaw === 'Yes' && !fatherInLawFullName) {
    return res.status(400).json({ error: 'Father-in-Law full name is required for Ramseen Son-in-Law registrations.' });
  }

  const paymentMethod = String(b.paymentMethod || '').trim();
  if (!['qr', 'cash'].includes(paymentMethod)) {
    return res.status(400).json({ error: 'Please select a valid payment method.' });
  }
  if (paymentMethod === 'cash') {
    const collector = String(b.qrLabel || '');
    const allowedCollectors = [
      'Cash - Pavan Oswal - Oswal Jewellers, Kasturi Chowk - 09623633888',
      'Cash - Hitesh Oswal - M B Graphics, Raviwar Peth - +918600930308',
      'Cash - Hitesh Bhai - Ramdev Medical, Opp Shree Shantinagar Society, Khondwa - +918426946336',
    ];
    if (!allowedCollectors.includes(collector)) return res.status(400).json({ error: 'Please select a valid cash collection point.' });
  } else {
    if (!String(b.qrLabel || '').trim()) return res.status(400).json({ error: 'Please select the QR code you paid to.' });
    const qrRequired = ['paymentId', 'screenshotPath'].filter((f) => !String(b[f] || '').trim());
    if (qrRequired.length) return res.status(400).json({ error: `Missing required field(s): ${qrRequired.join(', ')}` });
  }
  if (!isValidMobile(b.mobileNumber)) {
    return res.status(400).json({ error: 'Please enter a valid mobile number.' });
  }
  if (!VALID_SKILLSET.includes(b.skillset)) {
    return res.status(400).json({ error: 'Please select a valid skillset.' });
  }
  if (!VALID_BOWLING_ARM.includes(b.bowlingArm)) {
    return res.status(400).json({ error: 'Please select a valid bowling arm.' });
  }
  if (!VALID_BATTING_STYLE.includes(b.battingStyle)) {
    return res.status(400).json({ error: 'Please select a valid batting style.' });
  }
  const cricheroesLink = String(b.cricheroesLink || '').trim();
  if (cricheroesLink && !isValidCricheroesLink(cricheroesLink)) {
    return res.status(400).json({ error: 'Please enter a valid Cric Heroes link, e.g. https://chshare.link/player/nhh1FI' });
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
        category,
        full_name: String(b.fullName).trim(),
        mobile_number: String(b.mobileNumber).trim(),
        dob: String(b.dob).trim(),
        skillset: String(b.skillset).trim(),
        bowling_arm: String(b.bowlingArm).trim(),
        batting_style: String(b.battingStyle).trim(),
        ramseen_son_in_law: ramseenSonInLaw,
        father_in_law_full_name: ramseenSonInLaw === 'Yes' ? fatherInLawFullName : null,
        photo_path: String(b.photoPath).trim(),
        cricheroes_link: cricheroesLink || null,
        jersey_name: String(b.jerseyName).trim(),
        jersey_number: String(b.jerseyNumber).trim(),
        jersey_size: String(b.jerseySize).trim(),
        payment_id: paymentMethod === 'qr' ? String(b.paymentId).trim() : null,
        qr_label: String(b.qrLabel).trim(),
        fee_paid: (config.categoryFees && config.categoryFees[category]) || config.fee,
        screenshot_path: paymentMethod === 'qr' ? String(b.screenshotPath).trim() : null,
        // Whether the payment ID above was auto-detected by OCR (true), left
        // for manual entry (false), or not applicable for a Cash payment
        // (null) -- surfaced in the admin dashboard's Confirmations tab.
        payment_id_auto_detected: paymentMethod === 'qr' ? (b.paymentIdAutoDetected === true) : null,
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
