/**
 * sql-tokenizer.test.ts – Oracle and invariants for SQL tokenization.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import sqlTokenizer from "./sql-tokenizer";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

/** Independent regex-based scanner used as the oracle. */
function oracle(sql: string): string[] {
    const pattern =
        /--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'|\d+(?:\.\d+)?|[A-Za-z_][A-Za-z0-9_]*|<=|>=|<>|!=|\|\||::|[=<>+\-*/%(),;.]/g;
    const tokens: string[] = [];
    for (const match of sql.matchAll(pattern)) {
        const text = match[0];
        if (text.startsWith("--") || text.startsWith("/*")) continue;
        tokens.push(text);
    }
    return tokens;
}

describe("SQLTokenizer", () => {
    it("matches the independent scanner on several statements", () => {
        const cases = [
            "SELECT id, name FROM users WHERE age >= 18 AND name <> 'O''Brien' -- adults",
            "INSERT INTO t (a, b) VALUES (1, 2.5);",
            "SELECT * FROM t /* block */ WHERE s = 'it''s'",
            "",
            "UPDATE t SET a = a + 1 WHERE b != 0",
        ];
        for (const sql of cases) {
            const frames = collect(sqlTokenizer.run({ sql }));
            const last = frames[frames.length - 1];
            const tokens = (last?.meta["tokens"] as string[]).map((token) =>
                token.slice(token.indexOf(":") + 1),
            );
            expect(tokens).toEqual(oracle(sql));
        }
    });

    it("classifies keywords case-insensitively", () => {
        const frames = collect(sqlTokenizer.run({ sql: "select A from T" }));
        const last = frames[frames.length - 1];
        const tokens = last?.meta["tokens"] as string[];
        expect(tokens).toEqual(["keyword:select", "identifier:A", "keyword:from", "identifier:T"]);
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(sqlTokenizer.run(sqlTokenizer.defaultInput));
        const lineCount = sqlTokenizer.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("text");
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic", () => {
        const first = collect(sqlTokenizer.run(sqlTokenizer.defaultInput));
        const second = collect(sqlTokenizer.run(sqlTokenizer.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
