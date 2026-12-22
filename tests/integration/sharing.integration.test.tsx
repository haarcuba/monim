import { vi } from 'vitest';
import * as fs from 'fs';
import ChildProcess from 'child_process';
import Net from 'net';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import * as FireStore from 'firebase/firestore';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '@/App';

let testEnv: RulesTestEnvironment;
let emulatorProcess: ChildProcess.ChildProcess;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let userBDb: any;

function waitForEmulator(port: number, timeoutMs = 30_000): Promise<void> {
    return new Promise((resolve, reject) => {
        const deadline = Date.now() + timeoutMs;
        function probe() {
            const socket = Net.createConnection(port, 'localhost');
            socket.on('connect', () => {
                socket.destroy();
                resolve();
            });
            socket.on('error', () => {
                if (Date.now() >= deadline) reject(new Error(`Emulator not ready on port ${port}`));
                else setTimeout(probe, 500);
            });
        }
        probe();
    });
}

vi.mock('@/firebase', () => ({
    get db() {
        return userBDb;
    },
    auth: {},
    googleProvider: {},
}));

vi.mock('@/AuthContext', () => ({
    useAuth: vi.fn().mockReturnValue({
        user: {
            uid: 'user-b-uid',
            email: 'user-b@example.com',
            displayName: 'User B',
            photoURL: null,
        },
        loading: false,
        signIn: vi.fn(),
        signOut: vi.fn(),
    }),
}));

const EMULATOR_PORT = 8080;
const USER_A_UID = 'user-a-uid';
const USER_A_EMAIL = 'user-a@example.com';
const USER_B_EMAIL = 'user-b@example.com';
const COUNTER_ID = 'shared-counter-1';

beforeAll(async () => {
    emulatorProcess = ChildProcess.spawn('firebase', ['emulators:start', '--only', 'firestore'], {
        stdio: 'pipe',
    });
    await waitForEmulator(EMULATOR_PORT);
    testEnv = await initializeTestEnvironment({
        projectId: 'test-project',
        firestore: {
            rules: fs.readFileSync('firestore.rules', 'utf8'),
            host: 'localhost',
            port: EMULATOR_PORT,
        },
    });
}, 40_000);

afterAll(async () => {
    await testEnv?.cleanup();
    emulatorProcess?.kill();
});

beforeEach(async () => {
    // a fresh client per test: a shared one keeps cached data and connection errors between tests
    userBDb = testEnv.authenticatedContext('user-b-uid', { email: USER_B_EMAIL }).firestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const adminDb = ctx.firestore();
        await FireStore.setDoc(
            FireStore.doc(adminDb, 'users', USER_A_UID, 'counters', COUNTER_ID),
            {
                name: 'Apples',
                count: 0,
                createdAt: null,
                sharedWith: [USER_B_EMAIL],
            }
        );
        await FireStore.setDoc(
            FireStore.doc(adminDb, 'shares', USER_B_EMAIL, 'counters', COUNTER_ID),
            {
                ownerUid: USER_A_UID,
                ownerEmail: USER_A_EMAIL,
            }
        );
    });
});

afterEach(async () => {
    cleanup(); // unsubscribe the app before its data is wiped
    await testEnv.clearFirestore();
});

