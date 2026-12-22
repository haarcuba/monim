import type { ReactElement } from 'react';

export function WidgetTab<T extends { id: string }>(
    own: T[],
    shared: T[],
    renderOwnItem: (item: T) => ReactElement,
    renderSharedItem: (item: T) => ReactElement,
    addLabel: string,
    onCreate: () => void
) {
    return (
        <>
            <section id="center">
                {own.map(renderOwnItem)}
                <button className="add-counter-btn" onClick={onCreate}>
                    {addLabel}
                </button>
            </section>
            {shared.length > 0 && (
                <section id="shared">
                    <p className="shared-section-label">Shared with you</p>
                    {shared.map(renderSharedItem)}
                </section>
            )}
        </>
    );
}
