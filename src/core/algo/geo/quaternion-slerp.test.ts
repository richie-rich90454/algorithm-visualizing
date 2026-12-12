import { describe, expect, it } from "vitest";
import mod from "./quaternion-slerp";

type Vec = [number, number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent rotation via the quaternion product q·v·q⁻¹. */
function oracleRotate(q: number[], v: Vec): Vec {
    const [w, x, y, z] = q as [number, number, number, number];
    const product = (a: number[], b: number[]): number[] => [
        (a[0] ?? 0) * (b[0] ?? 0) - (a[1] ?? 0) * (b[1] ?? 0) - (a[2] ?? 0) * (b[2] ?? 0) - (a[3] ?? 0) * (b[3] ?? 0),
        (a[0] ?? 0) * (b[1] ?? 0) + (a[1] ?? 0) * (b[0] ?? 0) + (a[2] ?? 0) * (b[3] ?? 0) - (a[3] ?? 0) * (b[2] ?? 0),
        (a[0] ?? 0) * (b[2] ?? 0) - (a[1] ?? 0) * (b[3] ?? 0) + (a[2] ?? 0) * (b[0] ?? 0) + (a[3] ?? 0) * (b[1] ?? 0),
        (a[0] ?? 0) * (b[3] ?? 0) + (a[1] ?? 0) * (b[2] ?? 0) - (a[2] ?? 0) * (b[1] ?? 0) + (a[3] ?? 0) * (b[0] ?? 0),
    ];
    const pure = [0, v[0], v[1], v[2]];
    const conjugate = [w, -x, -y, -z];
    const rotated = product(product(q, pure), conjugate);
    return [rotated[1] ?? 0, rotated[2] ?? 0, rotated[3] ?? 0];
}

function parseQuaternion(value: unknown): number[] {
    if (Array.isArray(value)) {
        return value.map((part) => Number(part));
    }
    return String(value)
        .split(",")
        .map((part) => Number(part.trim()));
}

describe("QuaternionSlerp", () => {
    it("matches the independent rotation oracle at both endpoints", () => {
        const points = (mod.defaultInput as { points: Vec[] }).points;
        const frames = collect(mod.defaultInput);
        const at = (t: number) =>
            frames.find((frame) => frame.codeLineNumber === 8 && Number(frame.meta.t) === t);
        for (const t of [0, 1]) {
            const frame = at(t);
            expect(frame).toBeDefined();
            const q = parseQuaternion(frame?.meta.quaternion);
            (frame?.entities ?? []).forEach((entity, index) => {
                const actual = entity.value as Vec;
                const expected = oracleRotate(q, points[index] ?? [0, 0, 0]);
                expect(actual[0]).toBeCloseTo(expected[0], 9);
                expect(actual[1]).toBeCloseTo(expected[1], 9);
                expect(actual[2]).toBeCloseTo(expected[2], 9);
            });
        }
    });

    it("keeps every displayed quaternion at unit length", () => {
        for (const frame of collect(mod.defaultInput)) {
            const q = parseQuaternion(frame.meta.quaternion);
            if (q.length === 4 && q.every((value) => Number.isFinite(value))) {
                expect(Math.hypot(...q)).toBeCloseTo(1, 9);
            }
        }
    });

    it("emits well-formed frames for every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe(5);
            expect(frame.edges.length).toBe(5);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line), `missing frame for pseudocode line ${line}`).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first.map((frame) => [frame.stepNumber, frame.description])).toEqual(
            second.map((frame) => [frame.stepNumber, frame.description]),
        );
    });
});
