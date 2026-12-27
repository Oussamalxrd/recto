// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The reader's own order of books ("Manual"): a list of ids, for the library or for one collection.

/** Books that nobody has placed yet come first, as `fresh` sorts them; the others as in the order. */
export const arrange = (list, order, fresh = () => 0) => {
    const place = new Map((order ?? []).map((id, i) => [id, i]))
    return [...list.filter(b => !place.has(b.id)).sort(fresh), ...list.filter(b => place.has(b.id)).sort((a, b) => place.get(a.id) - place.get(b.id))]
}

/** The whole order once the ids on show have been put like this: they share the places they had, all others stay. */
export const reorder = (all, order, shown) => {
    const known = new Set(order), mine = new Set(shown)
    let i = 0
    return [...all.filter(id => !known.has(id)), ...order ?? []].map(id => mine.has(id) ? shown[i++] : id)
}

/** The reader's own collections in their order. New ones come last, where they were made; the id says when that was. */
export const inOrder = db => {
    const place = new Map((db.lists ?? []).map((id, i) => [id, i])), at = c => place.get(c.id) ?? Infinity
    return [...db.collections].sort((a, b) => at(a) === at(b) ? a.id < b.id ? -1 : 1 : at(a) - at(b))
}
