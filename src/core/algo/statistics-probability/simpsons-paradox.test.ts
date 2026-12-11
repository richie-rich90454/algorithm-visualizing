/**
 * simpsons-paradox.test.ts - Independent pooled-rate arithmetic, reversal
 * detection, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./simpsons-paradox";
import type { VisualFrame } from "@/types";

interface Counts {
    success: number;
    total: number;
}

interface Group {
    name: string;
    treatmentA: Counts;
    treatmentB: Counts;
}

interface Input {
    groups: Group[];
}

function pooled(groups: Group[]): { a: number; b: number } {
    const totalA = groups.reduce((acc, group) => acc + group.treatmentA.total, 0);
    const totalB = groups.reduce((acc, group) => acc + group.treatmentB.total, 0);
    const successA = groups.reduce((acc, group) => acc + group.treatmentA.success, 0);
    const successB = groups.reduce((acc, group) => acc + group.treatmentB.success, 0);
    return { a: totalA > 0 ? successA / totalA : 0, b: totalB > 0 ? successB / totalB : 0 };
}

function checkFrames(frames: VisualFrame[], groups: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(2 * (groups + 1));
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Simpson's paradox", () => {
    it("reports pooled rates that equal the count ratios", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.groups.length);
        const expected = pooled(input.groups);
        const overallFrames = frames.filter(
            (frame) => frame.codeLineNumber === 4 && frame.meta["overallB"] !== undefined,
        );
        expect(overallFrames.length).toBeGreaterThan(0);
        const meta = overallFrames[overallFrames.length - 1]!.meta;
        expect(Number(meta["overallA"])).toBeCloseTo(expected.a, 10);
        expect(Number(meta["overallB"])).toBeCloseTo(expected.b, 10);
        const final = frames[frames.length - 1]!.meta;
        expect(final["reversal"]).toBe(true);
    });

    it("shows that the pooled rate is the size-weighted average of subgroup rates", () => {
        const input = mod.defaultInput as Input;
        for (const treatment of ["A", "B"] as const) {
            const key = treatment === "A" ? "treatmentA" : "treatmentB";
            const total = input.groups.reduce((acc, group) => acc + group[key].total, 0);
            const weighted = input.groups.reduce(
                (acc, group) => acc + group[key].total * (group[key].success / group[key].total),
                0,
            ) / total;
            const pooledRate = treatment === "A" ? pooled(input.groups).a : pooled(input.groups).b;
            expect(weighted).toBeCloseTo(pooledRate, 10);
        }
    });

    it("detects the absence of a reversal when subgroup and overall signs agree", () => {
        const groups: Group[] = [
            {
                name: "X",
                treatmentA: { success: 8, total: 10 },
                treatmentB: { success: 5, total: 10 },
            },
            {
                name: "Y",
                treatmentA: { success: 6, total: 10 },
                treatmentB: { success: 3, total: 10 },
            },
        ];
        const frames = [...mod.run({ groups })];
        checkFrames(frames, groups.length);
        expect(frames[frames.length - 1]!.meta["reversal"]).toBe(false);
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const b = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(a).toEqual(b);

        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
