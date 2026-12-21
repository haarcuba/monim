import { useState, useEffect } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { User } from 'firebase/auth';
import * as Firestore from 'firebase/firestore';
import { db } from '@/firebase';
import type { Attempt } from '@/Bernoulli';

export interface BernoulliData {
    id: string;
    name: string;
    total: number;
    successes: number;
    sharedWith?: string[];
    ownerUid?: string;
    ownerEmail?: string;
}

type SetBernoullis = Dispatch<SetStateAction<BernoulliData[]>>;

function _bernoulliData(doc: Firestore.DocumentSnapshot): BernoulliData {
    return { id: doc.id, ...doc.data() } as BernoulliData;
}

function _upsertShared(id: string, data: BernoulliData, set: SetBernoullis) {
    set((prev) => [...prev.filter((b) => b.id !== id), data]);
}

function _subscribeToSharedBernoulli(
    shareDoc: Firestore.DocumentSnapshot,
    set: SetBernoullis
): () => void {
    const { ownerUid, ownerEmail } = shareDoc.data() as { ownerUid: string; ownerEmail?: string };
    const ref = Firestore.doc(db, 'users', ownerUid, 'bernoullis', shareDoc.id);
    return Firestore.onSnapshot(ref, (snap) => {
        if (!snap.exists()) return;
        _upsertShared(shareDoc.id, { ..._bernoulliData(snap), ownerUid, ownerEmail }, set);
    });
}

function _subscribeToShares(email: string, set: SetBernoullis): () => void {
    const unsubs = new Map<string, () => void>();
    const sharesCol = Firestore.collection(db, 'shares', email, 'bernoullis');

    const unsubShares = Firestore.onSnapshot(sharesCol, (snap) => {
        for (const change of snap.docChanges()) {
            if (change.type === 'added') {
                if (unsubs.has(change.doc.id)) continue;
                unsubs.set(change.doc.id, _subscribeToSharedBernoulli(change.doc, set));
            } else if (change.type === 'removed') {
                unsubs.get(change.doc.id)?.();
                unsubs.delete(change.doc.id);
                set((prev) => prev.filter((b) => b.id !== change.doc.id));
            }
        }
    });

    return () => {
        unsubShares();
        unsubs.forEach((u) => u());
    };
}

function _bernoulliActions(user: User, own: BernoulliData[]) {
    const col = Firestore.collection(db, 'users', user.uid, 'bernoullis');

    async function create() {
        await Firestore.addDoc(col, {
            name: '',
            total: 0,
            successes: 0,
            createdAt: Firestore.serverTimestamp(),
            sharedWith: [],
        });
    }

    async function rename(id: string, name: string) {
        await Firestore.updateDoc(Firestore.doc(col, id), { name });
    }

    async function _changeAttempts(id: string, attempt: Attempt, by: 1 | -1) {
        await Firestore.updateDoc(Firestore.doc(col, id), {
            total: Firestore.increment(by),
            successes: Firestore.increment(attempt === 'success' ? by : 0),
        });
    }

    const recordAttempt = (id: string, attempt: Attempt) => _changeAttempts(id, attempt, 1);
    const removeAttempt = (id: string, attempt: Attempt) => _changeAttempts(id, attempt, -1);

    function _shareRef(id: string, email: string) {
        return Firestore.doc(db, 'shares', email, 'bernoullis', id);
    }

    async function share(id: string, email: string) {
        await Firestore.updateDoc(Firestore.doc(col, id), {
            sharedWith: Firestore.arrayUnion(email),
        });
        await Firestore.setDoc(_shareRef(id, email), {
            ownerUid: user.uid,
            ownerEmail: user.email,
        });
    }

    async function unshare(id: string, email: string) {
        await Firestore.updateDoc(Firestore.doc(col, id), {
            sharedWith: Firestore.arrayRemove(email),
        });
        await Firestore.deleteDoc(_shareRef(id, email));
    }

    async function destroy(id: string) {
        const batch = Firestore.writeBatch(db);
        for (const email of own.find((b) => b.id === id)?.sharedWith ?? []) {
            batch.delete(_shareRef(id, email));
        }
        batch.delete(Firestore.doc(col, id));
        await batch.commit();
    }

    return { create, rename, recordAttempt, removeAttempt, share, unshare, destroy };
}

export function useBernoullis(user: User) {
    const [own, setOwn] = useState<BernoulliData[]>([]);
    const [shared, setShared] = useState<BernoulliData[]>([]);

    useEffect(() => {
        const col = Firestore.collection(db, 'users', user.uid, 'bernoullis');
        const q = Firestore.query(col, Firestore.orderBy('createdAt'));
        return Firestore.onSnapshot(q, (snap) => {
            setOwn(snap.docs.map(_bernoulliData));
        });
    }, [user.uid]);

    useEffect(() => {
        if (!user.email) return;
        return _subscribeToShares(user.email, setShared);
    }, [user.uid, user.email]);

    return { own, shared, ..._bernoulliActions(user, own) };
}
