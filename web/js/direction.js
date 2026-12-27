// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// Which way something is read: a book, which decides on which side its spine is, and a line of text.
export const RIGHT_TO_LEFT = /^(ar|he|fa|ur|yi|dv|ps|syr)\b/i // languages

/** Does the text begin with an Arabic or Hebrew letter? The same rule as the browser's dir="auto". */
export const fromRight = text => /^[^\p{L}]*[\u0590-\u08ff\ufb1d-\ufefc]/u.test(text ?? '')

/** Is a passage Arabic or Hebrew, going by most of its letters? One in Arabic may well begin with a Latin name. */
export const mostlyRight = text => (text?.match(/[\u0590-\u08ff\ufb1d-\ufefc]/g)?.length ?? 0) > (text?.match(/\p{Script=Latin}|\p{Script=Greek}|\p{Script=Cyrillic}/gu)?.length ?? 0)

/** Is the spine on the right? `rtl` comes from the book's file; until that was read, language and title have to do. */
export const spineRight = b => b.rtl ?? (RIGHT_TO_LEFT.test(b.lang ?? '') || fromRight(b.title))

// What has to be in a font for a book: languages by their letters. All others are written in Latin ones.
const LETTERS = [
    ['arabic', /^(ar|ara|arb|arz|ary|fa|fas|per|pes|ur|urd|ps|pus|ckb|ug|sd|ks)\b/i],
    ['cyrillic', /^(ru|rus|uk|ukr|be|bg|bul|sr|srp|mk|kk|ky|mn|tg|tt|ba|cv)\b/i],
    ['greek', /^(el|ell|gre|grc)\b/i],
    ['other', /^(he|heb|iw|yi|dv|syr|zh|zho|chi|ja|jpn|ko|kor|hi|hin|mr|ne|sa|bn|ta|te|kn|ml|gu|pa|si|th|lo|km|my|ka|hy|am|bo)\b/i],
]
/** The letters a book is written in, by its language. Many Arabic books name none or a wrong one, so the title counts too. */
export const lettersOf = b => {
    const lang = b.lang ?? '', title = b.title ?? ''
    const own = /-latn\b/i.test(lang) ? null : LETTERS.find(([, re]) => re.test(lang))?.[0]
    if (own) return own
    return mostlyRight(title) && /[\u0600-\u06ff]/.test(title) ? 'arabic' : 'latin'
}

/** A title or name in quotation marks inside a sentence. Set apart, an Arabic one leaves the words around it in their order. */
export const quote = text => `\u2068“${text}”\u2069`
