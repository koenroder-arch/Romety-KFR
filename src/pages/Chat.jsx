import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useUser } from '@/lib/useUser';
import { useTheme } from '@/lib/ThemeContext';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageCircle, Clock, ChevronRight, ChevronLeft, Archive, AlertTriangle, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import ChatRoomView from '@/components/welove/ChatRoomView';
import { getProfilePhotos } from '@/components/welove/ProfilePhotoCarousel';
import NotificationBell from '@/components/welove/NotificationBell';
import { createPageUrl } from '@/utils';
import { deleteChatRoomAndMedia } from '@/lib/chatUtils';
import { countUnread, CHAT_UNREAD_EVENT } from '@/lib/chatUnread';
import { fetchMessageMetaByRoom, fetchProfilesByEmails } from '@/lib/dataQueries';
import { trNow } from '@/lib/LanguageContext';

const GRAD = 'linear-gradient(135deg, #FF4B72 0%, #EA3FD3 100%)';

const PHASE_DURATIONS = {
  1: 48 * 60 * 60 * 1000,
  2: 48 * 60 * 60 * 1000,
  3: 24 * 60 * 60 * 1000,
  4: null,
};


const PHASE_LABELS = {
  1: { get label() { return trNow('Fase 1 · 48u chat', 'Phase 1 · 48h chat'); }, color: '#FF4B72' },
  2: { get label() { return trNow('Fase 2 · 48u chat', 'Phase 2 · 48h chat'); }, color: '#FF4B72' },
  3: { get label() { return trNow('Fase 3 · Laatste 24u', 'Phase 3 · Final 24h'); }, color: '#8B5CF6' },
  4: { get label() { return trNow('Fase 4 · Contact uitwisselen', 'Phase 4 · Exchange contact'); }, color: '#10B981' },
};

function formatTimeLeft(expiresAt) {
  if (!expiresAt) return null;
  const ms = new Date(expiresAt) - new Date();
  if (ms <= 0) return trNow('Verlopen', 'Expired');
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (h > 0) return `${h}${trNow('u', 'h')} ${m}m`;
  return `${m}m`;
}

function DeletedRoomCard({ room, otherProfile, isDark }) {
  const photos = getProfilePhotos(otherProfile);
  const avatar = photos[0] || null;
  const displayTitle = otherProfile?.age ? `${otherProfile.age} ${trNow('jaar', 'yrs')}` : 'Match';
  const isInactive = room.contact_sent_a === 'inactivity' || room.contact_sent_b === 'inactivity';

  let remainingText = '';
  if (room.deleted_at) {
    const diffMs = new Date(room.deleted_at).getTime() - Date.now();
    const hours = Math.max(1, Math.ceil(diffMs / 3600000));
    remainingText = trNow(` · Nog ${hours}u`, ` · ${hours}h left`);
  }

  const toastMsg = isInactive
    ? trNow('Deze chat is beëindigd vanwege 7 dagen inactiviteit en kan niet meer geopend worden.', 'This chat was ended due to 7 days of inactivity and can no longer be opened.')
    : trNow('Deze chat is beëindigd en kan niet meer geopend worden.', 'This chat has ended and can no longer be opened.');

  const subText = isInactive
    ? `❌ ${trNow('Beëindigd wegens 7 dagen inactiviteit', 'Ended due to 7 days of inactivity')}${remainingText}`
    : `❌ ${trNow('Chat beëindigd', 'Chat ended')}${remainingText}`;

  return (
    <div
      onClick={() => toast.info(toastMsg)}
      className="w-full flex items-center gap-3.5 p-3 rounded-2xl border text-left cursor-not-allowed select-none transition-opacity opacity-75"
      style={{
        background: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
        borderColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)',
      }}
    >
      {/* Grayscale Avatar */}
      <div 
        className="w-12 h-12 rounded-full overflow-hidden flex-shrink-0 border relative"
        style={{ borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)' }}
      >
        {avatar ? (
          <img 
            src={avatar} 
            alt="" 
            className="w-full h-full object-cover filter grayscale contrast-75 brightness-90" 
          />
        ) : (
          <div 
            className="w-full h-full flex items-center justify-center text-xl bg-gray-600/30 filter grayscale text-gray-400"
          >
            {otherProfile?.avatar?.split(' ')[0] || '👤'}
          </div>
        )}
        <div className="absolute inset-0 bg-black/25 pointer-events-none" />
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-1 mb-0.5">
          <p className="font-bold text-sm truncate text-gray-400">
            {displayTitle}
          </p>
          <span className="text-[10px] font-semibold text-gray-500">
            {trNow('Beëindigd', 'Ended')}
          </span>
        </div>
        <p className="text-xs truncate font-medium text-gray-500">
          {subText}
        </p>
      </div>
    </div>
  );
}

