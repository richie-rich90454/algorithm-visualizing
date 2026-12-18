import { describe, expect, it } from "vitest";
import mod from "./cycle-canceling-min-cost-flow";

type League = { vertices: string[]; edges: number[][]; demand: number };

/** Independent oracle: exhaustively enumerate integral flows of the demanded value. */
function bruteMinCost({ vertices, edges, demand }: League): number {
    const source = 0;
    const sink = vertices.length - 1;
    const flow = edges.map(() => 0);
    let best = Infinity;
    const visit = (index: number): void => {
        if (index === edges.length) {
            const balance = vertices.map(() => 0);
            edges.forEach(([u, v], k) => {
                balance[u as number] = (balance[u as number] ?? 0) - (flow[k] as number);
                balance[v as number] = (balance[v as number] ?? 0) + (flow[k] as number);
            });
            if (balance[source] !== -demand || balance[sink] !== demand) return;
            if (balance.some((b, i) => i !== source && i !== sink && b !== 0)) return;
            const cost = edges.reduce(
                (sum, [, , , c], k) => sum + (flow[k] as number) * (c as number),
                0,
            );
            best = Math.min(best, cost);
            return;
        }
        const cap = edges[index]?.[2] ?? 0;
        for (let f = 0; f <= cap; f += 1) {
            flow[index] = f;
            visit(index + 1);
        }
    };
    visit(0);
    return best;
}

describe("Cycle Canceling Min-Cost Flow", () => {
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
    it("reaches the brute-force minimum cost", () => {
        const cases: League[] = [
            mod.defaultInput as League,
            {
                vertices: ["A", "B", "C", "D"],
                edges: [
                    [0, 1, 2, 2],
                    [0, 2, 1, 1],
                    [1, 3, 2, 1],
                    [2, 3, 2, 4],
                    [1, 2, 1, 1],
                ],
                demand: 2,
            },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            const last = frames[frames.length - 1];
            expect(last?.meta?.minCost).toBe(bruteMinCost(testCase));
        }
    });
});
