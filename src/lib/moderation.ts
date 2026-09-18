// Chat moderation: block slurs and hateful language from being sent.

const SLUR_PATTERN =
  /\b(n[i1!|]gg[ae3£€]r?z?s?|n[i1!|]gg[a4@]z?|f[a4@]gg?[o0]t?s?|k[i1!|]k[e3]s?|ch[i1!|]nk?s?|sp[i1!|]ck?s?|tr[a4@]nn?(y|ies))\b/i;

/** Returns true when the text contains banned language. */
export function hasBannedLanguage(text: string): boolean {
  return SLUR_PATTERN.test(text);
}
