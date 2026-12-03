import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, expect, test } from "vitest";
import { UNRHYMED_SENTINEL } from "@rhymelab/api-contract";
import { buildServer } from "../../app/buildServer";
import { COOKIE_NAME, COOKIE_VALUE, TEMP_USER_ID } from "../../app/session";
import { prisma } from "../../test-support/integration-db";

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildServer({ db: prisma });
  await prisma.user.create({
    data: {
      id: TEMP_USER_ID,
      email: "itest@example.test",
      displayName: "itest",
      passwordHash: "-",
    },
  });
});

afterAll(async () => {
  await app.close();
});

test("getItem returns sections built from stored annotations, with the unrhymed sentinel resolved", async () => {
  const entry = await prisma.lyricEntry.create({
    data: {
      userId: TEMP_USER_ID,
      kind: "poem",
      title: "getItem",
      body: "first line\nsecond line\n\nthird line\nfourth line",
      structure: ["verse", "verse"],
      annotations: {
        create: [
          { lineIndex: 3, quote: "third line", rhymeGroup: 1, enjambed: false },
          { lineIndex: 0, quote: "first line", rhymeGroup: 1, enjambed: true },
          { lineIndex: 1, quote: "second line", rhymeGroup: UNRHYMED_SENTINEL, enjambed: false },
          { lineIndex: 4, quote: "fourth line", rhymeGroup: null, enjambed: false },
        ],
      },
    },
  });

  const response = await app.inject({
    method: "GET",
    url: `/api/entries/${entry.id}`,
    cookies: { [COOKIE_NAME]: app.signCookie(COOKIE_VALUE) },
  });

  expect(response.statusCode).toBe(200);
  expect(response.json().sections).toEqual([
    {
      type: "verse",
      lines: [
        {
          index: 0,
          text: "first line",
          rhyme: { group: 1, letter: "A", unrhymed: false },
          enjambedInto: 1,
          rhymeLines: [0],
        },
        {
          index: 1,
          text: "second line",
          rhyme: { group: null, letter: "X", unrhymed: true },
          enjambedInto: null,
          rhymeLines: [],
        },
      ],
    },
    {
      type: "verse",
      lines: [
        {
          index: 3,
          text: "third line",
          rhyme: { group: 1, letter: "A", unrhymed: false },
          enjambedInto: null,
          rhymeLines: [3],
        },
        { index: 4, text: "fourth line", rhyme: null, enjambedInto: null, rhymeLines: [] },
      ],
    },
  ]);
});

test("delete soft-deletes the entry, after which it reads as not found", async () => {
  const entry = await prisma.lyricEntry.create({
    data: { userId: TEMP_USER_ID, kind: "poem", title: "delete", body: "a line" },
  });
  const cookies = { [COOKIE_NAME]: app.signCookie(COOKIE_VALUE) };

  const deleted = await app.inject({ method: "DELETE", url: `/api/entries/${entry.id}`, cookies });
  const after = await app.inject({ method: "GET", url: `/api/entries/${entry.id}`, cookies });

  expect(deleted.statusCode).toBe(204);
  expect(after.statusCode).toBe(404);
  const row = await prisma.lyricEntry.findUniqueOrThrow({ where: { id: entry.id } });
  expect(row.deletedAt).toBeInstanceOf(Date);
});

