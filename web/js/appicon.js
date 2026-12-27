// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Recto's own icon. In the Android app the reader chooses between two; AppIcon.java keeps the choice, on this device only,
// and changes the one on the Home Screen when the reader leaves Recto. A browser always has the first.
import { h, native, choice } from './ui.js'

const ICONS = { page: ['Page', 'icon.svg'], ribbon: ['Ribbon', 'icon-ribbon.svg'] }
const said = native?.icon?.()
let chosen = Object.hasOwn(ICONS, said) ? said : 'page'

const picture = (id, spec = 'img') => h(spec, { src: ICONS[id][1], alt: '', draggable: false })

/** The chosen icon, for the pages. The files are its only place there; the launcher has its drawings in res/drawable. */
export const appIcon = () => picture(chosen, 'img.app-icon')

const set = id => {
    if (id === chosen) return
    native.setIcon(chosen = id)
    for (const img of document.querySelectorAll('img.app-icon')) img.src = ICONS[id][1] // the card on Home, under the settings
}

export const iconRow = () => native?.setIcon ? h('div.set-row.levels', h('span', 'App Icon'),
    choice('div.app-icons', 'App Icon', Object.fromEntries(Object.entries(ICONS).map(([id, [name]]) => [id, h('button', picture(id), name)])), () => chosen, set),
    h('small', 'Changes when you leave Recto. You may have to put it back on your Home Screen.')) : null
