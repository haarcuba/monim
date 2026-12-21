import type { ReactElement } from 'react';
import { Bernoulli } from '@/Bernoulli';
import { ShareModal } from '@/ShareModal';
import { useBernoullis, type BernoulliData } from '@/useBernoullis';

export function Item(
    b: BernoulliData,
    bernoullis: ReturnType<typeof useBernoullis>,
    currentlySharingId: string | null,
    setCurrentlySharing: (id: string | null) => void
): ReactElement {
    return (
        <div key={b.id} className="counter-item">
            <Bernoulli
                name={b.name}
                total={b.total}
                successes={b.successes}
                onAttempt={(attempt) => bernoullis.recordAttempt(b.id, attempt)}
                onRemoveAttempt={(attempt) => bernoullis.removeAttempt(b.id, attempt)}
                onRename={(name) => bernoullis.rename(b.id, name)}
                onShare={() => setCurrentlySharing(b.id)}
                onDelete={() => bernoullis.destroy(b.id)}
            />
            {currentlySharingId === b.id && (
                <ShareModal
                    sharedWith={b.sharedWith ?? []}
                    onShare={(email) => {
                        bernoullis.share(b.id, email);
                        setCurrentlySharing(null);
                    }}
                    onUnshare={(email) => {
                        bernoullis.unshare(b.id, email);
                        setCurrentlySharing(null);
                    }}
                    onClose={() => setCurrentlySharing(null)}
                />
            )}
        </div>
    );
}

export function SharedItem(b: BernoulliData): ReactElement {
    return (
        <div key={b.id} className="counter-item">
            <Bernoulli
                name={b.name}
                total={b.total}
                successes={b.successes}
                isOwner={false}
                sharedBy={b.ownerEmail}
            />
        </div>
    );
}
