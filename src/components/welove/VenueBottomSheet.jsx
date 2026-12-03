import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, CheckCircle2, Navigation, Users, XCircle, Copy, Heart } from 'lucide-react';
import { motion, useMotionValue, useTransform, animate, useDragControls } from 'framer-motion';
import { useTheme } from '@/lib/ThemeContext';
import { toast } from 'sonner';
import { trNow } from '@/lib/LanguageContext';

const GRAD = 'linear-gradient(135deg, #FF4B72 0%, #EA3FD3 100%)';

// Snap positions — translateY relative to the sheet's bottom anchor (80px above nav)
// FULL_Y = 0 → sheet fully open
// PEEK_Y = sheet half-open (only header + CTA visible)
// HIDDEN_Y = sheet off-screen below
// The sheet has a fixed height of SHEET_H.
// translateY=0 → fully visible (full open)
// translateY=PEEK_Y → only top PEEK_VISIBLE px visible
// translateY=SHEET_H → fully hidden below
const SHEET_H = () => Math.round(window.innerHeight * 0.85);
const PEEK_VISIBLE = () => Math.round(window.innerHeight * 0.38); // ~3/8 screen
const FULL_Y = 0;
const getPeekY = () => SHEET_H() - PEEK_VISIBLE();
const getHiddenY = () => SHEET_H() + 40;

