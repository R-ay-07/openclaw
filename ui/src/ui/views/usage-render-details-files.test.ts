import { describe, it, expect } from "vitest";
import type { SessionLogEntry } from "./usageTypes.ts";
import { extractFilesRead } from "./usage-render-details.ts";

function makeLog(content: string, role: SessionLogEntry["role"] = "assistant"): SessionLogEntry {
  return { timestamp: Date.now(), role, content };
}

describe("extractFilesRead", () => {
  it("returns empty array when no read tool calls present", () => {
    const logs = [makeLog("Hello world"), makeLog("[Tool: web_search]")];
    expect(extractFilesRead(logs)).toEqual([]);
  });

  it("extracts a single file path from [Tool: read /path]", () => {
    const logs = [makeLog("[Tool: read /src/index.ts]")];
    const result = extractFilesRead(logs);
    expect(result).toEqual([["/src/index.ts", 1]]);
  });

  it("counts multiple reads of the same file", () => {
    const logs = [
      makeLog("[Tool: read /src/app.ts]\n[Tool: read /src/utils.ts]"),
      makeLog("[Tool: read /src/app.ts]"),
    ];
    const result = extractFilesRead(logs);
    expect(result).toEqual([
      ["/src/app.ts", 2],
      ["/src/utils.ts", 1],
    ]);
  });

  it("is case-insensitive for tool name", () => {
    const logs = [makeLog("[Tool: Read /file.md]")];
    expect(extractFilesRead(logs)).toEqual([["/file.md", 1]]);
  });

  it("extracts from any log role", () => {
    const logs = [
      makeLog("[Tool: read /a.ts]", "assistant"),
      makeLog("[Tool: read /b.ts]", "tool"),
    ];
    expect(extractFilesRead(logs)).toHaveLength(2);
  });

  it("sorts by read count descending", () => {
    const logs = [
      makeLog("[Tool: read /rare.ts]"),
      makeLog("[Tool: read /frequent.ts]"),
      makeLog("[Tool: read /frequent.ts]"),
      makeLog("[Tool: read /frequent.ts]"),
    ];
    const result = extractFilesRead(logs);
    expect(result[0][0]).toBe("/frequent.ts");
    expect(result[0][1]).toBe(3);
    expect(result[1][0]).toBe("/rare.ts");
  });

  it("handles empty logs array", () => {
    expect(extractFilesRead([])).toEqual([]);
  });
});
