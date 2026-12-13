import { db } from '@/firebaseConfig';
import { doc, getDoc, getDocs, addDoc, collection, query, where, serverTimestamp, increment, writeBatch, updateDoc, runTransaction } from 'firebase/firestore';

/**
 * Verifies player presence in a lobby and updates statistics accordingly.
 * 
 * @param lobbyId ID of the lobby
 * @param leaderId UID of the lobby creator
 * @param playerId UID of the joining player
 * @param didJoin True if the player actually showed up, false if they were a no-show
 * @param requestId ID of the join request document
 */
export const verifyPlayerPresence = async (
  lobbyId: string,
  leaderId: string,
  playerId: string,
  didJoin: boolean,
  requestId: string
) => {
  try {
    const requestRef = doc(db, 'requests', requestId);

    if (didJoin) {
      const batch = writeBatch(db);

      // 1. Create a new document in match_history
      const matchHistoryRef = doc(collection(db, 'match_history'));
      batch.set(matchHistoryRef, {
        lobbyId,
        leaderId,
        playerId,
        timestamp: serverTimestamp(),
        leaderRated: false,
        playerRated: false,
      });

      // 2. Increment lobbiesJoined counter in the player's user document
      const playerUserRef = doc(db, 'users', playerId);
      batch.update(playerUserRef, {
        lobbiesJoined: increment(1)
      });

      // 3. Increment lobbiesCreated counter in the leader's user document (only once per lobby)
      if (lobbyId) {
        const lobbyRef = doc(db, 'lobbies', lobbyId);
        const lobbySnap = await getDoc(lobbyRef);

        if (lobbySnap.exists()) {
          const lobbyData = lobbySnap.data();
          if (!lobbyData.statsCounted) {
            const leaderUserRef = doc(db, 'users', leaderId);
            batch.update(leaderUserRef, {
              lobbiesCreated: increment(1)
            });

            // Mark statsCounted as true on the lobby so we don't count it again
            batch.update(lobbyRef, {
              statsCounted: true
            });
          }
        }
      }

      // 4. Update the request status to 'verified' so it is completed
      batch.update(requestRef, { status: 'verified' });

      await batch.commit();
    } else {
      // If didJoin is false, simply mark the request status as 'no-show' so it is dismissed and they can't rate
      await updateDoc(requestRef, { status: 'no-show' });
    }
  } catch (error) {
    console.error('Error verifying player presence:', error);
    throw error;
  }
};

/** How long a lobby stays open after it is created. */
export const LOBBY_LIFETIME_MS = 3 * 60 * 60 * 1000;

const toMillis = (ts: any): number | null => {
  if (!ts) return null;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  return null;
};

/** True while a lobby (or a request made in it) is still inside its 3-hour window. */
export const isWithinLobbyLifetime = (createdAt: any, now = Date.now()) => {
  const ms = toMillis(createdAt);
  // A pending serverTimestamp has no value yet: treat it as brand new.
  return ms === null || now - ms < LOBBY_LIFETIME_MS;
};

/**
 * Checks Firestore (not local state) for an open lobby owned by this user, so the rule
 * "one active lobby at a time" holds no matter which button opened the create form.
 */
export const userHasActiveLobby = async (uid: string) => {
  const snap = await getDocs(
    query(collection(db, 'lobbies'), where('creatorId', '==', uid), where('status', '==', 'active'))
  );
  return snap.docs.some((d) => isWithinLobbyLifetime(d.data().createdAt));
};

/**
 * Closes a lobby without losing match data: pending/rejected requests are removed,
 * accepted ones stay so the leader can still confirm who showed up, and the lobby doc is
 * kept (status 'closed') so verifyPlayerPresence can still credit the leader.
 */
