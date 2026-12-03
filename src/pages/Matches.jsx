import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useUser } from '@/lib/useUser';
import { createPageUrl } from '@/utils';

import { useNotifications } from '@/components/welove/useNotifications';
import MatchesSwiper from '@/components/welove/MatchesSwiper';
import { useLang } from '@/lib/LanguageContext';
import { useTheme } from '@/lib/ThemeContext';
import { T } from '@/lib/translations';

import { isMatch, calculateCompatibility } from '@/lib/matchUtils';
import { fetchReportedEmails } from '@/lib/reportUtils';
import { fetchActiveCheckIns, fetchActiveDestinations, fetchProfilesForCountry } from '@/lib/dataQueries';
import NotificationBell from '@/components/welove/NotificationBell';
import { headerGlassStyle } from '@/lib/pageHeader';
import PageHeaderTitle from '@/components/welove/PageHeaderTitle';
import FirstTimeTip from '@/components/welove/FirstTimeTip';
import SendHintSheet from '@/components/welove/SendHintSheet';



export default function Matches() {
  const navigate = useNavigate();
  const { lang, tr } = useLang();
  const { theme } = useTheme();
  const isDark = theme !== 'light';
  const t = T[lang] || T.nl;

  const bg = isDark ? '#08090E' : '#F8F9FB';
  const headerBg = isDark ? 'linear-gradient(180deg, #0B0C10 0%, #08090E 100%)' : 'linear-gradient(135deg, #FF4B72 0%, #EA3FD3 100%)';
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textSub = isDark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.45)';
  const user = useUser();
  const { markAllRead } = useNotifications();
  const [myProfile, setMyProfile] = useState(null);
  const [matches, setMatches] = useState([]);
  const [myCheckIn, setMyCheckIn] = useState(null);
  const [loading, setLoading] = useState(true);
  const initialLoadedRef = useRef(false);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [hintingProfile, setHintingProfile] = useState(null);
  const [initialLikedIds, setInitialLikedIds] = useState([]);
  const [likedMeEmails, setLikedMeEmails] = useState([]);
  const [hasSentToday, setHasSentToday] = useState(false);
  const [myTodayHint, setMyTodayHint] = useState(null);
  const [timeLeft, setTimeLeft] = useState('');
  const [hints, setHints] = useState([]);

  const userEmail = user?.email || (user ? 'logged_in' : null);
  useEffect(() => {
    if (user !== undefined) loadData(initialLoadedRef.current);
  }, [userEmail, user === undefined]);
  useEffect(() => {markAllRead();}, []);

  const loadData = async (silent = false) => {
    if (!initialLoadedRef.current && !silent) setLoading(true);
    const u = user;
    if (!u) {
      setLoading(false);
      initialLoadedRef.current = true;
      setInitialLoaded(true);
      return;
    }
    try {

    const profiles = await base44.entities.UserProfile.filter({ user_email: u.email });
    const myProf = profiles[0] || null;
    setMyProfile(myProf);


    // Get my check-in (VenueCheckIn or UserDestination)
    const now = new Date().toISOString();
    const [checkIns, destinations] = await Promise.all([
      base44.entities.VenueCheckIn.filter({ user_email: u.email }),
      base44.entities.UserDestination.filter({ user_email: u.email }),
    ]);
    const activeCheckIn = checkIns.find((c) => !c.expires_at || c.expires_at > now);
    const activeDestination = destinations.find((d) => d.status === 'active' && (!d.expires_at || d.expires_at > now));
    setMyCheckIn(activeCheckIn || activeDestination || null);

    // Fetch all needed data in one batch
    const [allProfiles, allCheckIns, allDestinations, myLikes, myHints, likesToMe] = await Promise.all([
      // Alleen je eigen land en actieve locaties: de rest viel hieronder toch af
      fetchProfilesForCountry(myProf?.country),
      fetchActiveCheckIns(),
      fetchActiveDestinations(),
      base44.entities.Like.filter({ from_email: u.email }),
      base44.entities.Hint.filter({ from_email: u.email }),
      // Wie jou heeft geliked: samen met jouw like is dat een supermatch
      base44.entities.Like.filter({ to_email: u.email }).catch(() => []),
    ]);

    const reportedEmails = await fetchReportedEmails(u.email);
    const likedEmails = new Set(myLikes.map(l => l.to_email));
    setLikedMeEmails((likesToMe || []).map((l) => (l.from_email || '').toLowerCase().trim()).filter(Boolean));

    const userCountry = myProf?.country || 'Nederland';
    const others = allProfiles.filter((p) => p.user_email !== u.email && p.onboarding_complete && !reportedEmails.has(p.user_email) && (p.country || 'Nederland') === userCountry);

    const myLocation = activeCheckIn || activeDestination;
    const myVenueId = myLocation?.venue_id;
    const myVenueName = myLocation?.venue_name;

    const isAtSameVenue = (otherEmail) => {
      if (!myLocation) return false;
      const vName = (myVenueName || '').toLowerCase();
      const matchVenueStr = (dbName) => {
        if (!vName || !dbName) return false;
        const lowerDb = dbName.toLowerCase();
        return lowerDb.includes(vName) || vName.includes(lowerDb);
      };

      const theirCheckIn = allCheckIns.find((c) => c.user_email === otherEmail && (!c.expires_at || c.expires_at > now) && (myVenueId ? c.venue_id === myVenueId : matchVenueStr(c.venue_name)));
      if (theirCheckIn) return true;
      const theirDest = allDestinations.find((d) => d.user_email === otherEmail && d.status === 'active' && (!d.expires_at || d.expires_at > now) && (myVenueId ? d.venue_id === myVenueId : matchVenueStr(d.venue_name)));
      return !!theirDest;
    };

    const matchData = others
      .filter((p) => isMatch(myProf, p) && isAtSameVenue(p.user_email))
      .map((p) => ({
        profile: p,
        compatibility: calculateCompatibility(myProf, p),
        hasSameVenue: true,
      }));

    matchData.sort((a, b) => b.compatibility - a.compatibility);
    setMatches(matchData);

    const likedIds = matchData.filter(m => likedEmails.has(m.profile.user_email)).map(m => m.profile.id);
    setInitialLikedIds(likedIds);

    const nineHoursAgo = new Date(Date.now() - 9 * 60 * 60 * 1000).toISOString();
    const myHintsRecent = myHints.filter(h => h.created_date >= nineHoursAgo);
    setHasSentToday(myHintsRecent.length > 0);
    setMyTodayHint(myHintsRecent[0] || null);

    if (myHintsRecent[0]) {
      const expiresAt = new Date(new Date(myHintsRecent[0].created_date).getTime() + 9 * 60 * 60 * 1000);
      const diffMs = expiresAt - new Date();
      if (diffMs > 0) {
        const hours = Math.floor(diffMs / (1000 * 60 * 60));
        const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
        setTimeLeft(`${hours}${tr('u', 'h')} ${mins}m`);
      } else {
        setTimeLeft('0m');
      }
    } else {
      setTimeLeft('');
    }

    // Load active hints for venue
    try {
      const allActiveHints = await base44.entities.Hint.list('-created_date', 100);
      const filteredVenueHints = allActiveHints.filter(h => h.created_date >= nineHoursAgo && h.from_email !== u.email);
      setHints(filteredVenueHints);
    } catch (e) {
      setHints([]);
    }
  } catch (err) {
    console.error("Error loading matches:", err);
  } finally {
    setLoading(false);
    initialLoadedRef.current = true;
    setInitialLoaded(true);
  }
};

  const isPremium = true;

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center" style={{ background: bg }}><div className="w-10 h-10 rounded-full border-4 border-orange-200 border-t-orange-500 animate-spin" /></div>;
  }

  const myLocation = myCheckIn;

  return (
    <div className="fixed inset-y-0 left-1/2 -translate-x-1/2 w-full max-w-md flex flex-col" style={{ background: bg }}>
      {/* Glassmorphic Header styled like SuperMatchesSheet */}
      <div 
        className="flex items-center justify-between px-5 pb-4 flex-shrink-0 z-[100]"
        style={{
          paddingTop: 'max(48px, calc(env(safe-area-inset-top, 0px) + 12px))',
          // Zelfde glazen header als Home en Account
          ...headerGlassStyle(isDark),
        }}
      >
        {/* Titel links met het aantal matches eronder (even hoog als voorheen) */}
        <PageHeaderTitle
          title={myLocation?.venue_name ? `Matches - ${myLocation.venue_name}` : 'Matches'}
          subtitle={`${matches.length} ${matches.length === 1 ? tr('match op je locatie', 'match at your location') : tr('matches op je locatie', 'matches at your location')}`}
          isDark={isDark}
        />
        <NotificationBell isDark={isDark} />
      </div>

      {/* No location locked state */}
      {!myLocation && initialLoaded && !loading && (
        <div className="flex-1 flex flex-col items-center justify-center p-4 pb-20">
          <div 
            className="w-full max-w-sm p-6 rounded-[28px] text-center flex flex-col items-center border shadow-2xl transition-all"
            style={{
              background: isDark ? 'rgba(14, 15, 25, 0.92)' : 'rgba(255, 255, 255, 0.92)',
              borderColor: isDark ? 'rgba(255, 75, 114, 0.35)' : 'rgba(255, 75, 114, 0.25)',
              boxShadow: isDark 
                ? '0 16px 40px rgba(0, 0, 0, 0.7), 0 0 30px rgba(255, 75, 114, 0.2)' 
                : '0 16px 40px rgba(0, 0, 0, 0.12), 0 0 30px rgba(255, 75, 114, 0.12)',
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
          >
            <h3 className={`text-base font-black tracking-tight mb-1.5 ${isDark ? 'text-white' : 'text-gray-900'}`}>
              {tr('Geen bestemming ingesteld', 'No destination set')}
            </h3>
            <p className={`text-xs font-medium leading-relaxed mb-5 max-w-[250px] ${isDark ? 'text-white/70' : 'text-gray-600'}`}>
              {tr('Stel je bestemming van vandaag in om je matches, hints, chat en kortingen te zien!', 'Set your destination for today to see your matches, hints, chat and discounts!')}
            </p>
            <button
              onClick={() => navigate(createPageUrl('Pinpoint'))}
              className="w-full py-3.5 px-5 rounded-2xl font-black text-xs sm:text-sm text-white shadow-lg active:scale-95 transition-transform text-center"
              style={{
                background: 'linear-gradient(135deg, #FF4B72 0%, #EA3FD3 100%)',
                boxShadow: '0 6px 20px rgba(255, 75, 114, 0.4)',
              }}
            >
              {tr('Ga naar Pinpoint', 'Go to Pinpoint')}
            </button>
          </div>
        </div>
      )}

      {myLocation && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <MatchesSwiper
            profiles={matches.map(m => m.profile)}
            initialLikedIds={initialLikedIds}
            likedMeEmails={likedMeEmails}
            isPremium={true}
            currentUserEmail={user?.email}
            onShowPremium={() => {}}
            isMutual={false}
            isDark={isDark}
            onSendHint={(profile) => setHintingProfile(profile)}
            hasSentToday={hasSentToday}
          />
        </div>
      )}

      {/* Eerste keer met matches: hoe je door profielen gaat */}
      <FirstTimeTip
        id="matches"
        position="bottom"
        isDark={isDark}
        enabled={!!myLocation && matches.length > 0}
        text={tr('Veeg omhoog voor het volgende profiel en opzij voor meer foto\'s. Dubbeltik of tik op Like om iemand te liken.', 'Swipe up for the next profile and sideways for more photos. Double-tap or tap Like to like someone.')}
      />

      {hintingProfile && (
        <SendHintSheet
          user={user}
          myProfile={myProfile}
          myCheckIn={myCheckIn}
          matches={matches.map(m => m.profile)}
          mutualMatches={[]}
          onClose={() => setHintingProfile(null)}
          onSent={() => { loadData(); }}
          isDark={isDark}
          initialProfile={hintingProfile}
          myTodayHint={myTodayHint}
          timeLeft={timeLeft}
          hints={hints}
          loadData={() => loadData()}
        />
      )}
    </div>);

}