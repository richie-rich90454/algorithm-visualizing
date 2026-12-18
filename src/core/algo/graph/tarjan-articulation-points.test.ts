/**
 * tarjan-articulation-points.test.ts – Minimum viable test for Articulation Points.
 */

import { describe, expect, it } from "vitest";
import tarjanArticulationPoints from "./tarjan-articulation-points";

describe("TarjanArticulationPoints", () => {
    it("yields at least one frame", () => {
        const generator = tarjanArticulationPoints.run(tarjanArticulationPoints.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = tarjanArticulationPoints.run(tarjanArticulationPoints.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches a brute-force articulation-point count", () => {
        const graph = (
            tarjanArticulationPoints.defaultInput as { graph: Record<string, string[]> }
        ).graph;
        const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])];
        const components = (removed: string | null): number => {
            const seen = new Set<string>(removed ? [removed] : []);
            let count = 0;
            for (const start of labels) {
                if (seen.has(start)) continue;
                count += 1;
                const queue = [start];
                seen.add(start);
                while (queue.length > 0) {
                    const u = queue.shift() as string;
                    for (const v of graph[u] ?? []) {
                        if (seen.has(v)) continue;
                        seen.add(v);
                        queue.push(v);
                    }
                }
            }
            return count;
        };
        const base = components(null);
        const expected = labels.filter((label) => components(label) > base).length;
        const frames = [...tarjanArticulationPoints.run(tarjanArticulationPoints.defaultInput)];
        expect(frames.at(-1)?.meta["articulationPoints"]).toBe(expected);
    });
});
