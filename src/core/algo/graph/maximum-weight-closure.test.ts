import { describe, expect, it } from "vitest";
import mod from "./maximum-weight-closure";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

interface ClosureCase {
    nodes: string[];
    edges: Array<[string, string]>;
    weights: Record<string, number>;
}

/** Independent exhaustive search over every closed vertex subset. */
function bruteClosure(input: ClosureCase): { best: number; sets: string[][] } {
    const n = input.nodes.length;
    let best = Number.NEGATIVE_INFINITY;
    const sets: string[][] = [];
    for (let mask = 0; mask < 2 ** n; mask += 1) {
        const chosen = new Set(input.nodes.filter((_, i) => (mask >> i) & 1));
        let closed = true;
        for (const [a, b] of input.edges) {
            if (chosen.has(a) && !chosen.has(b)) closed = false;
        }
        if (!closed) continue;
        const weight = input.nodes.reduce(
            (sum, node) => sum + (chosen.has(node) ? (input.weights[node] ?? 0) : 0),
            0,
        );
        if (weight > best) {
            best = weight;
            sets.length = 0;
        }
        if (weight === best) sets.push([...chosen].sort());
    }
    return { best, sets };
}

describe("Maximum Weight Closure", () => {
    it("matches exhaustive search on the default graph", () => {
        const input = mod.defaultInput as ClosureCase;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta;
        const closure = meta["closure"] as string[];
        const totalWeight = meta["totalWeight"] as number;
        const expected = bruteClosure(input);
        expect(totalWeight).toBe(expected.best);
        expect(expected.sets.some((set) => set.join(",") === closure.join(","))).toBe(true);
        expect((meta["positiveSum"] as number) - (meta["maxFlow"] as number)).toBe(totalWeight);
    });

    it("returns the empty closure when every weight is negative", () => {
        const frames = [
            ...mod.run({ nodes: ["A", "B"], edges: [["A", "B"]], weights: { A: -3, B: -4 } }),
        ];
        const meta = frames[frames.length - 1]!.meta;
        expect(meta["closure"]).toEqual([]);
        expect(meta["totalWeight"]).toBe(0);
    });

    it("keeps every dependency when no edge constrains the choice", () => {
        const input: ClosureCase = {
            nodes: ["A", "B", "C"],
            edges: [],
            weights: { A: 2, B: -1, C: 5 },
        };
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]!.meta;
        expect(meta["totalWeight"]).toBe(bruteClosure(input).best);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