describe('counter sharing', () => {
    it('user B sees a counter shared by user A', async () => {
        render(<App />);

        expect(await screen.findByText('Apples')).toBeInTheDocument();
        expect(await screen.findByTestId('shared-by')).toHaveTextContent(USER_A_EMAIL);
        expect(await screen.findByTestId('counter')).toHaveTextContent('0');
    });

    it('user B sees the count update when user A increments', async () => {
        render(<App />);
        expect(await screen.findByText('Apples')).toBeInTheDocument();

        const aDb = testEnv.authenticatedContext(USER_A_UID, { email: USER_A_EMAIL }).firestore();
        await FireStore.updateDoc(FireStore.doc(aDb, 'users', USER_A_UID, 'counters', COUNTER_ID), {
            count: 1,
        });

        await waitFor(() => {
            expect(screen.getByTestId('counter')).toHaveTextContent('1');
        });
    });

    it('user B no longer sees the counter after user A removes the share', async () => {
        render(<App />);
        expect(await screen.findByText('Apples')).toBeInTheDocument();

        const aDb = testEnv.authenticatedContext(USER_A_UID, { email: USER_A_EMAIL }).firestore();
        await FireStore.deleteDoc(
            FireStore.doc(aDb, 'shares', USER_B_EMAIL, 'counters', COUNTER_ID)
        );
        await FireStore.updateDoc(FireStore.doc(aDb, 'users', USER_A_UID, 'counters', COUNTER_ID), {
            sharedWith: FireStore.arrayRemove(USER_B_EMAIL),
        });

        await waitFor(() => {
            expect(screen.queryByText('Apples')).not.toBeInTheDocument();
        });
    });
});

