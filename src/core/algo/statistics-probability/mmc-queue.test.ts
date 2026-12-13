/**
 * mmc-queue.test.ts - Steady-state recursion as an independent oracle.
 */

import { describe, expect, it } from "vitest";
import mod from "./mmc-queue";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], servers: number): void {
    const cols = Math.max(servers + 1, 6);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(2);
        expect(frame.meta["cols"]).toBe(cols);
        expect(frame.entities).toHaveLength(cols + 6);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seenLines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

/** Brute-force the birth-death chain by forward recursion and normalization. */
function bruteForce(arrivals: number, service: number, servers: number) {
    const truncate = 4000;
    const weights = [1];
    for (let n = 1; n <= truncate; n += 1) {
        weights.push((weights[n - 1] ?? 0) * (arrivals / (Math.min(n, servers) * service)));
    }
    const total = weights.reduce((sum, value) => sum + value, 0);
    const probs = weights.map((value) => value / total);
    let lq = 0;
    let waitProbability = 0;
    probs.forEach((probability, n) => {
        if (n >= servers) {
            lq += (n - servers) * probability;
            waitProbability += probability;
        }
    });
    return { p0: probs[0] ?? 0, probs, lq, waitProbability };
}

describe("MMCQueue", () => {
    it("matches the normalized birth-death recursion", () => {
        const input = mod.defaultInput as {
            arrivals: number;
            service: number;
            servers: number;
        };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.servers);
        const meta = frames[frames.length - 1]!.meta;
        const oracle = bruteForce(input.arrivals, input.service, input.servers);

        expect(Number(meta["p0"])).toBeCloseTo(oracle.p0, 10);
        expect(Number(meta["erlangC"])).toBeCloseTo(oracle.waitProbability, 9);
        expect(Number(meta["lq"])).toBeCloseTo(oracle.lq, 8);

        const lq = oracle.lq;
        const wq = lq / input.arrivals;
        expect(Number(meta["rho"])).toBeCloseTo(
            input.arrivals / (input.servers * input.service),
            12,
        );

        const probabilities = meta["probabilities"] as number[];
        probabilities.forEach((probability, n) => {
            expect(probability).toBeCloseTo(oracle.probs[n] ?? 0, 9);
        });

        const metricsFrame = frames[frames.length - 2]!;
        const lqCell = metricsFrame.entities.find((e) => e.metadata["metric"] === "Lq");
        const wqCell = metricsFrame.entities.find((e) => e.metadata["metric"] === "Wq");
        expect(Number(lqCell?.value)).toBeCloseTo(lq, 8);
        expect(Number(wqCell?.value)).toBeCloseTo(wq, 10);
    });

    it("reports instability instead of throwing when arrivals exceed capacity", () => {
        const frames = [...mod.run({ arrivals: 6, service: 1, servers: 3 })];
        expect(frames).toHaveLength(1);
        expect(frames[0]!.meta["unstable"]).toBe(true);
        expect(frames[0]!.description).toContain("no steady state");
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const b = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(a).toEqual(b);

        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
