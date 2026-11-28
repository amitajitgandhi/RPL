// Tournament details shown on the registration page. These are hardcoded
// directly in code (not read from Vercel environment variables) — edit the
// values below and redeploy to change them.
module.exports = {
  tournamentName: 'Ramseen Premier League (RPL)',
  season: 'Season 8',

  eventDates: '26-27 December 2026',
  tournamentDate: '2026-12-26',
  venue: 'Downtown',
  registrationDeadline: '20 October 2026',

  fee: 2000,
  categoryFees: { MENS: 2000, WOMENS: 1000, BOYS: 1000 },

  organizerName: 'Mukesh Jain',
  organizerPhone: '+91 9420277778',

  adminUser: process.env.ADMIN_USER || 'admin',
  adminPass: process.env.ADMIN_PASS || 'changeme123',
  adminSecret: process.env.ADMIN_SECRET || 'change-this-admin-secret',

  // Safe to expose to the browser — the anon key only has the limited RLS
  // permissions granted in the Supabase policies (see README), never the
  // service-role key.
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
};
