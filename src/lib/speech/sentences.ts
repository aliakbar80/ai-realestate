/**
 * Cuts streaming text into pieces worth speaking. Short sentences are joined so a
 * paid voice service gets fewer requests; «۳.۵» is not treated as a sentence end.
 */
export function takeSentences(buffer: string, minLength = 60, maxLength = 400) {
  const ready: string[] = [];
  let rest = buffer;
  for (;;) {
    const ends = [...rest.matchAll(/[.!?؟؛](?=\s)|\n/g)].map((m) => m.index + 1);
    let cut = ends.find((end) => end >= minLength && end <= maxLength);
    if (!cut && rest.length > maxLength) cut = rest.lastIndexOf(" ", maxLength) + 1 || maxLength;
    if (!cut) return { ready, rest };
    const sentence = rest.slice(0, cut).trim();
    if (sentence) ready.push(sentence);
    rest = rest.slice(cut);
  }
}
