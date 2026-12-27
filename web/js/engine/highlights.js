// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The colours of highlights: every theme has its own, in the light and in the dark.
export const HUES = ['yellow', 'green', 'blue', 'pink', 'purple']

const set = s => s.split(' ')
const WHITE = set('#fdc42a #8ed470 #88bffc #ff94b4 #cba6f3'), BLACK = set('#886000 #2d6810 #2c5096 #833859 #634286')
export const GROUNDS = {
    original: { light: WHITE, dark: BLACK },
    quiet: { light: set('#724f00 #2d5a1b #284a8b #832d3d #5c3a7f'), dark: set('#4d3b0f #244016 #2e3f5e #502d3c #463655') },
    paper: { light: set('#f2c350 #92cd7a #8dbbef #f297b1 #c5a5e7'), dark: set('#7d642c #436634 #445b88 #794b60 #67547c') },
    bold: { light: WHITE, dark: BLACK },
    calm: { light: set('#f1bb42 #96c77f #9ebdcb #e89eac #c5acc7'), dark: set('#9e834b #708853 #717d9a #957077 #8c7b91') },
    focus: { light: set('#fbd47c #a9d995 #a3c9f5 #fcaebb #d1b7ee'), dark: set('#816c2a #476227 #49607e #724d53 #6b5773') },
    // here the usual pink, green or blue would be lost on the page
    rose: { light: set('#f6c240 #8fcf74 #8abcf4 #f08fae #c6a4ec'), dark: set('#866105 #3f6f2d #3963a1 #a24d6b #735494') },
    sage: { light: set('#f6c240 #7cca66 #8abcf4 #f795b1 #c6a4ec'), dark: set('#866105 #3b732e #3963a1 #944a67 #735494') },
    sky: { light: set('#f6c240 #8fcf74 #70b2f4 #f795b1 #c6a4ec'), dark: set('#866105 #3f6f2d #3167a9 #944a67 #735494') },
}
/** The words on them, where those of the page would be too dim. Every other theme keeps its own, or a brighter one if it has to. */
export const WORDS = {
    quiet: { light: set('#ebc870 #96d987 #97c4fe #f191c3 #d6aef4'), dark: set('#afa799 #9ca698 #a3abb9 #ad9ca2 #aba4b2') },
}
/** A passage that was searched for, for a moment. */
export const FOUND = { light: '#ffd84d', dark: '#8a6d00' }
