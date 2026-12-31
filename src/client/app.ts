import { pressEscape } from './keyboard.ts';
import { startLocalGame } from './local-game.ts';
import { showMenu } from './menu.ts';
import { startOnlineGame } from './online-game.ts';
import { isOnlineAvailable } from './online-status.ts';

const TITLE = 'Duel Shooting';

const MODES = {
  demo: { name: 'Demo', summary: 'Watch the computer fight itself', guide: null },
  training: {
    name: 'Training',
    summary: 'Practice on an enemy that never attacks',
    guide:
      'Choose a ship and bring down Rose Red. It never attacks, so take your time, or try to beat your best time.',
  },
  offline: {
    name: 'Offline',
    summary: 'Fight against the computer',
    guide: 'Choose a ship for a one-on-one fight against the computer.',
  },
  online: {
    name: 'Online',
    summary: 'Fight against another player',
    guide: 'Choose a ship for a one-on-one fight against another player.',
  },
} as const;

type Mode = keyof typeof MODES;

const MODE_NAMES = Object.keys(MODES) as Mode[];

function find<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`${selector} is missing`);
  return element;
}

/**
 * Shows the menu, or the mode in the fragment of the URL, such as #offline. The mode survives a
 * reload that way, and the back button of the browser returns to the menu.
 */
export function startApp(): void {
  const field = find('#field');
  const title = find('#field h1');
  const manual = find('#manual');
  const guide = find('#guide');
  const chat = find('#chat');
  const menuButton = find('#menu-button');
  /** As of the last check. Every visit to the menu checks again. */
  let isOnline = false;
  let quit: (() => void) | null = null;
  let lastMode: Mode | undefined;

  const readMode = (): Mode | null => {
    const mode = MODE_NAMES.find((name) => `#${name}` === location.hash);
    return !mode || (mode === 'online' && !isOnline) ? null : mode;
  };

  const start = (mode: Mode | null): (() => void) => {
    if (!mode) {
      const items = MODE_NAMES.map((name) => ({
        value: name,
        name: MODES[name].name,
        ...(name === 'online' && !isOnline
          ? { summary: 'Not available here', isDisabled: true }
          : { summary: MODES[name].summary }),
      }));
      const closeMenu = showMenu(field, items, navigate, lastMode);
      const closing = new AbortController();
      void checkOnline(closing.signal);
      return () => {
        closing.abort();
        closeMenu();
      };
    }
    const exit = (): void => navigate(null);
    return mode === 'online' ? startOnlineGame(exit) : startLocalGame(mode, exit);
  };

  /** Updates the menu, or starts the online mode if the URL asks for it. */
  const checkOnline = async (signal: AbortSignal): Promise<void> => {
    const isAvailable = await isOnlineAvailable(signal);
    if (signal.aborted || isAvailable === isOnline) return;
    isOnline = isAvailable;
    // The new menu keeps the focus where the player has moved it.
    const buttons = [...field.querySelectorAll('button')];
    const focused = buttons.indexOf(document.activeElement as HTMLButtonElement);
    lastMode = MODE_NAMES[focused] ?? lastMode;
    open();
  };

  const open = (): void => {
    quit?.();
    const mode = readMode();
    const name = mode ? `${TITLE} ${MODES[mode].name}` : TITLE;
    document.title = name;
    title.textContent = name;
    guide.textContent = (mode && MODES[mode].guide) ?? '';
    // Before the mode starts, because it fits the field into the remaining space.
    manual.hidden = !guide.textContent;
    chat.hidden = mode !== 'online';
    window.scrollTo(0, 0);
    quit = start(mode);
    lastMode = mode ?? lastMode;
  };

  function navigate(mode: Mode | null): void {
    history.pushState(null, '', mode ? `#${mode}` : location.pathname + location.search);
    open();
  }

  // Also fires when the player edits the fragment.
  window.addEventListener('popstate', open);
  // Does whatever Escape does at the moment, for players without a keyboard.
  menuButton.addEventListener('click', () => {
    menuButton.blur();
    pressEscape();
  });
  open();
}
