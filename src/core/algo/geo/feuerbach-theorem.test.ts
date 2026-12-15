/**
 * feuerbach-theorem.test.ts - Independent angle-bisector, perpendicular-
 * bisector, and altitude constructions as the oracle, plus tangency
 * distances, frame shape, line coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./feuerbach-theorem";

type Point = [number, number];

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function sub(a: Point, b: Point): Point {
    return [a[0] - b[0], a[1] - b[1]];
}

function add(a: Point, b: Point): Point {
    return [a[0] + b[0], a[1] + b[1]];
}

function scale(a: Point, factor: number): Point {
    return [a[0] * factor, a[1] * factor];
}

function length(a: Point): number {
    return Math.hypot(a[0], a[1]);
}

function unit(a: Point): Point {
    const span = length(a);
    return span < 1e-12 ? [0, 0] : [a[0] / span, a[1] / span];
}

function midpoint(a: Point, b: Point): Point {
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

function cross(a: Point, b: Point): number {
    return a[0] * b[1] - a[1] * b[0];
}

function lineIntersection(p1: Point, p2: Point, p3: Point, p4: Point): Point {
    const d1 = sub(p2, p1);
    const d2 = sub(p4, p3);
    const denominator = cross(d1, d2);
    if (Math.abs(denominator) < 1e-12) return midpoint(p1, p3);
    const t = cross(sub(p3, p1), d2) / denominator;
    return add(p1, scale(d1, t));
}

function pointLineDistance(point: Point, a: Point, b: Point): number {
    const direction = sub(b, a);
    const span = length(direction);
    if (span < 1e-12) return length(sub(point, a));
    return Math.abs(cross(direction, sub(point, a))) / span;
}

describe("Feuerbach Theorem", () => {
    it("satisfies the tangency identities from independent constructions", () => {
        const [a, b, c] = (mod.defaultInput as { triangle: Point[] }).triangle as [
            Point,
            Point,
            Point,
        ];
        const incenter = lineIntersection(
            a,
            add(a, add(unit(sub(b, a)), unit(sub(c, a)))),
            b,
            add(b, add(unit(sub(a, b)), unit(sub(c, b)))),
        );
        const circumcenter = lineIntersection(
            midpoint(a, b),
            add(midpoint(a, b), [-sub(b, a)[1], sub(b, a)[0]]),
            midpoint(b, c),
            add(midpoint(b, c), [-sub(c, b)[1], sub(c, b)[0]]),
        );
        const orthocenter = lineIntersection(
            a,
            add(a, [-sub(c, b)[1], sub(c, b)[0]]),
            b,
            add(b, [-sub(a, c)[1], sub(a, c)[0]]),
        );
        const ninePoint = midpoint(circumcenter, orthocenter);
        const nineRadius = length(sub(ninePoint, midpoint(a, b)));
        const inradius = pointLineDistance(incenter, a, b);

        const excenters: Point[] = [
            lineIntersection(
                a,
                add(a, add(unit(sub(b, a)), unit(sub(c, a)))),
                b,
                add(b, sub(unit(sub(a, b)), unit(sub(c, b)))),
            ),
            lineIntersection(
                b,
                add(b, add(unit(sub(a, b)), unit(sub(c, b)))),
                c,
                add(c, sub(unit(sub(b, c)), unit(sub(a, c)))),
            ),
            lineIntersection(
                c,
                add(c, add(unit(sub(a, c)), unit(sub(b, c)))),
                a,
                add(a, sub(unit(sub(c, a)), unit(sub(b, a)))),
            ),
        ];
        const exradii = [pointLineDistance(excenters[0] as Point, b, c), pointLineDistance(excenters[1] as Point, c, a), pointLineDistance(excenters[2] as Point, a, b)];

        const all = frames();
        const internal = all.find((frame) => frame.codeLineNumber === 4);
        expect(internal).toBeDefined();
        expect(internal?.meta.distance as number).toBeCloseTo(length(sub(ninePoint, incenter)), 6);
        expect(internal?.meta.expected as number).toBeCloseTo(nineRadius - inradius, 6);

        const externalFrames = all.filter((frame) => frame.codeLineNumber === 5);
        expect(externalFrames.length).toBe(3);
        for (const frame of externalFrames) {
            const index = frame.meta.excenter as number;
            expect(frame.meta.distance as number).toBeCloseTo(
                length(sub(ninePoint, excenters[index] as Point)),
                6,
            );
            expect(frame.meta.expected as number).toBeCloseTo(
                nineRadius + (exradii[index] as number),
                6,
            );
        }

        const tangency = all.find((frame) => frame.codeLineNumber === 6);
        const touchIn = tangency?.entities.find((entity) => entity.id === "touch-in");
        expect(touchIn).toBeDefined();
        const touchPoint = touchIn?.value as Point;
        expect(length(sub(touchPoint, ninePoint))).toBeCloseTo(nineRadius, 6);
        expect(length(sub(touchPoint, incenter))).toBeCloseTo(inradius, 6);
    });

    it("emits well-formed frames whose edges reference present nodes", () => {
        const all = frames();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
