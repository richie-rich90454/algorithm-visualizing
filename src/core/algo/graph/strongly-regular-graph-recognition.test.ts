import { describe, expect, it } from "vitest";
import mod from "./strongly-regular-graph-recognition";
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

/** Independent srg check with a plain adjacency matrix and triple loops. */
function oracle(edges: Array<[string, string]>): {
    accepted: boolean;
    n: number;
    k: number;
    lambda: number;
    mu: number;
} {
    const labels = [...new Set(edges.flatMap(([a, b]) => [a, b]))].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const a = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    for (const [u, v] of edges) {
        const i = index.get(u)!;
        const j = index.get(v)!;
        a[i]![j] = true;
        a[j]![i] = true;
    }
    const degree = a.map((row) => row.filter(Boolean).length);
    const k = degree[0] ?? 0;
    const regular = degree.every((d) => d === k);
    let lambda = -1;
    let mu = -1;
    let lambdaOk = true;
    let muOk = true;
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            let common = 0;
            for (let w = 0; w < n; w += 1) if (a[i]![w] && a[j]![w]) common += 1;
            if (a[i]![j]) {
                if (lambda === -1) lambda = common;
                if (common !== lambda) lambdaOk = false;
            } else {
                if (mu === -1) mu = common;
                if (common !== mu) muOk = false;
            }
        }
    }
    const accepted = regular && lambdaOk && muOk && n >= 4 && k > 0 && k < n - 1 && mu >= 1;
    return { accepted, n, k, lambda: Math.max(0, lambda), mu: Math.max(1, mu) };
}

describe("Strongly Regular Graph Recognition", () => {
    it("accepts the default 5-cycle with parameters (5, 2, 0, 1)", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta;
        expect(meta["accepted"]).toBe(true);
        expect([meta["n"], meta["k"], meta["lambda"], meta["mu"]]).toEqual([5, 2, 0, 1]);
        const eigenvalues = meta["eigenvalues"] as number[];
        expect(eigenvalues[0]).toBeCloseTo((Math.sqrt(5) - 1) / 2, 6);
        expect(eigenvalues[1]).toBeCloseTo(-(Math.sqrt(5) + 1) / 2, 6);
        const multiplicities = meta["multiplicities"] as number[];
        expect(multiplicities[0]).toBeCloseTo(2, 6);
        expect(multiplicities[1]).toBeCloseTo(2, 6);
    });

    it("agrees with an independent check on several graphs", () => {
        const cases: Array<Array<[string, string]>> = [
            [
                ["A", "B"],
                ["B", "C"],
                ["C", "D"],
                ["D", "A"],
            ],
            [
                ["A", "B"],
                ["B", "C"],
                ["C", "A"],
            ],
            [
                ["A", "B"],
                ["B", "C"],
                ["C", "D"],
            ],
            [
                ["A", "B"],
                ["A", "C"],
                ["A", "D"],
                ["B", "C"],
                ["B", "D"],
                ["C", "D"],
            ],
            [
                ["A", "B"],
                ["A", "C"],
                ["B", "C"],
                ["D", "E"],
                ["D", "F"],
                ["E", "F"],
                ["C", "D"],
            ],
        ];
        for (const edges of cases) {
            const frames = [...mod.run({ edges })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]!.meta;
            const expected = oracle(edges);
            expect(meta["accepted"]).toBe(expected.accepted);
        }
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
