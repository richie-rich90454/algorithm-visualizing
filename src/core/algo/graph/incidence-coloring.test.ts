/**
 * incidence-coloring.test.ts - checks the result against exhaustive search.
 */

import { describe, expect, it } from "vitest";
import module from "./incidence-coloring";

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string; state: string }>;
    edges: Array<{ id: string; sourceId: string; targetId: string }>;
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const PAIRS: Array<[string, string]> = [
    ["A", "B"],
    ["A", "C"],
    ["B", "C"],
];
const INCIDENCES: Array<[string, number]> = PAIRS.flatMap(
    ([u, v], e) =>
        [
            [u, e],
            [v, e],
        ] as Array<[string, number]>,
);

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

function clash(i: number, j: number): boolean {
    const a = INCIDENCES[i] as [string, number];
    const b = INCIDENCES[j] as [string, number];
    return a[0] === b[0] || a[1] === b[1];
}

function isValid(colors: number[]): boolean {
    for (let i = 0; i < colors.length; i += 1) {
        for (let j = i + 1; j < colors.length; j += 1) {
            if (clash(i, j) && colors[i] === colors[j]) return false;
        }
    }
    return true;
}

/** Independent oracle: smallest k for which some k-coloring is valid. */
function oracleMinimum(): number {
    for (let k = 1; k <= INCIDENCES.length; k += 1) {
        for (let code = 0; code < k ** INCIDENCES.length; code += 1) {
            let rest = code;
            const colors: number[] = [];
            for (let i = 0; i < INCIDENCES.length; i += 1) {
                colors.push(rest % k);
                rest = Math.floor(rest / k);
            }
            if (isValid(colors)) return k;
        }
    }
    return INCIDENCES.length;
}

describe("IncidenceColoring", () => {
    it("matches the exhaustive oracle", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        expect(last.meta.incidenceChromatic).toBe(oracleMinimum());
    });

    it("reports a valid incidence coloring", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        const entries = last.meta.coloring as string[];
        const colors = new Map(
            entries.map((entry) => {
                const [id, color] = entry.split(":") as [string, string];
                return [id, Number(color)] as [string, number];
            }),
        );
        expect(colors.size).toBe(INCIDENCES.length);
        const array = INCIDENCES.map(([v, e]) => colors.get(`${v}@e${e}`) as number);
        expect(array.every((c) => c !== undefined)).toBe(true);
        expect(isValid(array)).toBe(true);
        expect(Math.max(...array)).toBeLessThan(last.meta.incidenceChromatic as number);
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
