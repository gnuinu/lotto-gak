import { useRef } from 'react';

import { useI18n, type MessageKey } from '../i18n/index.ts';
import { useLottoStore, type TabId } from '../store/useLottoStore.ts';

const TABS: { id: TabId; labelKey: MessageKey }[] = [
  { id: 'draw', labelKey: 'tabs.draw' },
  { id: 'filter', labelKey: 'tabs.filter' },
  { id: 'history', labelKey: 'tabs.history' },
  { id: 'win', labelKey: 'tabs.win' },
];

export function tabButtonId(id: TabId): string {
  return `tab-${id}`;
}

export function tabPanelId(id: TabId): string {
  return `panel-${id}`;
}

export function Tabs() {
  const tab = useLottoStore((s) => s.tab);
  const setTab = useLottoStore((s) => s.setTab);
  const historyCount = useLottoStore((s) => s.history.length);
  const t = useI18n((s) => s.t);
  const listRef = useRef<HTMLDivElement>(null);

  const moveFocus = (index: number) => {
    const next = TABS[(index + TABS.length) % TABS.length];
    setTab(next.id);
    listRef.current
      ?.querySelector<HTMLButtonElement>(`#${tabButtonId(next.id)}`)
      ?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent, index: number) => {
    if (event.key === 'ArrowRight') moveFocus(index + 1);
    else if (event.key === 'ArrowLeft') moveFocus(index - 1);
    else if (event.key === 'Home') moveFocus(0);
    else if (event.key === 'End') moveFocus(TABS.length - 1);
    else return;
    event.preventDefault();
  };

  return (
    <div className="tabs" role="tablist" aria-label={t('tabs.ariaLabel')} ref={listRef}>
      {TABS.map(({ id, labelKey }, index) => {
        const selected = tab === id;
        return (
          <button
            key={id}
            id={tabButtonId(id)}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={tabPanelId(id)}
            tabIndex={selected ? 0 : -1}
            className="tabs__item"
            onClick={() => setTab(id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
          >
            {t(labelKey)}
            {id === 'history' && historyCount > 0 && (
              <span className="tabs__badge">{historyCount}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
