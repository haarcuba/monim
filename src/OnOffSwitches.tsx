import type { ReactElement } from 'react';
import { OnOffSwitch } from '@/OnOffSwitch';
import { ShareModal } from '@/ShareModal';
import { WidgetTab } from '@/WidgetTab';
import { useOnOffSwitches, type OnOffSwitchData } from '@/useOnOffSwitches';

type Switches = ReturnType<typeof useOnOffSwitches>;

interface Sharing {
    id: string | null;
    set: (id: string | null) => void;
}

function Item(s: OnOffSwitchData, switches: Switches, sharing: Sharing): ReactElement {
    return (
        <div key={s.id} className="counter-item">
            <OnOffSwitch
                name={s.name}
                state={s.state}
                onSwitch={(next) => switches.setState(s.id, next)}
                onRename={(name) => switches.rename(s.id, name)}
                onShare={() => sharing.set(s.id)}
                onDelete={() => switches.destroy(s.id)}
            />
            {sharing.id === s.id && (
                <ShareModal
                    sharedWith={s.sharedWith ?? []}
                    onShare={(email) => {
                        switches.share(s.id, email);
                        sharing.set(null);
                    }}
                    onUnshare={(email) => {
                        switches.unshare(s.id, email);
                        sharing.set(null);
                    }}
                    onClose={() => sharing.set(null)}
                />
            )}
        </div>
    );
}

function SharedItem(s: OnOffSwitchData): ReactElement {
    return (
        <div key={s.id} className="counter-item">
            <OnOffSwitch name={s.name} state={s.state} isOwner={false} sharedBy={s.ownerEmail} />
        </div>
    );
}

export function Tab(switches: Switches, sharing: Sharing) {
    return WidgetTab(
        switches.own,
        switches.shared,
        (s) => Item(s, switches, sharing),
        (s) => SharedItem(s),
        '+ on/off',
        switches.create
    );
}
