import { useState } from "react";
import { Icon, Text } from "@saintly-software/baritone";
import { CornerDownLeft } from "lucide-react";
import type { EntryLineRhyme, EntrySection } from "@rhymelab/api-contract";
import { LyricSections } from "#/components/LyricSections";

/**
 * AnnotatedLyrics — an entry's lyrics with its saved annotations drawn on top:
 * rhyme letters in a gutter and enjambment marks after lines. Hovering a mark
 * highlights the lines it relates.
 */
export function AnnotatedLyrics({
  sections,
  showRhymeStructure = true,
  showEnjambment = true,
}: AnnotatedLyricsProps) {
  const [highlightedLines, setHighlightedLines] = useState<ReadonlySet<number>>();

  return (
    <LyricSections
      sections={sections}
      highlightedLines={highlightedLines}
      renderLine={({ index, text, enjambedInto }) => (
        <>
          {text}
          {showEnjambment && enjambedInto !== null && (
            <EnjambmentMark
              onHoverChange={(hovered) =>
                setHighlightedLines(hovered ? new Set([index, enjambedInto]) : undefined)
              }
            />
          )}
        </>
      )}
      renderGutter={
        showRhymeStructure
          ? (line) => (
              <RhymeLetter
                rhyme={line.rhyme}
                onHoverChange={(hovered) =>
                  setHighlightedLines(hovered ? new Set(line.rhymeLines) : undefined)
                }
              />
            )
          : undefined
      }
    />
  );
}

export interface AnnotatedLyricsProps {
  sections: readonly EntrySection[];
  /** Show each line's rhyme letter in a gutter. Default `true`. */
  showRhymeStructure?: boolean;
  /** Mark lines that run on into the next. Default `true`. */
  showEnjambment?: boolean;
}

function EnjambmentMark({ onHoverChange }: { onHoverChange: (hovered: boolean) => void }) {
  return (
    <Text
      as="span"
      saliency="low"
      ml="2"
      title="Enjambed: continues on the next line"
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
    >
      <Icon size="sm" label="Enjambed" style={{ verticalAlign: "middle" }}>
        <CornerDownLeft />
      </Icon>
    </Text>
  );
}

function RhymeLetter({
  rhyme,
  onHoverChange,
}: {
  rhyme: EntryLineRhyme | null;
  onHoverChange: (hovered: boolean) => void;
}) {
  if (!rhyme) return <span aria-hidden>·</span>;
  if (rhyme.unrhymed) return rhyme.letter;
  return (
    <Text
      as="span"
      saliency="mid"
      weight="semibold"
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
    >
      {rhyme.letter}
    </Text>
  );
}
