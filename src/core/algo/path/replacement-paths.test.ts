import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./replacement-paths";

type WAdj = Record<string, Array<[string, number]>>;

/** Independent Dijkstra with one directed edge optionally forbidden. */
function dijkstra(graph: WAdj, start: string, target: string, ban: string | null): number {
    const labels = [
        ...new Set([
            ...Object.keys(graph),
            ...Object.values(graph).flatMap((vs) => vs.map(([v]) => v)),
        ]),
    ];
    const dist = new Map<string, number>(labels.map((v) => [v, Infinity]));
    dist.set(start, 0);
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
            if (ban === `${u}|${v}`) continue;
            if (best + w < (dist.get(v) ?? Infinity)) dist.set(v, best + w);
        }
    }
    return dist.get(target) ?? Infinity;
}

describe("Replacement Paths", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("matches an independent Dijkstra for the base path and every replacement", () => {
        const input = mod.defaultInput as { graph: WAdj; start: string; target: string };
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1] as VisualFrame;
        expect(Number(last.meta["baseCost"])).toBe(
            dijkstra(input.graph, input.start, input.target, null),
        );
        const replacements = (last.meta["replacements"] as string[]) ?? [];
        expect(replacements.length).toBeGreaterThan(0);
        for (const entry of replacements) {
            const [edge, cost] = entry.split("↦") as [string, string];
            const [a, b] = edge.split("→") as [string, string];
            const expected = dijkstra(input.graph, input.start, input.target, `${a}|${b}`);
            expect(Number.isFinite(expected)).toBe(true);
            expect(Number(cost)).toBe(expected);
        }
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
});
