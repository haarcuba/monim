import { vi } from 'vitest';
import * as reactTesting from '@testing-library/react';
import { Bernoulli } from '@/Bernoulli';

describe('Bernoulli statistics', () => {
    it('shows total, successes, failures and their rates', () => {
        reactTesting.render(<Bernoulli name="Free throws" total={8} successes={5} />);

        expect(reactTesting.screen.getByTestId('total')).toHaveTextContent('8');
        expect(reactTesting.screen.getByTestId('success-count')).toHaveTextContent('5');
        expect(reactTesting.screen.getByTestId('success-rate')).toHaveTextContent('62.5%');
        expect(reactTesting.screen.getByTestId('failure-count')).toHaveTextContent('3');
        expect(reactTesting.screen.getByTestId('failure-rate')).toHaveTextContent('37.5%');
    });

    it('shows — for the rates when there are no attempts yet', () => {
        reactTesting.render(<Bernoulli name="Free throws" total={0} successes={0} />);

        expect(reactTesting.screen.getByTestId('success-rate')).toHaveTextContent('—');
        expect(reactTesting.screen.getByTestId('failure-rate')).toHaveTextContent('—');
    });
});

describe('Bernoulli attempts', () => {
    it('reports a success when the check-mark is clicked', () => {
        const onAttempt = vi.fn();
        reactTesting.render(
            <Bernoulli name="Free throws" total={8} successes={5} onAttempt={onAttempt} />
        );
        reactTesting.fireEvent.click(reactTesting.screen.getByTestId('success-button'));
        expect(onAttempt).toHaveBeenCalledExactlyOnceWith('success');
    });

    it('reports a failure when the X is clicked', () => {
        const onAttempt = vi.fn();
        reactTesting.render(
            <Bernoulli name="Free throws" total={8} successes={5} onAttempt={onAttempt} />
        );
        reactTesting.fireEvent.click(reactTesting.screen.getByTestId('failure-button'));
        expect(onAttempt).toHaveBeenCalledExactlyOnceWith('failure');
    });
});

describe('Bernoulli view-only mode (isOwner=false)', () => {
    it('shows the statistics and owner, but no way to edit', () => {
        reactTesting.render(
            <Bernoulli
                name="Free throws"
                total={8}
                successes={5}
                isOwner={false}
                sharedBy="owner@example.com"
            />
        );
        expect(reactTesting.screen.getByText('Free throws')).toBeVisible();
        expect(reactTesting.screen.getByTestId('total')).toHaveTextContent('8');
        expect(reactTesting.screen.getByTestId('shared-by')).toHaveTextContent('owner@example.com');
        for (const id of [
            'success-button',
            'failure-button',
            'remove-success-button',
            'remove-failure-button',
            'name-input',
            'share-button',
            'delete-button',
        ]) {
            expect(reactTesting.screen.queryByTestId(id)).not.toBeInTheDocument();
        }
    });
});

describe('Bernoulli actions', () => {
    it.each([
        { button: 'share-button', prop: 'onShare' },
        { button: 'delete-button', prop: 'onDelete' },
    ])('calls $prop when $button is clicked', ({ button, prop }) => {
        const callback = vi.fn();
        reactTesting.render(
            <Bernoulli name="Free throws" total={8} successes={5} {...{ [prop]: callback }} />
        );
        reactTesting.fireEvent.click(reactTesting.screen.getByTestId(button));
        expect(callback).toHaveBeenCalledOnce();
    });
});

describe('Bernoulli name', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('must be named before attempts can be recorded', async () => {
        const onRename = vi.fn();
        reactTesting.render(<Bernoulli name="" total={0} successes={0} onRename={onRename} />);
        expect(reactTesting.screen.queryByTestId('success-button')).not.toBeInTheDocument();

        const input = reactTesting.screen.getByTestId('name-input');
        reactTesting.fireEvent.change(input, { target: { value: 'Free throws' } });
        reactTesting.fireEvent.keyDown(input, { key: 'Enter' });
        await reactTesting.act(async () => {
            vi.runAllTimers();
        });

        expect(onRename).toHaveBeenCalledExactlyOnceWith('Free throws');
    });
});

describe('Bernoulli corrections', () => {
    it.each(['success', 'failure'])('removes a mistaken %s', (attempt) => {
        const onRemoveAttempt = vi.fn();
        reactTesting.render(
            <Bernoulli
                name="Free throws"
                total={8}
                successes={5}
                onRemoveAttempt={onRemoveAttempt}
            />
        );
        reactTesting.fireEvent.click(reactTesting.screen.getByTestId(`remove-${attempt}-button`));
        expect(onRemoveAttempt).toHaveBeenCalledExactlyOnceWith(attempt);
    });

    it.each([
        { attempt: 'success', other: 'failure', successes: 0 },
        { attempt: 'failure', other: 'success', successes: 2 },
    ])('cannot remove a $attempt when there are none', ({ attempt, other, successes }) => {
        reactTesting.render(<Bernoulli name="Free throws" total={2} successes={successes} />);
        expect(reactTesting.screen.getByTestId(`remove-${attempt}-button`)).toBeDisabled();
        expect(reactTesting.screen.getByTestId(`remove-${other}-button`)).toBeEnabled();
    });
});
