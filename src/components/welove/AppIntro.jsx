import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MapPin, Home as HomeIcon, Heart, User, X, ChevronUp, MessageCircle, Eye, Flame, Lightbulb, Crown, Camera,
  Music, Martini, Umbrella, Building2, Coffee, PartyPopper, Check, Search, Navigation, ChevronRight, Plus, Users, CheckCircle2,
} from 'lucide-react';
import { trNow } from '@/lib/LanguageContext';
import { useTheme } from '@/lib/ThemeContext';
import { createPageUrl } from '@/utils';
import { R_PATH } from './RometyLogo';

// De R uit het Romety-logo als icoon (wit), zelfde grootte als de andere icoontjes
function RIcon({ className = '' }) {
  return (
    <svg viewBox="-10 -10 212 260" className={className} fill="currentColor" aria-hidden="true">
      <path d={R_PATH} />
    </svg>
  );
}

/**
 * Rondleiding langs de echte pagina's: Pinpoint → Home → Matches → Account.
 * Bij elke stap ga je naar die pagina; onderin staat een kaartje met uitleg.
 * Bij Matches speelt een voorbeeldprofiel af hoe je scrolt en liket.
 *
 * - Eén keer na de onboarding, daarna niet meer.
 * - Opnieuw te starten via Account ("Hoe werkt Romety?") met openAppIntro().
 * - De stap wordt onthouden, zodat de tour doorloopt als de pagina wisselt.
 */
const SEEN_KEY = 'romety_intro_seen';
const STEP_KEY = 'romety_tour_step';
const OPEN_EVENT = 'romety_open_intro';

export function hasSeenIntro() {
  try { return localStorage.getItem(SEEN_KEY) === '1'; } catch (e) { return true; }
}
function getTourStep() {
  try {
    const v = sessionStorage.getItem(STEP_KEY);
    return v == null ? null : Number(v);
  } catch (e) { return null; }
}
function setTourStep(step) {
  try {
    if (step == null) sessionStorage.removeItem(STEP_KEY);
    else sessionStorage.setItem(STEP_KEY, String(step));
  } catch (e) { /* niet erg */ }
}
function markIntroSeen() {
  try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) { /* niet erg */ }
  try { window.dispatchEvent(new CustomEvent('romety_intro_closed')); } catch (e) { /* niet erg */ }
}
export function openAppIntro() {
  setTourStep(0);
  try { window.dispatchEvent(new CustomEvent(OPEN_EVENT)); } catch (e) { /* niet erg */ }
}

const GRAD = 'linear-gradient(135deg, #FF4B72 0%, #EA3FD3 100%)';

const getSteps = () => [
  {
    page: 'Pinpoint',
    icon: RIcon,
    demo: 'places',
    title: trNow('Welkom bij Romety!', 'Welcome to Romety!'),
    text: trNow(
      'Zin om iemand te ontmoeten? Romety laat zien wie er naar dezelfde plek gaat als jij: een club of bar, maar ook de stad, het strand of een festival. Overal waar mensen zijn. We lopen even samen door de app.',
      'Want to meet someone? Romety shows who is going to the same place as you: a club or bar, but also the city, the beach or a festival. Anywhere people are. Let\'s walk through the app.'
    ),
  },
  {
    page: 'Pinpoint',
    icon: MapPin,
    demo: 'pinpoint',
    title: trNow('Pinpoint: kies je plek', 'Pinpoint: pick your spot'),
    text: trNow(
      'Op de kaart zie je plekken in de buurt. Tik op een plek of zoek er een, kies "Ik ga hierheen" en zie wie er ook gaat.',
      'The map shows places nearby. Tap or search a place, choose "I\'m going here" and see who else is going.'
    ),
  },
  {
    page: 'Home',
    icon: HomeIcon,
    demo: 'home',
    title: trNow('Home: alles op één plek', 'Home: everything in one place'),
    text: trNow(
      'Op Home staan zes knoppen. Hierboven zie je per knop wat je daar vindt.',
      'Home has six buttons. Above you see what each one shows you.'
    ),
  },
  {
    page: 'Matches',
    icon: Heart,
    demo: 'matches',
    title: trNow('Matches: wie gaat er ook?', 'Matches: who else is going?'),
    text: trNow(
      'Veeg omhoog voor het volgende profiel en opzij voor meer foto\'s. Dubbeltik of tik op Like om iemand te liken. Liken jullie elkaar allebei? Dan is het een Supermatch!',
      'Swipe up for the next profile and sideways for more photos. Double-tap or tap Like. Do you both like each other? It\'s a Supermatch!'
    ),
  },
  {
    page: 'Account',
    icon: User,
    title: trNow('Account: jouw profiel', 'Account: your profile'),
    text: trNow(
      'Pas je foto\'s, gegevens en voorkeuren aan, bekijk hoe anderen je zien met Voorbeeld, en vind hier de instellingen en hulp.',
      'Edit your photos, details and preferences, see how others see you with Preview, and find settings and help here.'
    ),
  },
];

// Foto's van de testprofielen (man en vrouw door elkaar)
const DEMO_PEOPLE = [
  { age: 21, photo: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=400&auto=format&fit=crop&q=70' },
  { age: 23, photo: 'https://images.unsplash.com/photo-1488161628813-04466f872be2?w=400&auto=format&fit=crop&q=70' },
  { age: 24, photo: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=70' },
  { age: 21, photo: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=400&auto=format&fit=crop&q=70' },
  { age: 25, photo: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&auto=format&fit=crop&q=70' },
  { age: 29, photo: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=400&auto=format&fit=crop&q=70' },
];

// Loopt steeds door een aantal fases (voor de voorbeeldanimaties)
function usePhase(count, ms) {
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setPhase((p) => (p + 1) % count), ms);
    return () => clearInterval(t);
  }, [count, ms]);
  return [phase, setPhase];
}

// Klein label rechtsboven: welk gebaar je ziet
function GestureLabel({ children }) {
  return (
    <div className="absolute top-2 right-2 z-20 px-2 py-0.5 rounded-full text-[10px] font-black text-white" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }}>
      {children}
    </div>
  );
}

