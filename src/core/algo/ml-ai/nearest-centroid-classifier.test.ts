/**
 * nearest-centroid-classifier.test.ts - Independent centroid oracle, distance
 * ordering, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./nearest-centroid-classifier";
import type { VisualFrame } from "@/types";

type Point = [number, number];

interface Input {
    points: Point[];
    labels: number[];
    query: Point;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(frame.entities.length);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Nearest Centroid Classifier", () => {
    it("agrees with a brute-force mean and argmin oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const classes = Array.from(new Set(input.labels)).sort((a, b) => a - b);
        const centroids = classes.map((label) => {
            const members = input.points.filter((_, index) => input.labels[index] === label);
            return [
                members.reduce((sum, p) => sum + p[0], 0) / members.length,
                members.reduce((sum, p) => sum + p[1], 0) / members.length,
            ];
        });
        const distances = centroids.map((centroid) =>
            Math.hypot(centroid[0]! - input.query[0], centroid[1]! - input.query[1]),
        );
        let best = 0;
        distances.forEach((distance, index) => {
            if (distance < distances[best]!) best = index;
        });
        const final = frames[frames.length - 1]!.meta;
        expect(Number(final["prediction"])).toBe(classes[best]);
        const reportedDistances = final["distances"] as number[];
        reportedDistances.forEach((distance, index) => expect(distance).toBeCloseTo(distances[index]!, 12));
        const reportedCentroids = final["centroids"] as number[][];
        reportedCentroids.forEach((centroid, index) => {
            expect(centroid[0]).toBeCloseTo(centroids[index]![0]!, 12);
            expect(centroid[1]).toBeCloseTo(centroids[index]![1]!, 12);
        });
    });

    it("draws a centroid node for every class at its mean", () => {
        const input = mod.defaultInput as Input;
        const final = [...mod.run(input)].pop()!;
        const centroids = final.entities.filter((entity) => entity.id.startsWith("centroid-"));
        expect(centroids.length).toBe(new Set(input.labels).size);
        for (const node of centroids) {
            const label = Number(node.metadata["centroid"]);
            const members = input.points.filter((_, index) => input.labels[index] === label);
            const meanX = members.reduce((sum, p) => sum + p[0], 0) / members.length;
            expect(node.x).toBeCloseTo(meanX, 12);
        }
    });

    it("covers every pseudocode line", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(seen.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
