import { describe, expect, it } from "vitest";
import mod from "./betweenness-centrality-brandes";

type Adj = Record<string, string[]>;

describe("Betweenness Centrality (Brandes)", () => {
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

    it("matches a brute-force shortest-path oracle", () => {
        const graph = (mod.defaultInput as { graph: Adj }).graph;
        const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])];

        // Shortest-path counts from one source (BFS layers, then path counts).
        const from = (
            source: string,
        ): { dist: Map<string, number>; paths: Map<string, number> } => {
            const dist = new Map<string, number>([[source, 0]]);
            const paths = new Map<string, number>([[source, 1]]);
            const queue = [source];
            while (queue.length > 0) {
                const u = queue.shift() as string;
                for (const w of graph[u] ?? []) {
                    if (!dist.has(w)) {
                        dist.set(w, (dist.get(u) as number) + 1);
                        paths.set(w, 0);
                        queue.push(w);
                    }
                    if (dist.get(w) === (dist.get(u) as number) + 1) {
                        paths.set(w, (paths.get(w) as number) + (paths.get(u) as number));
                    }
                }
            }
            return { dist, paths };
        };

        const tables = new Map(labels.map((v) => [v, from(v)]));
        const expected = new Map<string, number>(labels.map((v) => [v, 0]));
        for (let i = 0; i < labels.length; i += 1) {
            for (let j = i + 1; j < labels.length; j += 1) {
                const s = labels[i] as string;
                const t = labels[j] as string;
                const ds = tables.get(s) as ReturnType<typeof from>;
                const total = ds.paths.get(t) ?? 0;
                if (total === 0) continue;
                const distance = ds.dist.get(t) as number;
                for (const v of labels) {
                    if (v === s || v === t) continue;
                    const dv = tables.get(v) as ReturnType<typeof from>;
                    if ((ds.dist.get(v) as number) + (dv.dist.get(t) as number) !== distance)
                        continue;
                    const through = (ds.paths.get(v) as number) * (dv.paths.get(t) as number);
                    expected.set(v, (expected.get(v) as number) + through / total);
                }
            }
        }

        const final = [...mod.run(mod.defaultInput)]
            .filter((frame) => frame.meta.scores !== undefined)
            .at(-1)!;
        const scores = new Map(
            (final.meta.scores as string[]).map((entry) => {
                const [v, value] = entry.split(":") as [string, string];
                return [v, Number(value)] as const;
            }),
        );
        for (const v of labels) {
            expect(scores.get(v)).toBeCloseTo(expected.get(v) as number, 9);
        }
    });
});
