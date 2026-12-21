export type Tab = 'counters' | 'fastwatches' | 'bernoullis';

interface Props {
    activeTab: Tab;
    setActiveTab: (tab: Tab) => void;
}

const TABS: [tab: Tab, label: string][] = [
    ['counters', 'Counters'],
    ['fastwatches', 'FastWatch'],
    ['bernoullis', 'Bernoulli'],
];

export function TabBar({ activeTab, setActiveTab }: Props) {
    return (
        <div className="tab-bar">
            {TABS.map(([tab, label]) => (
                <button
                    key={tab}
                    className={`tab-button${activeTab === tab ? ' active' : ''}`}
                    onClick={() => setActiveTab(tab)}
                >
                    {label}
                </button>
            ))}
        </div>
    );
}
