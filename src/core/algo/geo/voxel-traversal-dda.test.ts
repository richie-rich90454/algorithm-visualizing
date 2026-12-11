/**
 * voxel-traversal-dda.test.ts – dense-sampling oracle, bounds, determinism,
 * frame shape and termination.
 */
import { describe, expect, it } from "vitest";
import mod from "./voxel-traversal-dda";
import type { VisualFrame } from "@/types";

function sampleRay(
    size: [number, number, number],
    origin: [number, number, number],
    direction: [number, number, number],
): string[] {
    const out: string[] = [];
    let last = "";
    for (let t = 0; t < 1000; t += 0.0002) {
        const p = [
            origin[0] + t * direction[0],
            origin[1] + t * direction[1],
            origin[2] + t * direction[2],
        ];
        const v = p.map((value) => Math.floor(value)) as [number, number, number];
        const inside =
            v[0] >= 0 && v[0] < size[0] && v[1] >= 0 && v[1] < size[1] && v[2] >= 0 && v[2] < size[2];
        if (!inside) {
            if (out.length > 0) break;
            continue;
        }
        const key = v.join(",");
        if (key !== last) {
            out.push(key);
            last = key;
        }
    }
    return out;
}

function visitedOf(frame: VisualFrame): string[] {
    const raw = frame.meta["visited"];
    return Array.isArray(raw) ? raw.map((value) => String(value)) : [];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(
        mod.pseudocode?.length ?? 0,
    );
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.edges).toEqual([]);
    });
}

describe("VoxelTraversalDDA", () => {
    it("visits exactly the voxels the ray passes through", () => {
        const input = mod.defaultInput as {
            size: [number, number, number];
            origin: [number, number, number];
            direction: [number, number, number];
        };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const actual = visitedOf(frames[frames.length - 1] as VisualFrame);
        const expected = sampleRay(input.size, input.origin, input.direction);
        expect(actual).toEqual(expected);
    });

    it("keeps the first voxel at the origin and every voxel in bounds", () => {
        const input = mod.defaultInput as {
            size: [number, number, number];
            origin: [number, number, number];
        };
        const frames = [...mod.run(mod.defaultInput)];
        const visited = visitedOf(frames[frames.length - 1] as VisualFrame);
        expect(visited[0]).toBe(input.origin.map((v) => Math.floor(v)).join(","));
        for (const key of visited) {
            const [x, y, z] = key.split(",").map(Number) as [number, number, number];
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThan(input.size[0]);
            expect(y).toBeGreaterThanOrEqual(0);
            expect(y).toBeLessThan(input.size[1]);
            expect(z).toBeGreaterThanOrEqual(0);
            expect(z).toBeLessThan(input.size[2]);
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(first[first.length - 1]).toEqual(second[second.length - 1]);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