// Welkom: Romety werkt op elke plek waar mensen zijn
function PlacesDemo({ isDark }) {
  const places = [
    { icon: Music, nl: 'Club', en: 'Club' },
    { icon: Martini, nl: 'Bar', en: 'Bar' },
    { icon: Umbrella, nl: 'Strand', en: 'Beach' },
    { icon: Building2, nl: 'Stad', en: 'City' },
    { icon: Coffee, nl: 'Café', en: 'Café' },
    { icon: PartyPopper, nl: 'Festival', en: 'Festival' },
  ];
  const [active] = usePhase(places.length, 900);
  return (
    <div className="flex flex-wrap justify-center gap-1.5 mb-4">
      {places.map((p, i) => {
        const on = i === active;
        const PIcon = p.icon;
        return (
          <motion.span
            key={p.nl}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold"
            animate={{ scale: on ? 1.08 : 1 }}
            transition={{ type: 'spring', stiffness: 400, damping: 22 }}
            style={{
              color: on ? '#FFFFFF' : (isDark ? 'rgba(255,255,255,0.75)' : 'rgba(17,24,39,0.7)'),
              background: on ? GRAD : (isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.05)'),
              boxShadow: on ? '0 6px 16px rgba(255,75,114,0.45)' : 'none',
            }}
          >
            <PIcon className="w-3.5 h-3.5" />
            {trNow(p.nl, p.en)}
          </motion.span>
        );
      })}
    </div>
  );
}

// Kaart in Romety-stijl: dunne verlooprand en een zachte kleurtint over het vlak (zoals in de app)
const DEMO_TONES = {
  pink: { border: ['rgba(255,75,114,0.8)', 'rgba(234,63,211,0.45)'], tint: [['rgba(255,75,114,0.18)', 'rgba(234,63,211,0.08)'], ['rgba(255,75,114,0.1)', 'rgba(234,63,211,0.05)']] },
  gold: { border: ['#FFD45C', '#FF4B72', '#EA3FD3'], tint: [['rgba(242,176,30,0.20)', 'rgba(255,75,114,0.12)'], ['rgba(242,176,30,0.16)', 'rgba(255,75,114,0.08)']] },
  green: { border: ['rgba(74,222,128,0.8)', 'rgba(34,197,94,0.3)'], tint: [['rgba(74,222,128,0.16)', 'rgba(34,197,94,0.05)'], ['rgba(74,222,128,0.12)', 'rgba(34,197,94,0.03)']] },
  magenta: { border: ['rgba(234,63,211,0.6)', 'rgba(255,75,114,0.25)'], tint: [['rgba(234,63,211,0.14)', 'rgba(255,75,114,0.06)'], ['rgba(234,63,211,0.08)', 'rgba(255,75,114,0.04)']] },
};
function demoBorder(tone) {
  const b = DEMO_TONES[tone].border;
  return `linear-gradient(135deg, ${b.map((c, i) => `${c} ${Math.round((i / (b.length - 1)) * 100)}%`).join(', ')})`;
}
function demoSurface(tone, isDark) {
  const [a, b] = DEMO_TONES[tone].tint[isDark ? 0 : 1];
  return `linear-gradient(150deg, ${a}, ${b} 55%, transparent 100%), ${isDark ? '#15151F' : '#FFFFFF'}`;
}
function DemoCard({ tone = 'pink', isDark, radius = 14, className = '', innerClassName = '', style, children, ...rest }) {
  return (
    <motion.div className={className} style={{ borderRadius: radius, padding: 1.5, background: demoBorder(tone), ...style }} {...rest}>
      <div className={innerClassName} style={{ borderRadius: radius - 1.5, background: demoSurface(tone, isDark), height: '100%' }}>
        {children}
      </div>
    </motion.div>
  );
}