describe('Bernoulli', () => {
    it('owner creates one and records attempts', async () => {
        render(<App />);
        fireEvent.click(screen.getByText('Bernoulli'));
        fireEvent.click(screen.getByText('+ bernoulli'));

        const nameInput = await screen.findByTestId('name-input');
        fireEvent.change(nameInput, { target: { value: 'Free throws' } });
        fireEvent.keyDown(nameInput, { key: 'Enter' });

        fireEvent.click(await screen.findByTestId('success-button'));
        fireEvent.click(screen.getByTestId('success-button'));
        fireEvent.click(screen.getByTestId('failure-button'));

        await waitFor(() => expect(screen.getByTestId('total')).toHaveTextContent('3'));
        expect(screen.getByTestId('success-count')).toHaveTextContent('2');
        expect(screen.getByTestId('failure-count')).toHaveTextContent('1');

        // read through a separate client, so this passes only if the data reached the server
        const otherDevice = testEnv
            .authenticatedContext('user-b-uid', { email: USER_B_EMAIL })
            .firestore();
        const onServer = vi.fn();
        const unsubscribe = FireStore.onSnapshot(
            FireStore.collection(otherDevice, 'users', 'user-b-uid', 'bernoullis'),
            (snap) => onServer(snap.docs.map((d) => d.data()))
        );
        await waitFor(() =>
            expect(onServer).toHaveBeenLastCalledWith([
                expect.objectContaining({
                    name: 'Free throws',
                    total: 3,
                    successes: 2,
                }),
            ])
        );
        unsubscribe();
    });

    it('user B sees a shared one, read-only and live, until user A revokes it', async () => {
        const aDb = testEnv.authenticatedContext(USER_A_UID, { email: USER_A_EMAIL }).firestore();
        const ref = FireStore.doc(aDb, 'users', USER_A_UID, 'bernoullis', 'b1');
        const shareRef = FireStore.doc(aDb, 'shares', USER_B_EMAIL, 'bernoullis', 'b1');
        await FireStore.setDoc(ref, {
            name: 'Penalties',
            total: 4,
            successes: 3,
            createdAt: null,
            sharedWith: [USER_B_EMAIL],
        });
        await FireStore.setDoc(shareRef, { ownerUid: USER_A_UID, ownerEmail: USER_A_EMAIL });

        render(<App />);
        fireEvent.click(screen.getByText('Bernoulli'));
        expect(await screen.findByText('Penalties')).toBeInTheDocument();
        expect(screen.getByTestId('shared-by')).toHaveTextContent(USER_A_EMAIL);
        expect(screen.getByTestId('success-rate')).toHaveTextContent('75.0%');
        expect(screen.queryByTestId('success-button')).not.toBeInTheDocument();

        await FireStore.updateDoc(ref, { total: 5 });
        await waitFor(() => expect(screen.getByTestId('success-rate')).toHaveTextContent('60.0%'));

        await FireStore.deleteDoc(shareRef);
        await waitFor(() => expect(screen.queryByText('Penalties')).not.toBeInTheDocument());
    });

    it('owner can share, revoke, and delete; deleting also removes the share', async () => {
        await FireStore.setDoc(
            FireStore.doc(userBDb, 'users', 'user-b-uid', 'bernoullis', 'mine'),
            { name: 'Mine', total: 2, successes: 1, createdAt: FireStore.serverTimestamp() }
        );
        const aDb = testEnv.authenticatedContext(USER_A_UID, { email: USER_A_EMAIL }).firestore();
        const sharedWithA = vi.fn();
        const unsubscribe = FireStore.onSnapshot(
            FireStore.collection(aDb, 'shares', USER_A_EMAIL, 'bernoullis'),
            (snap) => sharedWithA(snap.docs.map((d) => d.id))
        );
        const expectSharedWithA = (ids: string[]) =>
            waitFor(() => expect(sharedWithA).toHaveBeenLastCalledWith(ids));
        const share = () => {
            fireEvent.click(screen.getByTestId('share-button'));
            const input = screen.getByTestId('share-email-input');
            fireEvent.change(input, { target: { value: USER_A_EMAIL } });
            fireEvent.click(screen.getByTestId('share-submit'));
        };

        render(<App />);
        fireEvent.click(screen.getByText('Bernoulli'));
        await screen.findByText('Mine');

        share();
        await expectSharedWithA(['mine']);

        fireEvent.click(screen.getByTestId('share-button'));
        fireEvent.click(await screen.findByText('Revoke'));
        await expectSharedWithA([]);

        share();
        await expectSharedWithA(['mine']);
        fireEvent.click(screen.getByTestId('delete-button'));
        await expectSharedWithA([]);
        expect(screen.queryByText('Mine')).not.toBeInTheDocument();
        unsubscribe();
    });

    it('owner can remove mistaken entries', async () => {
        const ref = FireStore.doc(userBDb, 'users', 'user-b-uid', 'bernoullis', 'mine');
        await FireStore.setDoc(ref, {
            name: 'Mine',
            total: 5,
            successes: 3,
            createdAt: FireStore.serverTimestamp(),
        });
        const expectCounts = (successes: string, failures: string) =>
            waitFor(() => {
                expect(screen.getByTestId('success-count')).toHaveTextContent(successes);
                expect(screen.getByTestId('failure-count')).toHaveTextContent(failures);
            });

        render(<App />);
        fireEvent.click(screen.getByText('Bernoulli'));
        await screen.findByText('Mine');

        fireEvent.click(screen.getByTestId('remove-success-button'));
        await expectCounts('2', '2');
        fireEvent.click(screen.getByTestId('remove-failure-button'));
        await expectCounts('2', '1');

        const otherDevice = testEnv
            .authenticatedContext('user-b-uid', { email: USER_B_EMAIL })
            .firestore();
        const onServer = vi.fn();
        const unsubscribe = FireStore.onSnapshot(
            FireStore.doc(otherDevice, 'users', 'user-b-uid', 'bernoullis', 'mine'),
            (snap) => onServer(snap.data())
        );
        await waitFor(() =>
            expect(onServer).toHaveBeenLastCalledWith(
                expect.objectContaining({ total: 3, successes: 2 })
            )
        );
        unsubscribe();
    });
});

