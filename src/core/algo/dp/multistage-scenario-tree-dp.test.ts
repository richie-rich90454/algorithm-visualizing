/** multistage-scenario-tree-dp.test.ts - Compares against exhaustive policy enumeration. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./multistage-scenario-tree-dp";

type Input = {
    parentMap: Record<string, string | null>;
    ids: string[];
    returns: Record<string, number>;
    riskFree: number;
    allocations: number[];
    wealthLevels: number;
    initialWealth: number;
};

function childrenOf(input: Input, id: string): string[] {
    return input.ids.filter((child) => input.parentMap[child] === id);
}

/** Independent oracle: evaluate every complete allocation policy on the tree. */
function oracleBest(input: Input): number {
    const decisionNodes = input.ids.filter((id) => childrenOf(input, id).length > 0);
    const maxWealth = input.wealthLevels;
    let best = -Infinity;

    const evaluate = (policy: Map<string, number>): number => {
        const walk = (id: string, w: number): number => {
            const kids = childrenOf(input, id);
            if (kids.length === 0) return Math.log(w);
            const a = policy.get(id) ?? 0;
            let expected = 0;
            for (const child of kids) {
                const growth = 1 + a * (input.returns[child] ?? 0) + (1 - a) * input.riskFree;
                const w2 = Math.min(maxWealth, Math.max(1, Math.round(w * growth)));
                expected += (1 / kids.length) * walk(child, w2);
            }
            return expected;
        };
        return walk("n0", input.initialWealth);
    };

    const assign = (index: number, policy: Map<string, number>): void => {
        if (index === decisionNodes.length) {
            best = Math.max(best, evaluate(policy));
            return;
        }
        const node = decisionNodes[index];
        if (!node) return;
        for (const a of input.allocations) {
            policy.set(node, a);
            assign(index + 1, policy);
            policy.delete(node);
        }
    };
    assign(0, new Map());
    return best;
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
        expect(f.layout).toBe("tree");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "node")).toBe(true);
        expect(f.meta).toBeDefined();
    });
}

describe("Multistage Scenario Tree DP", () => {
    it("matches exhaustive policy enumeration", () => {
        const input = mod.defaultInput as Input;
        const fs = frames(input);
        shapes(fs);
        expect(fs[fs.length - 1]?.meta["bestValue"]).toBeCloseTo(oracleBest(input), 9);
    });

    it("prefers the risk-free allocation when every risky return is negative", () => {
        const input: Input = {
            parentMap: { a: "root" },
            ids: ["root", "a"],
            returns: { a: -0.5 },
            riskFree: 0.05,
            allocations: [0, 0.5, 1],
            wealthLevels: 6,
            initialWealth: 3,
        };
        const fs = frames(input);
        shapes(fs);
        expect(fs[fs.length - 1]?.meta["bestAllocation"]).toBe(0);
        expect(fs[fs.length - 1]?.meta["bestValue"]).toBeCloseTo(oracleBest(input), 9);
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
