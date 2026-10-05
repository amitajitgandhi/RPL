const crypto = require('crypto');
const { getSupabase } = require('../../lib/supabase');
const { rejectUnlessAdmin } = require('../../lib/auth');

const MAX_BYTES = 5 * 1024 * 1024; // 5MB

module.exports = async (req, res) => {
  if (rejectUnlessAdmin(req, res)) return;
  const supabase = getSupabase();

  if (req.method === 'GET') {
    try {
      const { data, error } = await supabase
        .from('rpl_qr_codes')
        .select('*')
        .order('uploaded_at', { ascending: true });
      if (error) throw error;

      const withUrls = data.map((q) => {
        const { data: pub } = supabase.storage.from('rpl-qr-codes').getPublicUrl(q.storage_path);
        return { ...q, url: pub.publicUrl };
      });
      return res.status(200).json(withUrls);
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: 'Could not load QR codes.' });
    }
  }

  if (req.method === 'POST') {
    const { label, imageBase64, mimeType } = req.body || {};
    if (!label || !String(label).trim()) {
      return res.status(400).json({ error: 'Please enter a label for this QR code (e.g. the bank/account name) — registrations are tracked back to it.' });
    }
    if (!imageBase64 || !mimeType || !/^image\//.test(mimeType)) {
      return res.status(400).json({ error: 'Please choose an image file to upload.' });
    }

    const buffer = Buffer.from(imageBase64, 'base64');
    if (buffer.length > MAX_BYTES) {
      return res.status(400).json({ error: 'Image is too large (max 5MB).' });
    }

    const ext = (mimeType.split('/')[1] || 'png').replace(/[^a-z0-9]/gi, '');
    const path = `${crypto.randomUUID()}.${ext}`;

    try {
      const { error: uploadErr } = await supabase.storage
        .from('rpl-qr-codes')
        .upload(path, buffer, { contentType: mimeType, upsert: false });
      if (uploadErr) throw uploadErr;

      const { data, error } = await supabase
        .from('rpl_qr_codes')
        .insert({ storage_path: path, label: String(label).trim(), active: false })
        .select()
        .single();
      if (error) throw error;

      const { data: pub } = supabase.storage.from('rpl-qr-codes').getPublicUrl(path);
      return res.status(201).json({ ...data, url: pub.publicUrl });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: 'Upload failed.' });
    }
  }

  res.status(405).json({ error: 'Method not allowed.' });
};
