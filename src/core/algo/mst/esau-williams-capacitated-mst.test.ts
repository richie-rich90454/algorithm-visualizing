import { describe, expect, it } from "vitest";
import mod from "./esau-williams-capacitated-mst";

type Edge = [string, string, number];
interface Task {
    root: string;
    capacity: number;
    vertices: string[];
    edges: Edge[];
    demand: number[];
}

/** Independent oracle: lightest spanning tree whose root subtrees fit capacity. */
function exactCmst(task: Task): number {
    const { root, capacity, vertices, edges, demand } = task;
    const n = vertices.length;
    const load = new Map<string, number>(vertices.map((v, i) => [v, demand[i] as number]));
    let best = Infinity;
    const chosen: number[] = [];
    const evaluate = (): void => {
        const parent = new Map<string, string>(vertices.map((v) => [v, v]));
        const find = (x: string): string => {
            let r = x;
            while ((parent.get(r) ?? r) !== r) r = parent.get(r) as string;
            return r;
        };
        let weight = 0;
        for (const index of chosen) {
            const [a, b, w] = edges[index] as Edge;
            const ra = find(a);
            const rb = find(b);
            if (ra === rb) return;
            parent.set(ra, rb);
            weight += w;
        }
        if (new Set(vertices.map(find)).size !== 1) return;
        // Without the root, every remaining component is one root subtree.
        const local = new Map<string, string>(
            vertices.filter((v) => v !== root).map((v) => [v, v]),
        );
        const lfind = (x: string): string => {
            let r = x;
            while ((local.get(r) ?? r) !== r) r = local.get(r) as string;
            return r;
        };
        for (const index of chosen) {
            const [a, b] = edges[index] as Edge;
            if (a === root || b === root) continue;
            local.set(lfind(a), lfind(b));
        }
        const subtree = new Map<string, number>();
        for (const v of vertices) {
            if (v === root) continue;
            const r = lfind(v);
            subtree.set(r, (subtree.get(r) ?? 0) + (load.get(v) ?? 0));
        }
        for (const total of subtree.values()) if (total > capacity) return;
        best = Math.min(best, weight);
    };
    const search = (start: number): void => {
        if (chosen.length === n - 1) {
            evaluate();
            return;
        }
        for (let i = start; i < edges.length; i += 1) {
            chosen.push(i);
            search(i + 1);
            chosen.pop();
        }
    };
    search(0);
    return best;
}

describe("Esau-Williams Capacitated MST", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });
    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
    it("never beats the exact capacitated optimum and matches it here", () => {
        const task = mod.defaultInput as Task;
        const frames = [...mod.run(task)];
        const last = frames[frames.length - 1] as { meta: Record<string, unknown> };
        const optimum = exactCmst(task);
        expect(Number(last.meta.cost)).toBeGreaterThanOrEqual(optimum);
        expect(Number(last.meta.cost)).toBe(optimum);
    });
});
