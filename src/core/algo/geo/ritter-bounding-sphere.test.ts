import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./ritter-bounding-sphere";

const planar = [
    [0, 0],
    [4, 0],
    [0, 3],
    [-2, 1],
    [1, -2],
    [3, 2],
];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

interface Circle {
    x: number;
    y: number;
    r: number;
}

function fromPair(a: number[], b: number[]): Circle {
    const x = ((a[0] ?? 0) + (b[0] ?? 0)) / 2;
    const y = ((a[1] ?? 0) + (b[1] ?? 0)) / 2;
    return { x, y, r: Math.hypot((a[0] ?? 0) - x, (a[1] ?? 0) - y) };
}

function fromTriple(a: number[], b: number[], c: number[]): Circle | null {
    const [ax = 0, ay = 0] = a;
    const [bx = 0, by = 0] = b;
    const [cx = 0, cy = 0] = c;
    const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
    if (Math.abs(d) < 1e-12) return null;
    const ux =
        ((ax * ax + ay * ay) * (by - cy) +
            (bx * bx + by * by) * (cy - ay) +
            (cx * cx + cy * cy) * (ay - by)) /
        d;
    const uy =
        ((ax * ax + ay * ay) * (cx - bx) +
            (bx * bx + by * by) * (ax - cx) +
            (cx * cx + cy * cy) * (bx - ax)) /
        d;
    return { x: ux, y: uy, r: Math.hypot(ax - ux, ay - uy) };
}

/** Independent oracle: brute-force the exact smallest enclosing circle in 2D. */
function minimalCircle(points: number[][]): Circle {
    const candidates: Circle[] = points.map((p) => ({
        x: p[0] ?? 0,
        y: p[1] ?? 0,
        r: 0,
    }));
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            candidates.push(fromPair(points[i] ?? [], points[j] ?? []));
        }
    }
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            for (let k = j + 1; k < points.length; k += 1) {
                const circle = fromTriple(points[i] ?? [], points[j] ?? [], points[k] ?? []);
                if (circle) candidates.push(circle);
            }
        }
    }
    const containsAll = (circle: Circle): boolean =>
        points.every(
            (p) => Math.hypot((p[0] ?? 0) - circle.x, (p[1] ?? 0) - circle.y) <= circle.r + 1e-7,
        );
    return candidates
        .filter(containsAll)
        .reduce((best, circle) => (circle.r < best.r ? circle : best), {
            x: 0,
            y: 0,
            r: Number.POSITIVE_INFINITY,
        });
}

describe("Ritter Bounding Sphere", () => {
    it("stays within a factor of two of the exact planar minimum", () => {
        const frames = collect({ points: planar.map(([x, y]) => [x, y, 0]) });
        const last = frames[frames.length - 1];
        const radius = Number(last?.meta["radius"] ?? 0);
        const cx = Number(last?.meta["cx"] ?? 0);
        const cy = Number(last?.meta["cy"] ?? 0);
        const exact = minimalCircle(planar);
        expect(radius).toBeGreaterThanOrEqual(exact.r - 1e-6);
        expect(radius).toBeLessThanOrEqual(2 * exact.r + 1e-6);
        for (const [x, y] of planar) {
            expect(Math.hypot(x - cx, y - cy)).toBeLessThanOrEqual(radius + 1e-6);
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
