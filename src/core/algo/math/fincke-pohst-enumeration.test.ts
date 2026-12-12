/** Brute-force lattice ball, frame shape, determinism, and termination for Fincke–Pohst. */
import { describe, expect, it } from "vitest";
import mod from "./fincke-pohst-enumeration";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Independent exhaustive scan over a coefficient box. */
function bruteForce(basis: number[][], radius: number, limit: number): Set<string> {
    const width = Math.max(...basis.map((row) => row.length));
    const found = new Set<string>();
    const radiusSquared = radius * radius + 1e-9;
    const walk = (index: number, coefficients: number[]): void => {
        if (index === basis.length) {
            const vector = Array.from({ length: width }, (_, col) =>
                coefficients.reduce((sum, coefficient, row) => sum + coefficient * (basis[row]?.[col] ?? 0), 0),
            );
            const normSquared = vector.reduce((sum, value) => sum + value * value, 0);
            if (normSquared <= radiusSquared) found.add(vector.join(","));
            return;
        }
        for (let value = -limit; value <= limit; value += 1) walk(index + 1, [...coefficients, value]);
    };
    walk(0, []);
    return found;
}

describe("Fincke–Pohst Enumeration", () => {
    const cases: Array<{ basis: number[][]; radius: number; limit: number }> = [
        { basis: [[3, 1], [1, 2]], radius: 5, limit: 20 },
        { basis: [[1, 0], [0, 1]], radius: 3, limit: 8 },
        { basis: [[2, 1], [1, 3]], radius: 4, limit: 12 },
        { basis: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], radius: 2, limit: 4 },
    ];

    for (const { basis, radius, limit } of cases) {
        it(`enumerates the ball for ${JSON.stringify(basis)} at radius ${radius}`, () => {
            const frames = [...mod.run({ basis, radius })];
            checkFrames(frames, JSON.stringify(basis) === JSON.stringify((mod.defaultInput as { basis: number[][] }).basis));
            const final = frames[frames.length - 1]?.meta;
            const actual = new Set((final?.["points"] as string[] | undefined) ?? []);
            expect(actual).toEqual(bruteForce(basis, radius, limit));
            expect(final?.["count"]).toBe(actual.size);
        });
    }

    it("keeps only vectors inside the radius", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        const points = (final?.["points"] as string[] | undefined) ?? [];
        for (const point of points) {
            const vector = point.split(",").map(Number);
            expect(vector.reduce((sum, value) => sum + value * value, 0)).toBeLessThanOrEqual(25 + 1e-9);
        }
    });

    it("always includes the origin", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const points = (frames[frames.length - 1]?.meta["points"] as string[] | undefined) ?? [];
        expect(points).toContain("0,0");
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(first.map((frame) => frame.description));
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
