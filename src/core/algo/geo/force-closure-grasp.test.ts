import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./force-closure-grasp";

type Point = [number, number];

interface Contact {
    point: Point;
    normal: Point;
}

function wrenchesFor(contacts: Contact[], friction: number): number[][] {
    const angle = Math.atan(friction);
    const out: number[][] = [];
    for (const contact of contacts) {
        const length = Math.hypot(contact.normal[0], contact.normal[1]) || 1;
        const base = Math.atan2(contact.normal[1] / length, contact.normal[0] / length);
        for (const theta of [base - angle, base + angle]) {
            const fx = Math.cos(theta);
            const fy = Math.sin(theta);
            out.push([fx, fy, contact.point[0] * fy - contact.point[1] * fx]);
        }
    }
    return out;
}

function determinant(matrix: number[][]): number {
    if (matrix.length === 1) return matrix[0]?.[0] ?? 0;
    let sum = 0;
    for (let col = 0; col < matrix.length; col += 1) {
        const minor = matrix.slice(1).map((row) => row.filter((_, j) => j !== col));
        sum += (col % 2 === 0 ? 1 : -1) * (matrix[0]?.[col] ?? 0) * determinant(minor);
    }
    return sum;
}

function positiveCombination(wrenches: number[][], subset: number[]): boolean {
    const matrix: number[][] = [[], [], [], []];
    subset.forEach((index, col) => {
        const w = wrenches[index] ?? [0, 0, 0];
        for (let row = 0; row < 3; row += 1) matrix[row]![col] = w[row] ?? 0;
        matrix[3]![col] = 1;
    });
    const base = determinant(matrix);
    if (Math.abs(base) < 1e-12) return false;
    for (let col = 0; col < 4; col += 1) {
        const replaced = matrix.map((row, r) => row.map((value, c) => (c === col ? (r === 3 ? 1 : 0) : value)));
        if (determinant(replaced) / base <= 1e-9) return false;
    }
    return true;
}

function forceClosureBrute(wrenches: number[][]): boolean {
    const m = wrenches.length;
    for (let a = 0; a < m; a += 1) {
        for (let b = a + 1; b < m; b += 1) {
            for (let c = b + 1; c < m; c += 1) {
                for (let d = c + 1; d < m; d += 1) {
                    if (positiveCombination(wrenches, [a, b, c, d])) return true;
                }
            }
        }
    }
    return false;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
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
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        used.add(frame.codeLineNumber ?? -1);
    });
    expect(used.size).toBe(lines.length);
}

describe("ForceClosureGrasp", () => {
    it("matches an independent determinant-based oracle", () => {
        const cases: Array<{ contacts: Contact[]; friction: number }> = [
            {
                contacts: [
                    { point: [0, -2], normal: [0, 1] },
                    { point: [2, 0], normal: [-1, 0] },
                    { point: [0, 2], normal: [0, -1] },
                ],
                friction: 0.5,
            },
            {
                contacts: [
                    { point: [0, -2], normal: [0, 1] },
                    { point: [2, 0], normal: [-1, 0] },
                    { point: [0, 2], normal: [0, -1] },
                ],
                friction: 0,
            },
            {
                contacts: [
                    { point: [0, -2], normal: [0, 1] },
                    { point: [2, -1], normal: [-1, 0] },
                    { point: [0, 2], normal: [0, -1] },
                    { point: [-2, 1], normal: [1, 0] },
                ],
                friction: 0.5,
            },
            { contacts: [{ point: [1, 1], normal: [-1, -1] }], friction: 1 },
        ];
        for (const input of cases) {
            const frames = [...mod.run({ ...input, polygon: [[-2, -2], [2, -2], [2, 2], [-2, 2]] })];
            const final = frames[frames.length - 1];
            const expected = forceClosureBrute(wrenchesFor(input.contacts, input.friction));
            expect(Boolean(final?.meta["forceClosure"]), JSON.stringify(input)).toBe(expected);
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
