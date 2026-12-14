/**
 * ishikawa-multilabel-cut.test.ts – Brute-force energy oracle, frame shape,
 * termination, and determinism checks.
 */

import { describe, expect, it } from "vitest";
import ishikawa from "./ishikawa-multilabel-cut";

interface Case {
    labels: number;
    unary: number[][];
    pairs: Array<[number, number]>;
    smoothness: number[];
}

function collect(input: unknown) {
    return [...ishikawa.run(input)];
}

function energyOf(c: Case, values: number[]): number {
    let total = 0;
    for (let i = 0; i < c.unary.length; i += 1) {
        total += c.unary[i]?.[values[i] as number] ?? 0;
    }
    for (const [a, b] of c.pairs) {
        const d = Math.abs((values[a] as number) - (values[b] as number));
        total += c.smoothness[Math.min(d, c.smoothness.length - 1)] ?? 0;
    }
    return total;
}

/** Exhaustive search over all labelings. */
function bruteForce(c: Case): number {
    const n = c.unary.length;
    const values = new Array<number>(n).fill(0);
    let best = Number.POSITIVE_INFINITY;
    const visit = (index: number): void => {
        if (index === n) {
            best = Math.min(best, energyOf(c, values));
            return;
        }
        for (let label = 0; label < c.labels; label += 1) {
            values[index] = label;
            visit(index + 1);
        }
    };
    visit(0);
    return best;
}

describe("IshikawaMultiLabelCut", () => {
    it("matches the brute-force optimum on the default energy", () => {
        const c = ishikawa.defaultInput as Case;
        const last = collect(c).at(-1);
        expect(last?.meta.energy).toBe(bruteForce(c));
        const assignment = String(last?.meta.assignment ?? "")
            .split(",")
            .map(Number);
        expect(energyOf(c, assignment)).toBe(last?.meta.energy);
    });

    it("matches brute force on randomized convex energies", () => {
        for (let seed = 1; seed <= 20; seed += 1) {
            const labels = 3;
            const incrementBase = seed % 4;
            const smoothness = [0];
            let increment = 1 + incrementBase;
            for (let d = 1; d < labels; d += 1) {
                increment += (seed * d) % 3;
                smoothness.push((smoothness[d - 1] as number) + increment);
            }
            const n = 3 + (seed % 2);
            const unary = Array.from({ length: n }, (_, i) =>
                Array.from({ length: labels }, (_, l) => ((i * 7 + l * 5 + seed) % 9)),
            );
            const pairs: Array<[number, number]> = [];
            for (let i = 0; i + 1 < n; i += 1) {
                pairs.push([i, i + 1]);
            }
            const c: Case = { labels, unary, pairs, smoothness };
            const last = collect(c).at(-1);
            expect(last?.meta.energy).toBe(bruteForce(c));
        }
    });

    it("emits well-formed frames that cover the pseudocode", () => {
        const frames = collect(ishikawa.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lineCount = ishikawa.pseudocode?.length ?? 0;
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(9);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            used.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < lineCount; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(ishikawa.defaultInput);
        const second = collect(ishikawa.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.at(-1)?.description).toContain("Done");
    });
});
