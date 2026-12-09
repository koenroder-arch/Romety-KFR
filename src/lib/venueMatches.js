import { base44 } from '@/api/base44Client';
import { supabase } from '@/api/supabaseClient';
import { isMatch } from '@/lib/matchUtils';
import { fetchReportedEmails } from '@/lib/reportUtils';
import { fetchActiveCheckIns, fetchActiveDestinations, fetchProfilesForCountry } from '@/lib/dataQueries';

/**
 * Telt hoeveel matches er bij jouw actieve venue zijn, met dezelfde regels als de Matches-pagina:
 * zelfde land, onboarding klaar, niet gerapporteerd, passend volgens isMatch, en actief bij dezelfde venue.
 * Geeft 0 terug als je geen actieve venue hebt.
 */
export async function countVenueMatches(email) {
  if (!email) return 0;
  const now = new Date().toISOString();
  const isActive = (v) => v && (!v.expires_at || v.expires_at > now);

  const [myProfs, myCheckIns, myDests] = await Promise.all([
    base44.entities.UserProfile.filter({ user_email: email }),
    base44.entities.VenueCheckIn.filter({ user_email: email }),
    base44.entities.UserDestination.filter({ user_email: email }),
  ]);
  const myLocation = myCheckIns.find(isActive) || myDests.find((d) => d.status === 'active' && isActive(d));
  if (!myLocation) return 0;
  const myProf = myProfs[0] || null;

  const [allProfiles, allCheckIns, allDestinations, reportedEmails] = await Promise.all([
    // Alleen je eigen land en actieve locaties: de rest viel hieronder toch af
    fetchProfilesForCountry(myProf?.country),
    fetchActiveCheckIns(),
    fetchActiveDestinations(),
    fetchReportedEmails(email),
  ]);

  const myVenueId = myLocation.venue_id;
  const vName = (myLocation.venue_name || '').toLowerCase();
  const sameVenue = (v) => {
    if (myVenueId) return v.venue_id === myVenueId;
    const db = (v.venue_name || '').toLowerCase();
    return !!vName && !!db && (db.includes(vName) || vName.includes(db));
  };
  const presentEmails = new Set([
    ...allCheckIns.filter((c) => isActive(c) && sameVenue(c)).map((c) => c.user_email),
    ...allDestinations.filter((d) => d.status === 'active' && isActive(d) && sameVenue(d)).map((d) => d.user_email),
  ]);

  const userCountry = myProf?.country || 'Nederland';
  return allProfiles.filter((p) =>
    p.user_email !== email &&
    p.onboarding_complete &&
    !reportedEmails.has(p.user_email) &&
    (p.country || 'Nederland') === userCountry &&
    presentEmails.has(p.user_email) &&
    isMatch(myProf, p)
  ).length;
}

/**
 * Telt hoeveel van je supermatches (jullie hebben elkaar allebei geliked) bij dezelfde locatie
 * zijn als jij: ingecheckt, of met "Ik ga hierheen" op weg. Gerapporteerde mensen tellen niet mee.
 * Geeft 0 terug als je zelf geen actieve locatie hebt.
 */
export async function countVenueSuperMatches(email) {
  if (!email) return 0;
  const me = email.toLowerCase().trim();
  const now = new Date().toISOString();
  const isActive = (v) => v && (!v.expires_at || v.expires_at > now);
  const norm = (e) => (e || '').toLowerCase().trim();

  const [myCheckIns, myDests, likesISent, likesIReceived, reportedEmails] = await Promise.all([
    base44.entities.VenueCheckIn.filter({ user_email: me }),
    base44.entities.UserDestination.filter({ user_email: me }),
    base44.entities.Like.filter({ from_email: me }),
    base44.entities.Like.filter({ to_email: me }),
    fetchReportedEmails(me),
  ]);
  const myLocation = myCheckIns.find(isActive) || myDests.find((d) => d.status === 'active' && isActive(d));
  if (!myLocation) return 0;

  const likedMe = new Set(likesIReceived.map((l) => norm(l.from_email)).filter(Boolean));
  const reported = new Set([...reportedEmails].map(norm));
  const superMatches = [...new Set(likesISent.map((l) => norm(l.to_email)))]
    .filter((e) => e && e !== me && likedMe.has(e) && !reported.has(e));
  if (superMatches.length === 0) return 0;

  const myVenueId = myLocation.venue_id;
  const vName = norm(myLocation.venue_name);
  const sameVenue = (v) => {
    if (myVenueId) return v.venue_id === myVenueId;
    const db = norm(v.venue_name);
    return !!vName && !!db && (db.includes(vName) || vName.includes(db));
  };

  // Alleen de locaties van je supermatches opvragen
  const [theirCheckIns, theirDests] = await Promise.all([
    supabase.from('VenueCheckIn').select('user_email, venue_id, venue_name, expires_at').in('user_email', superMatches),
    supabase.from('UserDestination').select('user_email, venue_id, venue_name, expires_at, status').in('user_email', superMatches),
  ]);
  if (theirCheckIns.error) throw theirCheckIns.error;
  if (theirDests.error) throw theirDests.error;

  const present = new Set([
    ...(theirCheckIns.data || []).filter((c) => isActive(c) && sameVenue(c)).map((c) => norm(c.user_email)),
    ...(theirDests.data || []).filter((d) => d.status === 'active' && isActive(d) && sameVenue(d)).map((d) => norm(d.user_email)),
  ]);
  return superMatches.filter((e) => present.has(e)).length;
}
