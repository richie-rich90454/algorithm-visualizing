/**
 * arap-deformation.test.ts – Rigid-motion oracle, identity oracle, handle
 * pinning, energy monotonicity, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./arap-deformation";

type Pt = [number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function finalVertices(input: unknown): Pt[] {
    const frames = collect(input);
    const last = frames[frames.length - 1]!;
    const flat = last.meta["vertices"] as number[];
    const out: Pt[] = [];
    for (let i = 0; i < flat.length; i += 2) out.push([flat[i]!, flat[i + 1]!]);
    return out;
}

const base = mod.defaultInput as {
    vertices: Pt[];
    triangles: Array<[number, number, number]>;
    handles: number[];
};

describe("ArapDeformation", () => {
    it("reproduces a rigid rotation of the handles", () => {
        const angle = Math.PI / 6;
        const center: Pt = [1.5, 1.5];
        const rotate = ([x, y]: Pt): Pt => [
            center[0] + Math.cos(angle) * (x - center[0]) - Math.sin(angle) * (y - center[1]),
            center[1] + Math.sin(angle) * (x - center[0]) + Math.cos(angle) * (y - center[1]),
        ];
        const handles = base.handles;
        const targets = handles.map((h) => rotate(base.vertices[h]!));
        const got = finalVertices({
            vertices: base.vertices,
            triangles: base.triangles,
            handles,
            targets,
            iterations: 24,
        });
        base.vertices.forEach((v, index) => {
            const want = rotate(v);
            expect(got[index]![0]).toBeCloseTo(want[0], 3);
            expect(got[index]![1]).toBeCloseTo(want[1], 3);
        });
    });

    it("leaves the mesh unchanged when the targets equal the handles", () => {
        const handles = base.handles;
        const targets = handles.map((h) => base.vertices[h]!);
        const got = finalVertices({
            vertices: base.vertices,
            triangles: base.triangles,
            handles,
            targets,
            iterations: 10,
        });
        base.vertices.forEach((v, index) => {
            expect(got[index]![0]).toBeCloseTo(v[0], 6);
            expect(got[index]![1]).toBeCloseTo(v[1], 6);
        });
    });

    it("pins the handles and never increases the energy", () => {
        const frames = collect(mod.defaultInput);
        const energies = frames
            .filter((frame) => frame.codeLineNumber === 6)
            .map((frame) => Number(frame.meta["energy"]));
        expect(energies.length).toBeGreaterThan(1);
        for (let i = 1; i < energies.length; i += 1) {
            expect(energies[i]!).toBeLessThanOrEqual(energies[i - 1]! + 1e-9);
        }
        const last = frames[frames.length - 1]!;
        const handles = (mod.defaultInput as { handles: number[] }).handles;
        const targets = (mod.defaultInput as { targets: Pt[] }).targets;
        handles.forEach((h, k) => {
            const node = last.entities.find((entity) => entity.metadata["index"] === h)!;
            const [x, y] = node.value as Pt;
            expect(x).toBeCloseTo(targets[k]![0], 9);
            expect(y).toBeCloseTo(targets[k]![1], 9);
        });
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates and is deterministic", () => {
        const once = collect(mod.defaultInput);
        const twice = collect(mod.defaultInput);
        expect(once).toEqual(twice);
        expect(once[once.length - 1]?.codeLineNumber).toBe(mod.pseudocode!.length - 1);
    });
});
