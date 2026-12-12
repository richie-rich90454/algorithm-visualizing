/**
 * andersen-points-to.test.ts - Naive set-constraint fixpoint oracle, precision
 * property, frame shape, line coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./andersen-points-to";
import type { VisualFrame } from "@/types";

type Kind = "addr" | "assign" | "load" | "store";
interface Constraint {
    kind: Kind;
    left: string;
    right: string;
}

/** Direct evaluation of the subset constraints, without a worklist or edges. */
function reference(constraints: Constraint[]): Map<string, Set<string>> {
    const pts = new Map<string, Set<string>>();
    const setOf = (name: string): Set<string> => pts.get(name) ?? new Set<string>();
    const add = (name: string, target: string): boolean => {
        const set = setOf(name);
        if (set.has(target)) return false;
        set.add(target);
        pts.set(name, set);
        return true;
    };
    for (const c of constraints) {
        if (c.kind === "addr") add(c.left, c.right);
    }
    let changed = true;
    while (changed) {
        changed = false;
        for (const c of constraints) {
            if (c.kind === "assign") {
                for (const target of [...setOf(c.right)]) changed = add(c.left, target) || changed;
            } else if (c.kind === "load") {
                for (const middle of [...setOf(c.right)]) {
                    for (const target of [...setOf(middle)]) changed = add(c.left, target) || changed;
                }
            } else if (c.kind === "store") {
                for (const middle of [...setOf(c.left)]) {
                    for (const target of [...setOf(c.right)]) changed = add(middle, target) || changed;
                }
            }
        }
    }
    return pts;
}

const input = mod.defaultInput as { constraints: Constraint[] };

function drain(data: { constraints: Constraint[] } = input): VisualFrame[] {
    return [...mod.run(data)];
}

function moduleSets(frames: VisualFrame[]): Map<string, string[]> {
    return new Map(
        ((frames.at(-1)?.meta["pointsTo"] as string[] | undefined) ?? []).map((entry) => {
            const [name, raw] = entry.split("=");
            const targets = (raw ?? "{}").replace(/[{}]/g, "");
            return [name as string, targets.length > 0 ? targets.split(",") : []] as const;
        }),
    );
}

describe("Andersen points-to analysis", () => {
    it("matches the naive set-constraint fixpoint on the default program", () => {
        const frames = drain();
        const oracle = reference(input.constraints);
        const actual = moduleSets(frames);
        for (const [name, set] of oracle) {
            expect(actual.get(name) ?? []).toEqual([...set].sort());
        }
        for (const [name, targets] of actual) {
            expect([...(oracle.get(name) ?? new Set())].sort()).toEqual(targets);
        }
        expect(actual.get("p")).toEqual(["x"]);
        expect(actual.get("q")).toEqual(["x", "y"]);
        expect(actual.get("r")).toEqual(["z"]);
    });

    it("keeps distinct objects distinct when only an assignment connects them", () => {
        const data: { constraints: Constraint[] } = {
            constraints: [
                { kind: "addr", left: "p", right: "x" },
                { kind: "addr", left: "q", right: "y" },
                { kind: "assign", left: "q", right: "p" },
            ],
        };
        const actual = moduleSets(drain(data));
        expect(actual.get("p")).toEqual(["x"]);
        expect(actual.get("q")).toEqual(["x", "y"]);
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
