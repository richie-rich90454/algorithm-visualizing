/**
 * porter-duff-compositing.test.ts - Independent non-premultiplied closed forms
 * for every operator, channel bounds, frame shape, pseudocode coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./porter-duff-compositing";

interface Pixel {
    color: number;
    alpha: number;
}

interface Input {
    destination: Pixel[];
    source: Pixel[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent closed form per operator, written without the factor table. */
function oracle(operator: string, s: Pixel, d: Pixel): { color: number; alpha: number } {
    const as = s.alpha;
    const ad = d.alpha;
    if (operator === "over") {
        const alpha = as + ad * (1 - as);
        return { alpha, color: alpha > 0 ? (s.color * as + d.color * ad * (1 - as)) / alpha : 0 };
    }
    if (operator === "in") {
        const alpha = as * ad;
        return { alpha, color: alpha > 0 ? s.color : 0 };
    }
    if (operator === "out") {
        const alpha = as * (1 - ad);
        return { alpha, color: alpha > 0 ? s.color : 0 };
    }
    if (operator === "atop") {
        const alpha = ad;
        // For atop the destination alpha cancels: color = as·Cs + (1 - as)·Cd.
        return { alpha, color: alpha > 0 ? as * s.color + (1 - as) * d.color : 0 };
    }
    const alpha = as * (1 - ad) + ad * (1 - as);
    return {
        alpha,
        color: alpha > 0 ? (s.color * as * (1 - ad) + d.color * ad * (1 - as)) / alpha : 0,
    };
}

describe("Porter-Duff Compositing", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent closed forms for every operator and pixel", () => {
        const frames = collect();
        const last = frames.at(-1)!;
        const results = last.meta["results"] as Record<
            string,
            Array<{ color: number; alpha: number }>
        >;
        for (const operator of ["over", "in", "out", "atop", "xor"]) {
            const produced = results[operator]!;
            expect(produced).toHaveLength(input.source.length);
            produced.forEach((got, index) => {
                const expected = oracle(operator, input.source[index]!, input.destination[index]!);
                expect(got.alpha).toBeCloseTo(expected.alpha, 10);
                expect(got.color).toBeCloseTo(expected.color, 10);
            });
        }
    });

    it("keeps alpha and color inside the unit interval", () => {
        const results = collect().at(-1)!.meta["results"] as Record<
            string,
            Array<{ color: number; alpha: number }>
        >;
        for (const list of Object.values(results)) {
            for (const pixel of list) {
                expect(pixel.alpha).toBeGreaterThanOrEqual(0);
                expect(pixel.alpha).toBeLessThanOrEqual(1);
                expect(pixel.color).toBeGreaterThanOrEqual(0);
                expect(pixel.color).toBeLessThanOrEqual(1);
            }
        }
    });

    it("returns zero color when the output alpha is zero", () => {
        const results = collect().at(-1)!.meta["results"] as Record<
            string,
            Array<{ color: number; alpha: number }>
        >;
        // Pixel 3 has destination alpha 0, so source-in has no surviving area.
        expect(results["in"]![3]!.alpha).toBe(0);
        expect(results["in"]![3]!.color).toBe(0);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const code = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(3 * input.source.length);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(code.length);
            used.add(frame.codeLineNumber as number);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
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
