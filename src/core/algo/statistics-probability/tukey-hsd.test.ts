/**
 * tukey-hsd.test.ts - Independent ANOVA and pairwise oracle, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./tukey-hsd";
import type { VisualFrame } from "@/types";

interface Input {
    groups: number[][];
    qCritical: number;
}

interface Pair {
    difference: number;
    se: number;
    q: number;
    hsd: number;
    significant: boolean;
}

function oracle(input: Input): Pair[] {
    const means = input.groups.map((group) => group.reduce((a, b) => a + b, 0) / group.length);
    const sizes = input.groups.map((group) => group.length);
    const total = sizes.reduce((a, b) => a + b, 0);
    const k = input.groups.length;
    const df = total - k;
    const mse =
        df > 0
            ? input.groups.reduce((acc, group, index) => {
                  const mean = means[index]!;
                  const variance =
                      group.length > 1
                          ? group.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (group.length - 1)
                          : 0;
                  return acc + (group.length - 1) * variance;
              }, 0) / df
            : 0;
    const pairs: Pair[] = [];
    for (let i = 0; i < k; i += 1) {
        for (let j = i + 1; j < k; j += 1) {
            const difference = Math.abs(means[i]! - means[j]!);
            const se = Math.sqrt((mse / 2) * (1 / sizes[i]! + 1 / sizes[j]!));
            const q = se > 0 ? difference / se : difference > 0 ? Infinity : 0;
            const hsd = input.qCritical * se;
            pairs.push({ difference, se, q, hsd, significant: difference > hsd });
        }
    }
    return pairs;
}

function checkFrames(frames: VisualFrame[], k: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(k);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const nodeIds = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(nodeIds.has(edge.sourceId)).toBe(true);
            expect(nodeIds.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Tukey HSD", () => {
    it("matches an independent ANOVA and studentized-range oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.groups.length);
        const expected = oracle(input);
        const pairFrames = frames.filter((frame) => frame.codeLineNumber === 6);
        expect(pairFrames.length).toBe(expected.length);
        pairFrames.forEach((frame, index) => {
            const pair = expected[index]!;
            expect(Number(frame.meta["difference"])).toBeCloseTo(pair.difference, 10);
            expect(Number(frame.meta["hsd"])).toBeCloseTo(pair.hsd, 10);
            expect(frame.meta["significant"]).toBe(pair.significant);
        });
    });

    it("declares pairs significant when the mean difference exceeds HSD", () => {
        const groups = [
            [1, 1, 1],
            [2, 2, 2],
            [1.2, 1.1, 1.3],
        ];
        const frames = [...mod.run({ groups, qCritical: 3.5 })];
        checkFrames(frames, groups.length);
        const expected = oracle({ groups, qCritical: 3.5 });
        const pairFrames = frames.filter((frame) => frame.codeLineNumber === 6);
        pairFrames.forEach((frame, index) => {
            expect(frame.meta["significant"]).toBe(expected[index]!.significant);
        });
        expect(pairFrames[0]!.meta["significant"]).toBe(true);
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
