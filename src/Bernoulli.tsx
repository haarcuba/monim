import type { ReactNode } from 'react';
import { useDebouncedCallback } from 'use-debounce';
import * as CommonButtons from '@/CommonButtons';
import { EditableName } from '@/EditableName';
import { CheckIcon, CrossIcon, MinusIcon } from '@/Icons';

export type Attempt = 'success' | 'failure';

export interface Props {
    name: string;
    total: number;
    successes: number;
    isOwner?: boolean;
    sharedBy?: string;
    onAttempt?: (attempt: Attempt) => void;
    onRemoveAttempt?: (attempt: Attempt) => void;
    onRename?: (name: string) => void;
    onShare?: () => void;
    onDelete?: () => void;
    debounceMS?: number;
}

export function Bernoulli({
    name,
    total,
    successes,
    isOwner = true,
    sharedBy,
    onAttempt,
    onRemoveAttempt,
    onRename,
    onShare,
    onDelete,
    debounceMS = 300,
}: Props) {
    const debouncedOnRename = useDebouncedCallback(
        (newName: string) => onRename?.(newName),
        debounceMS
    );

    return (
        <div className="counter-card">
            {isOwner ? (
                <EditableName name={name} onChange={debouncedOnRename} />
            ) : (
                <div className="bernoulli-name">{name}</div>
            )}
            {name !== '' && (
                <>
                    {_Statistics(
                        total,
                        successes,
                        (attempt, count) =>
                            isOwner && _RemoveButton(attempt, count, onRemoveAttempt)
                    )}
                    {isOwner && _AttemptButtons(onAttempt)}
                    <div className="counter-actions">
                        {isOwner && CommonButtons.ShareDelete(onShare, onDelete)}
                        {sharedBy && (
                            <small data-testid="shared-by" className="shared-by">
                                {sharedBy}
                            </small>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}

function _AttemptButtons(onAttempt?: (attempt: Attempt) => void) {
    return (
        <div className="counter-row">
            <button
                data-testid="success-button"
                className="btn-success btn-icon"
                aria-label="Success"
                onClick={() => onAttempt?.('success')}
            >
                <CheckIcon />
            </button>
            <button
                data-testid="failure-button"
                className="btn-failure btn-icon"
                aria-label="Failure"
                onClick={() => onAttempt?.('failure')}
            >
                <CrossIcon />
            </button>
        </div>
    );
}

function _RemoveButton(
    attempt: Attempt,
    count: number,
    onRemoveAttempt?: (attempt: Attempt) => void
) {
    return (
        <button
            data-testid={`remove-${attempt}-button`}
            className="btn-ghost btn-icon"
            aria-label={`Remove one ${attempt}`}
            disabled={count === 0}
            title={`Remove one ${attempt}`}
            onClick={() => onRemoveAttempt?.(attempt)}
        >
            <MinusIcon />
        </button>
    );
}

function _Statistics(
    total: number,
    successes: number,
    removeButton: (attempt: Attempt, count: number) => ReactNode
) {
    const failures = total - successes;
    return (
        <div className="bernoulli-stats">
            <div>
                Total <span data-testid="total">{total}</span>
            </div>
            <div className="bernoulli-successes">
                <span className="bernoulli-label">Successes</span>
                <span data-testid="success-count">{successes}</span>
                <span data-testid="success-rate">{_rate(successes, total)}</span>
                {removeButton('success', successes)}
            </div>
            <small className="bernoulli-failures">
                <span className="bernoulli-label">Failures</span>
                <span data-testid="failure-count">{failures}</span>
                <span data-testid="failure-rate">{_rate(failures, total)}</span>
                {removeButton('failure', failures)}
            </small>
        </div>
    );
}

function _rate(part: number, total: number): string {
    if (total === 0) return '—';
    return `${((part / total) * 100).toFixed(1)}%`;
}
