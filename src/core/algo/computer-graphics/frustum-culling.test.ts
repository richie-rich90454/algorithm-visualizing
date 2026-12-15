/**
 * frustum-culling.test.ts - Independent half-space oracle evaluated over all
 * eight box corners, plus frame shape, line coverage, determinism, and
 * termination checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./frustum-culling";

interface Vec3 {
    x: number;
    y: number;
    z: number;
}

interface Box {
    name: string;
    min: Vec3;
    max: Vec3;
}

interface Params {
    fov: number;
    aspect: number;
    near: number;
    far: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/**
 * Independent specification: a point is inside when it satisfies each of the
 * six half-space inequalities written directly from the geometry, with no
 * plane objects. A box is culled when some half-space excludes all corners.
 */
function classify(box: Box, params: Params): "inside" | "intersect" | "outside" {
    const t = Math.tan((params.fov * Math.PI) / 360);
    const th = t * params.aspect;
    const corners: Vec3[] = [];
    for (const x of [box.min.x, box.max.x]) {
        for (const y of [box.min.y, box.max.y]) {
            for (const z of [box.min.z, box.max.z]) corners.push({ x, y, z });
        }
    }
    const tests: Array<(p: Vec3) => boolean> = [
        (p) => p.z >= params.near,
        (p) => p.z <= params.far,
        (p) => p.x >= -p.z * th,
        (p) => p.x <= p.z * th,
        (p) => p.y >= -p.z * t,
        (p) => p.y <= p.z * t,
    ];
    let straddled = false;
    for (const test of tests) {
        const passed = corners.filter(test).length;
        if (passed === 0) return "outside";
        if (passed < corners.length) straddled = true;
    }
    return straddled ? "intersect" : "inside";
}

function checkFrames(frames: VisualFrame[], boxCount: number, planeCount: number): Set<number> {
    const lines = new Set<number>();
    const code = mod.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(boxCount * planeCount);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.meta["rows"]).toBe(boxCount);
        expect(frame.meta["cols"]).toBe(planeCount);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        lines.add(frame.codeLineNumber as number);
    });
    return lines;
}

describe("View Frustum Culling", () => {
    const input = mod.defaultInput as { params: Params; boxes: Box[] };

    it("matches the independent corner oracle", () => {
        const frames = collect();
        checkFrames(frames, input.boxes.length, 6);
        const last = frames.at(-1)!;
        const expected = input.boxes.map((box) => classify(box, input.params));
        expect(last.meta["classes"]).toEqual(expected);
    });

    it("never culls a box that has a corner inside the frustum", () => {
        const last = collect().at(-1)!;
        const classes = last.meta["classes"] as string[];
        input.boxes.forEach((box, index) => {
            if (classes[index] !== "outside") return;
            const corners: Vec3[] = [];
            for (const x of [box.min.x, box.max.x]) {
                for (const y of [box.min.y, box.max.y]) {
                    for (const z of [box.min.z, box.max.z]) corners.push({ x, y, z });
                }
            }
            expect(corners.some((corner) => classify({ name: "c", min: corner, max: corner }, input.params) === "inside")).toBe(
                false,
            );
        });
    });

    it("keeps a box that touches the near plane", () => {
        const boxes: Box[] = [{ name: "touching", min: { x: -0.1, y: -0.1, z: 1 }, max: { x: 0.1, y: 0.1, z: 1.5 } }];
        const last = collect({ params: input.params, boxes }).at(-1)!;
        expect((last.meta["classes"] as string[])[0]).not.toBe("outside");
    });

    it("culls a box entirely behind the camera", () => {
        const boxes: Box[] = [{ name: "behind", min: { x: -1, y: -1, z: -5 }, max: { x: 1, y: 1, z: -3 } }];
        const last = collect({ params: input.params, boxes }).at(-1)!;
        expect((last.meta["classes"] as string[])[0]).toBe("outside");
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = checkFrames(collect(), input.boxes.length, 6);
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, index) => index));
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
