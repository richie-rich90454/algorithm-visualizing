/**
 * json-parser.test.ts
 * Correctness is checked against the platform JSON.parse as an independent
 * oracle, plus frame-shape, determinism, and termination invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./json-parser";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(text: string): VisualFrame["meta"] {
    const all = frames({ text });
    return all[all.length - 1]!.meta;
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
        lines.add(frame.codeLineNumber as number);
        for (const entity of frame.entities) {
            expect(entity.type).toBe("character");
        }
    });
    for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("JSON Recursive Descent Parser", () => {
    it("parses hand-picked documents exactly like JSON.parse", () => {
        const docs = [
            "null",
            "true",
            "false",
            "0",
            "-12.5e3",
            '"hello\\nworld"',
            "[]",
            "{}",
            '[1,2,[3,{"a":null}]]',
            '{"name":"ada","langs":["ts",2,true],"ok":null}',
            '{"escaped":"\\"\\\\\\/\\b\\f\\n\\r\\t\\u0041"}',
            '  { "a" : [ ] , "b" : { } }  ',
        ];
        for (const text of docs) {
            const meta = finalMeta(text);
            expect(meta["valid"], text).toBe(true);
            expect(meta["errorAt"], text).toBe(-1);
            expect(meta["result"], text).toEqual(JSON.parse(text));
        }
    });

    it("rejects the same malformed documents that JSON.parse rejects", () => {
        const bad = [
            "",
            "{",
            "[1,]",
            '{"a":}',
            "01",
            '"abc',
            '{"a" 1}',
            "tru",
            "[1 2]",
            '{"a":1,}',
            '"\\x"',
            "1 2",
            "[",
            "-",
            "{\"a\":1}extra",
        ];
        for (const text of bad) {
            expect(() => JSON.parse(text), text).toThrow();
            const meta = finalMeta(text);
            expect(meta["valid"], text).toBe(false);
            expect(meta["errorAt"] as number, text).toBeGreaterThanOrEqual(0);
        }
    });

    it("agrees with JSON.parse on seeded random documents", () => {
        let seed = 987654321;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const chars = 'abc "\\\n\t/\u00e9\u{1F600}';
        const gen = (depth: number): unknown => {
            const roll = depth > 3 ? rand() % 4 : rand() % 6;
            if (roll === 0) return [true, false, null][rand() % 3];
            if (roll === 1) return (rand() % 2001) - 1000;
            if (roll === 2) return ((rand() % 10000) - 5000) / 128;
            if (roll === 3) {
                const length = rand() % 8;
                let out = "";
                for (let i = 0; i < length; i += 1) {
                    out += chars[rand() % chars.length];
                }
                return out;
            }
            if (roll === 4) {
                const length = rand() % 4;
                return Array.from({ length }, () => gen(depth + 1));
            }
            const out: Record<string, unknown> = {};
            const size = rand() % 4;
            for (let i = 0; i < size; i += 1) {
                out[`k${rand() % 5}`] = gen(depth + 1);
            }
            return out;
        };
        for (let trial = 0; trial < 150; trial += 1) {
            const value = gen(0);
            const text = JSON.stringify(value);
            const meta = finalMeta(text);
            expect(meta["valid"], text).toBe(true);
            expect(meta["result"], text).toEqual(JSON.parse(text));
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
            expect(count).toBeLessThan(200);
        }
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
        for (const odd of [null, undefined, {}, { text: 42 }, { text: "" }, { text: "[[[[[[[[[[1]]]]]]]]]]" }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});
