/**
 * q-digest.test.ts – Property checks for Q-Digest.
 *
 * The final frame exposes every tree node as "range:count", so the test can
 * rebuild the digest and compare rank estimates with exact ranks.
 */

import { describe, expect, it } from "vitest";
import qDigest from "./q-digest";

interface NodeCount {
    lo: number;
    hi: number;
    count: number;
}

function collect(input: unknown) {
    return [...qDigest.run(input)];
}

function parseFinalNodes(frames: ReturnType<typeof collect>): NodeCount[] {
    const last = frames[frames.length - 1];
    if (!last) return [];
    return last.entities.map((entity) => {
        const [range, count] = entity.label.split(":");
        const [lo, hi] = (range ?? "0-0").split("-").map(Number);
        return { lo: lo ?? 0, hi: hi ?? 0, count: Number(count ?? 0) };
    });
}

describe("QDigest", () => {
    it("yields well-formed frames that terminate", () => {
        const frames = collect(qDigest.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("grid");
            const pseudo = qDigest.pseudocode ?? [];
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect(qDigest.defaultInput).map((f) => f.codeLineNumber));
        const pseudo = qDigest.pseudocode ?? [];
        for (let line = 0; line < pseudo.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("preserves the total count and bounds the rank error", () => {
        const values = [0, 1, 1, 2, 4, 4, 5, 7, 7, 7];
        const sigma = 8;
        const k = 2;
        const frames = collect({ values, sigma, k, quantile: 0.5 });
        const nodes = parseFinalNodes(frames);
        const total = nodes.reduce((sum, node) => sum + node.count, 0);
        expect(total).toBe(values.length);

        const rankEstimate = (x: number): number =>
            nodes.filter((node) => node.hi <= x).reduce((sum, node) => sum + node.count, 0);
        const exactRank = (x: number): number => values.filter((value) => value <= x).length;
        const bound = (Math.log2(sigma) + 1) * Math.ceil(values.length / k);
        for (let x = 0; x < sigma; x += 1) {
            expect(Math.abs(rankEstimate(x) - exactRank(x))).toBeLessThanOrEqual(bound);
        }

        const maxCount = Math.max(...nodes.map((node) => node.count));
        expect(maxCount).toBeLessThanOrEqual(Math.ceil(values.length / k));
    });

    it("is deterministic for the same input", () => {
        const first = collect(qDigest.defaultInput);
        const second = collect(qDigest.defaultInput);
        expect(second.map((f) => f.description)).toEqual(first.map((f) => f.description));
    });

    it("keeps value ranges inside the universe for non-power-of-two sigma", () => {
        const frames = collect({ values: [0, 4, 9], sigma: 5, k: 2, quantile: 0.5 });
        const nodes = parseFinalNodes(frames);
        expect(nodes.reduce((sum, node) => sum + node.count, 0)).toBe(3);
        for (const node of nodes) {
            expect(node.lo).toBeGreaterThanOrEqual(0);
            expect(node.hi).toBeLessThan(8);
        }
    });
});
