/** inline-caching.test.ts - Independent cache simulation, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./inline-caching";
import type { VisualFrame } from "@/types";

interface Call {
    shape: string;
    method: string;
}

interface State {
    mode: string;
    hits: number;
    misses: number;
    keys: string[];
}

/** Independent simulation using a Map keyed by shape and method. */
function reference(calls: Call[], limit: number): State {
    const cache = new Map<string, string>();
    let mode = "monomorphic";
    let hits = 0;
    let misses = 0;
    for (const call of calls) {
        const key = `${call.shape}::${call.method}`;
        if (mode === "megamorphic") {
            misses += 1;
            continue;
        }
        if (cache.has(key)) {
            hits += 1;
        } else if (cache.size < limit) {
            cache.set(key, call.method);
            misses += 1;
            mode = cache.size > 1 ? "polymorphic" : "monomorphic";
        } else {
            misses += 1;
            mode = "megamorphic";
        }
    }
    return { mode, hits, misses, keys: [...cache.keys()] };
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalState(input: unknown): State {
    const final = drain(input).at(-1)!;
    return {
        mode: final.meta["mode"] as string,
        hits: final.meta["hits"] as number,
        misses: final.meta["misses"] as number,
        keys: (final.meta["entries"] as string[]).map((entry) => entry.replace("->", "::")),
    };
}

function checkFrames(input: unknown, callCount: number): void {
    const frames = drain(input);
    expect(frames.length).toBeGreaterThan(1);
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber as number).toBeLessThan(lines);
        const ids = frame.entities.map((e) => e.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(frame.entities.filter((e) => e.metadata["row"] === 0)).toHaveLength(callCount);
        for (const entity of frame.entities) expect(entity.type).toBe("cell");
    });
}

describe("Inline Caching", () => {
    it("matches the independent simulation on the default calls", () => {
        const input = mod.defaultInput as { calls: Call[]; polyLimit: number };
        checkFrames(input, input.calls.length);
        expect(finalState(input)).toEqual(reference(input.calls, input.polyLimit));
    });

    it("stays monomorphic when one shape repeats", () => {
        const calls = [
            { shape: "A", method: "m" },
            { shape: "A", method: "m" },
            { shape: "A", method: "m" },
        ];
        expect(finalState({ calls, polyLimit: 3 })).toEqual(reference(calls, 3));
    });

    it("matches for several limits and call sequences", () => {
        const sequences: Call[][] = [
            [
                { shape: "A", method: "m" },
                { shape: "B", method: "m" },
                { shape: "A", method: "m" },
                { shape: "C", method: "m" },
            ],
            [
                { shape: "A", method: "m" },
                { shape: "A", method: "n" },
                { shape: "A", method: "m" },
            ],
            [
                { shape: "X", method: "m" },
                { shape: "Y", method: "m" },
                { shape: "Z", method: "m" },
                { shape: "X", method: "m" },
            ],
        ];
        for (const calls of sequences) {
            for (const polyLimit of [1, 2, 3]) {
                expect(finalState({ calls, polyLimit }), `${calls.length}/${polyLimit}`).toEqual(
                    reference(calls, polyLimit),
                );
            }
        }
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(drain(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line), `line ${line}`).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(mod.defaultInput))).toBe(
            JSON.stringify(drain(mod.defaultInput)),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
