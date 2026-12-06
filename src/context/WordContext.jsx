import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import { db } from '../config/firebase';
import {
    collection, doc, addDoc, setDoc, updateDoc, deleteDoc, getDoc, getDocs, onSnapshot,
    query, where, serverTimestamp, writeBatch, increment, arrayUnion, arrayRemove
} from 'firebase/firestore';
import { useAuth } from './AuthContext';
import { descendantIds, sortByName } from '../utils/folders';

/*
 * Veri modeli
 * -----------
 * words/{id}                 -> kelimenin kendisi (ortak). groupId = alan id'si
 *                               (kişisel alan: kullanıcının uid'si, ortak grup: 6 haneli kod), folderId = klasör
 * folders/{id}               -> { name, parentId, spaceId, createdBy } (iç içe klasörler)
 * groups/{KOD}               -> { code, name, createdBy, members: [uid] }
 * users/{uid}/progress/{id}  -> KİŞİYE ÖZEL öğrenme durumu: isMemorized, isFavorite, isInStudyList,
 *                               lastSeen, right, wrong. Böylece ortak grupta herkesin ilerlemesi ayrıdır.
 */

const WordContext = createContext();

export const useWords = () => {
    const context = useContext(WordContext);
    if (!context) {
        throw new Error('useWords must be used within a WordProvider');
    }
    return context;
};

