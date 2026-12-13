/** reachability-game-attractor.test.ts - Compares against explicit strategy enumeration. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./reachability-game-attractor";

type Input = {
    nodes: string[];
    adjacency: Record<string, string[]>;
    owner: Record<string, 0 | 1>;
    target: string[];
};

function* strategies(nodes: string[], adjacency: Record<string, string[]>): Generator<Map<string, string>> {
    if (nodes.length === 0) {
        yield new Map();
        return;
    }
    const [head, ...rest] = nodes;
    const options = head ? (adjacency[head] ?? []) : [];
    for (const option of options.length > 0 ? options : [""]) {
        for (const tail of strategies(rest, adjacency)) {
            const map = new Map(tail);
            if (head) map.set(head, option);
            yield map;
        }
    }
}

/** True when the play from start reaches the target under both memoryless strategies. */
function reaches(
    start: string,
    target: Set<string>,
    sigma: Map<string, string>,
    tau: Map<string, string>,
    owner: Record<string, 0 | 1>,
    adjacency: Record<string, string[]>,
): boolean {
    let node = start;
    const seen = new Set<string>();
    for (let guard = 0; guard < 500; guard += 1) {
        if (target.has(node)) return true;
        if (seen.has(node)) return false;
        seen.add(node);
        const strategy = (owner[node] ?? 0) === 0 ? sigma : tau;
        const next = strategy.get(node) ?? adjacency[node]?.[0];
        if (!next) return false;
        node = next;
    }
    return false;
}

/** Independent oracle: a node wins iff some player-0 strategy beats every player-1 strategy. */
function oracle(input: Input): string[] {
    const target = new Set(input.target);
    const p0 = input.nodes.filter((n) => (input.owner[n] ?? 0) === 0);
    const p1 = input.nodes.filter((n) => (input.owner[n] ?? 0) === 1);
    const taus = [...strategies(p1, input.adjacency)];
    const winning = new Set<string>();
    for (const sigma of strategies(p0, input.adjacency)) {
        for (const start of input.nodes) {
            let good = true;
            for (const tau of taus) {
                if (!reaches(start, target, sigma, tau, input.owner, input.adjacency)) {
                    good = false;
                    break;
                }
            }
            if (good) winning.add(start);
        }
    }
    return [...winning].sort();
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(2);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("graph");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "node")).toBe(true);
        expect(f.meta).toBeDefined();
    });
}

describe("Reachability Game Attractor", () => {
    it("matches explicit strategy enumeration on the default game", () => {
        const input = mod.defaultInput as Input;
        const fs = frames(input);
        shapes(fs);
        const reported = fs[fs.length - 1]?.meta["winning"] as string[] | undefined;
        const sorted = (reported ?? []).map(String).sort();
        expect(sorted).toEqual(oracle(input));
        expect(sorted).toEqual(["s0", "s2", "s4", "s5"]);
    });

    it("handles a game where player 1 can avoid the target forever", () => {
        const input: Input = {
            nodes: ["a", "b", "c"],
            adjacency: { a: ["b"], b: ["c"], c: ["b"] },
            owner: { a: 0, b: 1, c: 0 },
            target: ["c"],
        };
        const fs = frames(input);
        shapes(fs);
        const reported = (fs[fs.length - 1]?.meta["winning"] as string[] | undefined) ?? [];
        expect([...reported].sort()).toEqual(oracle(input));
    });

    it("covers every pseudocode line on the default input", () => {
        const seen = new Set(frames(mod.defaultInput).map((f) => f.codeLineNumber ?? 0));
        for (let line = 0; line < (mod.pseudocode ?? []).length; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const g = mod.run(mod.defaultInput);
        for (const _f of g) {
            // drain
        }
        expect(g.next().done).toBe(true);
    });
});
