/**
 * ray-cylinder-intersection.test.ts - Implicit-surface oracle, analytic cases,
 * frame shape, pseudocode coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./ray-cylinder-intersection";

type Vec3 = [number, number, number];

const sub = (u: Vec3, v: Vec3): Vec3 => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
const dot = (u: Vec3, v: Vec3): number => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
const norm = (u: Vec3): number => Math.sqrt(dot(u, u));
const scale = (u: Vec3, s: number): Vec3 => [u[0] * s, u[1] * s, u[2] * s];
const add = (u: Vec3, v: Vec3): Vec3 => [u[0] + v[0], u[1] + v[1], u[2] + v[2]];
const normalize = (u: Vec3): Vec3 => scale(u, 1 / norm(u));

interface Case {
    origin: Vec3;
    direction: Vec3;
    base: Vec3;
    axis: Vec3;
    radius: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent check: the reported point really lies on the cylinder surface. */
function verifyHit(c: Case, meta: Record<string, unknown>): void {
    const axisLength = norm(c.axis);
    const n = normalize(c.axis);
    const t = meta["answer"] as number;
    if (meta["hitKind"] === "miss") {
        expect(t).toBe(-1);
        return;
    }
    expect(t).toBeGreaterThan(0);
    const point = meta["point"] as Vec3;
    const expected = add(c.origin, scale(normalize(c.direction), t));
    expect(norm(sub(point, expected))).toBeLessThan(1e-9);

    const q = sub(point, c.base);
    const axial = dot(q, n);
    const radial = norm(sub(q, scale(n, axial)));
    expect(axial).toBeGreaterThanOrEqual(-1e-9);
    expect(axial).toBeLessThanOrEqual(axisLength + 1e-9);
    if (meta["hitKind"] === "side") {
        expect(Math.abs(radial - c.radius)).toBeLessThan(1e-9);
    } else {
        expect(Math.min(Math.abs(axial), Math.abs(axial - axisLength))).toBeLessThan(1e-9);
        expect(radial).toBeLessThanOrEqual(c.radius + 1e-9);
    }
}

const CASES: Case[] = [
    { origin: [-3, 0.5, 2], direction: [1, 0, 0], base: [0, 0, 0], axis: [0, 0, 4], radius: 1 },
    { origin: [0, 0, -2], direction: [0, 0, 1], base: [0, 0, 0], axis: [0, 0, 4], radius: 1 },
    { origin: [0, 0, 2], direction: [0, 0, 1], base: [0, 0, 0], axis: [0, 0, 4], radius: 1 },
    { origin: [3, 3, 2], direction: [1, 0, 0], base: [0, 0, 0], axis: [0, 0, 4], radius: 1 },
    { origin: [-3, 0, 2], direction: [1, 0.2, 0], base: [0, 0, 0], axis: [0, 0, 4], radius: 1 },
    { origin: [2, 0, 2], direction: [0, 0, 1], base: [0, 0, 0], axis: [0, 0, 4], radius: 1 },
    { origin: [0, 0, 2], direction: [1, 0, 0], base: [0, 0, 0], axis: [0, 0, 4], radius: 1 },
    { origin: [-4, 1, 1], direction: [2, -1, 0.5], base: [0, 0, 0], axis: [0, 0, 4], radius: 1 },
];

describe("Ray-Cylinder Intersection", () => {
    it("reports hits that truly lie on the cylinder surface", () => {
        for (const c of CASES) {
            const last = collect(c).at(-1);
            verifyHit(c, last?.meta as Record<string, unknown>);
        }
    });

    it("matches the analytic first hit on the default ray", () => {
        const answer = collect().at(-1)?.meta["answer"] as number;
        expect(answer).toBeCloseTo(3 - Math.sqrt(3) / 2, 9);
    });

    it("handles axial cap hits and misses", () => {
        expect(collect(CASES[1]).at(-1)?.meta["answer"]).toBeCloseTo(2, 9);
        expect(collect(CASES[1]).at(-1)?.meta["hitKind"]).toBe("cap");
        expect(collect(CASES[2]).at(-1)?.meta["answer"]).toBeCloseTo(2, 9);
        expect(collect(CASES[2]).at(-1)?.meta["hitKind"]).toBe("cap");
        expect(collect(CASES[3]).at(-1)?.meta["answer"]).toBe(-1);
        expect(collect(CASES[5]).at(-1)?.meta["answer"]).toBe(-1);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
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
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
