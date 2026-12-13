/**
 * linear-blend-skinning.test.ts - Matrix-multiplication oracle, identity at
 * zero angles, rigid single-bone preservation, frame shape, line coverage,
 * determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./linear-blend-skinning";
import type { VisualFrame } from "@/types";

interface Bone {
    pivot: [number, number];
    angle: number;
}

interface Vertex {
    p: [number, number];
    weights: Array<[number, number]>;
}

interface Input {
    bones: Bone[];
    vertices: Vertex[];
}

const input = mod.defaultInput as Input;

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

/** Independent oracle written as an explicit 2x2 matrix product. */
function rotate(point: [number, number], pivot: [number, number], angle: number): [number, number] {
    const radians = (angle * Math.PI) / 180;
    const matrix = [
        [Math.cos(radians), -Math.sin(radians)],
        [Math.sin(radians), Math.cos(radians)],
    ];
    const dx = point[0] - pivot[0];
    const dy = point[1] - pivot[1];
    return [
        pivot[0] + matrix[0]![0]! * dx + matrix[0]![1]! * dy,
        pivot[1] + matrix[1]![0]! * dx + matrix[1]![1]! * dy,
    ];
}

function oracle(task: Input): Array<[number, number]> {
    return task.vertices.map((vertex) => {
        let x = 0;
        let y = 0;
        for (const [bone, weight] of vertex.weights) {
            const boneData = task.bones[bone]!;
            const [tx, ty] = rotate(vertex.p, boneData.pivot, boneData.angle);
            x += weight * tx;
            y += weight * ty;
        }
        return [x, y];
    });
}

describe("Linear Blend Skinning", () => {
    it("matches the explicit matrix oracle", () => {
        const expected = oracle(input);
        const last = collect().at(-1)!;
        const skinned = last.meta["skinned"] as Array<[number, number]>;
        expect(skinned).toHaveLength(expected.length);
        skinned.forEach((point, index) => {
            expect(point[0]).toBeCloseTo(expected[index]![0], 5);
            expect(point[1]).toBeCloseTo(expected[index]![1], 5);
        });
    });

    it("is the identity when every angle is zero", () => {
        const task: Input = {
            bones: input.bones.map((bone) => ({ ...bone, angle: 0 })),
            vertices: input.vertices,
        };
        const skinned = collect(task).at(-1)!.meta["skinned"] as Array<[number, number]>;
        skinned.forEach((point, index) => {
            expect(point[0]).toBeCloseTo(task.vertices[index]!.p[0], 9);
            expect(point[1]).toBeCloseTo(task.vertices[index]!.p[1], 9);
        });
    });

    it("moves a single-bone vertex rigidly about its pivot", () => {
        const task: Input = {
            bones: [{ pivot: [10, 20], angle: 37 }],
            vertices: [{ p: [40, 5], weights: [[0, 1]] }],
        };
        const skinned = collect(task).at(-1)!.meta["skinned"] as Array<[number, number]>;
        const [x, y] = skinned[0]!;
        expect(Math.hypot(x - 10, y - 20)).toBeCloseTo(Math.hypot(40 - 10, 5 - 20), 5);
    });

    it("keeps every vertex's weights normalized", () => {
        for (const vertex of input.vertices) {
            const total = vertex.weights.reduce((sum, [, weight]) => sum + weight, 0);
            expect(total).toBeCloseTo(1, 9);
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const expectedEntities = input.bones.length + 2 * input.vertices.length;
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBe(expectedEntities);
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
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