export default function VenueBottomSheet({
  venue,
  snapState,          // 'hidden' | 'peek' | 'full'
  onSnapChange,       // (newSnap) => void
  onClose,
  onGoHere,
  onCancelGoing,
  isGoing,
  isCheckedIn = false,
  goingCount = 0,
  matchGoingCount = 0,
  matchGoingProfiles = [],
  matchPotential = 0,
  onShowPremium,
  isPremium = false,
  currentUserEmail,
  onVenueNavigate,
  userPosition = null,
  referencePosition = null,
}) {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const isDark = theme !== 'light';
  const PEEK_Y = getPeekY();
  const HIDDEN_Y = getHiddenY();
  const sheetHeight = SHEET_H();

  const dragControls = useDragControls();
  const y = useMotionValue(HIDDEN_Y);
  const sheetRef = useRef(null);

  // Sync motion value when snapState or venue changes
  useEffect(() => {
    const target =
      snapState === 'full'
        ? FULL_Y
        : snapState === 'peek'
        ? PEEK_Y
        : HIDDEN_Y;
    animate(y, target, { type: 'spring', stiffness: 400, damping: 38 });
  }, [snapState, venue]);



  const handleGoHere = async (v) => {
    await onGoHere(v);
  };

  const handleCopyVenue = () => {
    const textToCopy = venue.city ? `${venue.name}, ${venue.city}` : venue.name;
    navigator.clipboard.writeText(textToCopy)
      .then(() => {
        toast.success(trNow('Locatie gekopieerd! 📋', 'Location copied! 📋'));
      })
      .catch((err) => {
        toast.error(trNow('Kopiëren mislukt.', 'Copy failed.'));
        console.error('Copy failed: ', err);
      });
  };

  const handleDragEnd = (_, info) => {
    const velocity = info.velocity.y;
    const currentY = y.get();
    let targetState;

    // Calculate midpoint between full and peek states
    const midFullPeek = PEEK_Y / 2;

    if (velocity > 300) {
      // Dragging down quickly
      targetState = 'peek';
    } else if (velocity < -300) {
      // Dragging up quickly
      targetState = 'full';
    } else {
      // Snapping to the closest state
      if (currentY < midFullPeek) {
        targetState = 'full';
      } else {
        targetState = 'peek';
      }
    }

    if (targetState === snapState) {
      const target = targetState === 'full' ? FULL_Y : PEEK_Y;
      animate(y, target, { type: 'spring', stiffness: 400, damping: 38 });
    } else {
      onSnapChange(targetState);
    }
  };

  const bgOpacity = useTransform(
    y,
    [FULL_Y, PEEK_Y, HIDDEN_Y],
    [0.75, 0.15, 0]
  );

  if (!venue) return null;

  // Zelfde kaartstijl als "Beste locaties vandaag"
  const CARD_TONES = {
    green: { border: ['rgba(74,222,128,0.8)', 'rgba(34,197,94,0.3)'], tint: isDark ? ['rgba(74,222,128,0.16)', 'rgba(34,197,94,0.05)'] : ['rgba(74,222,128,0.12)', 'rgba(34,197,94,0.03)'] },
    red: { border: ['rgba(248,113,113,0.75)', 'rgba(239,68,68,0.3)'], tint: isDark ? ['rgba(248,113,113,0.14)', 'rgba(239,68,68,0.04)'] : ['rgba(248,113,113,0.1)', 'rgba(239,68,68,0.03)'] },
    pink: { border: ['rgba(255,75,114,0.8)', 'rgba(234,63,211,0.45)'], tint: isDark ? ['rgba(255,75,114,0.18)', 'rgba(234,63,211,0.08)'] : ['rgba(255,75,114,0.1)', 'rgba(234,63,211,0.05)'] },
  };
  const cardBorder = (tone) => `linear-gradient(135deg, ${CARD_TONES[tone].border[0]} 0%, ${CARD_TONES[tone].border[1]} 100%)`;
  const cardSurface = (tone) => `linear-gradient(150deg, ${CARD_TONES[tone].tint[0]}, ${CARD_TONES[tone].tint[1]} 55%, transparent 100%), ${isDark ? '#15151F' : '#FFFFFF'}`;

  return (
    <>
      {/* Backdrop — only visible when fully open */}
      <motion.div
        className="fixed inset-0 pointer-events-none"
        style={{ zIndex: 1990, background: 'rgba(0,0,0,1)', opacity: bgOpacity }}
      />

      <motion.div
        ref={sheetRef}
        drag="y"
        dragControls={dragControls}
        dragListener={false}
        dragConstraints={{ top: FULL_Y, bottom: PEEK_Y }}
        dragElastic={0.08}
        onDragEnd={handleDragEnd}
        style={{
          y,
          position: 'fixed',
          bottom: 0,
          left: '50%',
          translateX: '-50%',
          width: '100%',
          maxWidth: 448,
          zIndex: 2000,
          touchAction: 'none',
          paddingBottom: 0,
        }}
      >
        {/* Verlengstuk onder de sheet: nooit de kaart onderaan zien als je ver omhoog veegt */}
        <div
          aria-hidden
          className="absolute left-0 right-0 pointer-events-none"
          style={{ top: '100%', height: '100vh', background: isDark ? '#111118' : '#FFFFFF', marginTop: -1 }}
        />
        <div
          className="flex flex-col overflow-hidden"
          style={{
            // Zelfde professionele sheet-stijl als "Verken Hotspots & Matches"
            background: isDark ? '#111118' : '#FFFFFF',
            borderRadius: '24px 24px 0 0',
            boxShadow: isDark
              ? '0 -8px 32px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.08)'
              : '0 -8px 28px rgba(17,24,39,0.14), inset 0 1px 0 rgba(255,255,255,1)',
            height: sheetHeight,
          }}
        >
          {/* ── Drag handle + header (always visible in peek) ── */}
          <div
            className="w-full flex flex-col items-center pt-3 pb-3 cursor-pointer select-none flex-shrink-0 transition-colors hover:bg-black/5 dark:hover:bg-white/5"
            onPointerDown={(e) => dragControls.start(e)}
            onClick={() => {
              if (snapState === 'peek') onSnapChange('full');
              else onSnapChange('peek');
            }}
          >
            <div className="w-9 h-[5px] rounded-full mb-3" style={{ background: isDark ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.16)' }} />

            <div className="w-full px-5 pb-1 flex items-center justify-between">
              <div className="flex-1 min-w-0 pr-2">
                <p className="font-black text-xl truncate drop-shadow" style={{ color: isDark ? '#FFFFFF' : '#111827' }}>{venue.name}</p>
                <div className="flex items-center gap-2 overflow-hidden mt-1 h-5 opacity-100 flex-wrap">
                  <p className="text-sm font-medium truncate" style={{ color: isDark ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.55)' }}>
                    {venue.city || 'Utrecht, NL'}
                  </p>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full flex-shrink-0" style={{ background: 'rgba(255,107,74,0.15)', color: '#FF6B4A' }}>
                    {matchGoingCount} matches gaan
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => { e.stopPropagation(); handleCopyVenue(); }}
                  className="flex items-center justify-center w-9 h-9 rounded-full transition-transform active:scale-90"
                  style={{ background: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.07)', border: isDark ? '1px solid rgba(255,255,255,0.15)' : '1px solid rgba(0,0,0,0.1)' }}
                  title={trNow('Locatie kopiëren', 'Copy location')}
                >
                  <Copy className="w-4 h-4" style={{ color: isDark ? '#FFFFFF' : '#555555' }} />
                </button>
                <button
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => { e.stopPropagation(); onClose(); }}
                  className="flex items-center justify-center w-9 h-9 rounded-full transition-transform active:scale-90"
                  style={{ background: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.07)', border: isDark ? '1px solid rgba(255,255,255,0.15)' : '1px solid rgba(0,0,0,0.1)' }}
                >
                  <X className="w-4.5 h-4.5" style={{ color: isDark ? '#FFFFFF' : '#555555' }} />
                </button>
              </div>
            </div>
          </div>

          {/* ── Content without internal scrolling ── */}
          <div className="flex-1 overflow-hidden px-5 pb-6 space-y-4">
            {/* Kaartstijl zoals "Beste locaties vandaag": dunne verlooprand + zachte kleurtint over het vlak */}

            {/* CTA */}
            {isCheckedIn ? (
              <div className="flex items-center gap-2">
                <div className="flex-1 rounded-[18px] p-[1.5px]" style={{ background: cardBorder('green') }}>
                <div
                  className="py-[14.5px] rounded-[16.5px] flex items-center justify-center gap-2"
                  style={{ background: cardSurface('green') }}
                >
                  <CheckCircle2 className="w-5 h-5 text-green-400" />
                  <span className="text-sm font-bold text-green-400">{trNow('Je bent hier live ingecheckt!', 'You are checked in here live!')}</span>
                </div>
                </div>
                {onCancelGoing && (
                  <button
                    onClick={onCancelGoing}
                    className="w-12 h-12 rounded-[18px] p-[1.5px] flex-shrink-0 active:scale-95 transition-transform"
                    style={{ background: cardBorder('red') }}
                  >
                    <span className="w-full h-full rounded-[16.5px] flex items-center justify-center" style={{ background: cardSurface('red') }}>
                      <XCircle className="w-5 h-5 text-red-400" />
                    </span>
                  </button>
                )}
              </div>
            ) : isGoing ? (
              <div className="flex items-center gap-2">
                <div className="flex-1 rounded-[18px] p-[1.5px]" style={{ background: cardBorder('green') }}>
                <div
                  className="py-[14.5px] rounded-[16.5px] flex items-center justify-center gap-2"
                  style={{ background: cardSurface('green') }}
                >
                  <CheckCircle2 className="w-5 h-5 text-green-400" />
                  <span className="text-sm font-bold text-green-400">{trNow('Je gaat hier vandaag naartoe!', 'You are going here today!')}</span>
                </div>
                </div>
                {onCancelGoing && (
                  <button
                    onClick={onCancelGoing}
                    className="w-12 h-12 rounded-[18px] p-[1.5px] flex-shrink-0 active:scale-95 transition-transform"
                    style={{ background: cardBorder('red') }}
                  >
                    <span className="w-full h-full rounded-[16.5px] flex items-center justify-center" style={{ background: cardSurface('red') }}>
                      <XCircle className="w-5 h-5 text-red-400" />
                    </span>
                  </button>
                )}
              </div>
            ) : (
              <button
                onClick={() => handleGoHere(venue)}
                className="w-full py-4 rounded-[18px] text-white text-sm font-bold flex items-center justify-center gap-2"
                style={{ background: GRAD, boxShadow: '0 8px 24px rgba(255,107,74,0.4)' }}
              >
                <Navigation className="w-4 h-4" />
                {trNow(`Ik ga ook naar ${venue.name}`, `I'm going to ${venue.name} too`)}
              </button>
            )}

            {/* Match info card */}
            <div className="rounded-[20px] p-[1.5px]" style={{ background: cardBorder('pink') }}>
            <div
              className="rounded-[18.5px] px-4 py-4"
              style={{ background: cardSurface('pink') }}
            >
              <div className="flex items-center gap-3">
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center text-white font-black text-lg flex-shrink-0"
                  style={{ background: GRAD, boxShadow: '0 4px 14px rgba(255,107,74,0.4)' }}
                >
                  {matchGoingCount}
                </div>
                <p className="text-sm font-bold leading-snug" style={{ color: isDark ? 'rgba(255,255,255,0.9)' : '#111827' }}>
                  {matchGoingCount === 0
                    ? trNow('Er gaan 0 van jouw matches naar deze locatie', 'None of your matches are going to this location')
                    : matchGoingCount === 1
                    ? trNow('Er gaat 1 van jouw matches naar deze locatie', '1 of your matches is going to this location')
                    : trNow(`Er gaan ${matchGoingCount} van jouw matches naar deze locatie`, `${matchGoingCount} of your matches are going to this location`)}
                </p>
              </div>

              {matchPotential > 0 && (
                <div className="mt-3">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-xs font-semibold" style={{ color: isDark ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.5)' }}>Match potentieel</p>
                    <p className="text-xs font-black" style={{ color: isDark ? '#FFFFFF' : '#111827' }}>{matchPotential}%</p>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden" style={{ background: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)' }}>
                    <div className="h-full rounded-full transition-all duration-700" style={{ width: `${matchPotential}%`, background: GRAD }} />
                  </div>
                </div>
              )}

              {goingCount > 0 && (
                 <div className="mt-3 flex items-center gap-2">
                   <Users className="w-3.5 h-3.5" style={{ color: isDark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.35)' }} />
                   <p className="text-xs" style={{ color: isDark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.45)' }}>{goingCount} {goingCount === 1 ? trNow('persoon gaat', 'person is going') : trNow('personen gaan', 'people are going')} {trNow('vandaag in totaal', 'today in total')}</p>
                 </div>
               )}

               {/* Match CTA button — if user is going or checked in */}
                {(isGoing || isCheckedIn) && (
                  <div className="mt-4 pt-3" style={{ borderTop: isDark ? '1px solid rgba(255,255,255,0.08)' : '1px solid rgba(0,0,0,0.07)' }}>
                    <button
                      onClick={() => { navigate('/Matches'); onClose(); }}
                      className="w-full py-3.5 px-5 rounded-[18px] text-white text-sm font-black flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-transform"
                      style={{
                        background: 'linear-gradient(135deg, #FF4B72 0%, #EA3FD3 100%)',
                        boxShadow: '0 6px 20px rgba(255, 75, 114, 0.35)',
                      }}
                    >
                      <Heart className="w-4 h-4 fill-white text-white" />
                      <span>Bekijk matches {matchGoingCount > 0 ? `(${matchGoingCount})` : ''}</span>
                    </button>
                  </div>
                )}
              </div>
              </div>
          </div>
        </div>
      </motion.div>
    </>
  );
}