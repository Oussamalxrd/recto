// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The rows of the menu on marked words: reader.js gives each something to do, a demonstration only shows them (demos.js).
const ROWS = [['highlight', 'Highlight'], ['note', 'Add Note'], '-', ['translate', 'Translate'], ['lookup', 'Look Up'], ['search', 'Search'], ['copy', 'Copy'], '-', ['share', 'Share…']]

/** act: what each row does, by its icon. */
export const passageMenu = (act = {}) => ({ width: 216, items: ROWS.map(r => r === '-' ? r : { icon: r[0], label: r[1], action: act[r[0]] }) })
/** px between the words and this menu, for the handles at both ends. */
export const ROOM = { above: 12, below: 14 }
