import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./chromatic-number-subset-dp";

function chromaticBrute(n: number, edges: Array<[number, number]>, mask: number): number {
    const adj = new Array<number>(n).fill(0);
    for (const [u, v] of edges) {
        if (u >= n || v >= n) continue;
        adj[u] = (adj[u] ?? 0) | (1 << v);
        adj[v] = (adj[v] ?? 0) | (1 << u);
    }
    const verts: number[] = [];
    for (let v = 0; v < n; v += 1) if (mask & (1 << v)) verts.push(v);
    if (verts.length === 0) return 0;

    const color = new Map<number, number>();
    const canColor = (k: number, index: number): boolean => {
        if (index === verts.length) return true;
        const v = verts[index];
        if (v === undefined) return true;
        for (let c = 0; c < k; c += 1) {
            let ok = true;
            for (const u of verts) {
                if (color.get(u) === c && ((adj[v] ?? 0) & (1 << u)) !== 0) {
                    ok = false;
                    break;
                }
            }
            if (!ok) continue;
            color.set(v, c);
            if (canColor(k, index + 1)) return true;
            color.delete(v);
        }
        return false;
    };
    for (let k = 1; k <= verts.length; k += 1) {
        if (canColor(k, 0)) return k;
    }
    return verts.length;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(1 << n);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeDefined();
        if (frame.codeLineNumber !== undefined) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber);
        }
    });
    expect(used.size).toBe(lines.length);
}

describe("ChromaticNumberSubsetDp", () => {
    it("matches a backtracking coloring oracle for every subset", () => {
        const cases = [
            { n: 5, edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [0, 2]] as Array<[number, number]> },
            { n: 4, edges: [[0, 1], [1, 2], [2, 3], [3, 0]] as Array<[number, number]> },
            { n: 4, edges: [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]] as Array<[number, number]> },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            const final = frames[frames.length - 1];
            const dp = final?.meta["dp"] as number[];
            expect(Array.isArray(dp)).toBe(true);
            expect(dp.length).toBe(1 << input.n);
            for (let mask = 0; mask < dp.length; mask += 1) {
                expect(dp[mask], `mask ${mask}`).toBe(chromaticBrute(input.n, input.edges, mask));
            }
            expect(final?.meta["chromatic"]).toBe(chromaticBrute(input.n, input.edges, (1 << input.n) - 1));
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 5);
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
