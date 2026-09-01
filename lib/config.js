// Tournament details shown on the registration page. Set these as Vercel
// project environment variables — no code changes needed to update them.
module.exports = {
  tournamentName: 'Ramseen Premier League (RPL)',
  season: 'Season 8',

  eventDates: process.env.EVENT_DATES || '26-27 December 2026',
  venue: process.env.EVENT_VENUE || 'Downtown',
  registrationDeadline: process.env.REGISTRATION_DEADLINE || 'To be announced',

  fee: Number(process.env.REGISTRATION_FEE || 2000),

  organizerName: process.env.ORGANIZER_NAME || 'Amit Gandhi',
  organizerPhone: process.env.ORGANIZER_PHONE || '+91 7276319578',

  adminUser: process.env.ADMIN_USER || 'admin',
  adminPass: process.env.ADMIN_PASS || 'changeme123',
  adminSecret: process.env.ADMIN_SECRET || 'change-this-admin-secret',

  // Safe to expose to the browser — the anon key only has the limited RLS
  // permissions granted in the Supabase policies (see README), never the
  // service-role key.
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
};
