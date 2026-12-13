import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./spin-image-descriptor";

type Point3 = [number, number, number];

function directHistogram(
    points: Point3[],
    query: number,
    normal: Point3,
    bins: number,
    binSize: number,
    radius: number,
): number[][] {
    const center = points[query] ?? [0, 0, 0];
    const histogram = Array.from({ length: bins }, () => new Array<number>(bins).fill(0));
    for (let i = 0; i < points.length; i += 1) {
        if (i === query) continue;
        const q = points[i];
        if (!q) continue;
        const d: Point3 = [q[0] - center[0], q[1] - center[1], q[2] - center[2]];
        if (Math.hypot(d[0], d[1], d[2]) > radius) continue;
        const beta = normal[0] * d[0] + normal[1] * d[1] + normal[2] * d[2];
        const alpha = Math.sqrt(Math.max(0, d[0] * d[0] + d[1] * d[1] + d[2] * d[2] - beta * beta));
        const a = Math.min(bins - 1, Math.max(0, Math.floor(alpha / binSize)));
        const b = Math.min(bins - 1, Math.max(0, Math.floor((beta + (bins * binSize) / 2) / binSize)));
        histogram[a]![b] = (histogram[a]?.[b] ?? 0) + 1;
    }
    return histogram;
}

function checkFrames(frames: VisualFrame[], bins: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(bins * bins);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        used.add(frame.codeLineNumber ?? -1);
    });
    expect(used.size).toBe(lines.length);
}

describe("SpinImageDescriptor", () => {
    it("places a flat neighborhood on the zero-height row", () => {
        const points: Point3[] = [];
        for (let y = -1; y <= 1; y += 1) for (let x = -1; x <= 1; x += 1) points.push([x, y, 0]);
        const frames = [...mod.run({ points, query: 4, bins: 5, binSize: 0.6, radius: 3 })];
        const final = frames[frames.length - 1];
        const normal = final?.meta["normal"] as number[];
        expect(Math.abs(normal[2] ?? 0)).toBeCloseTo(1, 6);
        expect(normal[0]).toBeCloseTo(0, 6);
        expect(normal[1]).toBeCloseTo(0, 6);
        const histogram = final?.meta["histogram"] as number[][];
        expect(histogram[2]?.[2]).toBe(4);
        expect(histogram[1]?.[2]).toBe(4);
        expect(histogram.flat().reduce((a, b) => a + b, 0)).toBe(8);
    });

    it("matches an independent binning of the reported normal", () => {
        const input = mod.defaultInput as {
            points: Point3[];
            query: number;
            bins: number;
            binSize: number;
            radius: number;
        };
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1];
        const normal = final?.meta["normal"] as Point3;
        const histogram = final?.meta["histogram"] as number[][];
        const expected = directHistogram(
            input.points,
            input.query,
            normal,
            input.bins,
            input.binSize,
            input.radius,
        );
        expect(histogram).toEqual(expected);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)], 5);
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
