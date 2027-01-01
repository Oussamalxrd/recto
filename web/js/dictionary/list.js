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
    // explained in another language: 'de-en' is German in English. Arabic in English is ar. beta: many words have no meaning yet
    'en-ar': { version: 1, size: 1229235, sha256: '866606af25dd4f0506d618318c1d02fa4085dd6cc8106e4f2a486f5fda22d563' },
    'en-fr': { version: 1, size: 4375820, sha256: 'a063452177d27aa359b0b3b917e59a49ecb0a74ea10982f0935ac063385a1efb' },
    'en-de': { version: 1, size: 2756311, sha256: 'edaa52801a84d3575dfd0e701ec0458cd572bb7fef700c6e93afce9d07098e3c' },
    'ar-fr': { version: 2, size: 4527467, sha256: 'b37d0ccdc147ba7959d7a1fc711c04c9209e73a25d8d1e0d65c3060f74d21fd5' },
    'ar-de': { version: 1, size: 4273124, sha256: '5e7f88322d13dee26f24ba7b0f4d14c1e14ef145779f8907c8dec60164076409' },
    'fr-en': { version: 1, size: 5450394, sha256: '6b7ef0ad7b583dfbe8d1ff0bfbb4a0bf6a8767f2ad6f8c1241e1f132072f2f06' },
    'fr-ar': { version: 1, size: 1954795, sha256: '179ea08bb946aa251970365bc79886b437065f4cf80abf720f4416834105266a' },
    'fr-de': { version: 1, size: 2403602, sha256: '1b5f59832cca6d6413115735dc287fcafcd2f4d36b753f2aa57fea8e0c4adb10' },
    'de-en': { version: 1, size: 7877956, sha256: '2573e5f5b0d6c9e2e11cb11e6369fb8739562a0f311fdffbd72f0bd3dedfa168' },
    'de-ar': { version: 1, size: 3030261, sha256: 'd9e1e978165f72680940b52acaff68c5a14dfa24bc6ae2a338f899cb064f86e3' },
    'de-fr': { version: 1, size: 6400501, sha256: '71fb5c3b6f5ecfabb61f9000d8869e94cff9b87f8fc8663d1b6dfa33fa0c2e9f' },
}
export const fileOf = (code, version) => `${code}-${version}.dictionary`
