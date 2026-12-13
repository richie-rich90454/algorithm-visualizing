/**
 * planar-forward-kinematics.test.ts - Independent homogeneous-transform
 * oracle, link-length preservation, reach bound, frame shape, pseudocode
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./planar-forward-kinematics";

interface Link {
    length: number;
    angle: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function multiply(a: number[][], b: number[][]): number[][] {
    return a.map((row) => b[0]!.map((_, col) => row.reduce((sum, value, k) => sum + value * (b[k]?.[col] ?? 0), 0)));
}

/** Independent oracle: compose 3x3 homogeneous transforms. */
function oracle(links: Link[]): Array<[number, number]> {
    let transform = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
    ];
    const joints: Array<[number, number]> = [[0, 0]];
    for (const link of links) {
        const theta = (link.angle * Math.PI) / 180;
        const step = [
            [Math.cos(theta), -Math.sin(theta), link.length * Math.cos(theta)],
            [Math.sin(theta), Math.cos(theta), link.length * Math.sin(theta)],
            [0, 0, 1],
        ];
        transform = multiply(transform, step);
        joints.push([transform[0]![2]!, transform[1]![2]!]);
    }
    return joints;
}

describe("Planar Forward Kinematics", () => {
    const input = mod.defaultInput as { links: Link[] };

    it("matches the independent homogeneous-transform oracle", () => {
        const expected = oracle(input.links);
        const joints = collect().at(-1)!.meta["joints"] as Array<[number, number]>;
        expect(joints).toHaveLength(expected.length);
        joints.forEach((joint, index) => {
            expect(joint[0]).toBeCloseTo(expected[index]![0], 6);
            expect(joint[1]).toBeCloseTo(expected[index]![1], 6);
        });
    });

    it("preserves every link length and bounds the reach", () => {
        const last = collect().at(-1)!;
        const joints = last.meta["joints"] as Array<[number, number]>;
        input.links.forEach((link, index) => {
            const a = joints[index]!;
            const b = joints[index + 1]!;
            expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeCloseTo(link.length, 6);
        });
        const total = input.links.reduce((sum, link) => sum + link.length, 0);
        expect(last.meta["reach"] as number).toBeLessThanOrEqual(total + 1e-9);
        expect(last.meta["reach"] as number).toBeCloseTo(Math.hypot(...(last.meta["endEffector"] as [number, number])), 6);
    });

    it("points the first link along its own angle", () => {
        const joints = collect().at(-1)!.meta["joints"] as Array<[number, number]>;
        const theta = (input.links[0]!.angle * Math.PI) / 180;
        expect(joints[1]![0]).toBeCloseTo(input.links[0]!.length * Math.cos(theta), 6);
        expect(joints[1]![1]).toBeCloseTo(input.links[0]!.length * Math.sin(theta), 6);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const code = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(code.length);
            used.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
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
