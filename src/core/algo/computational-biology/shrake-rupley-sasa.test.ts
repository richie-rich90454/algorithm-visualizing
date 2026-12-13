/**
 * shrake-rupley-sasa.test.ts - Independent sphere-sampling oracle, exact
 * geometric cases, additivity of areas, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./shrake-rupley-sasa";
import type { VisualFrame } from "@/types";

interface Atom {
    x: number;
    y: number;
    z: number;
    radius: number;
}

interface Input {
    atoms: Atom[];
    probe: number;
    points: number;
}

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

/** Independent Fibonacci-lattice sampling, written from the definition. */
function unitPoints(n: number): Array<[number, number, number]> {
    const golden = Math.PI * (3 - Math.sqrt(5));
    const points: Array<[number, number, number]> = [];
    for (let k = 0; k < n; k += 1) {
        const z = 1 - (2 * k + 1) / n;
        const ring = Math.sqrt(Math.max(0, 1 - z * z));
        points.push([ring * Math.cos(golden * k), ring * Math.sin(golden * k), z]);
    }
    return points;
}

/** Brute-force triple loop over atoms, points, and neighbors. */
function oracle({ atoms, probe, points }: Input): Array<{ accessible: number; area: number }> {
    const expanded = atoms.map((atom) => atom.radius + probe);
    const directions = unitPoints(points);
    return atoms.map((atom, i) => {
        const radius = expanded[i] as number;
        let accessible = 0;
        for (const [dx, dy, dz] of directions) {
            const px = atom.x + dx * radius;
            const py = atom.y + dy * radius;
            const pz = atom.z + dz * radius;
            let buried = false;
            for (let j = 0; j < atoms.length && !buried; j += 1) {
                if (j === i) continue;
                const other = atoms[j] as Atom;
                const ox = px - other.x;
                const oy = py - other.y;
                const oz = pz - other.z;
                const limit = expanded[j] as number;
                if (ox * ox + oy * oy + oz * oz < limit * limit) buried = true;
            }
            if (!buried) accessible += 1;
        }
        return { accessible, area: 4 * Math.PI * radius * radius * (accessible / points) };
    });
}

function finalFrame(value: unknown) {
    return collect(value).at(-1)!;
}

describe("Shrake-Rupley SASA", () => {
    it("matches the independent sampling oracle", () => {
        const input = mod.defaultInput as Input;
        const expected = oracle(input);
        const last = finalFrame(input);
        const accessible = last.meta["accessible"] as number[];
        const areas = last.meta["areas"] as number[];
        expected.forEach((entry, index) => {
            expect(accessible[index]).toBe(entry.accessible);
            expect(areas[index]).toBeCloseTo(entry.area, 5);
        });
    });

    it("gives an isolated atom its full sphere area", () => {
        const probe = 1.4;
        const last = finalFrame({ atoms: [{ x: 0, y: 0, z: 0, radius: 1.5 }], probe, points: 32 });
        const expected = 4 * Math.PI * (1.5 + probe) ** 2;
        expect(last.meta["accessible"]).toEqual([32]);
        expect(last.meta["totalArea"] as number).toBeCloseTo(expected, 5);
    });

    it("gives a fully buried atom zero accessible points", () => {
        const last = finalFrame({
            atoms: [
                { x: 0, y: 0, z: 0, radius: 0.5 },
                { x: 0, y: 0, z: 0.1, radius: 5 },
            ],
            probe: 1.4,
            points: 40,
        });
        expect((last.meta["accessible"] as number[])[0]).toBe(0);
    });

    it("leaves distant atoms untouched and shrinks overlapping ones", () => {
        const probe = 1.4;
        const points = 32;
        const full = 4 * Math.PI * (1.5 + probe) ** 2;
        const far = finalFrame({
            atoms: [
                { x: 0, y: 0, z: 0, radius: 1.5 },
                { x: 50, y: 0, z: 0, radius: 1.5 },
            ],
            probe,
            points,
        });
        expect(far.meta["totalArea"] as number).toBeCloseTo(2 * full, 5);

        const near = finalFrame({
            atoms: [
                { x: 0, y: 0, z: 0, radius: 1.5 },
                { x: 1, y: 0, z: 0, radius: 1.5 },
            ],
            probe,
            points,
        });
        expect(near.meta["totalArea"] as number).toBeLessThan(2 * full);
        expect(near.meta["totalArea"] as number).toBeGreaterThan(0);
    });

    it("is additive over the per-atom areas", () => {
        const last = finalFrame(mod.defaultInput);
        const areas = last.meta["areas"] as number[];
        const sum = areas.reduce((total, area) => total + area, 0);
        expect(last.meta["totalArea"] as number).toBeCloseTo(sum, 5);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const input = mod.defaultInput as Input;
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.edges).toEqual([]);
            expect(frame.entities).toHaveLength(input.atoms.length);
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
