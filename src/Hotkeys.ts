import { isTypingTarget } from './utils.js';

export type PostButton = 'favorite' | 'ocount' | 'bookmark';

export interface HotkeyActions {
  step(direction: 1 | -1): boolean;
  seek(direction: 1 | -1): boolean;
  togglePlay(): boolean;
  toggleMute(): boolean;
  press(button: PostButton): boolean;
  rate(key: number | 'clear'): boolean;
  toggleHelp(): boolean;
}

export interface Hotkey {
  keys: readonly string[];
  display: string;
  label: string;
  group: string;
  repeat?: boolean;
  run(actions: HotkeyActions, key: string): boolean;
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

export const HOTKEYS: readonly Hotkey[] = [
  { keys: ['ArrowDown', 'PageDown', ' '], display: '↓ / Space', label: 'Next post', group: 'Move', repeat: true, run: (a) => a.step(1) },
  { keys: ['ArrowUp', 'PageUp'], display: '↑', label: 'Previous post', group: 'Move', repeat: true, run: (a) => a.step(-1) },
  { keys: ['ArrowRight'], display: '→', label: 'Seek forward', group: 'Move', repeat: true, run: (a) => a.seek(1) },
  { keys: ['ArrowLeft'], display: '←', label: 'Seek back', group: 'Move', repeat: true, run: (a) => a.seek(-1) },
  { keys: ['k'], display: 'K', label: 'Play / pause', group: 'Play', run: (a) => a.togglePlay() },
  { keys: ['m'], display: 'M', label: 'Mute / unmute', group: 'Play', run: (a) => a.toggleMute() },
  { keys: ['f'], display: 'F', label: 'Favorite', group: 'Post', run: (a) => a.press('favorite') },
  { keys: ['o'], display: 'O', label: 'Add to o-count', group: 'Post', run: (a) => a.press('ocount') },
  { keys: ['b'], display: 'B', label: 'Bookmark marker', group: 'Post', run: (a) => a.press('bookmark') },
  { keys: DIGITS, display: '1-9, 0', label: 'Rate (0 = 10)', group: 'Post', run: (a, key) => a.rate(Number(key)) },
  { keys: ['Backspace', 'Delete'], display: 'Backspace', label: 'Clear rating', group: 'Post', run: (a) => a.rate('clear') },
  { keys: ['?'], display: '?', label: 'Show these shortcuts', group: 'Help', run: (a) => a.toggleHelp() },
];

function normalizeKey(key: string): string {
  return key.length === 1 ? key.toLowerCase() : key;
}

export function handleHotkey(event: KeyboardEvent, actions: HotkeyActions, table: readonly Hotkey[] = HOTKEYS): void {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
  if (isTypingTarget(event.target)) return;
  const key = normalizeKey(event.key);
  const hotkey = table.find((h) => h.keys.includes(key));
  if (!hotkey || (event.repeat && !hotkey.repeat)) return;
  if (hotkey.run(actions, key)) event.preventDefault();
}
