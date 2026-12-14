import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./r2-sequence";

type Pt = [number, number];

const count = 48;

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: bisection on x^3 - x - 1 instead of Newton's method. */
function plasticByBisection(): number {
    let low = 1;
    let high = 2;
    for (let iteration = 0; iteration < 80; iteration += 1) {
        const mid = (low + high) / 2;
        if (mid ** 3 - mid - 1 > 0) high = mid;
        else low = mid;
    }
    return (low + high) / 2;
}

function pointsOf(frames: VisualFrame[]): Pt[] {
    const last = frames[frames.length - 1];
    return (last?.entities ?? [])
        .filter((entity) => entity.id.startsWith("r-"))
        .sort(
            (a, b) => Number(a.metadata["index"] ?? 0) - Number(b.metadata["index"] ?? 0),
        )
        .map((entity) => [Number(entity.metadata["x"] ?? 0), Number(entity.metadata["y"] ?? 0)]);
}

function starDiscrepancy(points: Pt[]): number {
    const total = points.length;
    let worst = 0;
    const xs = [1, ...points.map((point) => point[0])];
    const ys = [1, ...points.map((point) => point[1])];
    for (const x of xs) {
        for (const y of ys) {
            let inside = 0;
            for (const [px, py] of points) {
                if (px < x && py < y) inside += 1;
            }
            worst = Math.max(worst, Math.abs(inside / total - x * y));
        }
    }
    return worst;
}

describe("R2 Low-Discrepancy Sequence", () => {
    it("matches the plastic-constant oracle and has low discrepancy", () => {
        const rho = plasticByBisection();
        expect(rho ** 3).toBeCloseTo(rho + 1, 10);
        const a1 = 1 / rho;
        const a2 = 1 / (rho * rho);
        const points = pointsOf(collect());
        expect(points.length).toBe(count);
        points.forEach(([x, y], index) => {
            expect(x).toBeCloseTo((0.5 + index * a1) % 1, 8);
            expect(y).toBeCloseTo((0.5 + index * a2) % 1, 8);
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThan(1);
            expect(y).toBeGreaterThanOrEqual(0);
            expect(y).toBeLessThan(1);
        });
        expect(new Set(points.map(([x, y]) => `${x},${y}`)).size).toBe(count);
        expect(starDiscrepancy(points)).toBeLessThan(0.1);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
