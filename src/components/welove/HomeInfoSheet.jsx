import React, { useEffect, useRef, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, AlertCircle, X, Heart, Users, ChevronRight } from 'lucide-react';
import { motion, useMotionValue, useTransform, animate, useDragControls } from 'framer-motion';
import { useTheme } from '@/lib/ThemeContext';
import { isMatch } from '@/lib/matchUtils';
import { calculateDistanceKm, formatDistance } from '@/lib/geoUtils';
import HotspotSection from './HotspotSection';
import { trNow } from '@/lib/LanguageContext';

const GRAD = 'linear-gradient(135deg, #FF4B72 0%, #EA3FD3 100%)';

const SHEET_H = () => Math.round(window.innerHeight * 0.85);
// Set PEEK_VISIBLE to 52% of screen height
const PEEK_VISIBLE = () => Math.round(window.innerHeight * 0.52);
// Collapsed: nav bar height (~88px with safe area) + header handle/title visible (~82px) = 170px total from screen bottom
const COLLAPSED_VISIBLE = () => 170;
const FULL_Y = 0;
const getPeekY = () => SHEET_H() - PEEK_VISIBLE();
const getCollapsedY = () => SHEET_H() - COLLAPSED_VISIBLE();
const getHiddenY = () => SHEET_H() + 40;

