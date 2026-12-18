import { describe, expect, it } from "vitest";
import mod from "./hamiltonian-cycle-backtracking";

describe("Hamiltonian Cycle (Backtracking)", () => {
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

    it("finds a Hamiltonian cycle on the house graph when the first branch dead-ends", () => {
        const graph = {
            A: ["B", "D"],
            B: ["A", "C"],
            C: ["B", "D", "E"],
            D: ["A", "C", "E"],
            E: ["C", "D"],
        };
        const frames = [...mod.run({ graph, start: "A" })];
        expect(frames[frames.length - 1]?.description).toContain("Hamiltonian cycle found");
    });

    it("reports no cycle on a star graph, which cannot have one", () => {
        const graph = { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] };
        const frames = [...mod.run({ graph, start: "A" })];
        expect(frames.some((frame) => frame.description.includes("Cycle closed"))).toBe(false);
        expect(frames[frames.length - 1]?.description).toContain("No Hamiltonian cycle exists");
    });

    it("agrees with a brute-force permutation oracle, including one-way input", () => {
        const graphs: Array<Record<string, string[]>> = [
            { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
            { A: ["B"], B: ["C"], C: ["A", "D"], D: ["B"] },
        ];
        const hasCycle = (graph: Record<string, string[]>): boolean => {
            const vertices = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])];
            const adjacency = new Map(vertices.map((v) => [v, new Set<string>(graph[v] ?? [])]));
            for (const [u, list] of Object.entries(graph)) {
                for (const v of list) adjacency.get(v)?.add(u);
            }
            const seen = new Set<string>(["A"]);
            const path = ["A"];
            const visit = (): boolean => {
                const last = path[path.length - 1] as string;
                if (path.length === vertices.length) return adjacency.get(last)?.has("A") ?? false;
                for (const next of vertices) {
                    if (seen.has(next) || !adjacency.get(last)?.has(next)) continue;
                    seen.add(next);
                    path.push(next);
                    if (visit()) return true;
                    path.pop();
                    seen.delete(next);
                }
                return false;
            };
            return visit();
        };
        for (const graph of graphs) {
            const frames = [...mod.run({ graph, start: "A" })];
            const found = frames.some((frame) => frame.description.includes("Cycle closed"));
            expect(found).toBe(hasCycle(graph));
        }
    });
});
