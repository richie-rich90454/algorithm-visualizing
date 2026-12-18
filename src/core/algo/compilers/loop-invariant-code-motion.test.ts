/**
 * loop-invariant-code-motion.test.ts - Fixpoint oracle by chaotic iteration,
 * preheader-order validity, maximality, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./loop-invariant-code-motion";
import type { VisualFrame } from "@/types";

interface Stmt {
    def: string;
    uses: string[];
}
interface Input {
    outside: string[];
    body: Stmt[];
}

/** Least fixpoint by chaotic iteration: add any statement whose uses are ready. */
function oracle({ outside, body }: Input): { base: Set<string>; hoisted: Set<number> } {
    const loopDefs = new Set(body.map((s) => s.def));
    const base = new Set(outside.filter((v) => !loopDefs.has(v)));
    const hoisted = new Set<number>();
    let grew = true;
    while (grew) {
        grew = false;
        const available = new Set([...base, ...[...hoisted].map((i) => body[i]!.def)]);
        for (let i = 0; i < body.length; i += 1) {
            if (hoisted.has(i)) continue;
            if (body[i]!.uses.every((u) => available.has(u))) {
                hoisted.add(i);
                grew = true;
            }
        }
    }
    return { base, hoisted };
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Loop-invariant code motion", () => {
    const input = mod.defaultInput as Input;

    it("hoists exactly the least invariant set", () => {
        const frames = drain(input);
        const last = frames.at(-1)!;
        const expected = oracle(input);
        expect(new Set(last.meta["hoisted"] as number[])).toEqual(expected.hoisted);
    });

    it("reports a hoisting order in which every use is defined before it", () => {
        const last = drain(input).at(-1)!;
        const order = last.meta["hoistOrder"] as string[];
        const { base } = oracle(input);
        const defined = new Set(base);
        for (const name of order) {
            const stmt = input.body.find((s) => s.def === name)!;
            for (const use of stmt.uses) expect(defined.has(use)).toBe(true);
            defined.add(name);
        }
    });

    it("is maximal: no kept statement could still be hoisted", () => {
        const last = drain(input).at(-1)!;
        const hoisted = new Set(last.meta["hoisted"] as number[]);
        const available = new Set([
            ...oracle(input).base,
            ...[...hoisted].map((i) => input.body[i]!.def),
        ]);
        input.body.forEach((stmt, i) => {
            if (hoisted.has(i)) return;
            expect(stmt.uses.some((u) => !available.has(u))).toBe(true);
        });
    });

    it("does not hoist when the variable is read earlier or defined twice", () => {
        const earlier: Input = {
            outside: [],
            body: [
                { def: "a", uses: ["b"] },
                { def: "b", uses: [] },
            ],
        };
        expect(drain(earlier).at(-1)!.meta["hoisted"]).toEqual([]);

        const repeated: Input = {
            outside: [],
            body: [
                { def: "t", uses: [] },
                { def: "t", uses: ["t"] },
            ],
        };
        expect(drain(repeated).at(-1)!.meta["hoisted"]).toEqual([]);

        const ordered: Input = {
            outside: [],
            body: [
                { def: "b", uses: [] },
                { def: "a", uses: ["b"] },
            ],
        };
        expect(drain(ordered).at(-1)!.meta["hoisted"]).toEqual([0, 1]);
    });

    it("hoists nothing around a dependency cycle", () => {
        const cyclic: Input = {
            outside: [],
            body: [
                { def: "a", uses: ["b"] },
                { def: "b", uses: ["a"] },
            ],
        };
        expect(drain(cyclic).at(-1)!.meta["hoisted"]).toEqual([]);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(input.body.length);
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
        expect(JSON.stringify(drain(input))).toBe(JSON.stringify(drain(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
