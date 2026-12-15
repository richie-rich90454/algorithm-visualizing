/**
 * loop-fission.test.ts - Independent dependence graph and reachability-based
 * component oracle, topological legality, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./loop-fission";
import type { VisualFrame } from "@/types";

interface Stmt {
    text: string;
    reads: string[];
    writes: string[];
}

const input = mod.defaultInput as { statements: Stmt[] };
const statements = input.statements;

function framesOf(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

/** Independent dependence graph: edge i -> j when statement j depends on i. */
function dependence(n: number): boolean[][] {
    const adj: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            const a = statements[i]!;
            const b = statements[j]!;
            const flow = a.writes.some((name) => b.reads.includes(name) || b.writes.includes(name));
            const anti = a.reads.some((name) => b.writes.includes(name));
            if (flow || anti) adj[i]![j] = true;
        }
    }
    return adj;
}

/** Reachability by depth-first search from every source, independent of the module. */
function reachability(adj: boolean[][]): boolean[][] {
    const n = adj.length;
    const reach: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    for (let source = 0; source < n; source += 1) {
        const stack = [source];
        while (stack.length > 0) {
            const node = stack.pop() as number;
            for (let next = 0; next < n; next += 1) {
                if (adj[node]![next] && !reach[source]![next]) {
                    reach[source]![next] = true;
                    stack.push(next);
                }
            }
        }
    }
    return reach;
}

/** Mutual reachability is an equivalence relation; return its classes as sets. */
function classes(reach: boolean[][]): string[] {
    const n = reach.length;
    const seen = new Array<boolean>(n).fill(false);
    const result: string[] = [];
    for (let i = 0; i < n; i += 1) {
        if (seen[i]) continue;
        const group: number[] = [];
        for (let j = 0; j < n; j += 1) {
            if (!seen[j] && (j === i || (reach[i]![j] && reach[j]![i]))) {
                group.push(j);
                seen[j] = true;
            }
        }
        result.push(group.sort((a, b) => a - b).join(","));
    }
    return result.sort();
}

function finalMeta(frames: VisualFrame[], key: string): unknown {
    return frames.at(-1)?.meta[key];
}

describe("Loop fission", () => {
    it("matches the reachability component oracle", () => {
        const adj = dependence(statements.length);
        const expected = classes(reachability(adj));
        const loopOf = finalMeta(framesOf(), "loopOf") as number[];
        const groups = new Map<number, number[]>();
        loopOf.forEach((loop, index) => {
            const list = groups.get(loop) ?? [];
            list.push(index);
            groups.set(loop, list);
        });
        const actual = [...groups.values()].map((members) => members.sort((a, b) => a - b).join(",")).sort();
        expect(actual).toEqual(expected);
    });

    it("keeps every dependence forward in the emitted loop order", () => {
        const adj = dependence(statements.length);
        const loopOf = finalMeta(framesOf(), "loopOf") as number[];
        for (let i = 0; i < adj.length; i += 1) {
            for (let j = 0; j < adj.length; j += 1) {
                if (adj[i]![j]) expect(loopOf[i]!).toBeLessThanOrEqual(loopOf[j]!);
            }
        }
    });

    it("assigns every statement to a loop", () => {
        const loopOf = finalMeta(framesOf(), "loopOf") as number[];
        expect(loopOf).toHaveLength(statements.length);
        expect(loopOf.every((loop) => loop >= 0)).toBe(true);
    });

    it("keeps a single statement in a single loop", () => {
        const frames = framesOf({ statements: [{ text: "X[i] = 1", reads: [], writes: ["X"] }] });
        expect(finalMeta(frames, "loopOf")).toEqual([0]);
        expect(finalMeta(frames, "loopCount")).toBe(1);
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = framesOf();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(statements.length * 2);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_unused, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
