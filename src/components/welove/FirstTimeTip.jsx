import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Lightbulb, X } from 'lucide-react';
import { trNow } from '@/lib/LanguageContext';
import { hasSeenIntro } from './AppIntro';

/**
 * Klein uitlegballonnetje dat de eerste keer op een pagina verschijnt (per pagina één keer).
 * Komt pas na de rondleiding, zodat ze niet over elkaar heen vallen. Verdwijnt na een tik.
 *
 * - id:       unieke naam per pagina, bv. 'pinpoint'
 * - text:     de uitleg
 * - position: 'top' (onder de kop) of 'bottom' (boven de navigatiebalk)
 * - enabled:  alleen tonen als dit klopt (bv. pas als er matches zijn)
 */
export default function FirstTimeTip({ id, text, position = 'top', enabled = true, isDark = true }) {
  const key = `romety_tip_${id}`;
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!enabled) return undefined;
    let seen = false;
    try { seen = localStorage.getItem(key) === '1'; } catch (e) { seen = true; }
    if (seen) return undefined;

    let timer = null;
    const tryShow = () => {
      if (!hasSeenIntro()) return; // eerst de rondleiding
      timer = setTimeout(() => setShow(true), 700);
    };
    tryShow();
    // Rondleiding net gesloten? Dan alsnog de tip laten zien
    window.addEventListener('romety_intro_closed', tryShow);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('romety_intro_closed', tryShow);
    };
  }, [enabled, key]);

  const dismiss = () => {
    setShow(false);
    try { localStorage.setItem(key, '1'); } catch (e) { /* niet erg */ }
  };

  const posStyle = position === 'bottom'
    ? { bottom: 'calc(96px + env(safe-area-inset-bottom, 0px))' }
    : { top: 'calc(max(48px, env(safe-area-inset-top, 0px) + 12px) + 70px)' };

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="fixed left-1/2 z-[250] w-[calc(100%-32px)] max-w-[400px]"
          style={{ ...posStyle, x: '-50%' }}
          initial={{ opacity: 0, y: position === 'bottom' ? 12 : -12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 320, damping: 26 }}
        >
          <button
            type="button"
            onClick={dismiss}
            className="w-full text-left rounded-[20px] p-[1.5px] active:scale-[0.98] transition-transform"
            style={{
              background: 'linear-gradient(135deg, rgba(255,75,114,0.85) 0%, rgba(234,63,211,0.5) 100%)',
              boxShadow: '0 14px 34px rgba(0,0,0,0.4)',
            }}
          >
            <div
              className="flex items-start gap-3 rounded-[18.5px] px-4 py-3.5"
              style={{ background: isDark ? '#15151F' : '#FFFFFF' }}
            >
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
                style={{ background: 'linear-gradient(135deg, #FF4B72 0%, #EA3FD3 100%)' }}
              >
                <Lightbulb className="w-4 h-4 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[13.5px] font-semibold leading-snug" style={{ color: isDark ? '#FFFFFF' : '#111827' }}>
                  {text}
                </p>
                <p className="text-[11px] font-semibold mt-1" style={{ color: '#FF4B72' }}>
                  {trNow('Tik om te sluiten', 'Tap to close')}
                </p>
              </div>
              <X className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: isDark ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.35)' }} />
            </div>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
