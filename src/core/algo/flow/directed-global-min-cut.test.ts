/**
 * directed-global-min-cut.test.ts - Tests against exhaustive cut enumeration.
 */

import { describe, expect, it } from "vitest";
import directedGlobalMinCut from "./directed-global-min-cut";

interface Task {
    vertices: string[];
    edges: Array<[string, string, number]>;
}

const collect = () => [...directedGlobalMinCut.run(directedGlobalMinCut.defaultInput)];

/** Independent oracle: try every nonempty proper vertex subset. */
function bruteForce(task: Task): number {
    const n = task.vertices.length;
    let best = Infinity;
    for (let mask = 1; mask < (1 << n) - 1; mask += 1) {
        const side = new Set<string>();
        for (let i = 0; i < n; i += 1) {
            if (mask & (1 << i)) {
                const vertex = task.vertices[i];
                if (vertex) {
                    side.add(vertex);
                }
            }
        }
        let capacity = 0;
        for (const [u, v, w] of task.edges) {
            if (side.has(u) && !side.has(v)) {
                capacity += w;
            }
        }
        best = Math.min(best, capacity);
    }
    return best;
}

describe("DirectedGlobalMinCut", () => {
    it("emits well-formed, sequential frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(directedGlobalMinCut.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(
                directedGlobalMinCut.pseudocode?.length ?? 0,
            );
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
    });

    it("matches exhaustive cut enumeration", () => {
        const task = directedGlobalMinCut.defaultInput as Task;
        const frames = collect();
        const final = frames[frames.length - 1];
        expect(final?.meta.best).toBe(bruteForce(task));
    });

    it("keeps max-flow and cut capacity equal on every cut frame", () => {
        const cutFrames = collect().filter((frame) => frame.codeLineNumber === 6);
        expect(cutFrames.length).toBeGreaterThan(0);
        for (const frame of cutFrames) {
            expect(frame.meta.flow).toBe(frame.meta.cut);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(5000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
