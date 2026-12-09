import { base44 } from '@/api/base44Client';

const norm = (e) => (e || '').toLowerCase().trim();

/**
 * Supermatch-meldingen (type 'match') horen alleen in het meldingencentrum zolang de
 * supermatch nog bestaat: jij liket die persoon en die persoon liket jou.
 * Is de supermatch weg (like ingetrokken, chat beëindigd, geblokkeerd, account verwijderd),
 * dan verdwijnt de melding. Van dezelfde persoon blijft alleen de nieuwste melding staan.
 *
 * Geeft de meldingen terug zonder de verouderde; die worden op de achtergrond verwijderd.
 * Lukt het niet om de likes te lezen, dan blijft alles staan zoals het was.
 */
export async function pruneStaleMatchNotifications(email, notifications) {
  const list = notifications || [];
  const matchNotifs = list.filter((n) => n && n.type === 'match');
  if (!email || matchNotifs.length === 0) return list;

  let mutual;
  try {
    const me = norm(email);
    const [sent, received] = await Promise.all([
      base44.entities.Like.filter({ from_email: me }),
      base44.entities.Like.filter({ to_email: me }),
    ]);
    const likedMe = new Set((received || []).map((l) => norm(l.from_email)));
    mutual = new Set((sent || []).map((l) => norm(l.to_email)).filter((e) => e && likedMe.has(e)));
  } catch (e) {
    return list;
  }

  const newestFirst = [...matchNotifs].sort((a, b) =>
    String(b.created_date || '').localeCompare(String(a.created_date || ''))
  );
  const seenFrom = new Set();
  const stale = new Set();
  newestFirst.forEach((n) => {
    const from = norm(n.from_email);
    if (!from) return; // zonder afzender kunnen we het niet controleren: laten staan
    if (!mutual.has(from) || seenFrom.has(from)) stale.add(n);
    seenFrom.add(from);
  });
  if (stale.size === 0) return list;

  stale.forEach((n) => {
    if (n.id) base44.entities.Notification.delete(n.id).catch(() => {});
  });
  return list.filter((n) => !stale.has(n));
}
