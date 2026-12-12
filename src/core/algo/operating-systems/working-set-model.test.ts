/**
 * working-set-model.test.ts - Brute-force window oracle, frame shape, line
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./working-set-model";
import type { VisualFrame } from "@/types";

interface Case {
    window: number;
    accesses: number[];
}

/** Recompute the working set directly from the last w references. */
function reference(testCase: Case): { resident: number[][]; faults: number } {
    const resident: number[][] = [];
    let faults = 0;
    for (let time = 0; time < testCase.accesses.length; time += 1) {
        const before = new Set(testCase.accesses.slice(Math.max(0, time - testCase.window), time));
        if (!before.has(testCase.accesses[time] ?? 0)) {
            faults += 1;
        }
        const after = [...new Set(testCase.accesses.slice(Math.max(0, time - testCase.window + 1), time + 1))].sort(
            (a, b) => a - b,
        );
        resident.push(after);
    }
    return { resident, faults };
}

function checkFrames(frames: VisualFrame[], testCase: Case, distinctPages: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(testCase.accesses.length + distinctPages);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(2);
    });
}

describe("Working-Set Model", () => {
    const cases: Case[] = [
        { window: 4, accesses: [1, 2, 3, 1, 4, 5, 1, 2, 3, 4, 5, 1] },
        { window: 2, accesses: [1, 2, 3, 1, 2, 3, 4] },
        { window: 1, accesses: [5, 5, 6, 5] },
    ];

    it("matches the brute-force window oracle at every step", () => {
        for (const testCase of cases) {
            const distinct = new Set(testCase.accesses).size;
            const frames = [...mod.run(testCase)];
            checkFrames(frames, testCase, distinct);
            const expected = reference(testCase);
            const summaries = frames.filter((frame) => frame.codeLineNumber === 4);
            expect(summaries.length).toBe(testCase.accesses.length);
            summaries.forEach((frame, time) => {
                expect(frame.meta["workingSet"]).toEqual(expected.resident[time]);
                expect(frame.meta["size"]).toBe(expected.resident[time]?.length);
                expect((frame.meta["workingSet"] as number[]).length).toBeLessThanOrEqual(testCase.window);
            });
            expect(Number(frames[frames.length - 1]?.meta["faults"])).toBe(expected.faults);
        }
    });

    it("counts each access as exactly one hit or one fault", () => {
        const frames = [...mod.run(cases[0]!)];
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["hits"]) + Number(final?.["faults"])).toBe(cases[0]!.accesses.length);
        expect(frames.every((frame) => Number(frame.meta["hits"]) + Number(frame.meta["faults"]) <= cases[0]!.accesses.length)).toBe(
            true,
        );
    });

    it("references every pseudocode line at least once", () => {
        const frames = [...mod.run(cases[0]!)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(cases[1]!)];
        const second = [...mod.run(cases[1]!)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
