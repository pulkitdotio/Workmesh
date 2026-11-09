const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** Keep emoji, combining marks and joined characters intact in identity marks. */
export function identityInitial(value: string) {
  const first = graphemes.segment(value.trim())[Symbol.iterator]().next().value;
  return first?.segment.toUpperCase() || "?";
}