describe('OnOffSwitch', () => {
    it('owner creates one and switches it', async () => {
        render(<App />);
        fireEvent.click(screen.getByText('ON/OFF'));
        fireEvent.click(screen.getByText('+ on/off'));

        const nameInput = await screen.findByTestId('name-input');
        fireEvent.change(nameInput, { target: { value: 'Lamp' } });
        fireEvent.keyDown(nameInput, { key: 'Enter' });

        const button = await screen.findByTestId('switch-button');
        expect(button).toHaveTextContent('OFF');
        fireEvent.click(button);
        await waitFor(() => expect(button).toHaveTextContent('ON'));

        // read through a separate client, so this passes only if the data reached the server
        const otherDevice = testEnv
            .authenticatedContext('user-b-uid', { email: USER_B_EMAIL })
            .firestore();
        const onServer = vi.fn();
        const unsubscribe = FireStore.onSnapshot(
            FireStore.collection(otherDevice, 'users', 'user-b-uid', 'onoffswitches'),
            (snap) => onServer(snap.docs.map((d) => d.data()))
        );
        await waitFor(() =>
            expect(onServer).toHaveBeenLastCalledWith([
                expect.objectContaining({ name: 'Lamp', state: 'on' }),
            ])
        );
        unsubscribe();

        fireEvent.click(button);
        await waitFor(() => expect(button).toHaveTextContent('OFF'));
    });

    it('user B sees a shared one, read-only and live, until user A revokes it', async () => {
        const aDb = testEnv.authenticatedContext(USER_A_UID, { email: USER_A_EMAIL }).firestore();
        const ref = FireStore.doc(aDb, 'users', USER_A_UID, 'onoffswitches', 's1');
        const shareRef = FireStore.doc(aDb, 'shares', USER_B_EMAIL, 'onoffswitches', 's1');
        await FireStore.setDoc(ref, {
            name: 'Porch light',
            state: 'off',
            createdAt: null,
            sharedWith: [USER_B_EMAIL],
        });
        await FireStore.setDoc(shareRef, { ownerUid: USER_A_UID, ownerEmail: USER_A_EMAIL });

        render(<App />);
        fireEvent.click(screen.getByText('ON/OFF'));
        expect(await screen.findByText('Porch light')).toBeInTheDocument();
        expect(screen.getByTestId('shared-by')).toHaveTextContent(USER_A_EMAIL);
        const button = screen.getByTestId('switch-button');
        expect(button).toBeDisabled();

        await FireStore.updateDoc(ref, { state: 'on' });
        await waitFor(() => expect(button).toHaveTextContent('ON'));

        await FireStore.deleteDoc(shareRef);
        await waitFor(() => expect(screen.queryByText('Porch light')).not.toBeInTheDocument());
    });

    it('owner can share, revoke, and delete; deleting also removes the share', async () => {
        await FireStore.setDoc(
            FireStore.doc(userBDb, 'users', 'user-b-uid', 'onoffswitches', 'mine'),
            { name: 'Mine', state: 'off', createdAt: FireStore.serverTimestamp() }
        );
        const aDb = testEnv.authenticatedContext(USER_A_UID, { email: USER_A_EMAIL }).firestore();
        const sharedWithA = vi.fn();
        const unsubscribe = FireStore.onSnapshot(
            FireStore.collection(aDb, 'shares', USER_A_EMAIL, 'onoffswitches'),
            (snap) => sharedWithA(snap.docs.map((d) => d.id))
        );
        const expectSharedWithA = (ids: string[]) =>
            waitFor(() => expect(sharedWithA).toHaveBeenLastCalledWith(ids));
        const share = () => {
            fireEvent.click(screen.getByTestId('share-button'));
            const input = screen.getByTestId('share-email-input');
            fireEvent.change(input, { target: { value: USER_A_EMAIL } });
            fireEvent.click(screen.getByTestId('share-submit'));
        };

        render(<App />);
        fireEvent.click(screen.getByText('ON/OFF'));
        await screen.findByText('Mine');

        share();
        await expectSharedWithA(['mine']);

        fireEvent.click(screen.getByTestId('share-button'));
        fireEvent.click(await screen.findByText('Revoke'));
        await expectSharedWithA([]);

        share();
        await expectSharedWithA(['mine']);
        fireEvent.click(screen.getByTestId('delete-button'));
        await expectSharedWithA([]);
        expect(screen.queryByText('Mine')).not.toBeInTheDocument();
        unsubscribe();
    });
});