const GUEST_KEYS = {
    words: 'wordflip_guest_words',
    folders: 'wordflip_guest_folders',
    progress: 'wordflip_guest_progress'
};
const PROGRESS_FIELDS = ['isMemorized', 'isFavorite', 'isInStudyList'];
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const readLocal = (key, fallback) => {
    try {
        const v = JSON.parse(localStorage.getItem(key));
        return v ?? fallback;
    } catch {
        return fallback;
    }
};
const writeLocal = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const spaceStorageKey = (uid) => `wordflip_space_${uid}`;
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const randomCode = () => Array.from({ length: 6 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');
export const normalizeCode = (code) => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// Firestore batch'i en fazla 500 işlem alır; parçalara bölerek yazıyoruz.
const commitInChunks = async (ops) => {
    for (let i = 0; i < ops.length; i += 400) {
        const batch = writeBatch(db);
        ops.slice(i, i + 400).forEach(op => op(batch));
        await batch.commit();
    }
};

export function WordProvider({ children }) {
    const { user, userData } = useAuth();
    const uid = user?.uid || null;
    const isGuest = !!user?.isGuest;

    const [groups, setGroups] = useState([]);
    const [groupsLoaded, setGroupsLoaded] = useState(false);
    const [spaceChoice, setSpaceChoice] = useState(() => (uid ? localStorage.getItem(spaceStorageKey(uid)) : null));
    const [rawWords, setRawWords] = useState([]);
    const [folders, setFolders] = useState([]);
    const [progress, setProgress] = useState({});
    const [spaceLoading, setSpaceLoading] = useState(true);
    const [progressLoaded, setProgressLoaded] = useState(false);
    const [currentFolderId, setCurrentFolderId] = useState(null);

    // Kullanıcı değişince (giriş/çıkış) seçili alanı ve klasörü sıfırla
    const lastUidRef = useRef(uid);
    useEffect(() => {
        if (lastUidRef.current === uid) return;
        lastUidRef.current = uid;
        setSpaceChoice(uid ? localStorage.getItem(spaceStorageKey(uid)) : null);
        setCurrentFolderId(null);
    }, [uid]);

    // Üyesi olunan gruplar
    useEffect(() => {
        setGroups([]);
        if (!uid || isGuest) {
            setGroupsLoaded(true);
            return;
        }
        setGroupsLoaded(false);
        const q = query(collection(db, 'groups'), where('members', 'array-contains', uid));
        return onSnapshot(q, (snap) => {
            // Eski sistemden kalan groups/{uid} belgelerinin "code" alanı yok, onları yok sayıyoruz.
            const list = snap.docs
                .map(d => ({ id: d.id, ...d.data() }))
                .filter(g => g.code === g.id)
                .sort(sortByName);
            setGroups(list);
            setGroupsLoaded(true);
        }, (err) => {
            console.error('Gruplar alınamadı:', err);
            setGroupsLoaded(true);
        });
    }, [uid, isGuest]);

    // Aktif alan: kişisel (uid) veya üyesi olunan bir grup
    const spaceId = useMemo(() => {
        if (!uid) return null;
        if (isGuest || !spaceChoice || spaceChoice === uid) return uid;
        if (!groupsLoaded || groups.some(g => g.id === spaceChoice)) return spaceChoice;
        return uid;
    }, [uid, isGuest, spaceChoice, groupsLoaded, groups]);

    const isPersonal = spaceId === uid;
    const currentGroup = useMemo(() => groups.find(g => g.id === spaceId) || null, [groups, spaceId]);

    // Aktif alanın kelimeleri ve klasörleri
    useEffect(() => {
        if (!uid || !spaceId) {
            setRawWords([]);
            setFolders([]);
            setSpaceLoading(false);
            return;
        }
        if (isGuest) {
            setRawWords(readLocal(GUEST_KEYS.words, []));
            setFolders(readLocal(GUEST_KEYS.folders, []));
            setSpaceLoading(false);
            return;
        }

        setSpaceLoading(true);
        setRawWords([]);
        setFolders([]);
        let wordsReady = false;
        let foldersReady = false;
        const done = () => { if (wordsReady && foldersReady) setSpaceLoading(false); };

        const unsubWords = onSnapshot(
            query(collection(db, 'words'), where('groupId', '==', spaceId)),
            (snap) => {
                setRawWords(snap.docs.map(d => ({ id: d.id, ...d.data() })));
                wordsReady = true;
                done();
            },
            (err) => {
                console.error('Kelimeler alınamadı:', err);
                if (spaceId !== uid && err.code === 'permission-denied') setSpaceChoice(uid);
                wordsReady = true;
                done();
            }
        );
        const unsubFolders = onSnapshot(
            query(collection(db, 'folders'), where('spaceId', '==', spaceId)),
            (snap) => {
                setFolders(snap.docs.map(d => ({ id: d.id, ...d.data() })));
                foldersReady = true;
                done();
            },
            (err) => {
                console.error('Klasörler alınamadı:', err);
                foldersReady = true;
                done();
            }
        );
        return () => {
            unsubWords();
            unsubFolders();
        };
    }, [uid, isGuest, spaceId]);

    // Kişiye özel öğrenme durumu (tüm alanlar için tek koleksiyon)
    useEffect(() => {
        if (!uid) {
            setProgress({});
            setProgressLoaded(true);
            return;
        }
        if (isGuest) {
            setProgress(readLocal(GUEST_KEYS.progress, {}));
            setProgressLoaded(true);
            return;
        }
        setProgressLoaded(false);
        return onSnapshot(collection(db, 'users', uid, 'progress'), (snap) => {
            const map = {};
            snap.docs.forEach(d => { map[d.id] = d.data(); });
            setProgress(map);
            setProgressLoaded(true);
        }, (err) => {
            console.error('İlerleme alınamadı:', err);
            setProgressLoaded(true);
        });
    }, [uid, isGuest]);

    // Açık olan klasör silindiyse ana dizine dön
    useEffect(() => {
        if (!spaceLoading && currentFolderId && !folders.some(f => f.id === currentFolderId)) {
            setCurrentFolderId(null);
        }
    }, [spaceLoading, folders, currentFolderId]);

    // Kelime + kişisel ilerleme birleşimi
    const words = useMemo(() => rawWords.map(w => {
        const p = progress[w.id] || {};
        // Eski sürümde ilerleme kelimenin içinde tutuluyordu; kişisel alandaki kelimeler için onu yedek olarak kullan.
        const legacy = !w.groupId || w.groupId === uid;
        const flags = {};
        PROGRESS_FIELDS.forEach(f => {
            flags[f] = typeof p[f] === 'boolean' ? p[f] : (legacy ? !!w[f] : false);
        });
        return {
            ...w,
            folderId: w.folderId || null,
            otherMeanings: Array.isArray(w.otherMeanings) ? w.otherMeanings : [],
            ...flags,
            lastSeen: p.lastSeen || 0,
            right: p.right || 0,
            wrong: p.wrong || 0
        };
    }), [rawWords, progress, uid]);

    const folderScope = useMemo(
        () => (currentFolderId ? descendantIds(folders, currentFolderId) : null),
        [folders, currentFolderId]
    );
    const scopedWords = useMemo(
        () => (folderScope ? words.filter(w => folderScope.has(w.folderId)) : words),
        [words, folderScope]
    );

    const spaces = useMemo(() => {
        if (!uid) return [];
        return [
            { id: uid, name: 'Kişisel', personal: true },
            ...groups.map(g => ({ id: g.id, name: g.name || g.id, personal: false }))
        ];
    }, [uid, groups]);

    const switchSpace = (id) => {
        setSpaceChoice(id);
        if (uid) localStorage.setItem(spaceStorageKey(uid), id);
        setCurrentFolderId(null);
    };

    const isGroupOwner = !!currentGroup && currentGroup.createdBy === uid;
    const canEdit = (word) => isGuest || isPersonal || word?.addedBy === uid || isGroupOwner;
    const canManageFolder = (folder) => isGuest || isPersonal || folder?.createdBy === uid || isGroupOwner;

    // ---------- Misafir (localStorage) yardımcıları ----------
    const mutateGuestWords = (fn) => setRawWords(prev => {
        const next = fn(prev);
        writeLocal(GUEST_KEYS.words, next);
        return next;
    });
    const mutateGuestFolders = (fn) => setFolders(prev => {
        const next = fn(prev);
        writeLocal(GUEST_KEYS.folders, next);
        return next;
    });
    const mutateGuestProgress = (fn) => setProgress(prev => {
        const next = fn(prev);
        writeLocal(GUEST_KEYS.progress, next);
        return next;
    });

    // ---------- Kelimeler ----------
    const buildEntry = (data) => ({
        englishWord: (data.englishWord || '').trim(),
        turkishMeaning: (data.turkishMeaning || '').trim(),
        otherMeanings: data.otherMeanings || [],
        wordType: data.wordType || '',
        pronunciation: data.pronunciation || '',
        exampleSentenceEn: data.exampleSentenceEn || '',
        exampleSentenceTr: data.exampleSentenceTr || '',
        folderId: data.folderId || null,
        groupId: spaceId,
        addedBy: uid,
        addedByName: userData?.displayName || '',
        addedByColor: userData?.color || null
    });

    const addWord = async (data) => {
        if (!uid) return;
        const entry = buildEntry(data);
        if (isGuest) {
            mutateGuestWords(prev => [...prev, { ...entry, id: newId(), createdAt: new Date().toISOString() }]);
            return;
        }
        await addDoc(collection(db, 'words'), { ...entry, createdAt: serverTimestamp() });
    };

    const addWordsBulk = async (items, folderId) => {
        if (!uid || !items.length) return;
        const entries = items.map(it => buildEntry({ ...it, folderId }));
        if (isGuest) {
            const now = new Date().toISOString();
            mutateGuestWords(prev => [...prev, ...entries.map(e => ({ ...e, id: newId(), createdAt: now }))]);
            return;
        }
        await commitInChunks(entries.map(e => (batch) => {
            batch.set(doc(collection(db, 'words')), { ...e, createdAt: serverTimestamp() });
        }));
    };

    const updateWord = async (id, data) => {
        if (isGuest) {
            mutateGuestWords(prev => prev.map(w => (w.id === id ? { ...w, ...data } : w)));
            return;
        }
        await updateDoc(doc(db, 'words', id), data);
    };

    const deleteWord = async (id) => {
        if (isGuest) {
            mutateGuestWords(prev => prev.filter(w => w.id !== id));
            mutateGuestProgress(prev => {
                const next = { ...prev };
                delete next[id];
                return next;
            });
            return;
        }
        try {
            await deleteDoc(doc(db, 'words', id));
            deleteDoc(doc(db, 'users', uid, 'progress', id)).catch(() => {});
        } catch (error) {
            console.error('Error deleting word:', error);
            alert('Kelime silinemedi: ' + error.message);
        }
    };

    // ---------- Kişisel ilerleme ----------
    const updateProgress = async (wordId, patch, counters = {}) => {
        if (!uid) return;
        if (isGuest) {
            mutateGuestProgress(prev => {
                const cur = prev[wordId] || {};
                const next = { ...cur, ...patch };
                Object.entries(counters).forEach(([k, n]) => { next[k] = (cur[k] || 0) + n; });
                return { ...prev, [wordId]: next };
            });
            return;
        }
        const data = { ...patch, spaceId, updatedAt: Date.now() };
        Object.entries(counters).forEach(([k, n]) => { data[k] = increment(n); });
        try {
            await setDoc(doc(db, 'users', uid, 'progress', wordId), data, { merge: true });
        } catch (error) {
            console.error('İlerleme kaydedilemedi:', error);
        }
    };

    const toggleFavorite = (id) => {
        const word = words.find(w => w.id === id);
        if (word) updateProgress(id, { isFavorite: !word.isFavorite });
    };

    const toggleStudyList = (id) => {
        const word = words.find(w => w.id === id);
        if (word) updateProgress(id, { isInStudyList: !word.isInStudyList });
    };

    const markMemorized = (id, status = true) => updateProgress(id, { isMemorized: status });

    // Kart kaydırıldığında: ne zaman görüldüğünü ve bilip bilmediğini kaydeder (tekrar algoritması bunu kullanır)
    const recordReview = (id, known, extraPatch = {}) =>
        updateProgress(id, { lastSeen: Date.now(), ...extraPatch }, { [known ? 'right' : 'wrong']: 1 });

    // ---------- Klasörler ----------
    const createFolder = async (name, parentId = null) => {
        const clean = (name || '').trim();
        if (!clean || !uid) return null;
        if (isGuest) {
            const folder = { id: newId(), name: clean, parentId: parentId || null, spaceId, createdBy: uid, createdAt: new Date().toISOString() };
            mutateGuestFolders(prev => [...prev, folder]);
            return folder.id;
        }
        const ref = doc(collection(db, 'folders'));
        await setDoc(ref, { name: clean, parentId: parentId || null, spaceId, createdBy: uid, createdAt: serverTimestamp() });
        return ref.id;
    };

    const renameFolder = async (id, name) => {
        const clean = (name || '').trim();
        if (!clean) return;
        if (isGuest) {
            mutateGuestFolders(prev => prev.map(f => (f.id === id ? { ...f, name: clean } : f)));
            return;
        }
        await updateDoc(doc(db, 'folders', id), { name: clean });
    };

    // Klasörü siler; içindeki kelimeler ve alt klasörler bir üst klasöre taşınır.
    const deleteFolder = async (id) => {
        const folder = folders.find(f => f.id === id);
        if (!folder) return;
        const parent = folder.parentId && folders.some(f => f.id === folder.parentId) ? folder.parentId : null;
        const childFolderIds = folders.filter(f => f.parentId === id).map(f => f.id);
        const childWordIds = rawWords.filter(w => w.folderId === id).map(w => w.id);

        if (isGuest) {
            mutateGuestFolders(prev => prev
                .filter(f => f.id !== id)
                .map(f => (childFolderIds.includes(f.id) ? { ...f, parentId: parent } : f)));
            mutateGuestWords(prev => prev.map(w => (w.folderId === id ? { ...w, folderId: parent } : w)));
        } else {
            await commitInChunks([
                ...childFolderIds.map(fid => (b) => b.update(doc(db, 'folders', fid), { parentId: parent })),
                ...childWordIds.map(wid => (b) => b.update(doc(db, 'words', wid), { folderId: parent })),
                (b) => b.delete(doc(db, 'folders', id))
            ]);
        }
        if (currentFolderId === id) setCurrentFolderId(parent);
    };

    // ---------- Ortak gruplar ----------
    const createGroup = async (name) => {
        if (!uid || isGuest) throw new Error('Grup oluşturmak için Google ile giriş yapmalısın.');
        const clean = (name || '').trim() || `${(userData?.displayName || 'Benim').split(' ')[0]} grubu`;
        for (let i = 0; i < 5; i++) {
            const code = randomCode();
            const ref = doc(db, 'groups', code);
            const snap = await getDoc(ref);
            if (snap.exists()) continue;
            await setDoc(ref, {
                code,
                name: clean,
                createdBy: uid,
                createdByName: userData?.displayName || '',
                members: [uid],
                createdAt: serverTimestamp()
            });
            switchSpace(code);
            return code;
        }
        throw new Error('Grup kodu oluşturulamadı, tekrar dene.');
    };

    const joinGroup = async (rawCode) => {
        if (!uid || isGuest) throw new Error('Gruba katılmak için Google ile giriş yapmalısın.');
        const code = normalizeCode(rawCode);
        if (code.length !== 6) throw new Error('Grup kodu 6 karakter olmalı.');
        const ref = doc(db, 'groups', code);
        const snap = await getDoc(ref);
        if (!snap.exists() || snap.data().code !== code) throw new Error('Bu kodla bir grup bulunamadı.');
        if (!(snap.data().members || []).includes(uid)) {
            await updateDoc(ref, { members: arrayUnion(uid) });
        }
        switchSpace(code);
        return snap.data().name;
    };

    const leaveGroup = async (code) => {
        if (!uid || isGuest) return;
        await updateDoc(doc(db, 'groups', code), { members: arrayRemove(uid) });
        if (spaceId === code) switchSpace(uid);
    };

    // Eski "ortak grup" sisteminde arkadaşların, senin kişisel alanına kelime ekliyordu.
    // Bu kelimeleri bulup bir gruba taşımak / silmek için:
    const getForeignPersonalWords = async () => {
        if (!uid || isGuest) return [];
        const snap = await getDocs(query(collection(db, 'words'), where('groupId', '==', uid)));
        return snap.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .filter(w => w.addedBy && w.addedBy !== uid);
    };

    const moveWordsToGroup = async (ids, groupId) => {
        await commitInChunks(ids.map(id => (b) => b.update(doc(db, 'words', id), { groupId, folderId: null })));
    };

    const deleteWordsByIds = async (ids) => {
        await commitInChunks(ids.map(id => (b) => b.delete(doc(db, 'words', id))));
    };

    // ---------- Sıfırlama ----------
    // Ezber/favori/çalışma listesi ve tekrar geçmişini siler; kelimeler kalır.
    const resetProgress = async () => {
        if (!uid) return;
        if (isGuest) {
            writeLocal(GUEST_KEYS.progress, {});
            setProgress({});
            mutateGuestWords(prev => prev.map(w => ({ ...w, isMemorized: false, isFavorite: false, isInStudyList: false })));
            return;
        }
        const [progSnap, personalSnap] = await Promise.all([
            getDocs(collection(db, 'users', uid, 'progress')),
            getDocs(query(collection(db, 'words'), where('groupId', '==', uid)))
        ]);
        const legacyDocs = personalSnap.docs.filter(d => PROGRESS_FIELDS.some(f => d.data()[f] === true));
        await commitInChunks([
            ...progSnap.docs.map(d => (b) => b.delete(d.ref)),
            ...legacyDocs.map(d => (b) => b.update(d.ref, { isMemorized: false, isFavorite: false, isInStudyList: false }))
        ]);
    };

    // Kişisel kelimeleri, klasörleri ve tüm ilerlemeyi siler. Ortak gruplardaki kelimelere dokunmaz.
    const deleteAllPersonalData = async ({ leaveAllGroups = false } = {}) => {
        if (!uid) return;
        setCurrentFolderId(null);
        if (isGuest) {
            Object.values(GUEST_KEYS).forEach(k => localStorage.removeItem(k));
            setRawWords([]);
            setFolders([]);
            setProgress({});
            return;
        }
        const [wordsSnap, foldersSnap, progSnap] = await Promise.all([
            getDocs(query(collection(db, 'words'), where('groupId', '==', uid))),
            getDocs(query(collection(db, 'folders'), where('spaceId', '==', uid))),
            getDocs(collection(db, 'users', uid, 'progress'))
        ]);
        await commitInChunks([
            ...wordsSnap.docs.map(d => (b) => b.delete(d.ref)),
            ...foldersSnap.docs.map(d => (b) => b.delete(d.ref)),
            ...progSnap.docs.map(d => (b) => b.delete(d.ref))
        ]);
        if (leaveAllGroups) {
            for (const g of groups) {
                try {
                    await updateDoc(doc(db, 'groups', g.id), { members: arrayRemove(uid) });
                } catch (e) {
                    console.error('Gruptan çıkılamadı:', e);
                }
            }
        }
    };

    return (
        <WordContext.Provider
            value={{
                // durum
                words,
                scopedWords,
                folders,
                groups,
                spaces,
                spaceId,
                isPersonal,
                isGuest,
                currentGroup,
                currentFolderId,
                setCurrentFolderId,
                loadingWords: spaceLoading || !progressLoaded,
                // izinler
                canEdit,
                canManageFolder,
                // kelimeler
                addWord,
                addWordsBulk,
                updateWord,
                deleteWord,
                // ilerleme
                toggleFavorite,
                toggleStudyList,
                markMemorized,
                recordReview,
                // klasörler
                createFolder,
                renameFolder,
                deleteFolder,
                // gruplar
                switchSpace,
                createGroup,
                joinGroup,
                leaveGroup,
                getForeignPersonalWords,
                moveWordsToGroup,
                deleteWordsByIds,
                // sıfırlama
                resetProgress,
                deleteAllPersonalData
            }}
        >
            {children}
        </WordContext.Provider>
    );
}
