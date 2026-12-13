/**
 * fleiss-kappa.test.ts - Independent count-table computation, perfect
 * agreement, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./fleiss-kappa";
import type { VisualFrame } from "@/types";

function reference(counts: number[][]) {
    const rows = counts.map((row) => row.reduce((sum, value) => sum + value, 0));
    const total = rows.reduce((sum, value) => sum + value, 0);
    const N = counts.length;
    const agreements = counts.map((row, i) => {
        const n = rows[i]!;
        const squares = row.reduce((sum, value) => sum + value * value, 0);
        return n > 1 ? (squares - n) / (n * (n - 1)) : 0;
    });
    const pBar = agreements.reduce((sum, value) => sum + value, 0) / N;
    const k = counts[0]!.length;
    const proportions = Array.from({ length: k }, (_, c) =>
        counts.reduce((sum, row) => sum + row[c]!, 0) / total,
    );
    const pe = proportions.reduce((sum, value) => sum + value * value, 0);
    return { pBar, pe, kappa: (pBar - pe) / (1 - pe), proportions };
}

function checkFrames(frames: VisualFrame[], N: number, k: number): void {
    expect(frames.length).toBeGreaterThan(4);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(N * k);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    expect(lines).toEqual(new Set(mod.pseudocode?.map((_, index) => index) ?? []));
}

describe("Fleiss' Kappa", () => {
    it("matches an independent contingency-table computation", () => {
        const counts = [
            [2, 1, 1],
            [0, 3, 1],
            [1, 0, 3],
            [3, 1, 0],
            [1, 2, 1],
        ];
        const frames = [...mod.run({ counts })];
        checkFrames(frames, counts.length, 3);
        const meta = frames[frames.length - 1]?.meta ?? {};
        const expected = reference(counts);
        expect(Number(meta["pBar"])).toBeCloseTo(expected.pBar, 12);
        expect(Number(meta["pe"])).toBeCloseTo(expected.pe, 12);
        expect(Number(meta["kappa"])).toBeCloseTo(expected.kappa, 12);
        const proportions = meta["proportions"] as number[];
        for (let c = 0; c < 3; c += 1) {
            expect(proportions[c]).toBeCloseTo(expected.proportions[c]!, 12);
        }
        expect(proportions.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 12);
    });

    it("gives one for unanimous ratings and zero at chance", () => {
        const unanimous = [
            [4, 0, 0],
            [0, 4, 0],
            [0, 0, 4],
        ];
        expect(Number([...mod.run({ counts: unanimous })].at(-1)?.meta["kappa"])).toBeCloseTo(1, 12);
        const chance = [
            [2, 0, 0, 0],
            [2, 0, 0, 0],
            [0, 2, 0, 0],
            [0, 2, 0, 0],
            [1, 1, 0, 0],
            [1, 1, 0, 0],
            [1, 1, 0, 0],
            [1, 1, 0, 0],
        ];
        expect(Number([...mod.run({ counts: chance })].at(-1)?.meta["kappa"])).toBeCloseTo(0, 12);
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)].at(-1)?.meta;
        const b = [...mod.run(mod.defaultInput)].at(-1)?.meta;
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
