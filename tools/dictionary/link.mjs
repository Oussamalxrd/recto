// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// How "form to base word" is written down; unlink() in web/js/dictionary/lookup.js reads it and says what it means.
import { CAPITAL_FORM, CAPITAL_BASE, PARTICIPLE, OLD, LEAD, KINDS } from '../../web/js/dictionary/lookup.js'

export function link(key, base, { capitalForm, capitalBase, participle, old, lead, kind = '', relation = 0 }) {
    let same = 0; while (same < key.length && key[same] === base[same]) same++
    const sort = (capitalForm && CAPITAL_FORM) | (capitalBase && CAPITAL_BASE) | (participle && PARTICIPLE) | (old && OLD) | (lead && LEAD) | KINDS.indexOf(kind) << 4
    return String.fromCharCode(48 + sort) + (key.length - same).toString(36).padStart(2, '0') + base.slice(same) + (relation ? '|' + relation.toString(36) : '')
}
