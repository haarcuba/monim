import { useDebouncedCallback } from 'use-debounce';
import * as CommonButtons from '@/CommonButtons';
import { EditableName } from '@/EditableName';

export type SwitchState = 'on' | 'off';

export interface Props {
    name: string;
    state: SwitchState;
    isOwner?: boolean;
    sharedBy?: string;
    onSwitch?: (next: SwitchState) => void;
    onRename?: (name: string) => void;
    onShare?: () => void;
    onDelete?: () => void;
    debounceMS?: number;
}

const NEXT: Record<SwitchState, SwitchState> = { on: 'off', off: 'on' };
const LABELS: Record<SwitchState, string> = { on: 'ON', off: 'OFF' };

export function OnOffSwitch({
    name,
    state,
    isOwner = true,
    sharedBy,
    onSwitch,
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
                <div className="onoffswitch-name">{name}</div>
            )}
            {name !== '' && (
                <>
                    <button
                        data-testid="switch-button"
                        className={`onoffswitch onoffswitch-${state}`}
                        disabled={!isOwner}
                        onClick={() => onSwitch?.(NEXT[state])}
                    >
                        {LABELS[state]}
                    </button>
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
