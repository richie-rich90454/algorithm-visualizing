/**
 * markov-localization.test.ts - Independent gather-form Bayes filter oracle,
 * probability mass, entropy, frame shape, line coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./markov-localization";
import type { VisualFrame } from "@/types";

interface Input {
    width: number;
    height: number;
    beacon: [number, number];
    sigma: number;
    moves: Array<[number, number]>;
    senses: number[];
}

const KERNEL = [
    [0.05, 0.1, 0.05],
    [0.1, 0.4, 0.1],
    [0.05, 0.1, 0.05],
];

/** Gather form: each target pulls mass from the sources that can reach it. */
function oracle(input: Input): number[] {
    const { width, height, beacon, sigma, moves, senses } = input;
    const cells = width * height;
    let belief = new Array<number>(cells).fill(1 / cells);
    for (let s = 0; s < moves.length; s += 1) {
        const [dx, dy] = moves[s]!;
        const moved = new Array<number>(cells).fill(0);
        for (let ty = 0; ty < height; ty += 1) {
            for (let tx = 0; tx < width; tx += 1) {
                let sum = 0;
                for (let sy = 0; sy < height; sy += 1) {
                    for (let sx = 0; sx < width; sx += 1) {
                        const ky = ty - sy - dy + 1;
                        const kx = tx - sx - dx + 1;
                        if (ky < 0 || ky > 2 || kx < 0 || kx > 2) continue;
                        sum += (belief[sy * width + sx] ?? 0) * (KERNEL[ky]?.[kx] ?? 0);
                    }
                }
                moved[ty * width + tx] = sum;
            }
        }
        const motionMass = moved.reduce((sum, p) => sum + p, 0);
        moved.forEach((p, at) => (moved[at] = p / motionMass));
        const sense = senses[s] ?? 0;
        const weighted = moved.map((p, at) => {
            const x = at % width;
            const y = Math.floor(at / width);
            const distance = Math.hypot(x - beacon[0], y - beacon[1]);
            return p * Math.exp(-((distance - sense) ** 2) / (2 * sigma * sigma));
        });
        const senseMass = weighted.reduce((sum, p) => sum + p, 0);
        belief = weighted.map((p) => p / senseMass);
    }
    return belief;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Grid Markov Localization", () => {
    const input = mod.defaultInput as Input;

    it("matches an independent gather-form Bayes filter", () => {
        const expected = oracle(input);
        const belief = collect(input).at(-1)!.meta["belief"] as number[];
        expect(belief.length).toBe(expected.length);
        belief.forEach((p, at) => expect(p).toBeCloseTo(expected[at]!, 6));
    });

    it("keeps a normalized belief on every normalized frame", () => {
        for (const frame of collect(input)) {
            if (frame.codeLineNumber === 2 || frame.codeLineNumber === 4) continue;
            expect(frame.meta["mass"]).toBeCloseTo(1, 6);
            for (const p of frame.meta["belief"] as number[]) {
                expect(p).toBeGreaterThanOrEqual(0);
            }
        }
    });

    it("reduces uncertainty below the uniform prior", () => {
        const frames = collect(input);
        const first = frames[0]!;
        const last = frames.at(-1)!;
        const uniformEntropy = Math.log2(input.width * input.height);
        expect(first.meta["entropy"]).toBeCloseTo(uniformEntropy, 6);
        expect(last.meta["entropy"] as number).toBeLessThan(uniformEntropy);
    });

    it("puts the most likely pose where the last measurement is plausible", () => {
        const last = collect(input).at(-1)!;
        const map = last.meta["mapEstimate"] as number[];
        const sense = input.senses[input.senses.length - 1]!;
        const distance = Math.hypot(map[0]! - input.beacon[0], map[1]! - input.beacon[1]);
        expect(Math.abs(distance - sense)).toBeLessThan(1.5);
        const belief = last.meta["belief"] as number[];
        const peak = Math.max(...belief);
        expect(belief[map[1]! * input.width + map[0]!]).toBeCloseTo(peak, 9);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(input.width * input.height);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
