import { useState } from 'react';
import { loadSetting, saveSetting } from '../lib/storage';
import { SOURCES_BY_CATEGORY } from '../sources';

export const LATEST = 'latest';

export type LoadState = { status: 'loading' } | { status: 'error'; message: string };

interface SourcePickerProps {
  selectedId: string;
  selectedLabel: string;
  onSelect: (id: string) => void;
  loadedIds: Set<string>;
  loadStates: Record<string, LoadState>;
}

const COLLAPSED_KEY = 'tnf:collapsed-categories';

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crt-amber';

/**
 * Feed picker. A sidebar list on wide screens; on narrow screens it folds into
 * a sticky "[ sources ]" bar so the feed isn't pushed below 50+ buttons.
 */
export function SourcePicker({ selectedId, selectedLabel, onSelect, loadedIds, loadStates }: SourcePickerProps) {
  const [open, setOpen] = useState(false); // narrow screens only
  const [collapsed, setCollapsed] = useState<string[]>(() => loadSetting(COLLAPSED_KEY, []));

  function toggleCategory(category: string) {
    const next = collapsed.includes(category)
      ? collapsed.filter((c) => c !== category)
      : [...collapsed, category];
    setCollapsed(next);
    saveSetting(COLLAPSED_KEY, next);
  }

  function select(id: string) {
    setOpen(false);
    onSelect(id);
  }

  return (
    <nav
      aria-label="Feed sources"
      className="sticky top-0 z-10 -mx-4 border-b border-dashed border-crt-line bg-crt-bg px-4 py-2 sm:-mx-6 sm:px-6 lg:top-0 lg:mx-0 lg:max-h-svh lg:self-start lg:overflow-y-auto lg:border-r lg:border-b-0 lg:bg-transparent lg:py-3 lg:pr-4 lg:pl-0"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="source-list"
        onClick={() => setOpen(!open)}
        className={`flex w-full cursor-pointer items-baseline gap-3 py-1 text-left text-sm lg:hidden ${focusRing}`}
      >
        <span className="shrink-0 tracking-wider text-crt-dim uppercase">[ sources {open ? '▴' : '▾'} ]</span>
        <span className="min-w-0 truncate text-crt-bright">&gt; {selectedLabel}</span>
      </button>

      <div
        id="source-list"
        className={`${open ? 'block' : 'hidden'} mt-2 max-h-[70svh] space-y-4 overflow-y-auto pb-2 lg:mt-0 lg:block lg:max-h-none lg:overflow-visible lg:pb-0`}
      >
        <SourceRow
          label="latest"
          hint="all feeds"
          active={selectedId === LATEST}
          onClick={() => select(LATEST)}
        />

        {SOURCES_BY_CATEGORY.map(([category, sources]) => {
          const isCollapsed = collapsed.includes(category);
          const listId = `category-${category}`;
          return (
            <section key={category}>
              <h2>
                <button
                  type="button"
                  aria-expanded={!isCollapsed}
                  aria-controls={listId}
                  onClick={() => toggleCategory(category)}
                  className={`flex w-full cursor-pointer items-baseline justify-between px-2 py-1 text-xs tracking-widest text-crt-dim uppercase hover:text-crt-fg ${focusRing}`}
                >
                  <span>
                    # {category} <span className="tracking-normal">({sources.length})</span>
                  </span>
                  <span aria-hidden="true">{isCollapsed ? '[+]' : '[-]'}</span>
                </button>
              </h2>
              {!isCollapsed && (
                <ul id={listId}>
                  {sources.map((source) => (
                    <li key={source.id}>
                      <SourceRow
                        label={source.name}
                        active={selectedId === source.id}
                        loaded={loadedIds.has(source.id)}
                        state={loadStates[source.id]}
                        onClick={() => select(source.id)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </nav>
  );
}

interface SourceRowProps {
  label: string;
  hint?: string;
  active: boolean;
  loaded?: boolean;
  state?: LoadState;
  onClick: () => void;
}

function SourceRow({ label, hint, active, loaded, state, onClick }: SourceRowProps) {
  return (
    <button
      type="button"
      aria-current={active ? 'true' : undefined}
      onClick={onClick}
      className={`flex w-full cursor-pointer items-baseline gap-2 px-2 py-1 text-left text-[0.8125rem] transition-colors ${focusRing} ${
        active ? 'bg-crt-fg text-crt-bg' : 'hover:bg-crt-panel hover:text-crt-bright'
      }`}
    >
      <span aria-hidden="true" className="w-2 shrink-0">
        {active ? '>' : ''}
      </span>
      <span className="min-w-0 flex-1 truncate">
        {label}
        {hint && <span className={active ? 'ml-2 opacity-70' : 'ml-2 text-crt-dim'}>({hint})</span>}
      </span>
      <StatusMark loaded={loaded} state={state} active={active} />
    </button>
  );
}

function StatusMark({ loaded, state, active }: { loaded?: boolean; state?: LoadState; active: boolean }) {
  if (state?.status === 'loading') {
    return (
      <span aria-label="loading" className={`motion-safe:animate-blink ${active ? '' : 'text-crt-amber'}`}>
        …
      </span>
    );
  }
  if (state?.status === 'error') {
    return (
      <span aria-label="failed to load" title={state.message} className={active ? '' : 'text-crt-red'}>
        !
      </span>
    );
  }
  if (loaded) {
    return (
      <span aria-label="loaded" className={active ? 'opacity-70' : 'text-crt-dim'}>
        ✓
      </span>
    );
  }
  return null;
}
