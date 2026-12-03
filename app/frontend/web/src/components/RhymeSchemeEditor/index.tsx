import { useState } from "react";
import { Flex, Text, ToggleGroup } from "@saintly-software/baritone";
import { Eraser } from "lucide-react";
import type { EntrySection } from "@rhymelab/api-contract";
import { LyricSections } from "#/components/LyricSections";
import { RHYME_BRUSH_LETTERS, type RhymeBrush } from "#/lib/rhymeBrush";
import "./index.css";

/**
 * RhymeSchemeEditor — an entry's lyrics with each line's rhyme letter in a
 * gutter. Clicking a line reports it through `onPaint`. Hovering a line
 * highlights the lines in its section that share its rhyme.
 */
export function RhymeSchemeEditor({ sections, onPaint }: RhymeSchemeEditorProps) {
  const [highlightedLines, setHighlightedLines] = useState<ReadonlySet<number>>();

  return (
    <LyricSections
      sections={sections}
      highlightedLines={highlightedLines}
      renderGutter={(line) =>
        line.rhyme ? (
          <Text as="span" saliency={line.rhyme.unrhymed ? "low" : "mid"} weight="semibold">
            {line.rhyme.letter}
          </Text>
        ) : (
          <span aria-hidden>·</span>
        )
      }
      renderLine={(line) => (
        <button
          type="button"
          className="rl-paint-line"
          aria-description={line.rhyme ? `Rhyme ${line.rhyme.letter}` : "No rhyme"}
          onClick={() => onPaint(line.index)}
          onMouseEnter={() =>
            setHighlightedLines(line.rhymeLines.length > 1 ? new Set(line.rhymeLines) : undefined)
          }
          onMouseLeave={() => setHighlightedLines(undefined)}
        >
          {line.text}
        </button>
      )}
    />
  );
}

export interface RhymeSchemeEditorProps {
  sections: readonly EntrySection[];
  /** Called with a line's song-wide `index` when the line is clicked. */
  onPaint: (lineIndex: number) => void;
}

/** RhymeBrushPicker — chooses what a click in {@link RhymeSchemeEditor} paints. */
export function RhymeBrushPicker({ value, onChange }: RhymeBrushPickerProps) {
  return (
    <Flex direction="column" gap="2">
      <ToggleGroup
        label="Brush"
        value={value}
        onChange={onChange}
        size="sm"
        className="rl-brush-picker"
      >
        {({ ToggleGroupItem }) => (
          <>
            {RHYME_BRUSH_LETTERS.map((letter) => (
              <ToggleGroupItem key={letter} value={letter}>
                {letter}
              </ToggleGroupItem>
            ))}
            <ToggleGroupItem value="X" aria-label="Unrhymed (X)">
              X
            </ToggleGroupItem>
            <ToggleGroupItem value="clear" icon={<Eraser />} aria-label="Clear" />
          </>
        )}
      </ToggleGroup>
      <Text size="sm" saliency="low">
        Click a line to paint it.
      </Text>
    </Flex>
  );
}

export interface RhymeBrushPickerProps {
  value: RhymeBrush;
  onChange: (value: RhymeBrush) => void;
}
