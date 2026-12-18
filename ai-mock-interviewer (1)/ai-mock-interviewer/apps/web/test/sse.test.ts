import { describe, expect, test } from "bun:test";
import { parseSse } from "../src/lib/sse.ts";

describe("parseSse", () => {
  test("parses complete events and keeps the partial tail", () => {
    const { events, rest } = parseSse('event: token\ndata: {"t":"Hel"}\n\nevent: token\ndata: {"t":"lo"}\n\nevent: do');
    expect(events).toEqual([
      { event: "token", data: { t: "Hel" } },
      { event: "token", data: { t: "lo" } },
    ]);
    expect(rest).toBe("event: do");
  });
  test("works across chunk boundaries", () => {
    const first = parseSse('event: done\ndata: {"ttftMs":');
    expect(first.events).toHaveLength(0);
    const second = parseSse(first.rest + '312}\n\n');
    expect(second.events).toEqual([{ event: "done", data: { ttftMs: 312 } }]);
  });
  test("handles CRLF and non-JSON data", () => {
    expect(parseSse("event: error\r\ndata: plain text\r\n\r\n").events).toEqual([{ event: "error", data: "plain text" }]);
  });
  test("ignores blocks without data (comments / keep-alives)", () => {
    expect(parseSse(": keep-alive\n\n").events).toHaveLength(0);
  });
});
