/**
 * akima-spline.test.ts - Independent Akima re-implementation, interpolation
 * at the knots, straight-line reproduction, frame shape, termination, and
 * determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./akima-spline";

type Pt = [number, number];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: Akima knot slopes from the textbook formula. */
function oracleSlopes(points: Pt[]): number[] {
    const n = points.length;
    const t: number[] = [];
    for (let i = 0; i < n - 1; i += 1) {
        const [x0, y0] = points[i] as Pt;
        const [x1, y1] = points[i + 1] as Pt;
        t.push((y1 - y0) / (x1 - x0));
    }
    const at = (i: number): number => {
        if (i < 0) return 2 * at(i + 1) - at(i + 2);
        if (i > n - 2) return 2 * at(i - 1) - at(i - 2);
        return t[i] ?? 0;
    };
    const m: number[] = [];
    for (let i = 0; i < n; i += 1) {
        const w1 = Math.abs(at(i + 1) - at(i));
        const w2 = Math.abs(at(i - 1) - at(i - 2));
        m.push(w1 + w2 === 0 ? (at(i - 1) + at(i)) / 2 : (w1 * at(i - 1) + w2 * at(i)) / (w1 + w2));
    }
    return m;
}

/** Independent oracle: evaluate the Hermite cubic on the containing interval. */
function oracleValue(points: Pt[], slopes: number[], x: number): number {
    let i = 0;
    while (i < points.length - 2 && x > (points[i + 1] as Pt)[0]) i += 1;
    const [x0, y0] = points[i] as Pt;
    const [x1, y1] = points[i + 1] as Pt;
    const h = x1 - x0;
    const u = (x - x0) / h;
    const m0 = slopes[i] ?? 0;
    const m1 = slopes[i + 1] ?? 0;
    return (
        (2 * u ** 3 - 3 * u ** 2 + 1) * y0 +
        (u ** 3 - 2 * u ** 2 + u) * h * m0 +
        (-2 * u ** 3 + 3 * u ** 2) * y1 +
        (u ** 3 - u ** 2) * h * m1
    );
}

const POINTS: Pt[] = [
    [0, 0],
    [1, 2],
    [2, 1],
    [3, 3],
    [4, 2],
    [5, 4],
];

describe("Akima Spline", () => {
    it("places every sampled point on the independently computed curve", () => {
        const slopes = oracleSlopes(POINTS);
        const frames = collect({ points: POINTS });
        const samples = frames.flatMap((frame) =>
            frame.entities.filter((e) => e.id.startsWith("p-")),
        );
        expect(samples.length).toBeGreaterThan(10);
        for (const sample of samples) {
            const x = Number(sample.metadata["x"]);
            const y = Number(sample.metadata["y"]);
            expect(y).toBeCloseTo(oracleValue(POINTS, slopes, x), 9);
        }
    });

    it("interpolates the knots exactly", () => {
        const frames = collect({ points: POINTS });
        const last = frames[frames.length - 1];
        POINTS.forEach(([x, y], index) => {
            const knot = last?.entities.find((e) => e.id === `k-${index}`);
            expect(Number(knot?.metadata["x"])).toBeCloseTo(x, 12);
            expect(Number(knot?.metadata["y"])).toBeCloseTo(y, 12);
        });
    });

    it("reproduces a straight line exactly", () => {
        const line: Pt[] = [
            [0, 0],
            [1, 1],
            [2, 2],
            [3, 3],
            [4, 4],
        ];
        const frames = collect({ points: line });
        for (const frame of frames) {
            for (const entity of frame.entities.filter((e) => e.id.startsWith("p-"))) {
                expect(Number(entity.metadata["y"])).toBeCloseTo(Number(entity.metadata["x"]), 12);
            }
        }
        const two: Pt[] = [
            [0, 0],
            [2, 4],
        ];
        for (const frame of collect({ points: two })) {
            for (const entity of frame.entities.filter((e) => e.id.startsWith("p-"))) {
                expect(Number(entity.metadata["y"])).toBeCloseTo(
                    2 * Number(entity.metadata["x"]),
                    12,
                );
            }
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(lines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
