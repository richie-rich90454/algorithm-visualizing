/**
 * database-cracking.test.ts - Piece invariant and multiset preservation,
 * brute-force query answers, crack reuse, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./database-cracking";
import type { VisualFrame } from "@/types";

interface Query {
    lo: number;
    hi: number;
}
interface Input {
    data: number[];
    queries: Query[];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function parseCracks(frame: VisualFrame): Array<{ key: number; pos: number }> {
    return (frame.meta["cracks"] as string[]).map((entry) => {
        const at = entry.lastIndexOf("@");
        const text = entry.slice(0, at);
        const key =
            text === "-inf"
                ? Number.NEGATIVE_INFINITY
                : text === "inf"
                  ? Number.POSITIVE_INFINITY
                  : Number(text);
        return { key, pos: Number(entry.slice(at + 1)) };
    });
}

describe("Database cracking", () => {
    const input = mod.defaultInput as Input;

    it("preserves the multiset of values", () => {
        const last = collect(input).at(-1)!;
        const values = last.entities.map((e) => Number(e.value)).sort((a, b) => a - b);
        expect(values).toEqual([...input.data].sort((a, b) => a - b));
    });

    it("keeps every piece inside the interval of its two cracks", () => {
        const last = collect(input).at(-1)!;
        const values = last.entities.map((e) => Number(e.value));
        const cracks = parseCracks(last);
        for (let i = 0; i + 1 < cracks.length; i += 1) {
            const left = cracks[i]!;
            const right = cracks[i + 1]!;
            expect(left.pos).toBeLessThanOrEqual(right.pos);
            for (let index = left.pos; index < right.pos; index += 1) {
                expect(values[index]!).toBeGreaterThanOrEqual(left.key);
                expect(values[index]!).toBeLessThan(right.key);
            }
        }
    });

    it("answers every query with the brute-force range count", () => {
        const frames = collect(input);
        const answers = frames.filter((f) => f.codeLineNumber === 8);
        expect(answers.length).toBe(input.queries.length);
        input.queries.forEach((query, index) => {
            const expected = input.data.filter((v) => v >= query.lo && v < query.hi).length;
            expect(Number(answers[index]!.meta["inRange"])).toBe(expected);
            expect(answers[index]!.meta["consistent"]).toBe(true);
        });
    });

    it("reuses existing cracks for a repeated query", () => {
        const frames = collect(input);
        const answers = frames.filter((f) => f.codeLineNumber === 8);
        expect(Number(answers[1]!.meta["comparisons"])).toBe(
            Number(answers[2]!.meta["comparisons"]),
        );
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBe(input.data.length);
            expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
