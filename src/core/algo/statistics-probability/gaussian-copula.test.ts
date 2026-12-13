/**
 * gaussian-copula.test.ts - Cholesky check, uniform margins, rank agreement.
 */

import { describe, expect, it } from "vitest";
import mod, { normalCdf } from "./gaussian-copula";
import type { VisualFrame } from "@/types";

type Pair = [number, number];

function kendallTau(pairs: Pair[]): number {
    let concordant = 0;
    let discordant = 0;
    for (let i = 0; i < pairs.length; i += 1) {
        for (let j = i + 1; j < pairs.length; j += 1) {
            const product =
                ((pairs[i]?.[0] ?? 0) - (pairs[j]?.[0] ?? 0)) *
                ((pairs[i]?.[1] ?? 0) - (pairs[j]?.[1] ?? 0));
            if (product > 0) {
                concordant += 1;
            } else if (product < 0) {
                discordant += 1;
            }
        }
    }
    return (concordant - discordant) / (concordant + discordant);
}

function checkFrames(frames: VisualFrame[], samples: number): void {
    expect(frames).toHaveLength(7);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.edges).toEqual([]);
        seenLines.add(frame.codeLineNumber ?? -1);
        if (index < 2) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(4);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        } else {
            expect(frame.layout).toBe("point");
            expect(frame.entities).toHaveLength(samples);
            expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        }
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("GaussianCopula", () => {
    it("correlates the draws with the Cholesky factor and maps them to uniforms", () => {
        const input = mod.defaultInput as { samples: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.samples);
        const meta = frames[4]!.meta;
        const cholesky = meta["cholesky"] as number[][];
        const z = meta["z"] as Pair[];
        const correlated = meta["correlated"] as Pair[];
        const uniforms = meta["uniforms"] as Pair[];
        z.forEach((pair, index) => {
            const x = (cholesky[0]?.[0] ?? 0) * pair[0] + (cholesky[0]?.[1] ?? 0) * pair[1];
            const y = (cholesky[1]?.[0] ?? 0) * pair[0] + (cholesky[1]?.[1] ?? 0) * pair[1];
            expect(correlated[index]?.[0]).toBeCloseTo(x, 9);
            expect(correlated[index]?.[1]).toBeCloseTo(y, 9);
            expect(uniforms[index]?.[0]).toBeCloseTo(normalCdf(x), 9);
            expect(uniforms[index]?.[1]).toBeCloseTo(normalCdf(y), 9);
            expect(uniforms[index]?.[0]).toBeGreaterThan(0);
            expect(uniforms[index]?.[0]).toBeLessThan(1);
            expect(uniforms[index]?.[1]).toBeGreaterThan(0);
            expect(uniforms[index]?.[1]).toBeLessThan(1);
        });
    });

    it("tracks the theoretical Kendall tau across dependence levels", () => {
        for (const rho of [-0.5, 0, 0.6]) {
            const frames = [...mod.run({ rho, samples: 200, seed: 23 })];
            const meta = frames[frames.length - 1]!.meta;
            const tau = Number(meta["tau"]);
            const theory = (2 / Math.PI) * Math.asin(rho);
            expect(Number(meta["tauTheory"])).toBeCloseTo(theory, 12);
            expect(Math.abs(tau - theory)).toBeLessThan(0.15);
            expect(tau).toBeCloseTo(kendallTau(meta["uniforms"] as Pair[]), 12);
        }
    });

    it("has a normal CDF with known values", () => {
        expect(normalCdf(0)).toBeCloseTo(0.5, 6);
        expect(normalCdf(1)).toBeCloseTo(0.8413, 4);
        expect(normalCdf(-2)).toBeCloseTo(0.0228, 4);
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
