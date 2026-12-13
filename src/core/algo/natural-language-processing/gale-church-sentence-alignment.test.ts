/**
 * gale-church-sentence-alignment.test.ts - Exhaustive alignment oracle,
 * segmentation validity, segment-cost accounting, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./gale-church-sentence-alignment";
import type { VisualFrame } from "@/types";

interface Input {
    source: string[];
    target: string[];
}

interface Segment {
    ds: number;
    dt: number;
    cost: number;
}

const SIGMA2 = 6.8;
const NULL_PENALTY = 6;

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

function oracle({ source, target }: Input): number {
    const ss = source.map((sentence) => sentence.length);
    const ts = target.map((sentence) => sentence.length);
    const totalSource = ss.reduce((sum, length) => sum + length, 0);
    const totalTarget = ts.reduce((sum, length) => sum + length, 0);
    const ratio = totalSource > 0 ? totalTarget / totalSource : 1;
    const pair = (a: number, b: number): number => {
        const variance = SIGMA2 * (a + b + 1);
        const diff = b - ratio * a;
        return 0.5 * Math.log(2 * Math.PI * variance) + (diff * diff) / (2 * variance);
    };
    const nullCost = (length: number): number => NULL_PENALTY + pair(length, 0);
    const moves: Array<[number, number]> = [
        [1, 1],
        [1, 2],
        [2, 1],
        [2, 2],
        [1, 0],
        [0, 1],
    ];
    let best = Infinity;
    const walk = (i: number, j: number, cost: number): void => {
        if (cost >= best) return;
        if (i === ss.length && j === ts.length) {
            best = cost;
            return;
        }
        for (const [di, dj] of moves) {
            if (i + di > ss.length || j + dj > ts.length) continue;
            const a = ss.slice(i, i + di).reduce((sum, length) => sum + length, 0);
            const b = ts.slice(j, j + dj).reduce((sum, length) => sum + length, 0);
            const step = di === 0 || dj === 0 ? nullCost(di === 0 ? b : a) : pair(a, b);
            walk(i + di, j + dj, cost + step);
        }
    };
    walk(0, 0, 0);
    return best;
}

describe("Gale-Church sentence alignment", () => {
    const cases: Input[] = [
        { source: ["aa", "bbbb", "cc"], target: ["aaa", "bbb", "cccc"] },
        { source: ["short"], target: ["a much longer sentence", "and another one"] },
        { source: ["one", "two", "three"], target: ["un", "deux", "trois", "quatre"] },
    ];

    it("matches the exhaustive alignment oracle", () => {
        for (const input of cases) {
            const last = collect(input).at(-1)!;
            expect(last.meta["totalCost"] as number).toBeCloseTo(oracle(input), 5);
        }
    });

    it("returns a segmentation that consumes every sentence exactly once", () => {
        for (const input of cases) {
            const last = collect(input).at(-1)!;
            const alignment = last.meta["alignment"] as unknown as Segment[];
            const consumedSource = alignment.reduce((sum, segment) => sum + segment.ds, 0);
            const consumedTarget = alignment.reduce((sum, segment) => sum + segment.dt, 0);
            expect(consumedSource).toBe(input.source.length);
            expect(consumedTarget).toBe(input.target.length);
            expect(alignment.every((segment) => segment.ds + segment.dt > 0)).toBe(true);
        }
    });

    it("accounts for the total cost as the sum of the segment costs", () => {
        const input = cases[0] as Input;
        const last = collect(input).at(-1)!;
        const alignment = last.meta["alignment"] as unknown as Segment[];
        const sum = alignment.reduce((total, segment) => total + segment.cost, 0);
        expect(sum).toBeCloseTo(last.meta["totalCost"] as number, 4);
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const input = mod.defaultInput as Input;
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const cells = (input.source.length + 1) * (input.target.length + 1);
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.edges).toEqual([]);
            expect(frame.entities).toHaveLength(cells);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
