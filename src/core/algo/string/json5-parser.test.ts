/**
 * json5-parser.test.ts – JSON.parse oracle, error handling, frame shape.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import json5 from "./json5-parser";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

function finalMeta(text: string): VisualFrame["meta"] {
    const frames = collect(json5.run({ text }));
    return frames[frames.length - 1]?.meta ?? {};
}

describe("JSON5 Parser", () => {
    const cases: Array<[string, string]> = [
        ["{a: 1, b: [2, 3,], c: 'x',}", '{"a":1,"b":[2,3],"c":"x"}'],
        ["'single quoted'", '"single quoted"'],
        ["// comment\n42", "42"],
        ["[1, 2, 3,]", "[1,2,3]"],
        [
            '{unquoted: "value", hex: 0x10, plus: +5, half: .5,}',
            '{"unquoted":"value","hex":16,"plus":5,"half":0.5}',
        ],
        ["{nested: {x: [true, false, null,]}}", '{"nested":{"x":[true,false,null]}}'],
        ['"escape\\n\\t\\u0041\\x42"', '"escape\\n\\tAB"'],
        ["/* block */ {k: -1.5e2}", '{"k":-150}'],
    ];

    for (const [source, json] of cases) {
        it(`parses ${JSON.stringify(source)}`, () => {
            const meta = finalMeta(source);
            expect(meta["ok"]).toBe(true);
            expect(meta["value"]).toBe(JSON.stringify(JSON.parse(json)));
        });
    }

    it("accepts Infinity and NaN without throwing", () => {
        expect(finalMeta("{inf: Infinity, nan: NaN}")["ok"]).toBe(true);
    });

    it("reports an error instead of throwing", () => {
        for (const source of ["{a: }", "[1, 2", "{,}", "tru", "'abc"]) {
            const meta = finalMeta(source);
            expect(meta["ok"]).toBe(false);
        }
    });

    it("keeps __proto__ as a plain member", () => {
        const meta = finalMeta("{__proto__: 1}");
        expect(meta["ok"]).toBe(true);
        expect(meta["value"]).toBe('{"__proto__":1}');
    });

    it("keeps frames well shaped and references every pseudocode line", () => {
        const frames = collect(json5.run(json5.defaultInput));
        const lineCount = json5.pseudocode?.length ?? 0;
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            used.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic and terminates", () => {
        const generator = json5.run(json5.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(collect(json5.run(json5.defaultInput)))).toBe(
            JSON.stringify(collect(json5.run(json5.defaultInput))),
        );
    });
});