function RoomCard({ room, otherProfile, currentUserEmail, isDark, messageCount = 0, onClick }) {
  const textMain = isDark ? '#FFFFFF' : '#111827';
  const textSub = isDark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.5)';
  const photos = getProfilePhotos(otherProfile);
  const avatar = photos[0] || null;
  const phase = room.phase || 1;
  const isUserB = currentUserEmail === room.user_b_email;
  const isUserA = currentUserEmail === room.user_a_email;
  const isPending = room.status === 'pending';
  const isSentPending = isPending && isUserA;
  const isTimeExpired = room.status === 'active' && room.phase_expires_at && (new Date(room.phase_expires_at).getTime() <= Date.now());
  const myExtAccepted = isUserA ? room.extension_accepted_a : room.extension_accepted_b;
  const isWaitingExt = room.status === 'active' && isTimeExpired && myExtAccepted && phase < 4;
  const myPhotoSent = isUserA ? room.photo_sent_a : room.photo_sent_b;
  const otherPhotoSent = isUserA ? room.photo_sent_b : room.photo_sent_a;
  const isPhase2NeedPhoto = phase === 2 && !myPhotoSent && room.status === 'active';
  const isPhase2WaitingPhoto = phase === 2 && myPhotoSent && !otherPhotoSent && room.status === 'active';

  const phaseInfo = isPhase2NeedPhoto
    ? { label: trNow('Stuur een foto', 'Send a photo'), color: '#EA3FD3' }
    : (PHASE_LABELS[phase] || PHASE_LABELS[1]);

  const timeLeft = room.status === 'active' && room.phase_expires_at ? formatTimeLeft(room.phase_expires_at) : null;

  const displayTitle = otherProfile?.age ? `${otherProfile.age} ${trNow('jaar', 'yrs')}` : 'Supermatch';

  const handleClick = () => {
    if (isSentPending) {
      toast.info(trNow('Uitnodiging verstuurd. Wachten op acceptatie...', 'Invite sent. Waiting for acceptance...'));
      return;
    }
    onClick?.();
  };

  return (
    <motion.button
      whileTap={isSentPending ? { scale: 0.99 } : { scale: 0.97 }}
      onClick={handleClick}
      className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl text-left transition-all ${isSentPending ? 'opacity-90' : 'active:opacity-80'}`}
      style={{
        background: isDark ? 'rgba(255,255,255,0.04)' : '#FFFFFF',
        border: isSentPending 
          ? (isDark ? '1.5px solid rgba(245, 158, 11, 0.35)' : '1.5px solid rgba(245, 158, 11, 0.3)')
          : isWaitingExt
          ? (isDark ? '1.5px solid rgba(234, 63, 211, 0.35)' : '1.5px solid rgba(234, 63, 211, 0.3)')
          : isPhase2NeedPhoto
          ? (isDark ? '1.5px solid rgba(234, 63, 211, 0.35)' : '1.5px solid rgba(234, 63, 211, 0.3)')
          : (isDark ? '1px solid rgba(255,255,255,0.07)' : '1px solid rgba(0,0,0,0.06)'),
        boxShadow: isDark ? 'none' : '0 2px 12px rgba(0,0,0,0.05)',
      }}
    >
      {/* Avatar */}
      <div className="relative flex-shrink-0">
        <div className="w-12 h-12 rounded-full overflow-hidden border-2" style={{ borderColor: isSentPending ? '#F59E0B' : isWaitingExt ? '#EA3FD3' : phaseInfo.color }}>
          {avatar
            ? <img src={avatar} alt="" className="w-full h-full object-cover" />
            : <div className="w-full h-full flex items-center justify-center text-xl" style={{ background: GRAD }}>{otherProfile?.avatar?.split(' ')[0] || '💜'}</div>
          }
        </div>
        {isPending && isUserB && (
          <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-pink-500 border-2" style={{ borderColor: isDark ? '#08090E' : '#F8F9FB' }} />
        )}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-0.5">
          <p className="font-bold text-sm truncate" style={{ color: textMain }}>
            {displayTitle}
          </p>
          <div className="flex items-center gap-1.5 flex-shrink-0 ml-2">
            {isSentPending ? (
              <span className="text-[10px] font-bold text-amber-400 bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <Clock className="w-3 h-3 animate-spin" style={{ animationDuration: '4s' }} />
                {trNow('Verstuurd', 'Sent')}
              </span>
            ) : isWaitingExt ? (
              <span className="text-[10px] font-bold text-pink-400 bg-pink-500/15 border border-pink-500/30 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <Clock className="w-3 h-3 animate-spin" style={{ animationDuration: '4s' }} />
                {trNow('Wachten', 'Waiting')}
              </span>
            ) : timeLeft ? (
              <span className="text-[10px] font-bold" style={{ color: phaseInfo.color }}>
                ⏱ {timeLeft}
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold truncate" style={{ color: isSentPending ? '#F59E0B' : isWaitingExt ? '#EA3FD3' : phaseInfo.color }}>
            {isSentPending
              ? trNow('Uitnodiging verstuurd • Wachten op antwoord...', 'Invite sent • Waiting for reply...')
              : isWaitingExt
              ? trNow('⏳ Wachten op de ander...', '⏳ Waiting for the other person...')
              : isPending && isUserB
              ? trNow('💬 Uitnodiging — Accepteer of weiger', '💬 Invite — Accept or decline')
              : room.status === 'archived'
              ? trNow('📁 Gearchiveerd', '📁 Archived')
              : phaseInfo.label}
          </p>
          {/* Aantal ongelezen berichten in deze chat (zoals bij WhatsApp) */}
          {messageCount > 0 && (
            <span
              className="flex-shrink-0 min-w-[20px] h-5 px-1.5 rounded-full text-white text-[11px] font-black flex items-center justify-center"
              style={{ background: '#FF4B72', boxShadow: '0 2px 8px rgba(255,75,114,0.45)' }}
              aria-label={trNow(`${messageCount} ongelezen berichten`, `${messageCount} unread messages`)}
            >
              {messageCount > 99 ? '99+' : messageCount}
            </span>
          )}
        </div>
      </div>

      {/* Chevron Arrow */}
      {!isSentPending && <ChevronRight className="w-4 h-4 flex-shrink-0" style={{ color: textSub }} />}
    </motion.button>
  );
}

export default function Chat() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const roomIdFromUrl = searchParams.get('roomId') || searchParams.get('room');
  const user = useUser();
  const { theme } = useTheme();
  const isDark = theme !== 'light';

  const bg = isDark ? '#08090E' : '#F8F9FB';
  const textMain = isDark ? '#FFFFFF' : '#111827';
  const textSub = isDark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.5)';

  const [rooms, setRooms] = useState([]);
  const [profiles, setProfiles] = useState({});
  const [messageCounts, setMessageCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [activeRoom, setActiveRoom] = useState(null);
  const [acceptingRoom, setAcceptingRoom] = useState(null);
  const [confirmDeclineRoom, setConfirmDeclineRoom] = useState(null);

  const loadData = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    try {
      const [roomsA, roomsB] = await Promise.all([
        base44.entities.ChatRoom.filter({ user_a_email: user.email }).catch(() => []),
        base44.entities.ChatRoom.filter({ user_b_email: user.email }).catch(() => []),
      ]);
      const allRooms = [...(roomsA || []), ...(roomsB || [])];
      // Deduplicate
      const seen = new Set();
      const unique = allRooms.filter(r => { if (seen.has(r.id)) return false; seen.add(r.id); return true; });

      // Prune truly deleted (deleted_at has passed)
      const now = new Date();
      const visible = unique.filter(r => !r.deleted_at || new Date(r.deleted_at) > now);

      // Mark all visible room IDs as seen in localStorage
      const visibleIds = visible.map(r => r.id);
      const existingSeen = JSON.parse(localStorage.getItem('seen_chat_room_ids') || '[]');
      const mergedSeen = Array.from(new Set([...existingSeen, ...visibleIds]));
      localStorage.setItem('seen_chat_room_ids', JSON.stringify(mergedSeen));

      // Load other profiles
      const otherEmails = [...new Set(visible.map(r => r.user_a_email === user.email ? r.user_b_email : r.user_a_email))];
      let profMap = {};
      if (otherEmails.length > 0) {
        // Alleen de profielen van je chatpartners (voorheen de 500 nieuwste van iedereen)
        const allProfs = await fetchProfilesByEmails(otherEmails).catch(() => []);
        for (const p of allProfs) {
          if (otherEmails.includes(p.user_email)) profMap[p.user_email] = p;
        }
      }

      // Load message counts & latest message timestamp for active rooms
      const counts = {};
      const latestActivity = {};
      // Berichten van alle chats in één verzoek; lukt dat niet, dan per chat zoals voorheen
      const msgsByRoom = await fetchMessageMetaByRoom(visible.map((r) => r.id)).catch(() => null);
      await Promise.all(
        visible.map(async (r) => {
          try {
            const msgs = msgsByRoom ? msgsByRoom[r.id] || [] : await base44.entities.ChatMessage.filter({ room_id: r.id });
            // Ongelezen = berichten van de ander, nieuwer dan jouw laatste keer lezen (staat in de database)
            counts[r.id] = r.status === 'pending' ? 0 : countUnread(r, msgs, user.email);

            // Determine latest message time
            if (msgs && msgs.length > 0) {
              const sortedMsgs = [...msgs].sort((a, b) => new Date(b.created_at || b.created_date || 0) - new Date(a.created_at || a.created_date || 0));
              latestActivity[r.id] = new Date(sortedMsgs[0].created_at || sortedMsgs[0].created_date).getTime();
            } else {
              latestActivity[r.id] = new Date(r.created_at || 0).getTime();
            }
          } catch (e) {
            counts[r.id] = 0;
            latestActivity[r.id] = new Date(r.created_at || 0).getTime();
          }
        })
      );

      // Check rooms with > 7 days of inactivity and mark them as 24h greyed out
      const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
      await Promise.all(
        visible.map(async (r) => {
          if (r.status === 'deleted') return;
          const lastTime = latestActivity[r.id] || new Date(r.created_at || 0).getTime();
          if (now.getTime() - lastTime > SEVEN_DAYS_MS) {
            // Delete media and update room status in DB as deleted with 24h expiry
            // (stuurt beide deelnemers één melding, ook als dit al elders gebeurde niet dubbel)
            await deleteChatRoomAndMedia(r.id, { reason: 'inactivity', notifyFrom: user?.email });

            // Mutate in-memory object so it renders immediately as a deleted room for 24 hours
            r.status = 'deleted';
            r.contact_sent_a = 'inactivity';
            r.contact_sent_b = 'inactivity';
            r.extension_accepted_a = true;
            r.extension_accepted_b = true;
            r.chat_closed_at = now.toISOString();
            r.deleted_at = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
          }
        })
      );

      // Sort visible rooms: pending first, then active by latest activity descending, then archived/deleted
      visible.sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (b.status === 'pending' && a.status !== 'pending') return 1;
        if (a.status === 'active' && b.status !== 'active') return -1;
        if (b.status === 'active' && a.status !== 'active') return 1;
        const timeA = latestActivity[a.id] || new Date(a.created_at || 0).getTime();
        const timeB = latestActivity[b.id] || new Date(b.created_at || 0).getTime();
        if (timeB !== timeA) return timeB - timeA;
        return (b.id || '').localeCompare(a.id || '');
      });

      if (Object.keys(profMap).length > 0) {
        setProfiles(prev => ({ ...prev, ...profMap }));
      }
      setRooms([...visible]);
      setMessageCounts(counts);
    } catch (e) {}
    setLoading(false);
  }, [user?.email, user === undefined]);

  const userEmail = user?.email || (user ? 'logged_in' : null);
  useEffect(() => {
    if (user !== undefined) loadData();
  }, [userEmail, user === undefined, loadData]);

  // Polling every 6 seconds to automatically re-sort and receive incoming messages when visible
  useEffect(() => {
    if (!user || activeRoom) return;
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadData();
      }
    }, 6000);
    return () => clearInterval(interval);
  }, [userEmail, activeRoom, loadData]);

  // Nieuw bericht binnen of chat gelezen: tellers direct bijwerken (zonder op de poll te wachten)
  useEffect(() => {
    if (!user || activeRoom) return;
    const refresh = () => loadData();
    window.addEventListener(CHAT_UNREAD_EVENT, refresh);
    return () => window.removeEventListener(CHAT_UNREAD_EVENT, refresh);
  }, [userEmail, activeRoom, loadData]);

  // Save email to localStorage for Layout badge polling
  useEffect(() => {
    if (user?.email) localStorage.setItem('romety_user_email', user.email);
  }, [userEmail]);

  const handleAcceptRoom = async (room) => {
    setAcceptingRoom(room.id);
    try {
      const now = new Date();
      const expires = new Date(now.getTime() + PHASE_DURATIONS[1]);
      await base44.entities.ChatRoom.update(room.id, {
        status: 'active',
        phase: 1,
        phase_expires_at: expires.toISOString(),
      });

      // System message (best-effort)
      try {
        await base44.entities.ChatMessage.create({
          room_id: room.id,
          sender_email: 'system',
          content: '💬 Chat gestart! Jullie hebben 48 uur om te chatten.',
          type: 'system',
        });
      } catch (msgErr) {
        console.warn('System message failed:', msgErr);
      }

      // Create notification for user A (best-effort)
      try {
        const myProfs = await base44.entities.UserProfile.filter({ user_email: user?.email }).catch(() => []);
        const myProf = myProfs && myProfs[0];
        const avatar = myProf?.avatar ? myProf.avatar.trim() : '';
        const age = myProf?.age ? `${myProf.age} jaar` : '';
        const senderLabel = (avatar && age) ? `${avatar} • ${age}` : (avatar || age || 'Je match');

        await base44.entities.Notification.create({
          to_email: room.user_a_email,
          from_email: user?.email,
          from_name: senderLabel,
          type: 'chat',
          venue_name: JSON.stringify({ roomId: room.id, text: 'Je chat-uitnodiging is geaccepteerd! 🎉' }),
          is_read: false,
          created_date: new Date().toISOString(),
        });
      } catch (notifErr) {
        console.warn('Notification failed:', notifErr);
      }

      toast.success(trNow('Chat geaccepteerd! 🎉', 'Chat accepted! 🎉'));
      await loadData();
    } catch (e) {
      console.error('Accept room error:', e);
      toast.error(trNow('Kon niet accepteren, probeer opnieuw', 'Could not accept, please try again'));
    } finally {
      setAcceptingRoom(null);
    }
  };

  const handleDeclineRoom = async (room) => {
    try {
      localStorage.setItem(`deleted_chat_hidden_${room.id}`, 'true');
      await deleteChatRoomAndMedia(room.id, { deletedBy: user?.email });

      // Send rejection notification to the other user
      const otherEmail = room.user_a_email === user?.email ? room.user_b_email : room.user_a_email;
      if (otherEmail) {
        await base44.entities.Notification.create({
          to_email: otherEmail,
          from_email: user?.email,
          type: 'chat_rejected',
          message: 'Een chat is beëindigd omdat je match heeft aangegeven niet verder te willen gaan.',
          venue_name: 'Een chat is beëindigd omdat je match heeft aangegeven niet verder te willen gaan.',
          is_read: false,
          created_date: new Date().toISOString(),
        }).catch(() => {});
      }

      toast.info(trNow('Uitnodiging geweigerd', 'Invite declined'));
      await loadData();
    } catch (e) {
      console.error('Decline error:', e);
      toast.error(trNow('Er ging iets mis', 'Something went wrong'));
    }
  };

  const handleOpenRoom = (room) => {
    if (room.status === 'deleted') {
      toast.info(trNow('Deze chat is beëindigd en kan niet meer geopend worden.', 'This chat has ended and can no longer be opened.'));
      return;
    }
    setMessageCounts(prev => ({ ...prev, [room.id]: 0 }));
    setActiveRoom(room);
  };

  // Een uitnodiging die jij nog moet accepteren opent niet direct als chat: je komt in de lijst
  // bij 'Uitnodigingen', waar je kunt accepteren of weigeren.
  const isInviteForMe = (room) =>
    room?.status === 'pending' &&
    (room.user_b_email || '').toLowerCase().trim() === (user?.email || '').toLowerCase().trim();

  const showInviteInList = (roomId) => {
    setSearchParams({}, { replace: true });
    setTimeout(() => {
      document.getElementById(`chat-invite-${roomId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
  };

  // Auto-open room if specified in query params
  useEffect(() => {
    if (!roomIdFromUrl || !user) return;
    if (activeRoom && activeRoom.id === roomIdFromUrl) return;

    const found = rooms.find(r => r.id === roomIdFromUrl);
    if (found) {
      if (found.status === 'deleted') {
        toast.info(trNow('Deze chat is beëindigd en kan niet meer geopend worden.', 'This chat has ended and can no longer be opened.'));
        setSearchParams({}, { replace: true });
        return;
      }
      if (isInviteForMe(found)) {
        showInviteInList(found.id);
        return;
      }
      handleOpenRoom(found);
      return;
    }

    if (!loading) {
      base44.entities.ChatRoom.filter({ id: roomIdFromUrl })
        .then(async (res) => {
          const room = res && res[0];
          if (room) {
            const otherEmail = room.user_a_email === user.email ? room.user_b_email : room.user_a_email;
            if (otherEmail && !profiles[otherEmail]) {
              const profs = await base44.entities.UserProfile.filter({ user_email: otherEmail }).catch(() => []);
              if (profs && profs[0]) {
                setProfiles(prev => ({ ...prev, [otherEmail]: profs[0] }));
              }
            }
            if (isInviteForMe(room)) {
              setRooms(prev => (prev.some(r => r.id === room.id) ? prev : [room, ...prev]));
              showInviteInList(room.id);
              return;
            }
            handleOpenRoom(room);
          }
        })
        .catch(err => console.error('Error fetching room from URL:', err));
    }
  }, [roomIdFromUrl, rooms, loading, user, activeRoom]);

  const handleBackFromRoom = useCallback(() => {
    setActiveRoom(null);
    setSearchParams({}, { replace: true });
    loadData();
  }, [loadData, setSearchParams]);

  const handleRoomUpdate = useCallback((updated) => {
    setActiveRoom(prev => {
      if (!prev) return updated;
      if (
        prev.id === updated.id &&
        prev.status === updated.status &&
        prev.phase === updated.phase &&
        prev.phase_expires_at === updated.phase_expires_at &&
        prev.extension_accepted_a === updated.extension_accepted_a &&
        prev.extension_accepted_b === updated.extension_accepted_b &&
        prev.photo_sent_a === updated.photo_sent_a &&
        prev.photo_sent_b === updated.photo_sent_b &&
        prev.contact_sent_a === updated.contact_sent_a &&
        prev.contact_sent_b === updated.contact_sent_b &&
        prev.deleted_at === updated.deleted_at
      ) {
        return prev;
      }
      return updated;
    });
  }, []);

  if (activeRoom) {
    const otherEmail = activeRoom.user_a_email === user?.email ? activeRoom.user_b_email : activeRoom.user_a_email;
    const otherProfile = profiles[otherEmail] || null;
    return (
      <ChatRoomView
        room={activeRoom}
        currentUserEmail={user?.email}
        otherProfile={otherProfile}
        onBack={handleBackFromRoom}
        onRoomUpdate={handleRoomUpdate}
      />
    );
  }

  const now = new Date();
  const pendingInvites = rooms.filter(r => r.status === 'pending' && r.user_b_email === user?.email);
  const sentInvites = rooms.filter(r => r.status === 'pending' && r.user_a_email === user?.email);
  const activeRooms = rooms.filter(r => r.status === 'active');
  const archivedRooms = rooms.filter(r => r.status === 'archived' && r.deleted_at && new Date(r.deleted_at) > now);
  const deletedRooms = rooms.filter(r => {
    if (r.status !== 'deleted') return false;
    // Show for 24h
    if (r.deleted_at && new Date(r.deleted_at) <= now) return false;
    const isInactive = r.contact_sent_a === 'inactivity' || r.contact_sent_b === 'inactivity';
    // If ended due to 7-day inactivity, both users see the card for 24h
    if (!isInactive) {
      // Do not show to the user who ended/deleted the chat
      const isA = r.user_a_email === user?.email;
      const iDeletedIt = isA ? r.extension_accepted_a === false : r.extension_accepted_b === false;
      if (iDeletedIt) return false;
    }
    if (localStorage.getItem(`deleted_chat_hidden_${r.id}`)) return false;
    return true;
  });

  const hasAnyRooms = pendingInvites.length > 0 || sentInvites.length > 0 || activeRooms.length > 0 || archivedRooms.length > 0 || deletedRooms.length > 0;

  return (
    <div className="fixed inset-y-0 left-1/2 -translate-x-1/2 w-full max-w-md flex flex-col" style={{ background: bg }}>
      {/* Header */}
      <div
        className="flex-shrink-0 flex items-center justify-between px-4 pb-4 backdrop-blur-xl"
        style={{
          paddingTop: 'max(52px, env(safe-area-inset-top, 52px))',
          background: isDark ? 'rgba(8,9,14,0.92)' : 'rgba(255,255,255,0.92)',
          borderBottom: isDark ? '1px solid rgba(255,255,255,0.1)' : '1px solid rgba(0,0,0,0.08)',
          boxShadow: '0 4px 20px rgba(0,0,0,0.1)',
        }}
      >
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate(createPageUrl('Home'))}
            className="w-10 h-10 rounded-full flex items-center justify-center pointer-events-auto transition-transform active:scale-90 border flex-shrink-0"
            style={{ 
              background: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)',
              borderColor: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.1)'
            }}
            title={trNow('Terug', 'Back')}
          >
            <ChevronLeft className={`w-5 h-5 ${isDark ? 'text-white' : 'text-gray-900'}`} />
          </button>
          <div>
            <h1 className="font-black text-lg tracking-wide" style={{ background: GRAD, WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text', color: 'transparent' }}>
              Chats
            </h1>
            <p className="text-[11px] font-medium mt-0.5" style={{ color: textSub }}>
              {trNow('SuperMatch chats • Wederzijdse likes', 'SuperMatch chats • Mutual likes')}
            </p>
          </div>
        </div>
        <NotificationBell isDark={isDark} />
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto" style={{ paddingBottom: 80 }}>
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-10 h-10 rounded-full border-4 border-pink-200 border-t-pink-500 animate-spin" />
          </div>
        ) : !hasAnyRooms ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="w-20 h-20 rounded-full flex items-center justify-center mb-5 shadow-inner" style={{ background: isDark ? 'rgba(255,75,114,0.15)' : 'rgba(255,75,114,0.1)' }}>
              <MessageCircle className="w-9 h-9 text-[#FF4B72]" />
            </div>
            <h2 className="font-black text-lg mb-2" style={{ color: textMain }}>{trNow('Nog geen chats', 'No chats yet')}</h2>
            <p className="text-sm leading-relaxed max-w-[280px]" style={{ color: textSub }}>
              {trNow('Ga naar Supermatches op de Home pagina en klik op "Chat ontgrendelen" om een chat te starten met je match!', 'Go to Supermatches on the Home page and tap "Unlock chat" to start a chat with your match!')}
            </p>
          </div>
        ) : (
          <div className="px-4 py-4 space-y-5">
            
            {/* Pending invites (user is B) */}
            {pendingInvites.length > 0 && (
              <section>
                <p className="text-xs font-black uppercase tracking-widest mb-3 px-1" style={{ color: '#FF4B72' }}>
                  📩 {trNow('Uitnodigingen', 'Invites')}
                </p>
                <div className="space-y-2">
                  {pendingInvites.map(room => {
                    const otherEmail = room.user_a_email;
                    const profile = profiles[otherEmail];
                    const photos = getProfilePhotos(profile);
                    const avatar = photos[0] || null;
                    return (
                      <div
                        key={room.id}
                        id={`chat-invite-${room.id}`}
                        className="rounded-2xl overflow-hidden"
                        style={{
                          background: isDark ? 'rgba(255,75,114,0.08)' : '#FFFFFF',
                          border: '1.5px solid rgba(255,75,114,0.4)',
                          boxShadow: '0 0 20px rgba(255,75,114,0.12)',
                        }}
                      >
                        {/* Profile info */}
                        <button onClick={() => setActiveRoom(room)} className="w-full flex items-center gap-3 px-4 pt-3.5 pb-2 text-left active:opacity-70">
                          <div className="w-12 h-12 rounded-full overflow-hidden flex-shrink-0 border-2 border-pink-500">
                            {avatar
                              ? <img src={avatar} alt="" className="w-full h-full object-cover" />
                              : <div className="w-full h-full flex items-center justify-center text-xl" style={{ background: GRAD }}>{profile?.avatar?.split(' ')[0] || '💜'}</div>
                            }
                          </div>
                          <div>
                            <p className="font-bold text-sm" style={{ color: textMain }}>
                              {profile?.age ? `${profile.age} ${trNow('jaar', 'yrs')}` : 'Supermatch'} {trNow('wil chatten!', 'wants to chat!')}
                            </p>
                            <p className="text-[11px]" style={{ color: textSub }}>
                              {trNow('Jullie hebben elkaar beide geliked 💜', 'You both liked each other 💜')}
                            </p>
                          </div>
                        </button>
                        {/* Accept / Decline */}
                        <div className="flex gap-2 px-4 pb-3.5">
                          <button
                            onClick={() => setConfirmDeclineRoom(room)}
                            className="flex-1 py-2.5 rounded-xl font-bold text-sm active:scale-95 transition-transform"
                            style={{ background: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.05)', color: textSub }}
                          >
                            ❌ {trNow('Weigeren', 'Decline')}
                          </button>
                          <button
                            onClick={() => handleAcceptRoom(room)}
                            disabled={acceptingRoom === room.id}
                            className="flex-2 px-6 py-2.5 rounded-xl font-bold text-sm text-white active:scale-95 transition-transform disabled:opacity-60"
                            style={{ background: GRAD, flex: 2 }}
                          >
                            {acceptingRoom === room.id ? trNow('Laden...', 'Loading...') : trNow('✅ Accepteren', '✅ Accept')}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Sent invites waiting */}
            {sentInvites.length > 0 && (
              <section>
                <p className="text-xs font-black uppercase tracking-widest mb-3 px-1" style={{ color: textSub }}>
                  ⏳ {trNow('Verstuurd — Wachten op antwoord', 'Sent — Waiting for reply')}
                </p>
                <div className="space-y-2">
                  {sentInvites.map(room => {
                    const profile = profiles[room.user_b_email];
                    return (
                      <RoomCard
                        key={room.id}
                        room={room}
                        otherProfile={profile}
                        currentUserEmail={user?.email}
                        messageCount={messageCounts[room.id] || 0}
                        isDark={isDark}
                        onClick={() => setActiveRoom(room)}
                      />
                    );
                  })}
                </div>
              </section>
            )}

            {/* Active chats */}
            {activeRooms.length > 0 && (
              <section>
                <p className="text-xs font-black uppercase tracking-widest mb-3 px-1" style={{ color: textMain }}>
                  💬 {trNow('Actieve chats', 'Active chats')}
                </p>
                <div className="space-y-2">
                  {activeRooms.map(room => {
                    const otherEmail = room.user_a_email === user?.email ? room.user_b_email : room.user_a_email;
                    const profile = profiles[otherEmail];
                    return (
                      <RoomCard
                        key={room.id}
                        room={room}
                        otherProfile={profile}
                        currentUserEmail={user?.email}
                        messageCount={messageCounts[room.id] || 0}
                        isDark={isDark}
                        onClick={() => handleOpenRoom(room)}
                      />
                    );
                  })}
                </div>
              </section>
            )}

            {/* Archived */}
            {archivedRooms.length > 0 && (
              <section>
                <p className="text-xs font-black uppercase tracking-widest mb-3 px-1 flex items-center gap-1.5" style={{ color: textSub }}>
                  <Archive className="w-3 h-3" /> Archief
                </p>
                <div className="space-y-2">
                  {archivedRooms.map(room => {
                    const otherEmail = room.user_a_email === user?.email ? room.user_b_email : room.user_a_email;
                    const profile = profiles[otherEmail];
                    return (
                      <RoomCard
                        key={room.id}
                        room={room}
                        otherProfile={profile}
                        currentUserEmail={user?.email}
                        isDark={isDark}
                        onClick={() => setActiveRoom(room)}
                      />
                    );
                  })}
                </div>
              </section>
            )}

            {/* Verwijderde chats */}
            {deletedRooms.length > 0 && (
              <section>
                <p className="text-xs font-black uppercase tracking-widest mb-3 px-1 flex items-center gap-1.5 text-gray-500">
                  <Trash2 className="w-3 h-3 text-gray-500" /> Verwijderde chats
                </p>
                <div className="space-y-2">
                  {deletedRooms.map(room => {
                    const otherEmail = room.user_a_email === user?.email ? room.user_b_email : room.user_a_email;
                    const profile = profiles[otherEmail];
                    return (
                      <DeletedRoomCard
                        key={room.id}
                        room={room}
                        otherProfile={profile}
                        isDark={isDark}
                      />
                    );
                  })}
                </div>
              </section>
            )}

          </div>
        )}
      </div>

      {/* Decline confirmation modal */}
      <AnimatePresence>
        {confirmDeclineRoom && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              className="w-full max-w-xs rounded-3xl p-5 text-center shadow-2xl border"
              style={{
                background: isDark ? '#141521' : '#FFFFFF',
                borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
              }}
            >
              <div className="w-12 h-12 rounded-full mx-auto mb-3 flex items-center justify-center bg-red-500/15 text-red-400">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="font-black text-base mb-1.5" style={{ color: textMain }}>
                {trNow('Weet je het zeker?', 'Are you sure?')}
              </h3>
              <p className="text-xs leading-relaxed mb-5" style={{ color: textSub }}>
                {trNow('Weet je zeker dat je deze chat-uitnodiging wilt weigeren? De chat wordt dan definitief verwijderd.', 'Are you sure you want to decline this chat invite? The chat will be permanently deleted.')}
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setConfirmDeclineRoom(null)}
                  className="flex-1 py-2.5 rounded-xl font-bold text-xs active:scale-95 transition-transform border"
                  style={{ 
                    background: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)', 
                    borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)',
                    color: textMain 
                  }}
                >
                  {trNow('Annuleren', 'Cancel')}
                </button>
                <button
                  onClick={async () => {
                    const r = confirmDeclineRoom;
                    setConfirmDeclineRoom(null);
                    await handleDeclineRoom(r);
                  }}
                  className="flex-1 py-2.5 rounded-xl font-bold text-xs text-white bg-red-500 active:scale-95 transition-transform shadow-md"
                >
                  {trNow('Ja, weigeren', 'Yes, decline')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
