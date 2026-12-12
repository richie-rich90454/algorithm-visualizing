/**
 * ssa-construction.test.ts - SSA validity checked against the definition of
 * dominance by reachability, plus frame shape, line coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./ssa-construction";
import type { VisualFrame } from "@/types";

interface Input {
    blocks: Array<{ succ: number[]; stmts: Array<{ def: string; use: string | null }> }>;
}

const input = mod.defaultInput as Input;
const n = input.blocks.length;
const succ = input.blocks.map((b) => b.succ);
const preds = input.blocks.map(() => [] as number[]);
succ.forEach((list, b) => list.forEach((s) => preds[s]?.push(b)));

/** Reachability from the entry with one block deleted - the definition of dominance. */
function reaches(target: number, removed: number): boolean {
    if (removed === 0) {
        return false;
    }
    const stack = [0];
    const seen = new Set<number>([0]);
    while (stack.length > 0) {
        const node = stack.pop() as number;
        if (node === target) {
            return true;
        }
        for (const next of succ[node] ?? []) {
            if (next === removed || seen.has(next)) {
                continue;
            }
            seen.add(next);
            stack.push(next);
        }
    }
    return false;
}

function dominates(d: number, b: number): boolean {
    return d === b || !reaches(b, d);
}

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

describe("SSA construction", () => {
    it("defines every version exactly once", () => {
        const final = drain()[drain().length - 1];
        const phiDefs = final?.meta["phiDefs"] as string[];
        const stmtDefs = final?.meta["stmtDefs"] as string[];
        const origins = final?.meta["origins"] as string[];
        const defined = [...phiDefs, ...stmtDefs].map((entry) => entry.split(":")[2]);
        expect(new Set(defined).size).toBe(defined.length);
        const originVersions = origins.map((entry) => entry.split(":")[0]);
        expect(new Set(originVersions)).toEqual(new Set(defined));
    });

    it("places a definition that dominates every use and phi operand", () => {
        const final = drain()[drain().length - 1];
        const origins = new Map(
            (final?.meta["origins"] as string[]).map((entry) => {
                const parts = entry.split(":");
                return [parts[0] as string, Number(parts[2])] as const;
            }),
        );
        for (const use of final?.meta["uses"] as string[]) {
            const [block, , , version] = use.split(":");
            const defBlock = origins.get(version as string);
            if (defBlock === undefined) {
                continue;
            }
            expect(dominates(defBlock, Number(block))).toBe(true);
        }
        for (const operand of final?.meta["phiOperands"] as string[]) {
            const [, , from, version] = operand.split(":");
            const defBlock = origins.get(version as string);
            if (defBlock === undefined) {
                continue;
            }
            expect(dominates(defBlock, Number(from))).toBe(true);
        }
    });

    it("gives every phi one operand per predecessor", () => {
        const final = drain()[drain().length - 1];
        const phiDefs = final?.meta["phiDefs"] as string[];
        const operands = final?.meta["phiOperands"] as string[];
        for (const phi of phiDefs) {
            const [block, variable] = phi.split(":");
            const matching = operands.filter((entry) => {
                const [b, v] = entry.split(":");
                return b === block && v === variable;
            });
            expect(matching.length).toBe(preds[Number(block)]?.length ?? 0);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(n);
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
        const first = drain();
        const second = drain();
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
