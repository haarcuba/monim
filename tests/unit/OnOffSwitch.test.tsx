import { vi } from 'vitest';
import * as reactTesting from '@testing-library/react';
import { OnOffSwitch } from '@/OnOffSwitch';

describe('OnOffSwitch state', () => {
    it.each([
        { state: 'on', label: 'ON' },
        { state: 'off', label: 'OFF' },
    ] as const)('shows $state', ({ state, label }) => {
        reactTesting.render(<OnOffSwitch name="Lamp" state={state} />);
        const button = reactTesting.screen.getByTestId('switch-button');
        expect(button).toHaveClass(`onoffswitch-${state}`);
        expect(button).toHaveTextContent(label);
    });
});

describe('OnOffSwitch tapping', () => {
    it.each([
        { state: 'on', next: 'off' },
        { state: 'off', next: 'on' },
    ] as const)('asks to switch from $state to $next', ({ state, next }) => {
        const onSwitch = vi.fn();
        reactTesting.render(<OnOffSwitch name="Lamp" state={state} onSwitch={onSwitch} />);
        reactTesting.fireEvent.click(reactTesting.screen.getByTestId('switch-button'));
        expect(onSwitch).toHaveBeenCalledExactlyOnceWith(next);
    });
});

describe('OnOffSwitch name', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('must be named before it can be switched', async () => {
        const onRename = vi.fn();
        reactTesting.render(<OnOffSwitch name="" state="off" onRename={onRename} />);
        for (const id of ['switch-button', 'share-button', 'delete-button']) {
            expect(reactTesting.screen.queryByTestId(id)).not.toBeInTheDocument();
        }

        const input = reactTesting.screen.getByTestId('name-input');
        reactTesting.fireEvent.change(input, { target: { value: 'Lamp' } });
        reactTesting.fireEvent.keyDown(input, { key: 'Enter' });
        await reactTesting.act(async () => {
            vi.runAllTimers();
        });

        expect(onRename).toHaveBeenCalledExactlyOnceWith('Lamp');
    });
});

describe('OnOffSwitch view-only mode (isOwner=false)', () => {
    it('shows the state and owner, but cannot be switched or edited', () => {
        const onSwitch = vi.fn();
        reactTesting.render(
            <OnOffSwitch
                name="Lamp"
                state="on"
                isOwner={false}
                sharedBy="owner@example.com"
                onSwitch={onSwitch}
            />
        );
        expect(reactTesting.screen.getByText('Lamp')).toBeVisible();
        expect(reactTesting.screen.getByTestId('shared-by')).toHaveTextContent('owner@example.com');
        const button = reactTesting.screen.getByTestId('switch-button');
        expect(button).toHaveTextContent('ON');
        expect(button).toBeDisabled();
        reactTesting.fireEvent.click(button);
        expect(onSwitch).not.toHaveBeenCalled();
        for (const id of ['name-input', 'share-button', 'delete-button']) {
            expect(reactTesting.screen.queryByTestId(id)).not.toBeInTheDocument();
        }
    });
});

describe('OnOffSwitch actions', () => {
    it.each([
        { button: 'share-button', prop: 'onShare' },
        { button: 'delete-button', prop: 'onDelete' },
    ])('calls $prop when $button is clicked', ({ button, prop }) => {
        const callback = vi.fn();
        reactTesting.render(<OnOffSwitch name="Lamp" state="off" {...{ [prop]: callback }} />);
        reactTesting.fireEvent.click(reactTesting.screen.getByTestId(button));
        expect(callback).toHaveBeenCalledOnce();
    });
});
