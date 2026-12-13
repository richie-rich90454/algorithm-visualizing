/**
 * slg-tabling.test.ts – Companion test for SLG Tabling.
 *
 * The oracle is a direct least-fixpoint computation over the program, kept
 * separate from the tabled evaluator in the module.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import slg from "./slg-tabling";

const RULES: Array<{ head: string; body: string[] }> = [
    { head: "p", body: ["q", "r"] },
    { head: "q", body: ["p"] },
    { head: "q", body: ["s"] },
    { head: "r", body: ["s"] },
    { head: "s", body: [] },
];

function leastModel(): Set<string> {
    const facts = new Set<string>();
    let changed = true;
    while (changed) {
        changed = false;
        for (const rule of RULES) {
            if (rule.body.every((atom) => facts.has(atom)) && !facts.has(rule.head)) {
                facts.add(rule.head);
                changed = true;
            }
        }
    }
    return facts;
}

function collect(): VisualFrame[] {
    return [...slg.run(slg.defaultInput)];
}

describe("SLG Tabling", () => {
    it("yields a well-formed first frame", () => {
        const first = slg.run(slg.defaultInput).next();
        expect(first.done).toBe(false);
        const frame = first.value;
        expect(frame?.stepNumber).toBe(0);
        expect(Array.isArray(frame?.entities)).toBe(true);
        expect(Array.isArray(frame?.edges)).toBe(true);
        expect(typeof frame?.description).toBe("string");
        expect(frame?.layout).toBe("graph");
        expect(typeof frame?.meta).toBe("object");
        expect(frame?.codeLineNumber).toBe(0);
    });

    it("matches the independent least-fixpoint oracle", () => {
        const oracle = leastModel();
        const frames = collect();
        const last = frames[frames.length - 1];
        const reported = last?.meta.answers as Record<string, boolean>;
        expect(oracle).toEqual(new Set(["p", "q", "r", "s"]));
        for (const atom of ["p", "q", "r", "s"]) {
            expect(reported[atom]).toBe(oracle.has(atom));
        }
        expect(last?.meta.answer).toBe(true);
    });

    it("terminates and reaches the fixed point", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(1);
        expect(frames.some((frame) => frame.meta.fixedPoint === true)).toBe(true);
    });

    it("references every pseudocode line", () => {
        const frames = collect();
        const lines = slg.pseudocode ?? [];
        const seen = new Set<number>();
        for (const frame of frames) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});
