/**
 * Plain-voice guard, ported from euto-protocol's natural_voice.py: finds phrasing people rarely
 * type but text generators reach for. Splitbit writes its text from templates, so this runs in
 * tests to keep every template (headline, insights, X thread, methodology, UI) free of it.
 */

// Phrases people rarely type but models reach for; matched as whole words, case-insensitively.
export const CLICHES = [
  'delve', 'dive into', 'dive in', "let's dive", 'deep dive',
  'game-changer', 'game changer', 'game-changing',
  'revolutionize', 'revolutionise', 'revolutionary', 'groundbreaking',
  'unlock', 'unleash', 'elevate', 'seamless', 'seamlessly', 'cutting-edge',
  'next-level', 'next level', 'level up', 'harness', 'empower', 'embark', 'journey',
  'tapestry', 'landscape', 'testament', 'the future of', 'a new era', 'buckle up', 'stay tuned',
  'exciting times', "in today's", 'in the world of', "whether you're", "here's the thing",
  'imagine a world', 'paving the way', 'at the forefront', 'redefine', 'thrilled to',
  'excited to announce', "don't miss out", "you won't want to miss",
] as const

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const CLICHE = new RegExp(`(?<![\\w-])(${CLICHES.map((p) => escape(p).replace(/'/g, "['’]")).join('|')})\\w*(?![\\w-])`, 'gi')
// "It's not just X, it's Y" and its relatives.
const NOT_JUST = /\b(?:not|isn't|is not|more than)\s+just\b[^.!?]{0,80}?[,;:]\s*(?:it'?s|it is|but|this is)\b/gi
const OPENERS = /^\W*(?:imagine\b|ever wondered\b|picture this\b|get ready\b|attention\b|big news\b)/i
const HYPE_CAPS = /\b(?:HUGE|MASSIVE|INSANE|BREAKING|ALERT|EPIC)\b/g
const EMOJI = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/gu
// An em dash inside a sentence; a lone "—" used as an empty table cell is fine.
const EM_DASH = /\S\s*—|—\s*\S/
const HASHTAG = /(?<![\w&\/])#[A-Za-z]\w*/

export interface VoiceOptions {
  /** false for UI source and markdown: only wording rules apply ("!" and "#" are syntax there). */
  prose?: boolean
}

/** Generic machine phrasing in a piece of text; empty when it reads like a person wrote it. */
export function slopFindings(text: string, { prose = true }: VoiceOptions = {}): string[] {
  const found = [...text.matchAll(CLICHE)].map((m) => m[0])
  found.push(...[...text.matchAll(NOT_JUST)].map((m) => m[0]))
  found.push(...[...text.matchAll(HYPE_CAPS)].map((m) => m[0]))
  if (prose) {
    const opener = text.match(OPENERS)
    if (opener) found.push(opener[0].trim())
    if ((text.match(/!/g) ?? []).length >= 2) found.push('several exclamation marks')
    if (EM_DASH.test(text)) found.push('em dash')
    if (HASHTAG.test(text)) found.push('hashtag')
    if ((text.match(EMOJI) ?? []).length > 1) found.push('more than one emoji')
  }
  return [...new Set(found)]
}
