/**
 * mrmr-feature-selection.test.ts - Independent mutual-information greedy
 * oracle, frame shape, coverage, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./mrmr-feature-selection";
import type { VisualFrame } from "@/types";

/** Independent mutual information in bits from contingency tables. */
function oracleMI(a: number[], b: number[]): number {
    const n = Math.min(a.length, b.length);
    if (n === 0) {
        return 0;
    }
    const joint = new Map<string, number>();
    for (let i = 0; i < n; i += 1) {
        const key = `${a[i]},${b[i]}`;
        joint.set(key, (joint.get(key) ?? 0) + 1);
    }
    let mi = 0;
    for (const [key, count] of joint) {
        const [xText, yText] = key.split(",");
        const x = Number(xText);
        const y = Number(yText);
        let countX = 0;
        let countY = 0;
        for (let i = 0; i < n; i += 1) {
            if (a[i] === x) countX += 1;
            if (b[i] === y) countY += 1;
        }
        const pxy = count / n;
        mi += pxy * Math.log2((pxy * n * n) / (countX * countY));
    }
    return mi;
}

function oracleSelect(data: number[][], labels: number[], k: number): number[] {
    const width = data.reduce((max, row) => Math.max(max, row.length), 0);
    const features: number[][] = [];
    for (let f = 0; f < width; f += 1) {
        features.push(data.map((row) => row[f] ?? 0));
    }
    const relevance = features.map((column) => oracleMI(column, labels));
    const selected: number[] = [];
    for (let round = 0; round < k; round += 1) {
        let best = -1;
        let bestScore = -Infinity;
        for (let f = 0; f < features.length; f += 1) {
            if (selected.includes(f)) {
                continue;
            }
            let redundancy = 0;
            for (const s of selected) {
                redundancy += oracleMI(features[f] ?? [], features[s] ?? []);
            }
            redundancy = selected.length > 0 ? redundancy / selected.length : 0;
            const score = (relevance[f] ?? 0) - redundancy;
            if (score > bestScore) {
                bestScore = score;
                best = f;
            }
        }
        if (best < 0) {
            break;
        }
        selected.push(best);
    }
    return selected;
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = new Set<number>();
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("mRMR Feature Selection", () => {
    it("matches an independent greedy mutual-information oracle", () => {
        const input = mod.defaultInput as { data: number[][]; labels: number[]; k: number };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        expect(final?.meta["selected"]).toEqual(oracleSelect(input.data, input.labels, input.k));
        const relevance = final?.meta["relevance"] as number[];
        input.data[0]?.forEach((_value, f) => {
            const column = input.data.map((row) => row[f] ?? 0);
            expect(relevance[f]).toBeCloseTo(oracleMI(column, input.labels), 4);
        });
    });

    it("never selects a feature twice and handles k above the feature count", () => {
        const input = mod.defaultInput as { data: number[][]; labels: number[] };
        const frames = [...mod.run({ ...input, k: 99 })];
        const selected = frames[frames.length - 1]?.meta["selected"] as number[];
        expect(new Set(selected).size).toBe(selected.length);
        expect(selected).toHaveLength(4);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.meta)).toEqual(second.map((frame) => frame.meta));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
