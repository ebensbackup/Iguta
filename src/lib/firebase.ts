import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { sanitizeDisplayName, type LearnerState, type RankedLearner } from '../utils/learningEngine';

const app = initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  try {
    if (typeof window !== 'undefined' && 'indexedDB' in window) {
      return initializeFirestore(
        app,
        {
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        },
        firebaseConfig.firestoreDatabaseId,
      );
    }
  } catch {
    // Fall back to default Firestore instance if persistence is unavailable
  }
  return getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore currently operating offline using local cache.');
    }
  }
}

export function formatAuthError(error: unknown): string {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message : String(error);

  if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
    return 'Email/Password sign-up is not enabled yet in Firebase Console (Authentication → Sign-in method → Email/Password). Use Google Sign-In or enable Email/Password in Firebase Console.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email or password. Please check your details or reset your password.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters long.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment before trying again.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in popup was closed before completing.';
  }
  if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
    return 'Google sign-in popup is restricted inside standalone mobile APKs. Please use Email & Password above to create an account or sign in inside the app.';
  }
  if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
    return 'Internet connection required to sign up or sync. Check your mobile data/Wi-Fi and try again.';
  }
  return msg || 'Authentication failed. Please try again.';
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signUpWithEmail(
  displayName: string,
  email: string,
  password: string,
): Promise<{ user: User; verificationSent: boolean }> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = sanitizeDisplayName(displayName);
  await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
  let verificationSent = false;
  try {
    await sendEmailVerification(cred.user);
    verificationSent = true;
  } catch {
    verificationSent = false;
  }
  return { user: cred.user, verificationSent };
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function resendVerificationEmail(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function refreshCurrentUser(): Promise<User | null> {
  const current = auth.currentUser;
  if (!current) return null;
  await current.reload();
  await current.getIdToken(true);
  return auth.currentUser;
}

export async function signOutLearner(): Promise<void> {
  await signOut(auth);
}

const AVATAR_COLORS: LearnerState['avatarColor'][] = [
  'green',
  'red',
  'forest',
  'crimson',
  'emerald',
];

function pickAvatarColor(uid: string): LearnerState['avatarColor'] {
  let sum = 0;
  for (let i = 0; i < uid.length; i++) sum += uid.charCodeAt(i);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

function clampLearnerPayload(state: LearnerState) {
  return {
    displayName: sanitizeDisplayName(state.displayName),
    avatarColor: AVATAR_COLORS.includes(state.avatarColor) ? state.avatarColor : 'green',
    isPublic: Boolean(state.isPublic),
    xp: Math.max(0, Math.min(1000000, Math.floor(state.xp))),
    weeklyXp: Math.max(0, Math.min(1000000, Math.floor(state.weeklyXp))),
    streak: Math.max(0, Math.min(3650, Math.floor(state.streak))),
    longestStreak: Math.max(0, Math.min(3650, Math.floor(state.longestStreak))),
    hearts: Math.max(0, Math.min(5, Math.floor(state.hearts))),
    lastPracticeDate: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(state.lastPracticeDate)
      ? state.lastPracticeDate
      : '',
    dailyQuizCompletedDate: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(state.dailyQuizCompletedDate)
      ? state.dailyQuizCompletedDate
      : '',
    completedLessons: state.completedLessons.slice(0, 120).map((s) => s.slice(0, 64)),
    masteredWordIds: state.masteredWordIds.slice(0, 650).map((s) => s.slice(0, 64)),
  };
}

export async function syncPrivateProfile(user: User): Promise<void> {
  if (!user.email || !user.emailVerified) return;
  const path = `users/${user.uid}/private/profile`;
  try {
    const ref = doc(db, 'users', user.uid, 'private', 'profile');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email.slice(0, 254),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (snap.data().email !== user.email) {
      await updateDoc(ref, {
        email: user.email.slice(0, 254),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadOrCreateLearnerProfile(
  user: User,
  guestSeed: LearnerState,
): Promise<LearnerState> {
  const path = `learners/${user.uid}`;
  const ref = doc(db, 'learners', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      return {
        uid: user.uid,
        displayName: typeof d.displayName === 'string' ? d.displayName : sanitizeDisplayName(user.displayName || 'Learner'),
        avatarColor: AVATAR_COLORS.includes(d.avatarColor) ? d.avatarColor : pickAvatarColor(user.uid),
        isPublic: typeof d.isPublic === 'boolean' ? d.isPublic : true,
        xp: typeof d.xp === 'number' ? d.xp : 0,
        weeklyXp: typeof d.weeklyXp === 'number' ? d.weeklyXp : 0,
        streak: typeof d.streak === 'number' ? d.streak : 0,
        longestStreak: typeof d.longestStreak === 'number' ? d.longestStreak : 0,
        hearts: typeof d.hearts === 'number' ? d.hearts : 5,
        lastPracticeDate: typeof d.lastPracticeDate === 'string' ? d.lastPracticeDate : '',
        dailyQuizCompletedDate: typeof d.dailyQuizCompletedDate === 'string' ? d.dailyQuizCompletedDate : '',
        completedLessons: Array.isArray(d.completedLessons) ? d.completedLessons : [],
        masteredWordIds: Array.isArray(d.masteredWordIds) ? d.masteredWordIds : [],
      };
    }

    const merged: LearnerState = {
      ...guestSeed,
      uid: user.uid,
      displayName: sanitizeDisplayName(user.displayName || guestSeed.displayName || 'Learner'),
      avatarColor: pickAvatarColor(user.uid),
      isPublic: true,
    };
    if (!user.emailVerified) {
      return merged;
    }
    const payload = clampLearnerPayload(merged);
    await setDoc(ref, {
      uid: user.uid,
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return merged;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveLearnerProgress(state: LearnerState): Promise<void> {
  const current = auth.currentUser;
  const uid = current?.uid;
  if (!uid || uid !== state.uid || !current?.emailVerified) return;
  const path = `learners/${uid}`;
  try {
    const payload = clampLearnerPayload(state);
    await updateDoc(doc(db, 'learners', uid), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordQuizEntry(entry: {
  mode: 'lesson' | 'daily_quiz' | 'flashcard_review';
  unitId: string;
  score: number;
  total: number;
  xpEarned: number;
  dateKey: string;
}): Promise<void> {
  const current = auth.currentUser;
  const uid = current?.uid;
  if (!uid || !current?.emailVerified) return;
  const path = 'quizHistory';
  try {
    const safeUnit = entry.unitId.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 64) || 'general';
    const safeTotal = Math.max(1, Math.min(50, Math.floor(entry.total)));
    const safeScore = Math.max(0, Math.min(safeTotal, Math.floor(entry.score)));
    const safeXp = Math.max(0, Math.min(500, Math.floor(entry.xpEarned)));
    await addDoc(collection(db, path), {
      ownerId: uid,
      mode: entry.mode,
      unitId: safeUnit,
      score: safeScore,
      total: safeTotal,
      xpEarned: safeXp,
      dateKey: entry.dateKey,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchPublicLeaderboard(): Promise<Omit<RankedLearner, 'rank' | 'isCurrentUser'>[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'learners';
  try {
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      orderBy('xp', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        uid: docSnap.id,
        displayName: typeof d.displayName === 'string' ? d.displayName : 'Learner',
        avatarColor: AVATAR_COLORS.includes(d.avatarColor) ? d.avatarColor : 'green',
        xp: typeof d.xp === 'number' ? d.xp : 0,
        weeklyXp: typeof d.weeklyXp === 'number' ? d.weeklyXp : 0,
        streak: typeof d.streak === 'number' ? d.streak : 0,
        clanNote: 'Cloud Learner',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

const ADMIN_EMAILS = [
  'udaffoe@gmail.com',
  'ebensbackup@gmail.com',
  'ebenezerezekiel247@gmail.com',
] as const;

export function isAdminUser(user: User | null): boolean {
  if (!user || !user.emailVerified || !user.email) return false;
  return (ADMIN_EMAILS as readonly string[]).includes(user.email.trim().toLowerCase());
}

export interface CloudWordRecord {
  wordId: string;
  iguta: string;
  english: string;
  phonetic: string;
  ipa: string;
  category: 'people' | 'numbers' | 'body' | 'nature' | 'animals' | 'verbs' | 'culture';
  partOfSpeech: string;
  plural: string;
  variant: string;
  exampleNote: string;
  culturalNote: string;
  source: string;
  createdBy: string;
  isPublished: boolean;
}

export async function fetchPublishedCustomWords(includeDrafts = false): Promise<CloudWordRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'customWords';
  try {
    const q = includeDrafts
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('isPublished', '==', true), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        wordId: docSnap.id,
        iguta: String(d.iguta || ''),
        english: String(d.english || ''),
        phonetic: String(d.phonetic || ''),
        ipa: String(d.ipa || ''),
        category: d.category || 'culture',
        partOfSpeech: String(d.partOfSpeech || 'noun'),
        plural: String(d.plural || ''),
        variant: String(d.variant || ''),
        exampleNote: String(d.exampleNote || ''),
        culturalNote: String(d.culturalNote || ''),
        source: String(d.source || 'Admin Entry'),
        createdBy: String(d.createdBy || ''),
        isPublished: Boolean(d.isPublished),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudWord(word: Omit<CloudWordRecord, 'createdBy'>): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `customWords/${word.wordId}`;
  try {
    await setDoc(doc(db, 'customWords', word.wordId), {
      wordId: word.wordId,
      iguta: word.iguta,
      english: word.english,
      phonetic: word.phonetic,
      ipa: word.ipa,
      category: word.category,
      partOfSpeech: word.partOfSpeech,
      plural: word.plural,
      variant: word.variant,
      exampleNote: word.exampleNote,
      culturalNote: word.culturalNote,
      source: word.source,
      createdBy: uid,
      isPublished: word.isPublished,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudWord(
  wordId: string,
  updates: Omit<CloudWordRecord, 'wordId' | 'createdBy'>,
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `customWords/${wordId}`;
  try {
    await updateDoc(doc(db, 'customWords', wordId), {
      iguta: updates.iguta,
      english: updates.english,
      phonetic: updates.phonetic,
      ipa: updates.ipa,
      category: updates.category,
      partOfSpeech: updates.partOfSpeech,
      plural: updates.plural,
      variant: updates.variant,
      exampleNote: updates.exampleNote,
      culturalNote: updates.culturalNote,
      source: updates.source,
      isPublished: updates.isPublished,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudWord(wordId: string): Promise<void> {
  const { deleteDoc } = await import('firebase/firestore');
  const path = `customWords/${wordId}`;
  try {
    await deleteDoc(doc(db, 'customWords', wordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CloudSentenceRecord {
  sentenceId: string;
  iguta: string;
  english: string;
  phonetic: string;
  category: 'everyday' | 'family' | 'home' | 'body' | 'culture';
  kind: 'sentence' | 'phrase' | 'song';
  note: string;
  keyWords: string[];
  source: string;
  createdBy: string;
  isPublished: boolean;
}

export async function fetchCustomSentences(includeDrafts = false): Promise<CloudSentenceRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'customSentences';
  try {
    const q = includeDrafts
      ? query(collection(db, path), limit(150))
      : query(collection(db, path), where('isPublished', '==', true), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        sentenceId: docSnap.id,
        iguta: String(d.iguta || ''),
        english: String(d.english || ''),
        phonetic: String(d.phonetic || ''),
        category: d.category || 'everyday',
        kind: d.kind || 'sentence',
        note: String(d.note || ''),
        keyWords: Array.isArray(d.keyWords) ? d.keyWords.map(String).slice(0, 12) : [],
        source: String(d.source || 'Admin Entry'),
        createdBy: String(d.createdBy || ''),
        isPublished: Boolean(d.isPublished),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudSentence(
  sentence: Omit<CloudSentenceRecord, 'createdBy'>,
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `customSentences/${sentence.sentenceId}`;
  try {
    await setDoc(doc(db, 'customSentences', sentence.sentenceId), {
      sentenceId: sentence.sentenceId,
      iguta: sentence.iguta,
      english: sentence.english,
      phonetic: sentence.phonetic,
      category: sentence.category,
      kind: sentence.kind,
      note: sentence.note,
      keyWords: sentence.keyWords.slice(0, 12),
      source: sentence.source,
      createdBy: uid,
      isPublished: sentence.isPublished,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudSentence(
  sentenceId: string,
  updates: Omit<CloudSentenceRecord, 'sentenceId' | 'createdBy'>,
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `customSentences/${sentenceId}`;
  try {
    await updateDoc(doc(db, 'customSentences', sentenceId), {
      iguta: updates.iguta,
      english: updates.english,
      phonetic: updates.phonetic,
      category: updates.category,
      kind: updates.kind,
      note: updates.note,
      keyWords: updates.keyWords.slice(0, 12),
      source: updates.source,
      isPublished: updates.isPublished,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudSentence(sentenceId: string): Promise<void> {
  const { deleteDoc } = await import('firebase/firestore');
  const path = `customSentences/${sentenceId}`;
  try {
    await deleteDoc(doc(db, 'customSentences', sentenceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CloudVoiceClipRecord {
  clipId: string;
  targetId: string;
  targetType: 'word' | 'sentence';
  mimeType: string;
  audioDataUrl: string;
  durationMs: number;
  recordedBy: string;
  isPublished: boolean;
}

export async function fetchVoiceClips(includeDrafts = false): Promise<CloudVoiceClipRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'voiceClips';
  try {
    const q = includeDrafts
      ? query(collection(db, path), limit(250))
      : query(collection(db, path), where('isPublished', '==', true), limit(250));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        clipId: docSnap.id,
        targetId: String(d.targetId || docSnap.id),
        targetType: d.targetType === 'sentence' ? 'sentence' : 'word',
        mimeType: String(d.mimeType || 'audio/webm'),
        audioDataUrl: String(d.audioDataUrl || ''),
        durationMs: typeof d.durationMs === 'number' ? d.durationMs : 1000,
        recordedBy: String(d.recordedBy || ''),
        isPublished: Boolean(d.isPublished),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudVoiceClip(
  clip: Omit<CloudVoiceClipRecord, 'recordedBy'>,
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `voiceClips/${clip.clipId}`;
  const ref = doc(db, 'voiceClips', clip.clipId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        mimeType: clip.mimeType,
        audioDataUrl: clip.audioDataUrl,
        durationMs: clip.durationMs,
        isPublished: clip.isPublished,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        clipId: clip.clipId,
        targetId: clip.targetId,
        targetType: clip.targetType,
        mimeType: clip.mimeType,
        audioDataUrl: clip.audioDataUrl,
        durationMs: clip.durationMs,
        recordedBy: uid,
        isPublished: clip.isPublished,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudVoiceClip(clipId: string): Promise<void> {
  const { deleteDoc } = await import('firebase/firestore');
  const path = `voiceClips/${clipId}`;
  try {
    await deleteDoc(doc(db, 'voiceClips', clipId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CloudHistoryRecord {
  entryId: string;
  title: string;
  era: string;
  category: 'origins' | 'leadership' | 'language' | 'culture' | 'community';
  summary: string;
  source: string;
  authorName: string;
  ownerId: string;
  isPublic: boolean;
  createdAtMs: number;
}

export async function fetchHistoryEntries(): Promise<CloudHistoryRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'historyEntries';
  try {
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const ts = d.createdAt as { toMillis?: () => number } | undefined;
      return {
        entryId: docSnap.id,
        title: String(d.title || ''),
        era: String(d.era || ''),
        category: d.category || 'community',
        summary: String(d.summary || ''),
        source: String(d.source || ''),
        authorName: String(d.authorName || 'Community Member'),
        ownerId: String(d.ownerId || ''),
        isPublic: Boolean(d.isPublic),
        createdAtMs: typeof ts?.toMillis === 'function' ? ts.toMillis() : Date.now(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudHistoryEntry(entry: {
  entryId: string;
  title: string;
  era: string;
  category: 'origins' | 'leadership' | 'language' | 'culture' | 'community';
  summary: string;
  source: string;
  authorName: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `historyEntries/${entry.entryId}`;
  try {
    await setDoc(doc(db, 'historyEntries', entry.entryId), {
      entryId: entry.entryId,
      title: entry.title,
      era: entry.era,
      category: entry.category,
      summary: entry.summary,
      source: entry.source,
      authorName: sanitizeDisplayName(entry.authorName),
      ownerId: uid,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudHistoryEntry(entryId: string): Promise<void> {
  const { deleteDoc } = await import('firebase/firestore');
  const path = `historyEntries/${entryId}`;
  try {
    await deleteDoc(doc(db, 'historyEntries', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
