/**
 * http-header-parser.test.ts
 * Correctness is checked against an independent line-splitting reference parser.
 * Frame shape, determinism, and termination are checked separately.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./http-header-parser";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(text: string): VisualFrame["meta"] {
    const all = frames({ text });
    return all[all.length - 1]!.meta;
}

function reference(text: string): {
    request: { method: string; target: string; version: string } | null;
    headers: Array<[string, string]>;
} {
    const lines = text.split(/\r?\n/);
    const match = /^(\S+)\s+(\S+)\s+(\S+)$/.exec((lines[0] ?? "").trim());
    const headers: Array<[string, string]> = [];
    for (let i = 1; i < lines.length; i += 1) {
        const line = lines[i] as string;
        if (line === "") break;
        if (/^[ \t]/.test(line)) {
            if (headers.length > 0) {
                const last = headers[headers.length - 1] as [string, string];
                last[1] = `${last[1]} ${line.trim()}`.trim();
            }
            continue;
        }
        const colon = line.indexOf(":");
        if (colon < 0) break;
        headers.push([line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim()]);
    }
    return {
        request: match ? { method: match[1] as string, target: match[2] as string, version: match[3] as string } : null,
        headers,
    };
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.edges.length).toBe(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
        for (const entity of frame.entities) expect(entity.type).toBe("character");
    });
    for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("HTTP Header Parser", () => {
    const cases = [
        "GET /index.html HTTP/1.1\r\nHost: example.com\r\nAccept: text/html\r\nAccept: application/json\r\nX-Trace:   abc123\r\n  def456\r\n\r\n",
        "POST /api/items?q=1 HTTP/2\r\nContent-Type: application/json\r\nContent-Length: 42\r\n\r\n{body}",
        "HEAD / HTTP/1.0\nUser-Agent: demo\n\n",
        "DELETE /x HTTP/1.1\r\nA: 1\r\nB: two\r\n\r\n",
    ];

    for (const text of cases) {
        it(`agrees with the reference parser for ${JSON.stringify(text.slice(0, 24))}`, () => {
            const meta = finalMeta(text);
            const expected = reference(text);
            expect(meta["errorAt"]).toBe(-1);
            expect(meta["method"]).toBe(expected.request?.method ?? "");
            expect(meta["target"]).toBe(expected.request?.target ?? "");
            expect(meta["version"]).toBe(expected.request?.version ?? "");
            expect(meta["headerList"]).toEqual(expected.headers);
            for (const [name, value] of expected.headers) {
                expect(name).toBe(name.toLowerCase());
                expect(value).toBe(value.trim());
            }
        });
    }

    it("reports malformed input without throwing", () => {
        for (const text of ["", "GET", "GET / HTTP/1.1\r\nbroken line\r\n\r\n"]) {
            const meta = finalMeta(text);
            expect(meta["errorAt"] as number).toBeGreaterThanOrEqual(0);
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates, is deterministic, and tolerates odd inputs", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
            expect(count).toBeLessThan(400);
        }
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
        for (const odd of [null, undefined, {}, { text: 42 }, { text: "" }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});
