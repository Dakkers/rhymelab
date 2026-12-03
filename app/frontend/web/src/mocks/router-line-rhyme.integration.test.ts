import { expect, test } from "vitest";
import { UNRHYMED_SENTINEL } from "@rhymelab/api-contract";
import { db } from "./db";
import { API_URL, dispatchMock } from "./router";

function putRhyme(entryId: string, lineIndex: number, rhyme: number | "unrhymed" | null) {
  return dispatchMock(
    new Request(`${API_URL}/entries/${entryId}/lines/${lineIndex}/rhyme`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ rhyme }),
    }),
  );
}

function seedEntry(body: string, annotations: (typeof db.entries)[number]["annotations"] = []) {
  const [entry, ...rest] = db.entries;
  db.entries = [{ ...entry, body, annotations }, ...rest];
  return entry.id;
}

test("updateLineRhyme stores a group and the unrhymed sentinel, and clearing drops the row", async () => {
  const id = seedEntry("one\ntwo\n\nthree");

  expect((await putRhyme(id, 3, "unrhymed"))?.ok).toBe(true);
  expect((await putRhyme(id, 0, 2))?.ok).toBe(true);
  expect(db.entries[0].annotations).toEqual([
    { lineIndex: 0, quote: "one", rhymeGroup: 2, enjambed: false },
    { lineIndex: 3, quote: "three", rhymeGroup: UNRHYMED_SENTINEL, enjambed: false },
  ]);

  expect((await putRhyme(id, 0, null))?.ok).toBe(true);
  expect(db.entries[0].annotations.map((row) => row.lineIndex)).toEqual([3]);
});

test("updateLineRhyme keeps an enjambed line's row when its rhyme is cleared", async () => {
  const id = seedEntry("one\ntwo", [{ lineIndex: 0, quote: "one", rhymeGroup: 1, enjambed: true }]);

  expect((await putRhyme(id, 0, null))?.ok).toBe(true);
  expect(db.entries[0].annotations).toEqual([
    { lineIndex: 0, quote: "one", rhymeGroup: null, enjambed: true },
  ]);
});

test("updateLineRhyme rejects a blank separator line", async () => {
  const id = seedEntry("one\n\ntwo");

  expect((await putRhyme(id, 1, 1))?.status).toBe(422);
  expect(db.entries[0].annotations).toEqual([]);
});
