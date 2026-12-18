import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./time-dependent-fifo-shortest-path";

type WAdj = Record<string, Array<[string, number]>>;

/** Independent Dijkstra oracle for the earliest arrival from a departure time. */
function dijkstra(graph: WAdj, start: string, depart: number): Map<string, number> {
    const labels = [
        ...new Set([
            ...Object.keys(graph),
            ...Object.values(graph).flatMap((vs) => vs.map(([v]) => v)),
        ]),
    ];
    const dist = new Map<string, number>(labels.map((v) => [v, Infinity]));
    dist.set(start, depart);
    const done = new Set<string>();
    for (;;) {
        let u: string | null = null;
        let best = Infinity;
        for (const [v, d] of dist) {
            if (!done.has(v) && d < best) {
                best = d;
                u = v;
            }
        }
        if (u === null) break;
        done.add(u);
        for (const [v, w] of graph[u] ?? []) {
            if (best + w < (dist.get(v) ?? Infinity)) dist.set(v, best + w);
        }
    }
    return dist;
}

describe("Time-Dependent FIFO Shortest Path", () => {
    it("matches a Dijkstra oracle on the default graph", () => {
        const input = mod.defaultInput as {
            graph: WAdj;
            start: string;
            target: string;
            depart: number;
        };
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1] as VisualFrame;
        expect(Number(last.meta["distance"])).toBe(
            dijkstra(input.graph, input.start, input.depart).get(input.target),
        );
    });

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
        expect(generator.next().done).toBe(true);
    });
});
