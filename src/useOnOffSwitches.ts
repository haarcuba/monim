import { useState, useEffect } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { User } from 'firebase/auth';
import * as Firestore from 'firebase/firestore';
import { db } from '@/firebase';
import type { SwitchState } from '@/OnOffSwitch';

export interface OnOffSwitchData {
    id: string;
    name: string;
    state: SwitchState;
    sharedWith?: string[];
    ownerUid?: string;
    ownerEmail?: string;
}

type SetSwitches = Dispatch<SetStateAction<OnOffSwitchData[]>>;

function _switchData(doc: Firestore.DocumentSnapshot): OnOffSwitchData {
    return { id: doc.id, ...doc.data() } as OnOffSwitchData;
}

function _upsertShared(id: string, data: OnOffSwitchData, set: SetSwitches) {
    set((prev) => [...prev.filter((s) => s.id !== id), data]);
}

function _subscribeToSharedSwitch(
    shareDoc: Firestore.DocumentSnapshot,
    set: SetSwitches
): () => void {
    const { ownerUid, ownerEmail } = shareDoc.data() as { ownerUid: string; ownerEmail?: string };
    const ref = Firestore.doc(db, 'users', ownerUid, 'onoffswitches', shareDoc.id);
    return Firestore.onSnapshot(ref, (snap) => {
        if (!snap.exists()) return;
        _upsertShared(shareDoc.id, { ..._switchData(snap), ownerUid, ownerEmail }, set);
    });
}

function _subscribeToShares(email: string, set: SetSwitches): () => void {
    const unsubs = new Map<string, () => void>();
    const sharesCol = Firestore.collection(db, 'shares', email, 'onoffswitches');

    const unsubShares = Firestore.onSnapshot(sharesCol, (snap) => {
        for (const change of snap.docChanges()) {
            if (change.type === 'added') {
                if (unsubs.has(change.doc.id)) continue;
                unsubs.set(change.doc.id, _subscribeToSharedSwitch(change.doc, set));
            } else if (change.type === 'removed') {
                unsubs.get(change.doc.id)?.();
                unsubs.delete(change.doc.id);
                set((prev) => prev.filter((s) => s.id !== change.doc.id));
            }
        }
    });

    return () => {
        unsubShares();
        unsubs.forEach((u) => u());
    };
}

function _switchActions(user: User, own: OnOffSwitchData[]) {
    const col = Firestore.collection(db, 'users', user.uid, 'onoffswitches');

    async function create() {
        await Firestore.addDoc(col, {
            name: '',
            state: 'off',
            createdAt: Firestore.serverTimestamp(),
            sharedWith: [],
        });
    }

    async function rename(id: string, name: string) {
        await Firestore.updateDoc(Firestore.doc(col, id), { name });
    }

    async function setState(id: string, state: SwitchState) {
        await Firestore.updateDoc(Firestore.doc(col, id), { state });
    }

    function _shareRef(id: string, email: string) {
        return Firestore.doc(db, 'shares', email, 'onoffswitches', id);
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
        for (const email of own.find((s) => s.id === id)?.sharedWith ?? []) {
            batch.delete(_shareRef(id, email));
        }
        batch.delete(Firestore.doc(col, id));
        await batch.commit();
    }

    return { create, rename, setState, share, unshare, destroy };
}

export function useOnOffSwitches(user: User) {
    const [own, setOwn] = useState<OnOffSwitchData[]>([]);
    const [shared, setShared] = useState<OnOffSwitchData[]>([]);

    useEffect(() => {
        const col = Firestore.collection(db, 'users', user.uid, 'onoffswitches');
        const q = Firestore.query(col, Firestore.orderBy('createdAt'));
        return Firestore.onSnapshot(q, (snap) => {
            setOwn(snap.docs.map(_switchData));
        });
    }, [user.uid]);

    useEffect(() => {
        if (!user.email) return;
        return _subscribeToShares(user.email, setShared);
    }, [user.uid, user.email]);

    return { own, shared, ..._switchActions(user, own) };
}
