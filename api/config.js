const config = require('../lib/config');
const { getSupabase } = require('../lib/supabase');

module.exports = async (req, res) => {
  let teamNames = {};
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('rpl_team_names')
      .select('placeholder, team_name');
    if (!error && data) {
      data.forEach((row) => {
        if (row.team_name && row.team_name.trim()) {
          teamNames[row.placeholder] = row.team_name.trim();
        }
      });
    }
  } catch (err) {
    // Team names are a nice-to-have on top of config — never fail the
    // whole /api/config response just because this lookup had trouble.
    console.error(err);
  }

  res.status(200).json({
    tournamentName: config.tournamentName,
    season: config.season,
    eventDates: config.eventDates,
    tournamentDate: config.tournamentDate,
    venue: config.venue,
    registrationDeadline: config.registrationDeadline,
    fee: config.fee,
    categoryFees: config.categoryFees,
    organizerName: config.organizerName,
    organizerPhone: config.organizerPhone,
    supabaseUrl: config.supabaseUrl,
    supabaseAnonKey: config.supabaseAnonKey,
    teamNames,
  });
};
