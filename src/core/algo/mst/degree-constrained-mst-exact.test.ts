/**
 * degree-constrained-mst-exact.test.ts – Tests for exact degree-bounded MST.
 */

import { describe, expect, it } from "vitest";
import degreeMst from "./degree-constrained-mst-exact";
import type { VisualFrame } from "@/types";

type Input = { vertices: string[]; edges: Array<[string, string, number]>; maxDegree: number };

function collect(input: unknown = degreeMst.defaultInput): VisualFrame[] {
    return [...degreeMst.run(input)];
}

/** Independent brute force over every spanning-tree edge subset. */
function bruteForce(input: Input): number {
    const n = input.vertices.length;
    const m = input.edges.length;
    let best = Infinity;
    for (let mask = 0; mask < 1 << m; mask += 1) {
        let bits = 0;
        for (let x = mask; x !== 0; x &= x - 1) {
            bits += 1;
        }
        if (bits !== n - 1) {
            continue;
        }
        const parent = new Map<string, string>(input.vertices.map((v) => [v, v]));
        const degree = new Map<string, number>(input.vertices.map((v) => [v, 0]));
        const find = (x: string): string => {
            let r = x;
            while ((parent.get(r) ?? r) !== r) {
                r = parent.get(r) as string;
            }
            return r;
        };
        let weight = 0;
        let ok = true;
        for (let i = 0; i < m && ok; i += 1) {
            if ((mask & (1 << i)) === 0) {
                continue;
            }
            const [u, v, w] = input.edges[i] as [string, string, number];
            const du = (degree.get(u) ?? 0) + 1;
            const dv = (degree.get(v) ?? 0) + 1;
            if (du > input.maxDegree || dv > input.maxDegree) {
                ok = false;
                break;
            }
            const ru = find(u);
            const rv = find(v);
            if (ru === rv) {
                ok = false;
                break;
            }
            parent.set(ru, rv);
            degree.set(u, du);
            degree.set(v, dv);
            weight += w;
        }
        if (ok && weight < best) {
            best = weight;
        }
    }
    return best;
}

describe("Degree-constrained MST (exact)", () => {
    it("emits well-formed frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? 0).toBeLessThan(degreeMst.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line", () => {
        const lines = new Set(collect().map((f) => f.codeLineNumber));
        for (let i = 0; i < (degreeMst.pseudocode?.length ?? 0); i += 1) {
            expect(lines.has(i), `pseudocode line ${i} is never shown`).toBe(true);
        }
    });

    it("terminates", () => {
        expect(collect().length).toBeLessThan(20000);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("matches the brute-force optimum for several degree bounds", () => {
        const base = degreeMst.defaultInput as Input;
        for (const maxDegree of [1, 2, 3, 4]) {
            const input: Input = { ...base, maxDegree };
            const last = collect(input).at(-1);
            const brute = bruteForce(input);
            expect(last?.meta.best, `bound ${maxDegree}`).toBe(brute === Infinity ? -1 : brute);
        }
    });

    it("never improves when the degree bound tightens", () => {
        const base = degreeMst.defaultInput as Input;
        const relaxed = collect({ ...base, maxDegree: 3 }).at(-1)?.meta.best as number;
        const tight = collect({ ...base, maxDegree: 2 }).at(-1)?.meta.best as number;
        expect(tight).toBeGreaterThanOrEqual(relaxed);
        expect(relaxed).toBe(13);
    });
});
