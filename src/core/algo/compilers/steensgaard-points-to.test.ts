/**
 * steensgaard-points-to.test.ts - Naive equivalence-closure oracle, alias
 * properties, frame shape, line coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./steensgaard-points-to";
import type { VisualFrame } from "@/types";

type Kind = "addr" | "assign" | "load" | "store";
interface Constraint {
    kind: Kind;
    left: string;
    right: string;
}

/** Naive closure with plain sets, no union-find and no path compression. */
function reference(constraints: Constraint[]): string[] {
    const names = [...new Set(constraints.flatMap((c) => [c.left, c.right]))].sort();
    const equiv = new Set<string>();
    const points = new Set<string>();
    let heap = 0;
    const addEquiv = (a: string, b: string): boolean => {
        if (a === b) return false;
        const key = [a, b].sort().join("|");
        if (equiv.has(key)) return false;
        equiv.add(key);
        return true;
    };
    const addPoints = (a: string, b: string): boolean => {
        const key = `${a}>${b}`;
        if (points.has(key)) return false;
        points.add(key);
        return true;
    };
    const targetOf = (name: string): string => {
        for (const pair of points) {
            const [a, b] = pair.split(">");
            if (a === name) return b as string;
        }
        const fresh = `heap${heap}`;
        heap += 1;
        addPoints(name, fresh);
        return fresh;
    };
    for (const c of constraints) {
        if (c.kind === "addr") addPoints(c.left, c.right);
        else if (c.kind === "assign") addEquiv(c.left, c.right);
        else if (c.kind === "load") addEquiv(c.left, targetOf(c.right));
        else addEquiv(targetOf(c.left), c.right);
    }
    let changed = true;
    while (changed) {
        changed = false;
        const pairs = [...equiv].map((key) => key.split("|") as [string, string]);
        const pointList = [...points].map((key) => key.split(">") as [string, string]);
        for (const [a, b] of pairs) {
            for (const [c, d] of pairs) {
                if (b === c) changed = addEquiv(a, d) || changed;
            }
        }
        for (const [a, c] of pointList) {
            for (const [x, y] of pairs) {
                if (x === a) changed = addPoints(y, c) || changed;
                if (y === a) changed = addPoints(x, c) || changed;
            }
            for (const [a2, d] of pointList) {
                if (a2 === a && d !== c) changed = addEquiv(c, d) || changed;
            }
        }
    }
    const adjacency = new Map<string, string[]>();
    for (const name of names) adjacency.set(name, []);
    for (const pair of equiv) {
        const [a, b] = pair.split("|") as [string, string];
        adjacency.get(a)?.push(b);
        adjacency.get(b)?.push(a);
    }
    const seen = new Set<string>();
    const groups: string[][] = [];
    for (const name of names) {
        if (seen.has(name)) continue;
        const component: string[] = [];
        const stack = [name];
        seen.add(name);
        while (stack.length > 0) {
            const node = stack.pop() as string;
            component.push(node);
            for (const next of adjacency.get(node) ?? []) {
                if (!seen.has(next)) {
                    seen.add(next);
                    stack.push(next);
                }
            }
        }
        groups.push(component.sort());
    }
    return groups.map((group) => group.join(",")).sort();
}

const input = mod.defaultInput as { constraints: Constraint[] };

function drain(data: { constraints: Constraint[] } = input): VisualFrame[] {
    return [...mod.run(data)];
}

describe("Steensgaard points-to analysis", () => {
    it("matches the naive closure oracle on the default program", () => {
        const frames = drain();
        const groups = frames.at(-1)?.meta["aliasGroups"] as string[];
        expect(groups).toEqual(reference(input.constraints));
        expect(groups).toEqual(["p,q", "r,s,x,y", "z"]);
    });

    it("unifies targets that a subset analysis would keep apart", () => {
        const data: { constraints: Constraint[] } = {
            constraints: [
                { kind: "addr", left: "p", right: "x" },
                { kind: "addr", left: "p", right: "y" },
            ],
        };
        const groups = drain(data).at(-1)?.meta["aliasGroups"] as string[];
        expect(groups).toEqual(reference(data.constraints));
        expect(groups).toContain("x,y");
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        const variableCount = new Set(input.constraints.flatMap((c) => [c.left, c.right])).size;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(variableCount);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
