/**
 * sliding-window-mst.test.ts - Compares the maintained forest with a fresh
 * Kruskal run on every window.
 */

import { describe, expect, it } from "vitest";
import mod from "./sliding-window-mst";

function kruskalForest(vertexCount: number, edges: Array<[number, number, number]>): number {
    const parent = Array.from({ length: vertexCount }, (_, index) => index);
    const find = (x: number): number => {
        let root = x;
        while (parent[root] !== root) root = parent[root] as number;
        while (parent[x] !== root) {
            const next = parent[x] as number;
            parent[x] = root;
            x = next;
        }
        return root;
    };
    const sorted = edges
        .map(([u, v, w], index) => ({ u, v, w, index }))
        .sort((a, b) => a.w - b.w || a.index - b.index);
    let total = 0;
    let used = 0;
    for (const edge of sorted) {
        const ru = find(edge.u);
        const rv = find(edge.v);
        if (ru === rv) continue;
        parent[ru] = rv;
        total += edge.w;
        used += 1;
        if (used === vertexCount - 1) break;
    }
    return total;
}

describe("Sliding-Window Minimum Spanning Forest", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(20);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("matches a fresh Kruskal run after every window", () => {
        const task = mod.defaultInput as {
            vertexCount: number;
            window: number;
            edges: Array<[number, number, number]>;
        };
        const frames = [...mod.run(mod.defaultInput)];
        const lastOfEvent = new Map<number, number>();
        for (const frame of frames) {
            const event = Number(frame.meta.event);
            if (event >= 0) lastOfEvent.set(event, Number(frame.meta.mstWeight));
        }
        for (let i = 0; i < task.edges.length; i += 1) {
            const windowEdges = task.edges.slice(Math.max(0, i - task.window + 1), i + 1);
            expect(lastOfEvent.get(i), `event ${i}`).toBe(
                kruskalForest(task.vertexCount, windowEdges),
            );
        }
    });

    it("matches Kruskal on random sparse graphs", () => {
        let state = 987654321;
        const random = (): number => {
            state = (state * 1664525 + 1013904223) >>> 0;
            return state / 0x100000000;
        };
        for (let trial = 0; trial < 20; trial += 1) {
            const vertexCount = 3 + Math.floor(random() * 4);
            const window = 2 + Math.floor(random() * 4);
            const edges = Array.from({ length: 6 + Math.floor(random() * 8) }, () => [
                Math.floor(random() * vertexCount),
                Math.floor(random() * vertexCount),
                1 + Math.floor(random() * 9),
            ] as [number, number, number]);
            const frames = [...mod.run({ vertexCount, window, edges })];
            const lastOfEvent = new Map<number, number>();
            for (const frame of frames) {
                const event = Number(frame.meta.event);
                if (event >= 0) lastOfEvent.set(event, Number(frame.meta.mstWeight));
            }
            for (let i = 0; i < edges.length; i += 1) {
                const windowEdges = edges.slice(Math.max(0, i - window + 1), i + 1);
                expect(lastOfEvent.get(i), `trial ${trial}, event ${i}`).toBe(
                    kruskalForest(vertexCount, windowEdges),
                );
            }
        }
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
