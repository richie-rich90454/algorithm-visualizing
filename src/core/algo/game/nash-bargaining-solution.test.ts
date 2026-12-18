/**
 * nash-bargaining-solution.test.ts - Brute-force product oracle, affine
 * invariance, symmetry, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./nash-bargaining-solution";
import type { VisualFrame } from "@/types";

interface BargainingInput {
    disagreement: [number, number];
    feasible: Array<[number, number]>;
}

function checkFrames(frames: VisualFrame[], feasible: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(feasible + 1);
        expect(frame.entities.some((entity) => entity.id === "disagreement")).toBe(true);
        expect(frame.edges.length).toBeLessThanOrEqual(1);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Independent exhaustive maximizer of the Nash product. */
function oracle(
    disagreement: [number, number],
    feasible: Array<[number, number]>,
): [number, number] {
    let best: [number, number] = disagreement;
    let bestProduct = 0;
    for (const point of feasible) {
        if (point[0] < disagreement[0] || point[1] < disagreement[1]) continue;
        const product = (point[0] - disagreement[0]) * (point[1] - disagreement[1]);
        if (product > bestProduct) {
            bestProduct = product;
            best = point;
        }
    }
    return best;
}

function finalMeta(frames: VisualFrame[]): Record<string, unknown> {
    return frames[frames.length - 1]?.meta as Record<string, unknown>;
}

describe("NashBargainingSolution", () => {
    it("matches the exhaustive oracle on the default instance", () => {
        const input = mod.defaultInput as BargainingInput;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.feasible.length);
        const expected = oracle(input.disagreement, input.feasible);
        const meta = finalMeta(frames);
        expect(meta["solution"]).toEqual(expected);
        expect(meta["solution"]).toEqual([0.5, 0.5]);
        expect(meta["maxProduct"] as number).toBeCloseTo(0.25, 12);
    });

    it("is invariant under positive affine utility rescaling", () => {
        const input = mod.defaultInput as BargainingInput;
        const base = finalMeta([...mod.run(input)])["solution"] as number[];
        const feasible = input.feasible.map(
            (point) => [2 * point[0] + 1, 3 * point[1] - 2] as [number, number],
        );
        const disagreement: [number, number] = [
            2 * input.disagreement[0] + 1,
            3 * input.disagreement[1] - 2,
        ];
        const meta = finalMeta([...mod.run({ disagreement, feasible })]);
        const solution = meta["solution"] as number[];
        expect(solution[0]).toBeCloseTo(2 * (base[0] ?? 0) + 1, 12);
        expect(solution[1]).toBeCloseTo(3 * (base[1] ?? 0) - 2, 12);
    });

    it("is symmetric when the players and their utilities are swapped", () => {
        const feasible: Array<[number, number]> = [
            [0.1, 0.8],
            [0.5, 0.5],
            [0.8, 0.1],
            [0.3, 0.4],
        ];
        const disagreement: [number, number] = [0.05, 0.05];
        const direct = finalMeta([...mod.run({ disagreement, feasible })])["solution"] as number[];
        const swapped = feasible.map((point) => [point[1], point[0]] as [number, number]);
        const mirrored = finalMeta([...mod.run({ disagreement: [0.05, 0.05], feasible: swapped })])[
            "solution"
        ] as number[];
        expect(mirrored[0]).toBeCloseTo(direct[1] ?? 0, 12);
        expect(mirrored[1]).toBeCloseTo(direct[0] ?? 0, 12);
    });

    it("rejects pairs below disagreement", () => {
        const feasible: Array<[number, number]> = [
            [0.1, 0.1],
            [0.7, 0.2],
            [0.2, 0.7],
            [0.6, 0.6],
        ];
        const disagreement: [number, number] = [0.5, 0.5];
        const frames = [...mod.run({ disagreement, feasible })];
        checkFrames(frames, feasible.length);
        const meta = finalMeta(frames);
        expect(meta["solution"]).toEqual(oracle(disagreement, feasible));
        expect(meta["rejected"]).toBe(3);
    });

    it("references every pseudocode line", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