// Pinpoint: kies een plek uit de lijst onderin of zoek er een, en tik op "Ik ga ook naar ..."
function PinpointDemo({ isDark }) {
  const [phase] = usePhase(10, 1500);
  const viaSearch = phase >= 5; // eerst via de lijst, daarna via zoeken
  const p = phase % 5; // 0 lijst/typen, 1 tik op plek, 2 kaart zoekt de plek, 3 plek bekijken, 4 ik ga ook
  const venue = viaSearch
    ? { name: 'Grote Markt', city: 'Groningen', icon: Building2, color: '#3B82F6', x: '32%', y: '31%', matches: 2 }
    : { name: 'Scheveningen', city: 'Den Haag', icon: Umbrella, color: '#FF4B72', x: '72%', y: '31%', matches: 3 };
  const list = [
    { name: 'Scheveningen', city: 'Den Haag', count: 14 },
    { name: 'Club Escape', city: 'Amsterdam', count: 9 },
  ];
  const mapBg = isDark ? '#141824' : '#E9EDF3';
  const street = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)';
  const sheetBg = isDark ? '#111118' : '#FFFFFF';
  const textMain = isDark ? '#FFFFFF' : '#111827';
  const textSub = isDark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.55)';
  const handle = isDark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.15)';
  const VIcon = venue.icon;
  // Kaart zoomt in op de gekozen plek (de plek blijft op zijn plek staan, de rest schuift weg)
  const ZOOM = 1.8;
  const zoomed = p >= 2;
  const zoomX = (parseFloat(venue.x) - 50) * (1 - ZOOM);
  const zoomY = (parseFloat(venue.y) - 50) * (1 - ZOOM);
  const sheetStyle = { background: sheetBg, borderTopLeftRadius: 18, borderTopRightRadius: 18, boxShadow: '0 -8px 24px rgba(0,0,0,0.35)' };

  return (
    <div className="mb-4">
    <div className="relative mx-auto w-full max-w-[300px] h-[222px] rounded-[20px] overflow-hidden"
      style={{ background: mapBg, boxShadow: '0 12px 30px rgba(0,0,0,0.35)', border: `2px solid ${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)'}` }}>
      {/* Simpele kaart (zoomt in zodra je een plek kiest) */}
      <motion.div
        className="absolute inset-0"
        animate={{ scale: zoomed ? ZOOM : 1, x: zoomed ? `${zoomX}%` : '0%', y: zoomed ? `${zoomY}%` : '0%' }}
        transition={{ type: 'spring', stiffness: 90, damping: 20 }}
      >
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 300 222" preserveAspectRatio="none">
        <path d="M0 80 L300 60" stroke={street} strokeWidth="8" />
        <path d="M0 150 L210 130 L300 140" stroke={street} strokeWidth="6" />
        <path d="M90 0 L120 222" stroke={street} strokeWidth="7" />
        <path d="M190 0 L170 222" stroke={street} strokeWidth="5" />
        <path d="M250 222 Q262 130 300 105 L300 222 Z" fill={isDark ? 'rgba(59,130,246,0.22)' : 'rgba(59,130,246,0.18)'} />
      </svg>
      </motion.div>

      {/* Zoekpulse: de kaart vindt de plek */}
      <AnimatePresence>
        {p === 2 && (
          <motion.span
            key={`pulse-${venue.name}`}
            className="absolute z-10 w-8 h-8 -ml-4 -mt-4 rounded-full pointer-events-none"
            style={{ left: venue.x, top: venue.y, border: '2px solid #FF4B72' }}
            initial={{ scale: 1, opacity: 0.9 }}
            animate={{ scale: 3.2, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.1, ease: 'easeOut', repeat: 1 }}
          />
        )}
      </AnimatePresence>

      {/* Gekozen plek valt op de kaart */}
      <AnimatePresence>
        {p >= 2 && (
          <motion.div
            key={venue.name}
            className="absolute z-10 -ml-4 -mt-4"
            style={{ left: venue.x, top: venue.y }}
            initial={{ scale: 0, y: -24 }}
            animate={{ scale: 1.15, y: 0 }}
            exit={{ scale: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 18, delay: 0.35 }}
          >
            <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: GRAD, border: '2px solid #FFFFFF', boxShadow: '0 0 0 6px rgba(255,75,114,0.25), 0 6px 14px rgba(0,0,0,0.35)' }}>
              <VIcon className="w-4 h-4 text-white" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Zoekbalk bovenin (glas met roze kader, zoals op Pinpoint) */}
      <div className="absolute top-2.5 left-2.5 right-2.5 z-30">
        <div className="flex items-center gap-2 h-8 px-3 rounded-full"
          style={{
            background: isDark ? 'rgba(13,14,21,0.85)' : 'rgba(255,255,255,0.9)',
            backdropFilter: 'blur(24px) saturate(180%)',
            WebkitBackdropFilter: 'blur(24px) saturate(180%)',
            border: `1.5px solid ${viaSearch && p <= 1 ? '#FF4B72' : 'rgba(255,75,114,0.45)'}`,
            boxShadow: viaSearch && p <= 1 ? '0 6px 18px rgba(0,0,0,0.3), 0 0 0 3px rgba(255,75,114,0.15)' : '0 6px 18px rgba(0,0,0,0.3)',
          }}>
          <Search className="w-3.5 h-3.5 flex-shrink-0" style={{ color: '#FF4B72' }} />
          {viaSearch && p <= 1 ? (
            <motion.span
              key={`typ-${phase}`}
              className="text-[11px] font-semibold whitespace-nowrap"
              style={{ color: textMain }}
              initial={{ clipPath: p === 0 ? 'inset(0 100% 0 0)' : 'inset(0 0% 0 0)' }}
              animate={{ clipPath: 'inset(0 0% 0 0)' }}
              transition={{ duration: 1, ease: 'linear' }}
            >
              Grote Markt
            </motion.span>
          ) : (
            <span className="text-[11px] truncate" style={{ color: textSub }}>{trNow('Zoek een stad, straat of locatie...', 'Search a city, street or place...')}</span>
          )}
        </div>
        {/* Zoekresultaten */}
        <AnimatePresence>
          {viaSearch && p === 1 && (
            <DemoCard
              tone="pink"
              isDark={isDark}
              className="mt-1.5"
              innerClassName="overflow-hidden py-1"
              style={{ boxShadow: '0 10px 24px rgba(0,0,0,0.35)' }}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              {[['Grote Markt', 'Groningen'], ['Grote Markt Café', 'Haarlem']].map(([n, c], i) => (
                <motion.div
                  key={n}
                  className="flex items-center gap-2 px-3 py-1.5"
                  animate={{ background: i === 0 ? ['rgba(255,75,114,0)', 'rgba(255,75,114,0)', 'rgba(255,75,114,0.2)'] : 'rgba(255,75,114,0)' }}
                  transition={{ duration: 0.9, times: [0, 0.5, 1] }}
                >
                  <span className="w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(255,75,114,0.15)' }}>
                    <MapPin className="w-3 h-3" style={{ color: '#FF4B72' }} />
                  </span>
                  <span className="text-[10.5px] font-bold truncate" style={{ color: textMain }}>{n}</span>
                  <span className="text-[9.5px] truncate" style={{ color: textSub }}>{c}</span>
                </motion.div>
              ))}
            </DemoCard>
          )}
        </AnimatePresence>
      </div>

      {/* Onderste sheet: beste locaties vandaag (zelfde kaartjes als op Pinpoint) */}
      <AnimatePresence>
        {p <= 1 && (
          <motion.div
            key="list"
            className="absolute left-0 right-0 bottom-0 z-20 px-2.5 pt-1.5 pb-2.5"
            style={sheetStyle}
            initial={{ y: '110%' }}
            animate={{ y: 0 }}
            exit={{ y: '110%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          >
            <div className="mx-auto mb-2 w-7 h-1 rounded-full" style={{ background: handle }} />
            <div className="flex items-center gap-1.5 mb-2">
              <span className="p-1 rounded-lg bg-gradient-to-tr from-rose-500 to-amber-500 text-white">
                <Flame className="w-3 h-3" />
              </span>
              <p className="text-[11.5px] font-black leading-none" style={{ color: textMain }}>{trNow('Beste locaties vandaag', 'Best spots today')}</p>
            </div>
            <div className="flex gap-2">
              {list.map((v, i) => {
                const first = i === 0;
                const pressed = !viaSearch && p === 1 && first;
                return (
                  <DemoCard
                    key={v.name}
                    tone={first ? 'gold' : 'pink'}
                    isDark={isDark}
                    className="flex-1 min-w-0"
                    innerClassName="px-2.5 pt-2 pb-2"
                    animate={{ scale: pressed ? 0.94 : 1 }}
                    transition={{ duration: 0.25 }}
                    style={{ boxShadow: first ? '0 6px 16px rgba(242,176,30,0.18)' : '0 6px 14px rgba(0,0,0,0.3)' }}
                  >
                    <span
                      className="inline-flex h-4 min-w-[16px] px-1 rounded-full items-center justify-center gap-0.5 text-[9px] font-black mb-1"
                      style={first ? { background: 'linear-gradient(135deg, #FFE08A 0%, #F2B01E 100%)', color: '#3B2600' } : { background: GRAD, color: '#FFFFFF' }}
                    >
                      {first && <Crown className="w-2.5 h-2.5" fill="currentColor" strokeWidth={0} />}
                      {i + 1}
                    </span>
                    <p className="text-[11px] font-black leading-tight truncate" style={{ color: textMain }}>{v.name}</p>
                    <p className="text-[9px] font-medium truncate" style={{ color: textSub }}>{v.city}</p>
                    <span
                      className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-black"
                      style={{ background: first ? 'rgba(242,176,30,0.14)' : 'rgba(255,75,114,0.12)', color: first ? '#F2B01E' : '#FF4B72' }}
                    >
                      <Users className="w-2.5 h-2.5" /> {v.count} {trNow('gaan', 'going')}
                    </span>
                  </DemoCard>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sheet van de gekozen plek met "Ik ga ook naar ..." */}
      <AnimatePresence>
        {p >= 3 && (
          <motion.div
            key={`venue-${venue.name}`}
            className="absolute left-0 right-0 bottom-0 z-20 px-2.5 pt-1.5 pb-2.5"
            style={sheetStyle}
            initial={{ y: '110%' }}
            animate={{ y: 0 }}
            exit={{ y: '110%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          >
            <div className="mx-auto mb-2 w-7 h-1 rounded-full" style={{ background: handle }} />
            <div className="flex items-center gap-2 mb-2 px-0.5">
              <span className="w-7 h-7 rounded-[10px] flex items-center justify-center flex-shrink-0" style={{ background: GRAD, boxShadow: '0 4px 12px rgba(255,75,114,0.4)' }}>
                <VIcon className="w-3.5 h-3.5 text-white" />
              </span>
              <div className="min-w-0">
                <p className="text-[12.5px] font-black leading-tight truncate" style={{ color: textMain }}>{venue.name}</p>
                <p className="text-[9.5px] font-medium truncate" style={{ color: textSub }}>{venue.city}</p>
              </div>
            </div>
            <div className="h-[30px] mb-1.5">
              <AnimatePresence mode="wait" initial={false}>
                {p === 4 ? (
                  <DemoCard
                    key="going"
                    tone="green"
                    isDark={isDark}
                    radius={12}
                    className="h-full"
                    innerClassName="flex items-center justify-center gap-1.5 text-[10.5px] font-black text-green-400"
                    initial={{ scale: 0.92, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 22 }}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {trNow('Je gaat hier vandaag naartoe!', 'You are going here today!')}
                  </DemoCard>
                ) : (
                  <motion.div
                    key="go"
                    className="h-full rounded-[12px] flex items-center justify-center gap-1.5 text-[10.5px] font-black text-white px-2"
                    style={{ background: GRAD, boxShadow: '0 6px 16px rgba(255,107,74,0.4)' }}
                    animate={{ scale: [1, 1, 0.94, 1] }}
                    transition={{ duration: 1.5, times: [0, 0.7, 0.85, 1] }}
                    exit={{ opacity: 0 }}
                  >
                    <Navigation className="w-3 h-3 flex-shrink-0" />
                    <span className="truncate">{trNow(`Ik ga ook naar ${venue.name}`, `I'm going to ${venue.name} too`)}</span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <DemoCard tone="pink" isDark={isDark} radius={12} innerClassName="flex items-center gap-2 px-2 py-1.5">
              <span className="w-5 h-5 rounded-md flex items-center justify-center text-white text-[10px] font-black flex-shrink-0" style={{ background: GRAD }}>
                {venue.matches}
              </span>
              <span className="text-[9.5px] font-bold leading-tight" style={{ color: isDark ? 'rgba(255,255,255,0.9)' : '#111827' }}>
                {trNow(`Er gaan ${venue.matches} van jouw matches naar deze locatie`, `${venue.matches} of your matches are going here`)}
              </span>
            </DemoCard>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
      <div className="mt-2 text-center text-[12px] font-black" style={{ color: '#FF4B72' }}>
        {p === 0 && (viaSearch ? trNow('Of zoek een plek', 'Or search a place') : trNow('Kies een plek uit de lijst', 'Pick a place from the list'))}
        {p === 1 && trNow('Tik op de plek', 'Tap the place')}
        {p === 2 && trNow('De kaart zoekt de plek', 'The map finds the place')}
        {p === 3 && trNow('Zie wie er gaat', "See who's going")}
        {p === 4 && trNow('Ik ga ook!', "I'm going too!")}
      </div>
    </div>
  );
}

// Mini-schermen voor de Home-rondleiding: wat je ziet als je op een knop tikt
function HomeMiniScreen({ id, isDark }) {
  const textMain = isDark ? '#FFFFFF' : '#111827';
  const textSub = isDark ? 'rgba(255,255,255,0.55)' : 'rgba(17,24,39,0.55)';
  const tile = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)';
  const pop = (i) => ({ initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.15 + i * 0.12, type: 'spring', stiffness: 320, damping: 26 } });

  if (id === 'likes') {
    return (
      <div className="px-3">
        <p className="text-[10.5px] font-semibold mb-2" style={{ color: textSub }}>{trNow('3 mensen vinden jou leuk', '3 people like you')}</p>
        <div className="grid grid-cols-3 gap-1.5">
          {DEMO_PEOPLE.slice(1, 4).map((d, i) => (
            <motion.div key={i} className="relative h-[92px] rounded-[12px] overflow-hidden p-[1.5px]" style={{ background: demoBorder('pink') }} {...pop(i)}>
              <motion.img
                src={d.photo} alt="" className="w-full h-full object-cover rounded-[10.5px]"
                initial={{ filter: 'blur(8px)' }}
                animate={{ filter: i === 0 ? ['blur(8px)', 'blur(8px)', 'blur(0px)'] : 'blur(8px)' }}
                transition={{ duration: 1.8, times: [0, 0.55, 1] }}
              />
              <span className="absolute bottom-1 right-1 w-5 h-5 rounded-full flex items-center justify-center" style={{ background: '#FF4B72' }}>
                <Heart className="w-3 h-3 text-white" fill="#FFFFFF" />
              </span>
            </motion.div>
          ))}
        </div>
      </div>
    );
  }
  if (id === 'super') {
    const a = DEMO_PEOPLE[0];
    const b = DEMO_PEOPLE[1];
    return (
      <div className="flex flex-col items-center pt-2">
        <div className="relative flex items-center">
          <motion.img src={a.photo} alt="" className="w-16 h-16 rounded-full object-cover" style={{ border: '2px solid #F5C451' }} initial={{ x: -30, opacity: 0 }} animate={{ x: 8, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 20 }} />
          <motion.img src={b.photo} alt="" className="w-16 h-16 rounded-full object-cover" style={{ border: '2px solid #F5C451' }} initial={{ x: 30, opacity: 0 }} animate={{ x: -8, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 20 }} />
          <motion.span className="absolute left-1/2 -bottom-1 -translate-x-1/2 w-6 h-6 rounded-full flex items-center justify-center" style={{ background: '#FF4B72' }} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.45, type: 'spring', stiffness: 400, damping: 15 }}>
            <Flame className="w-3.5 h-3.5 text-white" />
          </motion.span>
        </div>
        <motion.p className="mt-2 text-[15px] font-black" style={{ color: '#F5C451' }} {...pop(3)}>Supermatch!</motion.p>
        <motion.span className="mt-1.5 px-4 py-1.5 rounded-full text-[10.5px] font-black text-white flex items-center gap-1" style={{ background: GRAD }} {...pop(4)}>
          <MessageCircle className="w-3 h-3" /> {trNow('Begin een chat', 'Start a chat')}
        </motion.span>
      </div>
    );
  }
  if (id === 'hints') {
    return (
      <div className="px-3 pt-1">
        <motion.div className="flex items-center gap-2 mb-2" {...pop(0)}>
          <div className="flex -space-x-1.5">
            {DEMO_PEOPLE.slice(0, 3).map((d, i) => <img key={i} src={d.photo} alt="" className="w-6 h-6 rounded-full object-cover" style={{ border: `1.5px solid ${isDark ? '#08090E' : '#F8F9FB'}` }} />)}
          </div>
          <span className="text-[10px] font-semibold" style={{ color: textSub }}>{trNow('Naar je matches op dezelfde plek', 'To your matches at the same place')}</span>
        </motion.div>
        <p className="text-[9px] font-black uppercase tracking-wider mb-1" style={{ color: textSub }}>{trNow('Jouw hint van vandaag', 'Your hint of today')}</p>
        <DemoCard tone="magenta" isDark={isDark} innerClassName="px-3 py-2 text-[11px] font-semibold" style={{ color: textMain }} {...pop(1)}>
          <motion.span initial={{ clipPath: 'inset(0 100% 0 0)' }} animate={{ clipPath: 'inset(0 0% 0 0)' }} transition={{ delay: 0.4, duration: 1, ease: 'linear' }} style={{ display: 'inline-block' }}>
            {trNow('Ik sta bij de bar, rode jas 👋', "I'm at the bar, red jacket 👋")}
          </motion.span>
        </DemoCard>
        <motion.p className="mt-2 text-[10px] font-black flex items-center gap-1" style={{ color: '#F445A3' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5 }}>
          <Check className="w-3 h-3" /> {trNow('Hint verstuurd!', 'Hint sent!')}
        </motion.p>
      </div>
    );
  }
  if (id === 'chat') {
    const rows = [
      { d: DEMO_PEOPLE[0], msg: trNow('Zie je zo bij de ingang?', 'See you at the entrance?'), unread: true },
      { d: DEMO_PEOPLE[3], msg: trNow('Haha, leuk je te zien!', 'Haha, nice to see you!'), unread: false },
      { d: DEMO_PEOPLE[4], msg: trNow('Ben je er al?', 'Are you there yet?'), unread: false },
    ];
    return (
      <div className="px-3 flex flex-col gap-1.5">
        {rows.map((r, i) => (
          <DemoCard key={i} tone={r.unread ? 'pink' : 'magenta'} isDark={isDark} radius={12} innerClassName="flex items-center gap-2 px-2 py-1.5" {...pop(i)}>
            <img src={r.d.photo} alt="" className="w-8 h-8 rounded-full object-cover flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[10.5px] font-black leading-tight" style={{ color: textMain }}>Supermatch · {r.d.age}</p>
              <p className="text-[10px] truncate" style={{ color: r.unread ? textMain : textSub, fontWeight: r.unread ? 700 : 500 }}>{r.msg}</p>
            </div>
            {r.unread && <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: '#F445A3' }} />}
          </DemoCard>
        ))}
      </div>
    );
  }
  if (id === 'vip') {
    return (
      <div className="px-3 pt-1">
        <motion.div className="rounded-[16px] p-[1.5px]" style={{ background: 'linear-gradient(135deg, #F5C451, rgba(245,196,81,0.3))' }} {...pop(0)}>
          <div className="rounded-[14.5px] px-3 py-3" style={{ background: isDark ? '#15151F' : '#FFFFFF' }}>
            <div className="flex items-center gap-2 mb-1">
              <Crown className="w-4 h-4" style={{ color: '#F5C451' }} />
              <span className="text-[9.5px] font-black uppercase tracking-wider" style={{ color: '#F5C451' }}>VIP deal</span>
            </div>
            <p className="text-[14px] font-black leading-tight" style={{ color: textMain }}>{trNow('2 voor 1 cocktails', '2 for 1 cocktails')}</p>
            <p className="text-[10px] font-semibold mt-0.5" style={{ color: textSub }}>{trNow('bij Club Escape', 'at Club Escape')}</p>
          </div>
        </motion.div>
        <motion.p className="mt-2 text-[10px] font-semibold text-center" style={{ color: textSub }} {...pop(2)}>
          {trNow('Laat de deal zien op de plek waar je bent', 'Show the deal at the place you are')}
        </motion.p>
      </div>
    );
  }
  // stories
  return (
    <div className="px-3">
      <div className="flex gap-2 mb-2">
        <motion.div className="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: tile, border: '1.5px dashed rgba(234,63,211,0.6)' }} {...pop(0)}>
          <Plus className="w-4 h-4" style={{ color: '#EA3FD3' }} />
        </motion.div>
        {DEMO_PEOPLE.slice(0, 4).map((d, i) => (
          <motion.div key={i} className="w-11 h-11 rounded-full p-[2px] flex-shrink-0" style={{ background: GRAD }} {...pop(i + 1)}>
            <img src={d.photo} alt="" className="w-full h-full rounded-full object-cover" style={{ border: `2px solid ${isDark ? '#08090E' : '#F8F9FB'}` }} />
          </motion.div>
        ))}
      </div>
      <motion.div className="relative h-[66px] rounded-[12px] overflow-hidden" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.8, type: 'spring', stiffness: 260, damping: 24 }}>
        <img src={DEMO_PEOPLE[2].photo} alt="" className="w-full h-full object-cover" style={{ objectPosition: '50% 30%' }} />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
        <span className="absolute left-2 bottom-1.5 text-[10px] font-black text-white">{trNow('Gezellig op het strand ☀️', 'Fun at the beach ☀️')}</span>
      </motion.div>
    </div>
  );
}

// Home: eerst de knoppen zoals op Home, dan per knop kort wat je daar ziet, terug, volgende knop
function HomeDemo({ isDark }) {
  const items = [
    { id: 'likes', icon: Eye, color: '#FF4B72', title: trNow('Ontvangen likes', 'Received likes'), label: trNow('Ontdek wie jou leuk vindt', 'See who likes you'), text: trNow('Zie wie jou een like heeft gegeven.', 'See who gave you a like.') },
    { id: 'super', icon: Flame, color: '#FF4B72', title: 'Supermatches', label: trNow('Jullie vinden elkaar leuk', 'You like each other'), text: trNow('Jullie vinden elkaar allebei leuk. Begin een chat!', 'You both like each other. Start a chat!') },
    { id: 'hints', icon: Lightbulb, color: '#F445A3', title: 'Hints', label: trNow('Laat merken dat je er bent', "Let them know you're there"), text: trNow('Laat je matches op dezelfde plek weten dat je er bent.', 'Let your matches at the same place know you\'re there.') },
    { id: 'chat', icon: MessageCircle, color: '#F445A3', title: 'Chat', label: trNow('Je gesprekken', 'Your conversations'), text: trNow('Al je gesprekken met je supermatches.', 'All your conversations with your supermatches.') },
    { id: 'vip', icon: Crown, color: '#EA3FD3', title: trNow('VIP kortingen', 'VIP discounts'), label: trNow('Deals bij jouw venue', 'Deals at your venue'), text: trNow('Deals en kortingen bij de plek waar je heen gaat.', 'Deals and discounts at the place you\'re going to.') },
    { id: 'stories', icon: Camera, color: '#EA3FD3', title: "Story's", label: trNow('Deel je avond', 'Share your night'), text: trNow('Deel foto\'s en video\'s van je dag of avond.', 'Share photos and videos of your day or night.') },
  ];
  // Per knop: 0 = Home met de knop ingedrukt, 1 = het scherm van die knop
  const [step, setStep] = useState(0);
  const active = Math.floor(step / 2) % items.length;
  const showScreen = step % 2 === 1;
  useEffect(() => {
    const t = setTimeout(() => setStep((s) => (s + 1) % (items.length * 2)), showScreen ? 2800 : 1300);
    return () => clearTimeout(t);
  }, [step, showScreen, items.length]);
  const cur = items[active];
  const CurIcon = cur.icon;
  const pageBg = isDark ? '#08090E' : '#F8F9FB';
  const surface = isDark ? '#15151F' : '#FFFFFF';
  const textMain = isDark ? '#FFFFFF' : '#111827';
  const textSub = isDark ? 'rgba(255,255,255,0.5)' : 'rgba(17,24,39,0.5)';

  return (
    <div className="mb-4">
      <div className="relative mx-auto w-full max-w-[300px] h-[222px] rounded-[20px] overflow-hidden"
        style={{ background: pageBg, boxShadow: '0 12px 30px rgba(0,0,0,0.35)', border: `2px solid ${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)'}` }}>
        {/* De 6 knoppen zoals op Home */}
        <motion.div
          className="absolute inset-0 grid grid-cols-2 gap-2 p-2.5"
          animate={{ scale: showScreen ? 0.94 : 1, opacity: showScreen ? 0 : 1 }}
          transition={{ duration: 0.3 }}
        >
          {items.map((it, i) => {
            const IIcon = it.icon;
            const pressed = i === active && !showScreen;
            return (
              <motion.div
                key={it.id}
                className="rounded-[14px] p-[1.5px]"
                animate={{ scale: pressed ? [1, 1, 0.93, 1] : 1 }}
                transition={{ duration: 1.1, times: [0, 0.55, 0.75, 1] }}
                style={{
                  background: `linear-gradient(135deg, ${it.color}D9 0%, ${it.color}4D 100%)`,
                  boxShadow: pressed ? `0 0 0 3px ${it.color}55, 0 6px 16px ${it.color}55` : 'none',
                }}
              >
                <div className="h-full rounded-[12.5px] px-2 py-1.5 flex flex-col justify-between" style={{ background: surface }}>
                  <div className="flex items-center justify-between">
                    <span className="w-6 h-6 rounded-lg flex items-center justify-center" style={{ background: `${it.color}2E` }}>
                      <IIcon style={{ color: it.color, width: 13, height: 13 }} />
                    </span>
                    <ChevronRight className="w-3 h-3" style={{ color: textSub }} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-black leading-tight truncate" style={{ color: textMain }}>{it.title}</p>
                    <p className="text-[8px] font-semibold leading-tight truncate" style={{ color: textSub }}>{it.label}</p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </motion.div>

        {/* Scherm van de gekozen knop schuift omhoog */}
        <AnimatePresence>
          {showScreen && (
            <motion.div
              key={cur.id}
              className="absolute inset-0 z-10"
              style={{ background: pageBg }}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 280, damping: 32 }}
            >
              <div className="flex items-center gap-2 px-3 pt-2.5 pb-2">
                <span className="w-6 h-6 rounded-lg flex items-center justify-center" style={{ background: `${cur.color}2E` }}>
                  <CurIcon style={{ color: cur.color, width: 13, height: 13 }} />
                </span>
                <p className="text-[12.5px] font-black" style={{ color: textMain }}>{cur.title}</p>
              </div>
              <HomeMiniScreen id={cur.id} isDark={isDark} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Korte uitleg bij de knop: vaste hoogte (ruimte voor 2 regels), zodat niets op en neer springt */}
      <div className="mt-2.5 h-[38px] flex items-center justify-center">
      <AnimatePresence mode="wait" initial={false}>
        <motion.p
          key={active}
          className="text-[12.5px] leading-snug text-center line-clamp-2"
          style={{ color: textMain }}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22 }}
        >
          <span className="font-black" style={{ color: cur.color }}>{cur.title}: </span>{cur.text}
        </motion.p>
      </AnimatePresence>
      </div>
    </div>
  );
}

// Matches: voorbeeldprofiel met echte foto's; opzij swipen, dubbeltik = like, omhoog = volgende
function MatchesDemo({ isDark }) {
  const [phase, setPhase] = useState(0); // 0 foto 1, 1 foto 2, 2 like, 3 volgend profiel
  const [person, setPerson] = useState(0);
  useEffect(() => {
    const t = setInterval(() => {
      setPhase((p) => {
        const next = (p + 1) % 4;
        if (next === 3) setPerson((n) => (n + 1) % DEMO_PEOPLE.length);
        return next;
      });
    }, 1500);
    return () => clearInterval(t);
  }, []);
  const liked = phase === 2;
  const p = DEMO_PEOPLE[person];
  const secondPhoto = phase === 1;

  return (
    <div className="relative mx-auto mb-4 w-[160px] h-[215px] rounded-[20px] overflow-hidden bg-black"
      style={{ boxShadow: '0 12px 30px rgba(0,0,0,0.4)', border: `2px solid ${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)'}` }}>
      {/* Volgend profiel schuift van onder in beeld */}
      <AnimatePresence initial={false}>
        <motion.div
          key={person}
          className="absolute inset-0"
          initial={{ y: 215 }}
          animate={{ y: 0 }}
          exit={{ y: -215 }}
          transition={{ type: 'spring', stiffness: 240, damping: 30 }}
        >
          {/* Foto 1 en 2 (tweede foto = ander uitsnede), soepel wisselen */}
          <AnimatePresence initial={false}>
            <motion.img
              key={secondPhoto ? 'b' : 'a'}
              src={p.photo}
              alt=""
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover"
              style={{ objectPosition: secondPhoto ? '50% 15%' : '50% 40%', scale: secondPhoto ? 1.35 : 1 }}
              initial={{ x: 60, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -60, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 28 }}
            />
          </AnimatePresence>
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20" />
          {/* Fotobolletjes */}
          <div className="absolute top-2 left-2 flex gap-1">
            {[0, 1].map((i) => (
              <span key={i} className="h-1 rounded-full transition-all duration-300" style={{ width: (secondPhoto ? 1 : 0) === i ? 12 : 4, background: 'rgba(255,255,255,0.95)', opacity: (secondPhoto ? 1 : 0) === i ? 1 : 0.5 }} />
            ))}
          </div>
          <div className="absolute left-2.5 right-2.5 bottom-2.5">
            <p className="text-white font-black text-[13px] leading-none mb-1.5">{p.age} {trNow('jaar', 'yrs')}</p>
            <div className="flex gap-1.5">
              <span
                className="flex-1 py-1 rounded-full text-[10px] font-bold flex items-center justify-center gap-1 transition-colors"
                style={{
                  border: `1.5px solid ${liked ? '#FF4B72' : 'rgba(255,255,255,0.5)'}`,
                  color: liked ? '#FF4B72' : '#FFFFFF',
                  background: liked ? 'rgba(255,75,114,0.18)' : 'rgba(0,0,0,0.35)',
                }}
              >
                <Heart className="w-3 h-3" fill={liked ? '#FF4B72' : 'transparent'} /> Like
              </span>
              <span className="flex-1 py-1 rounded-full text-[10px] font-bold flex items-center justify-center gap-1 text-white" style={{ border: '1.5px solid rgba(255,255,255,0.5)', background: 'rgba(0,0,0,0.35)' }}>
                <MessageCircle className="w-3 h-3" /> Hint
              </span>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Groot hartje bij liken (dubbeltik) */}
      <AnimatePresence>
        {liked && (
          <motion.div
            key="heart"
            className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: [0, 1.3, 1], opacity: [0, 1, 1] }}
            exit={{ opacity: 0, scale: 1.2 }}
            transition={{ duration: 0.6 }}
          >
            <Heart className="w-16 h-16" fill="#FF4B72" color="#FF4B72" strokeWidth={0} style={{ filter: 'drop-shadow(0 6px 18px rgba(255,75,114,0.8))' }} />
          </motion.div>
        )}
      </AnimatePresence>

      <GestureLabel>
        {phase === 0 && trNow('Voorbeeld', 'Example')}
        {phase === 1 && trNow('Veeg opzij', 'Swipe sideways')}
        {phase === 2 && trNow('Dubbeltik = like', 'Double-tap = like')}
        {phase === 3 && (
          <span className="inline-flex items-center gap-0.5"><ChevronUp className="w-2.5 h-2.5" />{trNow('Veeg omhoog', 'Swipe up')}</span>
        )}
      </GestureLabel>
    </div>
  );
}

export default function AppIntro({ autoShow = true, currentPageName }) {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const isDark = theme !== 'light';
  const steps = getSteps();
  const [index, setIndex] = useState(() => getTourStep());
  const open = index != null;

  // Eerste keer: tour starten (na de onboarding)
  useEffect(() => {
    if (autoShow && !hasSeenIntro() && getTourStep() == null) {
      const t = setTimeout(() => { setTourStep(0); setIndex(0); }, 500);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [autoShow]);

  // Opnieuw openen vanaf Account
  useEffect(() => {
    const onOpen = () => setIndex(0);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  // Naar de pagina van deze stap gaan
  useEffect(() => {
    if (index == null) return;
    const page = steps[index]?.page;
    if (page && currentPageName && page !== currentPageName) {
      navigate(createPageUrl(page));
    }
  }, [index, currentPageName]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (next) => {
    if (next < 0 || next >= steps.length) return;
    setTourStep(next);
    setIndex(next);
  };
  const close = () => {
    setTourStep(null);
    setIndex(null);
    markIntroSeen();
    if (currentPageName !== 'Pinpoint') navigate(createPageUrl('Pinpoint'));
  };

  if (!open || !steps[index]) return null;
  const step = steps[index];
  const Icon = step.icon;
  const isLast = index === steps.length - 1;
  const textMain = isDark ? '#FFFFFF' : '#111827';
  const textSub = isDark ? 'rgba(255,255,255,0.65)' : 'rgba(17,24,39,0.62)';

  return createPortal(
    <div
      className="fixed inset-0 z-[9000] flex items-end justify-center"
      // Pagina blijft zichtbaar; onderin donkerder zodat de uitleg goed leesbaar is.
      // Tikken op de pagina zelf doet tijdens de tour niets.
      style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0.2) 45%, rgba(0,0,0,0.65) 100%)' }}
    >
      <motion.div
        key={index}
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-md mx-3 rounded-[26px] p-[1.5px]"
        initial={{ y: 30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        style={{
          background: 'linear-gradient(135deg, rgba(255,75,114,0.8) 0%, rgba(234,63,211,0.35) 100%)',
          boxShadow: '0 24px 60px rgba(0,0,0,0.55)',
          marginBottom: 'max(14px, env(safe-area-inset-bottom, 14px))',
        }}
      >
        <div
          className="rounded-[24.5px] px-5 pt-4 pb-4"
          style={{
            background: isDark
              ? 'linear-gradient(160deg, rgba(255,75,114,0.14), rgba(234,63,211,0.05) 55%, transparent 100%), #15151F'
              : 'linear-gradient(160deg, rgba(255,75,114,0.08), rgba(234,63,211,0.03) 55%, transparent 100%), #FFFFFF',
          }}
        >
          {/* Bovenrij: stap en overslaan */}
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-black uppercase tracking-[0.14em]" style={{ color: '#FF4B72' }}>
              {trNow('Rondleiding', 'Tour')} · {index + 1}/{steps.length}
            </span>
            <button
              onClick={close}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-semibold active:scale-95 transition-transform"
              style={{ color: textSub, background: isDark ? 'rgba(255,75,114,0.08)' : 'rgba(255,75,114,0.06)', border: '1px solid rgba(255,75,114,0.35)' }}
            >
              {trNow('Overslaan', 'Skip')}
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Voorbeeldanimatie per stap */}
          {step.demo === 'places' && <PlacesDemo isDark={isDark} />}
          {step.demo === 'pinpoint' && <PinpointDemo isDark={isDark} />}
          {step.demo === 'home' && <HomeDemo isDark={isDark} />}
          {step.demo === 'matches' && <MatchesDemo isDark={isDark} />}

          {/* Uitleg */}
          <div className="flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-[14px] flex items-center justify-center flex-shrink-0"
              style={{ background: GRAD, boxShadow: '0 6px 16px rgba(255,75,114,0.4)' }}
            >
              <Icon className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[18px] font-black leading-tight mb-1" style={{ color: textMain }}>{step.title}</h2>
              <p className="text-[13.5px] leading-relaxed" style={{ color: textSub }}>{step.text}</p>
            </div>
          </div>

          {/* Voortgang */}
          <div className="flex items-center justify-center gap-1.5 mt-4 mb-3.5">
            {steps.map((_, i) => (
              <span
                key={i}
                className="h-1.5 rounded-full transition-all duration-300"
                style={{
                  width: i === index ? 22 : 6,
                  background: i === index ? GRAD : (isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.15)'),
                }}
              />
            ))}
          </div>

          {/* Knoppen */}
          <div className="flex items-center gap-2.5">
            {index > 0 && (
              <button
                onClick={() => go(index - 1)}
                className="px-5 py-3 rounded-full text-[15px] font-bold active:scale-95 transition-transform"
                style={{ color: textMain, background: isDark ? 'rgba(255,75,114,0.1)' : 'rgba(255,75,114,0.07)', border: '1.5px solid rgba(255,75,114,0.45)' }}
              >
                {trNow('Terug', 'Back')}
              </button>
            )}
            <button
              onClick={() => (isLast ? close() : go(index + 1))}
              className="flex-1 py-3 rounded-full text-[15px] font-bold text-white active:scale-95 transition-transform"
              style={{ background: GRAD, boxShadow: '0 10px 24px rgba(255,75,114,0.4)' }}
            >
              {isLast ? trNow('Aan de slag', "Let's go") : trNow('Volgende', 'Next')}
            </button>
          </div>
        </div>
      </motion.div>
    </div>,
    document.body
  );
}
