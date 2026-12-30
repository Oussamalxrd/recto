// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// The dictionaries that can be downloaded. The list is part of Recto, so nothing is asked online before the reader taps
// Download, and what arrives is only kept if its size and SHA-256 are these. A file once published never changes: a new
// one gets the next version, and with it a new name. tools/dictionary.mjs says what belongs here.
export const list = { // in the order the languages have everywhere, see shelf.js
    en: { version: 1, size: 38151893, sha256: '4c7e0c49f811643d014cf06153f1b23d7963398c181be0adff6c0088b20bffd4' },
    ar: { version: 2, size: 5683138, sha256: '8956efd745083e3138ad161a96b571ea8f847669a33640cb25b4ddf05a1efb02' },
    fr: { version: 1, size: 34096122, sha256: '225a4818b88d08f03e1bcef3fa69485cc84612faf815a622c0d6047c101a42c2' },
    de: { version: 1, size: 29495341, sha256: 'a4c225684c3ce539f0e639b04b13a249eb1c2bf48b54f8d34f885e84b0f67754' },
    es: { version: 1, size: 13478851, sha256: '75c62dbfc48f6b93df353af6cdb62a36a4ae4b51ceee636f415f534286dd91c5' },
}
export const fileOf = (code, version) => `${code}-${version}.dictionary`
