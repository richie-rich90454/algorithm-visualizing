/**
 * helstrom-state-discrimination.test.ts - Brute-force measurement scan,
 * equal-prior closed form, symmetry, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./helstrom-state-discrimination";
import type { VisualFrame } from "@/types";

interface Input {
    angleA: number;
    angleB: number;
    prior: number;
}

function pureState(theta: number): [number, number] {
    return [Math.cos(theta / 2), Math.sin(theta / 2)];
}

/** Brute-force scan over measurement directions in the x-z plane. */
function bruteForce(angleA: number, angleB: number, prior: number): number {
    const a = pureState(angleA);
    const b = pureState(angleB);
    let best = 0;
    const samples = 4000;
    for (let i = 0; i <= samples; i += 1) {
        const phi = (Math.PI * i) / samples;
        const m: [number, number] = [Math.cos(phi), Math.sin(phi)];
        const perpendicular: [number, number] = [-Math.sin(phi), Math.cos(phi)];
        const correctA = (m[0] * a[0] + m[1] * a[1]) ** 2;
        const correctB = (perpendicular[0] * b[0] + perpendicular[1] * b[1]) ** 2;
        best = Math.max(best, prior * correctA + (1 - prior) * correctB);
    }
    return best;
}

function finalMeta(input: Input) {
    const frames = [...mod.run(input)];
    return { frames, meta: frames[frames.length - 1]!.meta };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(6);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Helstrom state discrimination", () => {
    it("matches a brute-force scan over measurements", () => {
        const cases: Input[] = [
            { angleA: 0, angleB: Math.PI / 2, prior: 0.5 },
            { angleA: 0.4, angleB: 2.1, prior: 0.3 },
            { angleA: -1.2, angleB: 1.6, prior: 0.8 },
            { angleA: 0, angleB: Math.PI, prior: 0.5 },
        ];
        for (const input of cases) {
            const { frames, meta } = finalMeta(input);
            checkFrames(frames);
            expect(Number(meta["success"])).toBeCloseTo(
                bruteForce(input.angleA, input.angleB, input.prior),
                3,
            );
        }
    });

    it("reduces to the equal-prior overlap formula", () => {
        for (const angleB of [0, 0.7, Math.PI / 2, 2.4, Math.PI]) {
            const { meta } = finalMeta({ angleA: 0, angleB, prior: 0.5 });
            const overlap = Math.cos(angleB / 2);
            const expected = 0.5 * (1 + Math.sqrt(1 - overlap * overlap));
            expect(Number(meta["success"])).toBeCloseTo(expected, 10);
        }
    });

    it("reports a measurement that attains the success probability", () => {
        const cases: Input[] = [
            { angleA: 0, angleB: Math.PI / 2, prior: 0.5 },
            { angleA: 0.4, angleB: 2.1, prior: 0.3 },
            { angleA: -1.2, angleB: 1.6, prior: 0.8 },
        ];
        for (const input of cases) {
            const { meta } = finalMeta(input);
            const a = pureState(input.angleA);
            const b = pureState(input.angleB);
            const m = meta["measurement"] as [number, number];
            const perpendicular: [number, number] = [-m[1], m[0]];
            const achieved =
                input.prior * (m[0] * a[0] + m[1] * a[1]) ** 2 +
                (1 - input.prior) * (perpendicular[0] * b[0] + perpendicular[1] * b[1]) ** 2;
            expect(achieved).toBeCloseTo(Number(meta["success"]), 10);
        }
    });

    it("is symmetric under swapping the states and complementing the prior", () => {
        const forward = Number(
            finalMeta({ angleA: 0.3, angleB: 2.2, prior: 0.35 }).meta["success"],
        );
        const swapped = Number(
            finalMeta({ angleA: 2.2, angleB: 0.3, prior: 0.65 }).meta["success"],
        );
        expect(swapped).toBeCloseTo(forward, 10);
    });

    it("is deterministic and references every pseudocode line", () => {
        const input: Input = { angleA: 0, angleB: Math.PI / 2, prior: 0.5 };
        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        const referenced = new Set(first.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
