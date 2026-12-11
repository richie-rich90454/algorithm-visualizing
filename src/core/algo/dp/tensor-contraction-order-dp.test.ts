/** tensor-contraction-order-dp.test.ts - Correctness against every merge order. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./tensor-contraction-order-dp";

interface Tensor {
    name: string;
    indices: number[];
}

interface Input {
    tensors: Tensor[];
    dimensions: number[];
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        seen.add(f.codeLineNumber ?? 0);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
    });
    for (let line = 0; line < pc.length; line += 1) expect(seen.has(line)).toBe(true);
}

/** Try every sequence of pairwise merges and keep the cheapest. */
function brute(tensors: Tensor[], dimensions: number[]): number {
    let best = Number.POSITIVE_INFINITY;
    const merge = (clusters: Set<number>[], cost: number): void => {
        if (clusters.length === 1) {
            best = Math.min(best, cost);
            return;
        }
        for (let i = 0; i < clusters.length; i += 1) {
            for (let j = i + 1; j < clusters.length; j += 1) {
                const a = clusters[i] as Set<number>;
                const b = clusters[j] as Set<number>;
                const union = new Set<number>([...a, ...b]);
                let work = 1;
                for (const index of union) work *= dimensions[index] ?? 1;
                const merged = new Set<number>(a);
                for (const index of b) {
                    if (merged.has(index)) merged.delete(index);
                    else merged.add(index);
                }
                const rest = clusters.filter((_c, k) => k !== i && k !== j);
                merge([...rest, merged], cost + work);
            }
        }
    };
    merge(tensors.map((t) => new Set(t.indices)), 0);
    return best;
}

describe("Tensor Contraction Ordering DP", () => {
    const input = mod.defaultInput as Input;

    it("matches the exhaustive best merge order", () => {
        const fs = frames(input);
        shapes(fs);
        expect(fs[fs.length - 1]?.meta["answer"]).toBe(brute(input.tensors, input.dimensions));
    });

    it("agrees with a path-like network where the order is forced", () => {
        const tensors = [
            { name: "A", indices: [0, 1] },
            { name: "B", indices: [1, 2] },
            { name: "C", indices: [2, 3] },
        ];
        const dimensions = [2, 3, 4, 5];
        const fs = frames({ tensors, dimensions });
        expect(fs[fs.length - 1]?.meta["answer"]).toBe(brute(tensors, dimensions));
    });

    it("terminates cleanly and is deterministic", () => {
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(g.next().done).toBe(true);
        expect(JSON.stringify(frames(input))).toBe(JSON.stringify(frames(input)));
    });
});