export default function HomeInfoSheet({
  highMatches = [],
  myCheckIn = null,
  hotspots = [],
  onVenueClick,
  clubs = [],
  allDestinations = [],
  allProfiles = [],
  myProfile = null,
  myDestination = null,
  onGoHere,
  onEnableLocation,
  onShowPremium,
  onVenueNavigate,
  onCancelGoing,
  userPosition = null,
  referencePosition = null,
  useNearbyFilter = false,
  selectedCity = null,
  onEnableNearby,
  onDisableNearby,
}) {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const isDark = theme !== 'light';
  const PEEK_Y = getPeekY();
  const COLLAPSED_Y = getCollapsedY();
  const HIDDEN_Y = getHiddenY();
  const sheetHeight = SHEET_H();

  const dragControls = useDragControls();
  const [snapState, setSnapState] = useState('peek'); // 'collapsed' | 'peek' | 'full'
  const y = useMotionValue(PEEK_Y);
  const sheetRef = useRef(null);

  // Calculate the #1 venue where the most matching profiles for the current user are going tonight
  const topMatchVenue = useMemo(() => {
    if (!myProfile || !allProfiles.length || !allDestinations.length) return null;

    const matchingProfiles = allProfiles.filter(
      (p) => p.user_email && p.user_email !== myProfile.user_email && isMatch(myProfile, p)
    );
    const matchingEmailSet = new Set(matchingProfiles.map((p) => p.user_email));

    // Filter active destinations for matches
    let matchDests = allDestinations.filter((d) => matchingEmailSet.has(d.user_email));
    if (!matchDests.length) return null;

    // When nearby/city filter is active, filter destinations strictly for that city
    if (useNearbyFilter && selectedCity) {
      const cityQuery = selectedCity.trim().toLowerCase();
      matchDests = matchDests.filter((d) => {
        const club = clubs.find((c) => c.id === d.venue_id || c.name === d.venue_name);
        const destCity = (d.venue_city || club?.city || '').toLowerCase();
        return destCity.length > 0 && (destCity.includes(cityQuery) || cityQuery.includes(destCity));
      });
      if (!matchDests.length) return null;
    }

    const counts = {};
    const metaMap = {};
    matchDests.forEach((d) => {
      const key = d.venue_id || d.venue_name;
      counts[key] = (counts[key] || 0) + 1;
      if (!metaMap[key]) {
        metaMap[key] = {
          venue_id: d.venue_id,
          venue_name: d.venue_name,
          venue_city: d.venue_city,
          profiles: []
        };
      }
      const prof = matchingProfiles.find((p) => p.user_email === d.user_email);
      if (prof) metaMap[key].profiles.push(prof);
    });

    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    if (!sorted.length) return null;

    const [topKey, count] = sorted[0];
    const meta = metaMap[topKey];
    const club = clubs.find((c) => c.id === meta.venue_id || c.name === meta.venue_name);

    return {
      ...meta,
      count,
      city: club?.city || meta.venue_city || '',
      club: club || { id: meta.venue_id, name: meta.venue_name, city: meta.venue_city }
    };
  }, [myProfile, allProfiles, allDestinations, clubs, useNearbyFilter, selectedCity]);

  useEffect(() => {
    const target = snapState === 'full' ? FULL_Y : snapState === 'peek' ? PEEK_Y : COLLAPSED_Y;
    animate(y, target, { type: 'spring', stiffness: 400, damping: 38 });
  }, [snapState, PEEK_Y, COLLAPSED_Y]);

  const handleDragEnd = (_, info) => {
    const velocity = info.velocity.y;
    const currentY = y.get();
    let targetState;

    const midFullPeek = (FULL_Y + PEEK_Y) / 2;
    const midPeekCollapsed = (PEEK_Y + COLLAPSED_Y) / 2;

    if (velocity > 400) {
      // Dragging down fast
      if (currentY < PEEK_Y) {
        targetState = 'peek';
      } else {
        targetState = 'collapsed';
      }
    } else if (velocity < -400) {
      // Dragging up fast
      if (currentY > PEEK_Y) {
        targetState = 'peek';
      } else {
        targetState = 'full';
      }
    } else {
      // Nearest position snap
      if (currentY < midFullPeek) {
        targetState = 'full';
      } else if (currentY < midPeekCollapsed) {
        targetState = 'peek';
      } else {
        targetState = 'collapsed';
      }
    }

    if (targetState === snapState) {
      const target = targetState === 'full' ? FULL_Y : targetState === 'peek' ? PEEK_Y : COLLAPSED_Y;
      animate(y, target, { type: 'spring', stiffness: 400, damping: 38 });
    } else {
      setSnapState(targetState);
    }
  };

  const handleHeaderClick = () => {
    if (snapState === 'collapsed') {
      setSnapState('peek');
    } else if (snapState === 'peek') {
      setSnapState('full');
    } else {
      setSnapState('collapsed');
    }
  };

  const bgOpacity = useTransform(y, [FULL_Y, PEEK_Y, COLLAPSED_Y, HIDDEN_Y], [0.6, 0.05, 0, 0]);

  const cardBg = isDark ? '#1A1A2E' : '#FFFFFF';
  const cardBorder = isDark ? '1.5px solid #FF6B4A' : 'none';
  const cardShadow = isDark ? '0 0 12px rgba(255,107,74,0.3)' : '0 4px 20px rgba(0,0,0,0.08)';
  const plainCardBorder = isDark ? '1px solid rgba(255,255,255,0.06)' : 'none';
  const plainCardShadow = isDark ? 'none' : '0 4px 16px rgba(0,0,0,0.06)';

  // Zelfde kaartstijl als "Beste locaties vandaag": egaal vlak, dunne verlooprand, zachte gloed
  const cardSurface = isDark ? '#15151F' : '#FFFFFF';
  const neutralBorder = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.07)';
  const cardShell = (border, glow) => ({
    outer: {
      background: border,
      boxShadow: isDark ? '0 6px 18px rgba(0,0,0,0.35)' : '0 6px 16px rgba(17,24,39,0.07)',
    },
    inner: { background: cardSurface },
    glow: { background: `radial-gradient(circle, ${glow} 0%, transparent 70%)` },
  });
  const greenShell = cardShell('linear-gradient(135deg, rgba(74,222,128,0.75) 0%, rgba(34,197,94,0.25) 100%)', 'rgba(74,222,128,0.18)');
  const pinkShell = cardShell('linear-gradient(135deg, rgba(255,75,114,0.75) 0%, rgba(234,63,211,0.3) 100%)', 'rgba(234,63,211,0.18)');
  const plainShell = cardShell(neutralBorder, 'rgba(255,75,114,0.10)');
  const orangeShell = cardShell('linear-gradient(135deg, rgba(251,146,60,0.7) 0%, rgba(251,146,60,0.2) 100%)', 'rgba(251,146,60,0.16)');
  const textMain = isDark ? 'text-white' : 'text-gray-900';
  const textSub = isDark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.45)';

  return (
    <>
      {/* Backdrop — only visible when fully open */}
      <motion.div
        className="fixed inset-0 pointer-events-none"
        style={{ zIndex: 140, background: 'rgba(0,0,0,1)', opacity: bgOpacity }}
      />

      <motion.div
        ref={sheetRef}
        drag="y"
        dragControls={dragControls}
        dragListener={false}
        dragConstraints={{ top: FULL_Y, bottom: COLLAPSED_Y }}
        dragElastic={0.05}
        onDragEnd={handleDragEnd}
        style={{
          y,
          position: 'fixed',
          bottom: 0,
          left: '50%',
          translateX: '-50%',
          width: '100%',
          maxWidth: 448,
          zIndex: 150,
          touchAction: 'none',
        }}
      >
        {/* Verlengstuk onder de sheet in dezelfde kleur: veeg je de sheet ver omhoog, dan zie
            je onderaan nooit meer de kaart erdoorheen (zoals bij Google Maps) */}
        <div
          aria-hidden
          className="absolute left-0 right-0 pointer-events-none"
          style={{ top: '100%', height: '100vh', background: isDark ? '#111118' : '#FFFFFF', marginTop: -1 }}
        />
        <div
          className="flex flex-col overflow-hidden"
          style={{
            // Iets lichter dan de pagina zodat de sheet boven de kaart "ligt", zonder harde rand
            background: isDark ? '#111118' : '#FFFFFF',
            borderRadius: '24px 24px 0 0',
            boxShadow: isDark
              ? '0 -8px 32px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.08)'
              : '0 -8px 28px rgba(17,24,39,0.14), inset 0 1px 0 rgba(255,255,255,1)',
            height: sheetHeight,
          }}
        >
          {/* Greep en kop (links uitgelijnd, zoals een professionele kaart-app) */}
          <div
            className="flex flex-col pt-2.5 pb-3 px-5 cursor-grab active:cursor-grabbing select-none flex-shrink-0"
            onPointerDown={(e) => dragControls.start(e)}
            onClick={handleHeaderClick}
          >
            <div className="self-center w-9 h-[5px] rounded-full mb-3" style={{ background: isDark ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.16)' }} />
            <h3 className={`font-extrabold text-[19px] leading-tight tracking-tight ${textMain}`}>Verken Hotspots & Matches</h3>
          </div>
          {/* Dunne scheidingslijn onder de kop */}
          <div className="h-px mx-5 mb-4 flex-shrink-0" style={{ background: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)' }} />

          {/* Full content without internal scrolling.
              Ook hier kun je de sheet omhoog/omlaag vegen, behalve over de rij met locatiekaartjes
              ("Beste locaties vanavond"): die rij houdt het vegen zelf tegen, zodat je daar
              alleen naar links/rechts door de kaartjes kunt vegen. */}
          <div
            className="flex-1 overflow-hidden px-5 space-y-4"
            onPointerDown={(e) => dragControls.start(e)}
          >
            {/* Active Checkin CTA or Destination Banner */}
            {myCheckIn ? (
              <div className="rounded-[20px] p-[1.5px]" style={greenShell.outer}>
              <div className="relative rounded-[18.5px] px-4 py-3.5 flex items-center justify-between overflow-hidden" style={greenShell.inner}>
                <div className="relative flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(74,222,128,0.15)' }}>
                    <MapPin className="w-5 h-5 text-green-400" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-black uppercase tracking-wider text-green-500 mb-0.5">{trNow('Live ingecheckt', 'Checked in live')}</p>
                    <p className={`text-[15px] font-black leading-tight truncate ${textMain}`}>{myCheckIn.venue_name}</p>
                  </div>
                </div>
                <div className="relative w-2.5 h-2.5 rounded-full bg-green-400 animate-pulse flex-shrink-0" />
              </div>
              </div>
            ) : myDestination ? (
              <div className="rounded-[20px] p-[1.5px]" style={greenShell.outer}>
              <div className="relative rounded-[18.5px] px-4 py-3.5 flex items-center justify-between overflow-hidden" style={greenShell.inner}>
                <div className="relative flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: isDark ? 'rgba(34,197,94,0.15)' : 'rgba(34,197,94,0.1)' }}>
                    <MapPin className="w-5 h-5 text-green-500" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-black uppercase tracking-wider text-green-500 mb-0.5">{trNow('Je gaat naar', "You're going to")}</p>
                    <h3 className={`font-black text-[15px] leading-tight truncate ${textMain}`}>
                      {myDestination.venue_name}
                    </h3>
                  </div>
                </div>
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onCancelGoing) onCancelGoing();
                  }}
                  className="w-8 h-8 rounded-full flex items-center justify-center transition-colors"
                  style={{ 
                    background: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)',
                    color: isDark ? '#4ade80' : '#15803d'
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.1)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              </div>
            ) : (
              <div className="rounded-[20px] p-[1.5px]" style={orangeShell.outer}>
              <div className="relative rounded-[18.5px] p-3 px-4 flex items-center justify-between gap-3 overflow-hidden" style={orangeShell.inner}>
                <div className="relative flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(249,115,22,0.2)' }}>
                    <AlertCircle className="w-4.5 h-4.5 text-orange-400" />
                  </div>
                  <div className="min-w-0">
                    <h3 className={`font-bold text-xs ${textMain}`}>📍 {trNow('Vind je match vandaag', 'Find your match today')}</h3>
                    <p className="text-[11px] font-medium truncate mt-0.5" style={{ color: textSub }}>{trNow('Kies een bestemming om matches te ontdekken', 'Pick a destination to discover matches')}</p>
                  </div>
                </div>
              </div>
              </div>
            )}

            {/* Hotspots - Beste locaties vanavond */}
            <HotspotSection
              hotspots={hotspots}
              userPosition={useNearbyFilter ? userPosition : null}
              isPremium={true}
              onHotspotClick={(hotspot) => {
                if (onVenueClick) {
                  onVenueClick(hotspot);
                }
              }}
            />

            {/* Top Match-Locatie vanavond (Compact & strak) */}
            {topMatchVenue ? (
              <button 
                onClick={() => {
                  if (onVenueClick) {
                    onVenueClick({
                      venue_id: topMatchVenue.venue_id,
                      venue_name: topMatchVenue.venue_name,
                      venue_city: topMatchVenue.venue_city || topMatchVenue.city,
                      city: topMatchVenue.city || topMatchVenue.venue_city,
                      count: topMatchVenue.count
                    });
                  }
                }}
                className="w-full block rounded-[20px] p-[1.5px] text-left transition-transform active:scale-[0.98]"
                style={pinkShell.outer}
              >
              <div className="relative rounded-[18.5px] p-3.5 px-4 flex items-center justify-between overflow-hidden" style={pinkShell.inner}>
                <div className="relative flex items-center gap-3 min-w-0 flex-1 pr-2">
                  <div 
                    className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                    style={{ background: isDark ? 'rgba(255, 75, 114, 0.22)' : 'rgba(255, 75, 114, 0.12)' }}
                  >
                    <Heart className="w-5 h-5 fill-pink-500 text-pink-500" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider text-pink-500 mb-0.5 truncate">
                      {trNow('Jouw beste locatie', 'Your best location')}
                    </p>
                    <h3 className={`font-black text-[15px] sm:text-base leading-tight truncate ${textMain}`}>
                      {topMatchVenue.venue_name}
                    </h3>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      {topMatchVenue.city && (
                        <p className="text-[11px] font-bold text-pink-500/80 truncate flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-pink-500" />
                          <span>{topMatchVenue.city}</span>
                        </p>
                      )}
                      {(() => {
                        if (!useNearbyFilter) return null;
                        const ref = userPosition || referencePosition;
                        const clubLat = topMatchVenue.club?.lat;
                        const clubLng = topMatchVenue.club?.lng;
                        const dist = ref && clubLat && clubLng ? calculateDistanceKm(ref[0], ref[1], clubLat, clubLng) : null;
                        const dLabel = dist != null ? formatDistance(dist) : null;
                        return dLabel ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1" style={{ background: isDark ? 'rgba(59,130,246,0.2)' : 'rgba(59,130,246,0.12)', color: '#3B82F6' }}>
                            <MapPin className="w-2.5 h-2.5" />
                            {dLabel}
                          </span>
                        ) : null;
                      })()}
                    </div>
                  </div>
                </div>

                <div className="relative flex items-center gap-2 flex-shrink-0">
                  <div
                    className="px-2.5 py-1 rounded-full text-[11.5px] sm:text-xs font-black text-white shadow-sm flex items-center gap-1"
                    style={{ background: GRAD }}
                  >
                    <Users className="w-3 h-3" />
                    <span>{topMatchVenue.count} {topMatchVenue.count === 1 ? 'match' : 'matches'}</span>
                  </div>
                  <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center ${isDark ? 'bg-white/10 text-white' : 'bg-gray-100 text-gray-700'}`}>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </div>
              </div>
              </button>
            ) : (
              <div className="rounded-[20px] p-[1.5px]" style={plainShell.outer}>
              <div
                className="relative rounded-[18.5px] p-3 px-4 flex items-center gap-3 overflow-hidden"
                style={plainShell.inner}
              >
                <div
                  className="relative w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ background: isDark ? 'rgba(255, 75, 114, 0.15)' : 'rgba(255, 75, 114, 0.10)' }}
                >
                  <Heart className="w-4 h-4 text-pink-500" />
                </div>
                <div className="relative min-w-0">
                  <h4 className={`font-bold text-xs ${textMain}`}>{trNow('Jouw beste locatie', 'Your best location')}</h4>
                  <p className="text-[11px] font-medium truncate mt-0.5" style={{ color: textSub }}>
                    {trNow('Zodra matches kiezen zie je hier direct de populairste venue', 'As soon as matches choose, you will see the most popular venue here')}
                  </p>
                </div>
              </div>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </>
  );
}

