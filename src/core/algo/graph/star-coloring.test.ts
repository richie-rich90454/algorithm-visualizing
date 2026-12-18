/**
 * star-coloring.test.ts - checks the star coloring against exhaustive search.
 */

import { describe, expect, it } from "vitest";
import module from "./star-coloring";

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

function allPaths(): string[][] {
    const paths: string[][] = [];
    for (const a of VERTICES) {
        for (const b of ADJ[a] ?? []) {
            for (const c of ADJ[b] ?? []) {
                if (c === a) continue;
                for (const d of ADJ[c] ?? []) {
                    if (d === a || d === b) continue;
                    if (a < d) paths.push([a, b, c, d]);
                }
            }
        }
    }
    return paths;
}

const PATHS = allPaths();

function isValid(coloring: Map<string, number>): boolean {
    for (const u of VERTICES) {
        for (const v of ADJ[u] ?? []) {
            if (coloring.get(u) === coloring.get(v)) return false;
        }
    }
    for (const path of PATHS) {
        const distinct = new Set(path.map((id) => coloring.get(id)));
        if (distinct.size === 2) return false;
    }
    return true;
}

/** Independent oracle: smallest k for which some k-coloring is valid. */
function oracleMinimum(): number {
    for (let k = 1; k <= VERTICES.length; k += 1) {
        const total = k ** VERTICES.length;
        for (let code = 0; code < total; code += 1) {
            let rest = code;
            const coloring = new Map<string, number>();
            for (const id of VERTICES) {
                coloring.set(id, rest % k);
                rest = Math.floor(rest / k);
            }
            if (isValid(coloring)) return k;
        }
    }
    return VERTICES.length;
}

describe("StarColoring", () => {
    it("matches the exhaustive oracle", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        expect(last.meta.starChromatic).toBe(oracleMinimum());
        expect(last.meta.starChromatic).toBe(3);
    });

    it("reports a valid coloring", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        const entries = last.meta.coloring as string[];
        const coloring = new Map(
            entries.map((entry) => {
                const [id, color] = entry.split(":") as [string, string];
                return [id, Number(color)] as [string, number];
            }),
        );
        expect(coloring.size).toBe(VERTICES.length);
        expect(isValid(coloring)).toBe(true);
        expect(Math.max(...coloring.values())).toBeLessThan(last.meta.starChromatic as number);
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
