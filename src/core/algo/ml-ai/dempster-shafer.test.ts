/**
 * dempster-shafer.test.ts - Independent pairwise-combination oracle, belief and
 * plausibility definitions, commutativity, frame shape, determinism,
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./dempster-shafer";
import type { VisualFrame } from "@/types";

interface Input {
    frame: string[];
    m1: [number, number][];
    m2: [number, number][];
}

function massVector(pairs: [number, number][], universe: number): number[] {
    const mass = new Array<number>(universe).fill(0);
    for (const [mask, value] of pairs) mass[mask] = (mass[mask] ?? 0) + value;
    const total = mass.reduce((sum, value) => sum + value, 0);
    return mass.map((value) => value / total);
}

function combine(a: number[], b: number[]): { combined: number[]; conflict: number } {
    const universe = a.length;
    const raw = new Array<number>(universe).fill(0);
    let conflict = 0;
    for (let y = 0; y < universe; y += 1) {
        for (let z = 0; z < universe; z += 1) {
            const product = a[y]! * b[z]!;
            if (product === 0) continue;
            const inter = y & z;
            if (inter === 0) conflict += product;
            else raw[inter] = (raw[inter] ?? 0) + product;
        }
    }
    const norm = 1 - conflict;
    return { combined: raw.map((value) => value / norm), conflict };
}

function checkFrames(frames: VisualFrame[]): void {
    const seen = new Set<number>();
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Dempster-Shafer combination", () => {
    const input = mod.defaultInput as Input;

    it("matches an independent pairwise combination", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames.at(-1)!.meta;
        const universe = 2 ** input.frame.length;
        const expected = combine(massVector(input.m1, universe), massVector(input.m2, universe));
        (final["combined"] as number[]).forEach((value, mask) => {
            expect(value).toBeCloseTo(expected.combined[mask]!, 12);
        });
        expect(Number(final["conflict"])).toBeCloseTo(expected.conflict, 12);
        const total = (final["combined"] as number[]).reduce((sum, value) => sum + value, 0);
        expect(total).toBeCloseTo(1, 12);
    });

    it("obeys the belief and plausibility definitions", () => {
        const final = [...mod.run(input)].at(-1)!.meta;
        const combined = final["combined"] as number[];
        const belief = final["beliefs"] as number[];
        const plausibility = final["plausibilities"] as number[];
        input.frame.forEach((_name, i) => {
            const target = 1 << i;
            const universe = 2 ** input.frame.length;
            const complementMask = (universe - 1) & ~target;
            let bel = 0;
            let pl = 0;
            let plComplement = 0;
            combined.forEach((mass, mask) => {
                if ((mask & target) !== 0) pl += mass;
                if ((mask & ~target) === 0) bel += mass;
                if ((mask & complementMask) !== 0) plComplement += mass;
            });
            expect(belief[i]!).toBeCloseTo(bel, 12);
            expect(plausibility[i]!).toBeCloseTo(pl, 12);
            expect(belief[i]!).toBeLessThanOrEqual(plausibility[i]! + 1e-12);
            expect(belief[i]! + plComplement).toBeCloseTo(1, 12);
        });
        const complement = final["complement"] as number[];
        complement.forEach((value) => expect(value).toBeCloseTo(1, 12));
    });

    it("is commutative in the two sources", () => {
        const forward = [...mod.run(input)].at(-1)!.meta["combined"] as number[];
        const backward = [...mod.run({ frame: input.frame, m1: input.m2, m2: input.m1 })].at(-1)!.meta["combined"] as number[];
        forward.forEach((value, mask) => expect(value).toBeCloseTo(backward[mask]!, 12));
    });

    it("is deterministic and terminates cleanly", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
