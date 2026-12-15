/**
 * cure-clustering.test.ts - Independent centroid oracle, partition invariants,
 * frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod, { shrunkPoint } from "./cure-clustering";
import type { VisualFrame } from "@/types";

type Point = [number, number];

interface Input {
    points: Point[];
    clusters: number;
    representatives: number;
    shrink: number;
}

function checkFrames(frames: VisualFrame[]): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("CURE Clustering", () => {
    const input = mod.defaultInput as Input;

    it("ends with a valid partition and independently computed centroids", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        expect(Number(final?.meta["clusters"])).toBe(input.clusters);
        const groups = new Map<number, number[]>();
        final?.entities.forEach((entity) => {
            const cluster = Number(entity.metadata["cluster"]);
            const index = Number(entity.metadata["index"]);
            expect(cluster).toBeGreaterThanOrEqual(0);
            groups.set(cluster, [...(groups.get(cluster) ?? []), index]);
        });
        expect(groups.size).toBe(input.clusters);
        const seen = new Set<number>();
        groups.forEach((members) => {
            members.forEach((member) => {
                expect(seen.has(member)).toBe(false);
                seen.add(member);
            });
        });
        expect(seen.size).toBe(input.points.length);
        const centroids = String(final?.meta["centroids"]).split(" ").filter((entry) => entry.length > 0);
        const computed = [...groups.values()]
            .map((members) => {
                const x = members.reduce((sum, index) => sum + (input.points[index]?.[0] ?? 0), 0) / members.length;
                const y = members.reduce((sum, index) => sum + (input.points[index]?.[1] ?? 0), 0) / members.length;
                return `${x.toFixed(2)}:${y.toFixed(2)}`;
            })
            .sort();
        expect(centroids.sort()).toEqual(computed);
    });

    it("shrinks representatives along the centroid segment", () => {
        const centroid: Point = [1, 1];
        const shrunk = shrunkPoint([[5, 3]], 0, centroid, 0.25);
        expect(shrunk[0]).toBeCloseTo(2, 12);
        expect(shrunk[1]).toBeCloseTo(1.5, 12);
        const distance = Math.hypot(shrunk[0] - centroid[0], shrunk[1] - centroid[1]);
        expect(distance).toBeCloseTo(0.25 * Math.hypot(4, 2), 12);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(input)]);
        const second = JSON.stringify([...mod.run(input)]);
        expect(first).toBe(second);
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
