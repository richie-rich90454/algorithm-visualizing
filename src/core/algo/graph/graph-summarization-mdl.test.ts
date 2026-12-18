import { describe, expect, it } from "vitest";
import mod from "./graph-summarization-mdl";

function frames(input: unknown) {
    return [...mod.run(input)];
}

describe("Graph Summarization (MDL)", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        }
        expect(all.at(-1)?.description).toContain("Done");
        const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])];
        const pairs = new Set<string>();
        for (const [u, list] of Object.entries(graph)) {
            for (const v of list) {
                if (u !== v) pairs.add(u < v ? `${u}|${v}` : `${v}|${u}`);
            }
        }
        expect(all[0]?.meta.cost).toBe(pairs.size + labels.length);
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(seen.has(i)).toBe(true);
    });

    it("reconstructs the input graph from the summary and corrections", () => {
        const graph = { A: ["B", "C"], B: ["A", "C"], C: ["A", "B", "D"], D: ["C", "E"], E: ["D"] };
        const last = frames({ graph, maxMerges: 10 }).at(-1)!;
        const supernodes = (last.meta.supernodes as string[]).map((group) => group.split(","));
        const summaryRows = (last.meta.summaryRows as string[]).map((row) =>
            row.split(",").map((bit) => bit === "1"),
        );
        const corrections = new Set(last.meta.correctionList as string[]);
        const original = new Set<string>();
        const labels = Object.keys(graph).sort();
        const index = new Map(labels.map((l, i) => [l, i]));
        for (const [u, neighbors] of Object.entries(graph)) {
            for (const v of neighbors) {
                const a = index.get(u)!;
                const b = index.get(v)!;
                if (a < b) original.add(`${labels[a]}-${labels[b]}`);
            }
        }
        const memberOf = new Map<string, number>();
        supernodes.forEach((group, i) => group.forEach((label) => memberOf.set(label, i)));
        const rebuilt = new Set<string>();
        for (let u = 0; u < labels.length; u += 1) {
            for (let v = u + 1; v < labels.length; v += 1) {
                const a = memberOf.get(labels[u]!)!;
                const b = memberOf.get(labels[v]!)!;
                const bit = summaryRows[a]![b]!;
                const key = `${labels[u]}-${labels[v]}`;
                if (bit !== corrections.has(key)) rebuilt.add(key);
            }
        }
        expect(rebuilt).toEqual(original);
    });

    it("never increases the description length", () => {
        const all = frames(mod.defaultInput);
        const costs = all.map((f) => f.meta.cost as number);
        for (let i = 1; i < costs.length; i += 1)
            expect(costs[i]!).toBeLessThanOrEqual(costs[i - 1]!);
        const last = all.at(-1)!;
        const expected =
            (last.meta.ones as number) +
            (last.meta.corrections as number) +
            (last.meta.supernodes as string[]).length;
        expect(last.meta.cost).toBe(expected);
    });

    it("is deterministic", () => {
        const a = frames(mod.defaultInput);
        const b = frames(mod.defaultInput);
        expect(a.map((f) => f.description)).toEqual(b.map((f) => f.description));
        expect(a.at(-1)?.meta).toEqual(b.at(-1)?.meta);
    });
});
