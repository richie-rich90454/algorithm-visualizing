/**
 * bitmap-index.test.ts - Independent predicate scan and bitmap oracle, frame
 * shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./bitmap-index";
import type { VisualFrame } from "@/types";

interface Record2 {
    color: string;
    shape: string;
}

interface Query {
    all?: string[];
    any?: string[];
}

const input = mod.defaultInput as { records: Record2[]; query: Query };

function keysOf(record: Record2): string[] {
    return [`color=${record.color}`, `shape=${record.shape}`];
}

/** Straight row scan: the predicate is evaluated record by record. */
function oracle(records: Record2[], query: Query): number[] {
    const required = query.all ?? [];
    const optional = query.any ?? [];
    return records
        .map((record, index) => {
            const keys = keysOf(record);
            const okRequired = required.every((key) => keys.includes(key));
            const okOptional = optional.length === 0 || optional.some((key) => keys.includes(key));
            return okRequired && okOptional ? index : -1;
        })
        .filter((index) => index >= 0);
}

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

function checkFrames(frames: VisualFrame[], records: number): void {
    expect(frames.length).toBeGreaterThan(2);
    const lines = mod.pseudocode ?? [];
    const seen = new Set<number>();
    const keys = [...new Set(input.records.flatMap(keysOf))];
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe((keys.length + 1) * records);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        seen.add(frame.codeLineNumber as number);
    });
    expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
}

describe("Bitmap Index", () => {
    it("matches a direct row scan for the default query", () => {
        const last = collect().at(-1)!;
        expect(last.meta["matches"]).toEqual(oracle(input.records, input.query));
        expect(last.meta["setBits"]).toBe(oracle(input.records, input.query).length);
    });

    it("matches a direct row scan for required-only and alternative-only queries", () => {
        for (const query of [{ all: ["shape=square"] }, { any: ["color=green", "color=blue"] }, {}]) {
            const last = collect({ records: input.records, query }).at(-1)!;
            expect(last.meta["matches"]).toEqual(oracle(input.records, query));
        }
    });

    it("keeps every bitmap equal to the characteristic vector of its value", () => {
        const last = collect().at(-1)!;
        const bitmaps = last.meta["bitmaps"] as Record<string, string>;
        const keys = [...new Set(input.records.flatMap(keysOf))];
        for (const key of keys) {
            const expected = input.records.map((record) => (keysOf(record).includes(key) ? "1" : "0")).join("");
            expect(bitmaps[key]).toBe(expected);
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames(collect(), input.records.length);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
