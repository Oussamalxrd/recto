// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Recto Test, the copy of the app for trying out what comes next. It never asks Google or GitHub, only a pretend server on the
// computer it is plugged into, and without one ("off") neither of them. The page then says so, instead of trying and failing. Only free books come from
// their real sources there (BookSource.java).
const said = globalThis.Native?.trial?.() // '' in Recto itself, 'pretend' or 'off'
export const trial = !!said
export const off = said === 'off'