export const closeLobby = async (lobbyId: string, leaderId: string) => {
  const snap = await getDocs(
    query(collection(db, 'requests'), where('lobbyId', '==', lobbyId), where('receiverId', '==', leaderId))
  );
  const batch = writeBatch(db);
  snap.forEach((r) => {
    const status = r.data().status;
    if (status === 'pending' || status === 'rejected') batch.delete(r.ref);
  });
  batch.update(doc(db, 'lobbies', lobbyId), { status: 'closed', closedAt: serverTimestamp() });
  await batch.commit();
};

export class LobbyFullError extends Error {
  constructor() {
    super('Lobi dolu');
    this.name = 'LobbyFullError';
  }
}

/** Accepts a join request only while the lobby still has free slots. */
export const acceptJoinRequest = async (requestId: string) => {
  const requestRef = doc(db, 'requests', requestId);
  const requestSnap = await getDoc(requestRef);
  if (!requestSnap.exists()) return;
  const { lobbyId, receiverId } = requestSnap.data();

  const lobbySnap = await getDoc(doc(db, 'lobbies', lobbyId));
  const slots = lobbySnap.exists() ? Number(lobbySnap.data().missingPlayers) || 0 : 0;

  const taken = await getDocs(
    query(
      collection(db, 'requests'),
      where('lobbyId', '==', lobbyId),
      where('receiverId', '==', receiverId),
      where('status', 'in', ['accepted', 'verified'])
    )
  );
  if (slots > 0 && taken.size >= slots) throw new LobbyFullError();

  await updateDoc(requestRef, { status: 'accepted', acceptedAt: serverTimestamp() });
};

/**
 * Saves a teammate rating. The match is marked as rated and the teammate's running average
 * is updated in one transaction, so two ratings landing together can't overwrite each other.
 * Low ratings or a note with toxic keywords also file a report for the admins.
 */
export const rateTeammate = async (params: {
  matchId: string;
  raterId: string;
  leaderId: string;
  teammateId: string;
  teammateLabel: string;
  rating: number;
  note: string;
}) => {
  const { matchId, raterId, leaderId, teammateId, teammateLabel, rating, note } = params;
  const isLeader = raterId === leaderId;
  const trimmedNote = note.trim();
  const matchRef = doc(db, 'match_history', matchId);
  const teammateRef = doc(db, 'users', teammateId);

  await runTransaction(db, async (tx) => {
    const matchSnap = await tx.get(matchRef);
    const teammateSnap = await tx.get(teammateRef);
    if (!matchSnap.exists()) throw new Error('Maç kaydı bulunamadı.');
    const m = matchSnap.data();
    if (isLeader ? m.leaderRated : m.playerRated) throw new Error('Bu maçı zaten değerlendirdiniz.');

    tx.update(
      matchRef,
      isLeader
        ? { leaderRated: true, leaderRating: rating, leaderNote: trimmedNote }
        : { playerRated: true, playerRating: rating, playerNote: trimmedNote }
    );

    if (teammateSnap.exists()) {
      const t = teammateSnap.data();
      const count = Number(t.ratingCount) || 0;
      const current = count > 0 ? Number(t.rating) || rating : 0;
      const newCount = count + 1;
      const newRating = Math.round(((current * count + rating) / newCount) * 10) / 10;
      tx.update(teammateRef, { rating: newRating, ratingCount: newCount });
    }
  });

  const lowered = trimmedNote.toLocaleLowerCase('tr-TR');
  const isNegativeText = ['toksik', 'küfür', 'troll', 'feed'].some((w) => lowered.includes(w));
  if (rating <= 2 || isNegativeText) {
    await addDoc(collection(db, 'reports'), {
      reporterId: raterId,
      reportedUserId: teammateId,
      reportedRiotId: teammateLabel,
      reason: rating <= 2 ? 'Düşük Puanlı Oyuncu Değerlendirmesi' : 'Değerlendirme Şikayeti (Yazılı)',
      description: trimmedNote || `${rating} Yıldız Değerlendirmesi`,
      videoLink: '',
      evidenceImageBase64: null,
      status: 'pending',
      timestamp: serverTimestamp(),
    });
  }
};
