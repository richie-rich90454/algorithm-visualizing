/**
 * median-joining-network.test.ts – Verifies the final network with an
 * independent MST implementation and a local-optimality check.
 */

import { describe, expect, it } from "vitest";
import module from "./median-joining-network";

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string; label: string; state: string }>;
    edges: Array<{ sourceId: string; targetId: string; state: string }>;
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

function hamming(a: string, b: string): number {
    let total = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
        if (a[i] !== b[i]) total += 1;
    }
    return total;
}

/** Independent Prim implementation used as an oracle. */
function mstLength(sequences: string[]): number {
    const n = sequences.length;
    if (n === 0) return 0;
    const inTree = new Array<boolean>(n).fill(false);
    const best = new Array<number>(n).fill(Number.POSITIVE_INFINITY);
    inTree[0] = true;
    best[0] = 0;
    for (let v = 1; v < n; v += 1) best[v] = hamming(sequences[0] as string, sequences[v] as string);
    let total = 0;
    for (let count = 1; count < n; count += 1) {
        let chosen = -1;
        for (let v = 0; v < n; v += 1) {
            if (!inTree[v] && (chosen === -1 || (best[v] as number) < (best[chosen] as number))) {
                chosen = v;
            }
        }
        inTree[chosen] = true;
        total += best[chosen] as number;
        for (let v = 0; v < n; v += 1) {
            if (!inTree[v]) {
                best[v] = Math.min(best[v] as number, hamming(sequences[chosen] as string, sequences[v] as string));
            }
        }
    }
    return total;
}

function median3(a: string, b: string, c: string): string {
    let out = "";
    for (let i = 0; i < Math.min(a.length, b.length, c.length); i += 1) {
        const x = a[i] as string;
        const y = b[i] as string;
        const z = c[i] as string;
        if (x === y || x === z) out += x;
        else if (y === z) out += y;
        else out += z;
    }
    return out;
}

describe("MedianJoiningNetwork", () => {
    it("reports an MST length that matches the independent oracle", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        const sequences = last.meta.sequences as string[];
        expect(sequences.length).toBeGreaterThan(5);
        expect(last.meta.mstLength).toBe(mstLength(sequences));
    });

    it("adds only medians and leaves no improving median behind", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        const sequences = last.meta.sequences as string[];
        const original = (module.defaultInput as { sequences: Array<{ sequence: string }> }).sequences.map(
            (entry) => entry.sequence,
        );
        for (const sequence of original) expect(sequences).toContain(sequence);
        const current = mstLength(sequences);
        for (let i = 0; i < sequences.length; i += 1) {
            for (let j = i + 1; j < sequences.length; j += 1) {
                for (let k = j + 1; k < sequences.length; k += 1) {
                    const median = median3(
                        sequences[i] as string,
                        sequences[j] as string,
                        sequences[k] as string,
                    );
                    if (sequences.includes(median)) continue;
                    expect(mstLength([...sequences, median])).toBeGreaterThanOrEqual(current);
                }
            }
        }
        expect(current).toBeLessThan(mstLength(original));
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = module.pseudocode?.length ?? 0;
        const seen = new Set<number>();
        frames().forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
            seen.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        for (let line = 0; line < lines; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
