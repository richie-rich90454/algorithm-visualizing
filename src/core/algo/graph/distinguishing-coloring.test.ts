/**
 * distinguishing-coloring.test.ts - checks the result against exhaustive search.
 */

import { describe, expect, it } from "vitest";
import module from "./distinguishing-coloring";

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string; state: string }>;
    edges: Array<{ id: string; sourceId: string; targetId: string }>;
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const ADJ: Record<string, string[]> = { A: ["B"], B: ["C"], C: ["D"] };
const VERTICES = ["A", "B", "C", "D"];

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

function permutations(items: string[]): string[][] {
    if (items.length <= 1) return [items];
    const out: string[][] = [];
    for (let i = 0; i < items.length; i += 1) {
        const rest = [...items.slice(0, i), ...items.slice(i + 1)];
        for (const tail of permutations(rest)) out.push([items[i] as string, ...tail]);
    }
    return out;
}

function hasEdge(u: string, v: string): boolean {
    return (ADJ[u] ?? []).includes(v) || (ADJ[v] ?? []).includes(u);
}

/** Independent oracle: a permutation is a symmetry when it preserves every edge. */
function isSymmetry(p: string[]): boolean {
    if (p.every((v, i) => v === VERTICES[i])) return false;
    const image = new Map(VERTICES.map((v, i) => [v, p[i] as string]));
    for (const u of VERTICES) {
        for (const v of ADJ[u] ?? []) {
            if (!hasEdge(image.get(u) as string, image.get(v) as string)) return false;
        }
    }
    return true;
}

const SYMMETRIES = permutations(VERTICES).filter(isSymmetry);

function isDistinguishing(colors: Map<string, number>): boolean {
    return SYMMETRIES.every((p) =>
        VERTICES.some((v, i) => colors.get(v) !== colors.get(p[i] as string)),
    );
}

function oracleMinimum(): number {
    for (let k = 1; k <= VERTICES.length; k += 1) {
        for (let code = 0; code < k ** VERTICES.length; code += 1) {
            let rest = code;
            const colors = new Map<string, number>();
            for (const v of VERTICES) {
                colors.set(v, rest % k);
                rest = Math.floor(rest / k);
            }
            if (isDistinguishing(colors)) return k;
        }
    }
    return VERTICES.length;
}

describe("DistinguishingColoring", () => {
    it("matches the exhaustive oracle", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        expect(SYMMETRIES.length).toBe(1);
        expect(last.meta.distinguishingNumber).toBe(oracleMinimum());
        expect(last.meta.distinguishingNumber).toBe(2);
    });

    it("reports a distinguishing coloring", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        const entries = last.meta.coloring as string[];
        const colors = new Map(
            entries.map((entry) => {
                const [id, color] = entry.split(":") as [string, string];
                return [id, Number(color)] as [string, number];
            }),
        );
        expect(colors.size).toBe(VERTICES.length);
        expect(isDistinguishing(colors)).toBe(true);
        expect(Math.max(...colors.values())).toBeLessThan(last.meta.distinguishingNumber as number);
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (module.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
