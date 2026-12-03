import {
  buildEntrySections,
  type EntryLineRhyme,
  type EntrySection,
  type LineRhyme,
} from "@rhymelab/api-contract";
import type { ReadLyricEntryDetailJson } from "#/lib/orpc";

export const RHYME_BRUSH_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

/** What a click paints onto a line: a rhyme letter, `X` for unrhymed, or `clear`. */
export type RhymeBrush = (typeof RHYME_BRUSH_LETTERS)[number] | "X" | "clear";

/**
 * The rhyme a brush paints onto a line. A letter joins the line to the group
 * that letter already names in the line's section. When no line there shows
 * that letter, the line starts a new song-wide group.
 */
export function rhymeForBrush(
  sections: readonly EntrySection[],
  lineIndex: number,
  brush: RhymeBrush,
): LineRhyme {
  if (brush === "clear") return null;
  if (brush === "X") return "unrhymed";
  const section = sections.find((candidate) =>
    candidate.lines.some((line) => line.index === lineIndex),
  );
  const match = section?.lines.find(
    (line) => !line.rhyme?.unrhymed && line.rhyme?.letter === brush,
  );
  if (match?.rhyme?.group != null) return match.rhyme.group;
  const groups = sections.flatMap((s) => s.lines.map((line) => line.rhyme?.group ?? 0));
  return Math.max(0, ...groups) + 1;
}

/**
 * A copy of `entry` with one line's rhyme replaced and its sections rebuilt,
 * as the server would return it after the write.
 */
export function withLineRhyme(
  entry: ReadLyricEntryDetailJson,
  lineIndex: number,
  rhyme: LineRhyme,
): ReadLyricEntryDetailJson {
  const annotations = entry.sections
    .flatMap((section) => section.lines)
    .flatMap((line) => {
      const next = line.index === lineIndex ? rhyme : toLineRhyme(line.rhyme);
      const enjambed = line.enjambedInto !== null;
      if (next === null && !enjambed) return [];
      return [
        {
          lineIndex: line.index,
          rhymeGroup: typeof next === "number" ? next : null,
          unrhymed: next === "unrhymed",
          enjambed,
        },
      ];
    });
  return {
    ...entry,
    sections: buildEntrySections(
      entry.body,
      entry.sections.map((section) => section.type),
      annotations,
    ),
  };
}

function toLineRhyme(rhyme: EntryLineRhyme | null): LineRhyme {
  if (!rhyme) return null;
  return rhyme.unrhymed ? "unrhymed" : rhyme.group;
}
