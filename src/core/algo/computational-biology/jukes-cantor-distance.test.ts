/**
 * jukes-cantor-distance.test.ts - Independent mismatch-count and closed-form
 * distance oracle, saturation edge cases, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./jukes-cantor-distance";
import type { VisualFrame } from "@/types";

interface Input {
    a: string;
    b: string;
}

const input = mod.defaultInput as Input;

function framesOf(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

/** Independent oracle: count mismatches over nongap sites and invert the model. */
function oracle(a: string, b: string): { p: number; d: number | null; compared: number; differences: number } {
    const n = Math.min(a.length, b.length);
    let compared = 0;
    let differences = 0;
    for (let k = 0; k < n; k += 1) {
        if (a[k] === "-" || b[k] === "-") continue;
        compared += 1;
        if (a[k] !== b[k]) differences += 1;
    }
    const p = compared > 0 ? differences / compared : 0;
    const d = p < 0.75 ? -0.75 * Math.log(1 - (4 * p) / 3) : null;
    return { p, d, compared, differences };
}

describe("Jukes-Cantor distance", () => {
    it("matches the independent mismatch and closed-form oracle", () => {
        const expected = oracle(input.a, input.b);
        const last = framesOf().at(-1)!;
        expect(last.meta["differences"]).toBe(expected.differences);
        expect(last.meta["compared"]).toBe(expected.compared);
        expect(last.meta["p"] as number).toBeCloseTo(expected.p, 9);
        expect(last.meta["d"] as number).toBeCloseTo(expected.d as number, 9);
    });

    it("reports zero distance for identical sequences", () => {
        const last = framesOf({ a: "ACGTACGT", b: "ACGTACGT" }).at(-1)!;
        expect(last.meta["p"]).toBe(0);
        expect(last.meta["d"]).toBe(0);
        expect(last.meta["saturated"]).toBe(false);
    });

    it("marks the estimate undefined at or beyond the saturation point", () => {
        const last = framesOf({ a: "AAAAAAAA", b: "AAAATTTT" }).at(-1)!;
        expect(last.meta["p"]).toBe(0.5);
        expect(last.meta["d"]).not.toBeNull();
        const saturated = framesOf({ a: "AAAA", b: "TTTT" }).at(-1)!;
        expect(saturated.meta["p"]).toBe(1);
        expect(saturated.meta["d"]).toBeNull();
        expect(saturated.meta["saturated"]).toBe(true);
    });

    it("skips gap sites in both counts", () => {
        const last = framesOf({ a: "AC-GT", b: "ACTGT" }).at(-1)!;
        expect(last.meta["compared"]).toBe(4);
        expect(last.meta["differences"]).toBe(0);
    });

    it("emits well-formed text frames covering every pseudocode line", () => {
        const frames = framesOf();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.entities).toHaveLength(2 * Math.min(input.a.length, input.b.length));
            expect(frame.entities.every((entity) => entity.type === "character")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        });
        expect([...seen].sort((x, y) => x - y)).toEqual(lines.map((_unused, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
