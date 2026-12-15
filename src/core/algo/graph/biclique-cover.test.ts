/**
 * biclique-cover.test.ts – Structural checks plus an independent set-cover
 * oracle over every complete bipartite subgraph of the default 5-cycle.
 */

import { describe, expect, it } from "vitest";
import mod from "./biclique-cover";

const VERTICES = ["A", "B", "C", "D", "E"];
const ADJACENCY: Record<string, string[]> = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};
const PAIRS: Array<[string, string]> = [
    ["A", "B"],
    ["A", "E"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
];

function framesOf(input: unknown) {
    return [...mod.run(input)];
}

function hasEdge(u: string, v: string): boolean {
    return (ADJACENCY[u] ?? []).includes(v);
}

/** Independent oracle: DP over edge masks using every complete biclique. */
function oracleMinimum(): number {
    const masks = new Set<number>();
    for (let code = 0; code < 3 ** VERTICES.length; code += 1) {
        let value = code;
        const left: string[] = [];
        const right: string[] = [];
        for (const vertex of VERTICES) {
            const slot = value % 3;
            value = Math.floor(value / 3);
            if (slot === 1) left.push(vertex);
            else if (slot === 2) right.push(vertex);
        }
        if (left.length === 0 || right.length === 0) continue;
        let complete = true;
        for (const u of left) for (const v of right) if (!hasEdge(u, v)) complete = false;
        if (!complete) continue;
        let mask = 0;
        PAIRS.forEach(([u, v], index) => {
            const inLeft = left.includes(u) && right.includes(v);
            const inRight = left.includes(v) && right.includes(u);
            if (inLeft || inRight) mask |= 1 << index;
        });
        if (mask !== 0) masks.add(mask);
    }
    const list = [...masks];
    const full = (1 << PAIRS.length) - 1;
    const dp = new Array<number>(full + 1).fill(Number.POSITIVE_INFINITY);
    dp[0] = 0;
    for (let mask = 0; mask <= full; mask += 1) {
        if (dp[mask] === Number.POSITIVE_INFINITY) continue;
        for (const biclique of list) {
            const next = mask | biclique;
            if (dp[next] > dp[mask] + 1) dp[next] = dp[mask] + 1;
        }
    }
    return dp[full];
}

describe("Biclique Cover", () => {
    it("emits well-formed graph frames that reference every pseudocode line", () => {
        const frames = framesOf(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(4);
        const lines = mod.pseudocode!.length;
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe(VERTICES.length);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(lines);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("produces a valid cover with the oracle-optimal size", () => {
        const final = framesOf(mod.defaultInput).at(-1)!;
        const bicliques = String(final.meta.cover)
            .split(";")
            .filter(Boolean)
            .map((entry) => entry.split("-"));
        const covered = new Set<string>();
        for (const [left, right] of bicliques) {
            for (const u of left as string) {
                for (const v of right as string) {
                    expect(hasEdge(u, v)).toBe(true);
                    covered.add([u, v].sort().join("-"));
                }
            }
        }
        expect(covered.size).toBe(PAIRS.length);
        expect(bicliques.length).toBe(oracleMinimum());
        expect(final.meta.coverCount).toBe(oracleMinimum());
    });

    it("terminates and is deterministic", () => {
        const first = framesOf(mod.defaultInput);
        const second = framesOf(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
