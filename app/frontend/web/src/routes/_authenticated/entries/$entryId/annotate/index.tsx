import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Card, Flex, ToggleGroup } from "@saintly-software/baritone";
import { AnnotatedLyrics } from "#/components/AnnotatedLyrics";
import { LyricSections } from "#/components/LyricSections";
import { Page } from "#/components/Page";
import { RhymeBrushPicker, RhymeSchemeEditor } from "#/components/RhymeSchemeEditor";
import { orpc } from "#/lib/orpc";
import { rhymeForBrush, withLineRhyme, type RhymeBrush } from "#/lib/rhymeBrush";

type AnnotateMode = "view" | "rhyme" | "enjambment";

export const Route = createFileRoute("/_authenticated/entries/$entryId/annotate/")({
  loader: ({ params, context }) =>
    context.queryClient.ensureQueryData(
      orpc.lyricEntries.getItem.queryOptions({ input: { id: params.entryId } }),
    ),
  component: AnnotatePage,
});

function AnnotatePage() {
  const { entryId } = Route.useParams();
  const { data: entry } = useSuspenseQuery(
    orpc.lyricEntries.getItem.queryOptions({ input: { id: entryId } }),
  );

  const [mode, setMode] = useState<AnnotateMode>("view");
  const [brush, setBrush] = useState<RhymeBrush>("A");
  const updateLineRhyme = useUpdateLineRhyme(entryId);

  return (
    <Page
      title={entry.title}
      sidebar={
        <Flex direction="column" gap="4">
          <Card>
            <ToggleGroup label="Mode" value={mode} onChange={setMode} orientation="vertical">
              {({ ToggleGroupItem }) => (
                <>
                  <ToggleGroupItem value="view">View-only</ToggleGroupItem>
                  <ToggleGroupItem value="rhyme">Rhyme structure</ToggleGroupItem>
                  <ToggleGroupItem value="enjambment">Enjambment</ToggleGroupItem>
                </>
              )}
            </ToggleGroup>
          </Card>
          {mode === "rhyme" && (
            <Card>
              <RhymeBrushPicker value={brush} onChange={setBrush} />
            </Card>
          )}
        </Flex>
      }
    >
      <Card>
        {mode === "view" && <AnnotatedLyrics sections={entry.sections} />}
        {mode === "rhyme" && (
          <RhymeSchemeEditor
            sections={entry.sections}
            onPaint={(lineIndex) =>
              updateLineRhyme.mutate({
                id: entryId,
                lineIndex,
                rhyme: rhymeForBrush(entry.sections, lineIndex, brush),
              })
            }
          />
        )}
        {mode === "enjambment" && (
          <LyricSections sections={entry.sections} renderLine={(line) => line.text} />
        )}
      </Card>
    </Page>
  );
}

/**
 * Write one line's rhyme, showing it at once. A failed write rolls back. The
 * entry refetches once no rhyme writes are still in flight.
 */
function useUpdateLineRhyme(entryId: string) {
  const queryClient = useQueryClient();
  const queryKey = orpc.lyricEntries.getItem.queryKey({ input: { id: entryId } });
  const mutationKey = orpc.lyricEntries.updateLineRhyme.mutationKey();

  return useMutation(
    orpc.lyricEntries.updateLineRhyme.mutationOptions({
      onMutate: async ({ lineIndex, rhyme }) => {
        await queryClient.cancelQueries({ queryKey });
        const previous = queryClient.getQueryData(queryKey);
        if (previous) queryClient.setQueryData(queryKey, withLineRhyme(previous, lineIndex, rhyme));
        return { previous };
      },
      onError: (_error, _variables, context) => {
        if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
      },
      onSettled: async () => {
        if (queryClient.isMutating({ mutationKey }) === 1) {
          await queryClient.invalidateQueries({ queryKey });
        }
      },
    }),
  );
}
