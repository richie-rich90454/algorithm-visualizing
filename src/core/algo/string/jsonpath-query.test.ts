/**
 * jsonpath-query.test.ts – Hand-computed oracle and invariants for JSONPath.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import jsonpath from "./jsonpath-query";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

const document = {
    store: {
        book: [
            { title: "A", price: 8 },
            { title: "B", price: 12 },
        ],
        bicycle: { price: 19 },
    },
};

function matches(path: string): string[] {
    const frames = collect(jsonpath.run({ document, path }));
    return (frames[frames.length - 1]?.meta["matches"] as string[]) ?? [];
}

describe("JSONPathQuery", () => {
    it("returns the values selected by each path", () => {
        const cases: Array<[string, string[]]> = [
            ["$.store.book[*].title", ["A", "B"]],
            ["$..price", ["8", "12", "19"]],
            ["$.store.book[1].price", ["12"]],
            ["$.missing", []],
            ["$.store.bicycle.price", ["19"]],
        ];
        for (const [path, expected] of cases) expect(matches(path)).toEqual(expected);
    });

    it("never throws on unusual paths and documents", () => {
        for (const path of ["", "$", "$[", "$..", "$.a[0]", "$['a']"]) {
            for (const doc of [document, null, [], "text", 42]) {
                const frames = collect(jsonpath.run({ document: doc, path }));
                expect(frames.length).toBeGreaterThan(0);
            }
        }
    });

    it("produces well-formed frames and covers every pseudocode line", () => {
        const frames = [
            ...collect(jsonpath.run({ document, path: "$..book[*].title" })),
            ...collect(jsonpath.run({ document, path: "$.store.book[0].price" })),
        ];
        const lineCount = jsonpath.pseudocode?.length ?? 0;
        frames.forEach((frame) => {
            expect(Number.isInteger(frame.stepNumber)).toBe(true);
            expect(frame.stepNumber).toBeGreaterThanOrEqual(0);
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
        const first = collect(jsonpath.run(jsonpath.defaultInput));
        const second = collect(jsonpath.run(jsonpath.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
