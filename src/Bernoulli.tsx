import { useDebouncedCallback } from 'use-debounce';
import * as CommonButtons from '@/CommonButtons';
import { EditableName } from '@/EditableName';
import { CheckIcon, CrossIcon } from '@/Icons';

export type Attempt = 'success' | 'failure';

export interface Props {
    name: string;
    total: number;
    successes: number;
    isOwner?: boolean;
    sharedBy?: string;
    onAttempt?: (attempt: Attempt) => void;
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
                    {_Statistics(total, successes)}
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

function _Statistics(total: number, successes: number) {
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
            </div>
            <small className="bernoulli-failures">
                <span className="bernoulli-label">Failures</span>
                <span data-testid="failure-count">{failures}</span>
                <span data-testid="failure-rate">{_rate(failures, total)}</span>
            </small>
        </div>
    );
}

function _rate(part: number, total: number): string {
    if (total === 0) return '—';
    return `${((part / total) * 100).toFixed(1)}%`;
}