test("another user's entry is not found for read, write, and delete", async () => {
  const other = await prisma.user.create({
    data: { email: "other@example.test", displayName: "other", passwordHash: "-" },
  });
  const entry = await prisma.lyricEntry.create({
    data: { userId: other.id, kind: "poem", title: "theirs", body: "their line" },
  });
  const cookies = { [COOKIE_NAME]: app.signCookie(COOKIE_VALUE) };

  const statuses = [
    (await app.inject({ method: "GET", url: `/api/entries/${entry.id}`, cookies })).statusCode,
    (
      await app.inject({
        method: "PUT",
        url: `/api/entries/${entry.id}/body`,
        cookies,
        payload: { body: "mine now" },
      })
    ).statusCode,
    (
      await app.inject({
        method: "PUT",
        url: `/api/entries/${entry.id}/lines/0/rhyme`,
        cookies,
        payload: { rhyme: 1 },
      })
    ).statusCode,
    (await app.inject({ method: "DELETE", url: `/api/entries/${entry.id}`, cookies })).statusCode,
  ];

  expect(statuses).toEqual([404, 404, 404, 404]);
  expect(await prisma.lineAnnotation.count({ where: { entryId: entry.id } })).toBe(0);
  const row = await prisma.lyricEntry.findUniqueOrThrow({ where: { id: entry.id } });
  expect(row).toMatchObject({ body: "their line", deletedAt: null });
});

test("updateLineRhyme sets, marks unrhymed, and clears a line's rhyme", async () => {
  const entry = await prisma.lyricEntry.create({
    data: { userId: TEMP_USER_ID, kind: "poem", title: "rhyme", body: "one\ntwo\n\nthree" },
  });
  const cookies = { [COOKIE_NAME]: app.signCookie(COOKIE_VALUE) };
  const put = (lineIndex: number, rhyme: number | "unrhymed" | null) =>
    app.inject({
      method: "PUT",
      url: `/api/entries/${entry.id}/lines/${lineIndex}/rhyme`,
      cookies,
      payload: { rhyme },
    });
  const rows = () =>
    prisma.lineAnnotation.findMany({
      where: { entryId: entry.id },
      orderBy: { lineIndex: "asc" },
      select: { lineIndex: true, quote: true, rhymeGroup: true, enjambed: true },
    });

  expect((await put(0, 2)).statusCode).toBe(204);
  expect((await put(3, "unrhymed")).statusCode).toBe(204);
  expect(await rows()).toEqual([
    { lineIndex: 0, quote: "one", rhymeGroup: 2, enjambed: false },
    { lineIndex: 3, quote: "three", rhymeGroup: UNRHYMED_SENTINEL, enjambed: false },
  ]);

  expect((await put(0, null)).statusCode).toBe(204);
  expect(await rows()).toEqual([
    { lineIndex: 3, quote: "three", rhymeGroup: UNRHYMED_SENTINEL, enjambed: false },
  ]);
});

test("updateLineRhyme keeps an enjambed line's row when its rhyme is cleared", async () => {
  const entry = await prisma.lyricEntry.create({
    data: {
      userId: TEMP_USER_ID,
      kind: "poem",
      title: "rhyme-enjambed",
      body: "one\ntwo",
      annotations: { create: [{ lineIndex: 0, quote: "one", rhymeGroup: 1, enjambed: true }] },
    },
  });
  const cookies = { [COOKIE_NAME]: app.signCookie(COOKIE_VALUE) };

  const response = await app.inject({
    method: "PUT",
    url: `/api/entries/${entry.id}/lines/0/rhyme`,
    cookies,
    payload: { rhyme: null },
  });

  expect(response.statusCode).toBe(204);
  expect(
    await prisma.lineAnnotation.findMany({
      where: { entryId: entry.id },
      select: { lineIndex: true, rhymeGroup: true, enjambed: true },
    }),
  ).toEqual([{ lineIndex: 0, rhymeGroup: null, enjambed: true }]);
});

test("updateLineRhyme rejects a blank separator line and writes nothing", async () => {
  const entry = await prisma.lyricEntry.create({
    data: { userId: TEMP_USER_ID, kind: "poem", title: "rhyme-blank", body: "one\n\ntwo" },
  });
  const cookies = { [COOKIE_NAME]: app.signCookie(COOKIE_VALUE) };

  const response = await app.inject({
    method: "PUT",
    url: `/api/entries/${entry.id}/lines/1/rhyme`,
    cookies,
    payload: { rhyme: 1 },
  });

  expect(response.statusCode).toBe(422);
  expect(await prisma.lineAnnotation.count({ where: { entryId: entry.id } })).toBe(0);
});
