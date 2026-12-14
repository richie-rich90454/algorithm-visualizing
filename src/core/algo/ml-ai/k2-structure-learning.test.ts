/**
 * k2-structure-learning.test.ts - Independent BDeu by table filtering, local
 * optimality of the learned DAG, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./k2-structure-learning";
import type { VisualFrame } from "@/types";

interface Input {
    rows: number[][];
    order: number[];
    alpha: number;
}

function checkFrames(frames: VisualFrame[], variableCount: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(variableCount);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(edge.directed).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(used.size).toBe(mod.pseudocode?.length);
}

function logGamma(z: number): number {
    const c = [
        76.18009172947146, -86.50532032941677, 24.01409824083091,
        -1.231739572450155, 0.001208650973866179, -0.000005395239384953,
    ];
    let y = z;
    let s = 1.000000000190015;
    for (const coefficient of c) {
        y += 1;
        s += coefficient / y;
    }
    const t = z + 5.5;
    return -t + (z + 0.5) * Math.log(t) + Math.log((2.5066282746310005 * s) / z);
}

/** BDeu by explicitly filtering rows for each parent configuration. */
function bdeu(rows: number[][], node: number, parents: number[], cards: number[], alpha: number): number {
    const r = cards[node]!;
    const configs: number[][] = [[]];
    for (const parent of parents) {
        const next: number[][] = [];
        for (const config of configs) {
            for (let value = 0; value < cards[parent]!; value += 1) {
                next.push([...config, value]);
            }
        }
        configs.splice(0, configs.length, ...next);
    }
    const q = configs.length;
    const aq = alpha / q;
    const ajk = alpha / (q * r);
    let score = 0;
    for (const config of configs) {
        const subset = rows.filter((row) => parents.every((parent, i) => row[parent] === config[i]));
        const counts = new Array<number>(r).fill(0);
        for (const row of subset) {
            counts[row[node] ?? 0] = (counts[row[node] ?? 0] ?? 0) + 1;
        }
        score += logGamma(aq) - logGamma(aq + subset.length);
        for (const count of counts) {
            score += logGamma(ajk + count) - logGamma(ajk);
        }
    }
    return score;
}

describe("K2 Structure Learning", () => {
    it("matches an independent BDeu score and is locally optimal", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const variableCount = input.rows[0]!.length;
        checkFrames(frames, variableCount);
        const cards = Array.from({ length: variableCount }, (_unused, j) =>
            Math.max(2, ...input.rows.map((row) => (row[j] ?? 0) + 1)),
        );
        const final = frames[frames.length - 1];
        const parentSets = final?.meta["parentSets"] as number[][];
        const localScores = final?.meta["localScores"] as number[];
        let total = 0;
        parentSets.forEach((parents, node) => {
            for (const parent of parents) {
                expect(input.order.indexOf(parent)).toBeLessThan(input.order.indexOf(node));
            }
            const score = bdeu(input.rows, node, parents, cards, input.alpha);
            expect(localScores[node]).toBeCloseTo(score, 8);
            total += score;
            for (const predecessor of input.order.slice(0, input.order.indexOf(node))) {
                if (parents.includes(predecessor)) {
                    expect(bdeu(input.rows, node, parents.filter((p) => p !== predecessor), cards, input.alpha)).toBeLessThanOrEqual(score + 1e-9);
                } else {
                    expect(bdeu(input.rows, node, [...parents, predecessor], cards, input.alpha)).toBeLessThanOrEqual(score + 1e-9);
                }
            }
        });
        expect(Number(final?.meta["totalScore"])).toBeCloseTo(total, 8);
        expect(Number(final?.meta["edgeCount"])).toBe(parentSets.reduce((sum, parents) => sum + parents.length, 0));
    });

    it("draws a directed acyclic graph consistent with the ordering", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1];
        for (const edge of final?.edges ?? []) {
            const from = Number(edge.sourceId.replace("var-", ""));
            const to = Number(edge.targetId.replace("var-", ""));
            expect(input.order.indexOf(from)).toBeLessThan(input.order.indexOf(to));
        }
    });

    it("produces identical frames on repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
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
