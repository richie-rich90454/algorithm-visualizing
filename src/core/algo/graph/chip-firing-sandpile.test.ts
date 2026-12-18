import { describe, expect, it } from "vitest";
import mod from "./chip-firing-sandpile";

interface Frame {
    meta: Record<string, unknown>;
    entities: unknown[];
    edges: unknown[];
    layout: string;
}

interface SandpileInput {
    graph: Record<string, string[]>;
    chips: Record<string, number>;
    sink: string;
}

function frames(input: unknown): Frame[] {
    return [...mod.run(input)] as Frame[];
}

function finalMeta(input: unknown, key: string): unknown {
    const all = frames(input);
    return all[all.length - 1].meta[key];
}

function parseChips(raw: string): Map<string, number> {
    const chips = new Map<string, number>();
    for (const part of raw.split(",")) {
        if (part.length === 0) continue;
        const [v, c] = part.split(":");
        chips.set(v, Number(c));
    }
    return chips;
}

/** Independent stabilizer using the highest unstable label each round. */
function stabilize(input: SandpileInput): Map<string, number> {
    const adjacency = new Map<string, Set<string>>();
    for (const v of Object.keys(input.graph)) adjacency.set(v, new Set());
    for (const [u, neighbors] of Object.entries(input.graph)) {
        for (const v of neighbors) {
            if (!adjacency.has(v)) adjacency.set(v, new Set());
            adjacency.get(u)?.add(v);
            adjacency.get(v)?.add(u);
        }
    }
    const chips = new Map(Object.entries(input.chips));
    for (const v of adjacency.keys()) if (!chips.has(v)) chips.set(v, 0);
    const labels = [...adjacency.keys()].sort();
    let guard = 0;
    for (;;) {
        if (guard++ > 20000) break;
        const victim = [...labels]
            .reverse()
            .find(
                (v) =>
                    v !== input.sink &&
                    (adjacency.get(v)?.size ?? 0) > 0 &&
                    (chips.get(v) ?? 0) >= (adjacency.get(v)?.size ?? 0),
            );
        if (victim === undefined) break;
        const degree = adjacency.get(victim)?.size ?? 0;
        chips.set(victim, (chips.get(victim) ?? 0) - degree);
        for (const u of adjacency.get(victim) ?? []) chips.set(u, (chips.get(u) ?? 0) + 1);
    }
    return chips;
}

function compare(expected: Map<string, number>, actual: Map<string, number>): void {
    expect([...actual.keys()].sort()).toEqual([...expected.keys()].sort());
    for (const [v, c] of expected) expect(actual.get(v)).toBe(c);
}

describe("Abelian Sandpile", () => {
    it("emits graph frames and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
        }
    });

    it("reaches a stable configuration matching an independent firing order", () => {
        const input = mod.defaultInput as SandpileInput;
        const actual = parseChips(String(finalMeta(mod.defaultInput, "chips")));
        compare(stabilize(input), actual);
        expect(finalMeta(mod.defaultInput, "stable")).toBe(true);
        expect(finalMeta(mod.defaultInput, "topplings")).toBeGreaterThan(0);
    });

    it("agrees with the independent order on other graphs", () => {
        const cases: SandpileInput[] = [
            {
                graph: { A: ["B"], B: ["A", "C"], C: ["B"] },
                chips: { A: 3, B: 0, C: 0 },
                sink: "C",
            },
            {
                graph: {
                    A: ["B", "C", "D"],
                    B: ["A", "C", "D"],
                    C: ["A", "B", "D"],
                    D: ["A", "B", "C"],
                },
                chips: { A: 2, B: 2, C: 2, D: 0 },
                sink: "D",
            },
            {
                graph: { A: ["B", "C"], B: ["A", "C"], C: ["A", "B", "D"], D: ["C"] },
                chips: { A: 5, B: 0, C: 1, D: 0 },
                sink: "D",
            },
        ];
        for (const input of cases) {
            const all = frames(input);
            const actual = parseChips(String(all[all.length - 1].meta.chips));
            compare(stabilize(input), actual);
            expect(all[all.length - 1].meta.stable).toBe(true);
        }
    });

    it("does nothing on an already stable configuration", () => {
        const input: SandpileInput = {
            graph: { A: ["B"], B: ["A", "C"], C: ["B"] },
            chips: { A: 0, B: 1, C: 0 },
            sink: "C",
        };
        expect(finalMeta(input, "topplings")).toBe(0);
        expect(finalMeta(input, "stable")).toBe(true);
    });

    it("is deterministic", () => {
        expect(finalMeta(mod.defaultInput, "chips")).toBe(finalMeta(mod.defaultInput, "chips"));
        expect(finalMeta(mod.defaultInput, "topplings")).toBe(
            finalMeta(mod.defaultInput, "topplings"),
        );
    });
});
