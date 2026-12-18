/**
 * superposition-calculus-search.test.ts – Oracle-based tests for Superposition.
 */

import { describe, expect, it } from "vitest";
import superposition from "./superposition-calculus-search";
import type { VisualFrame } from "@/types";

interface Literal {
    positive: boolean;
    left: string;
    right: string;
}

/**
 * Independent oracle for unit equational inputs: the negated conjecture is
 * refutable exactly when every negative literal joins two terms that the
 * positive equalities already put in the same equivalence class.
 */
function oracle(clauses: Literal[][]): boolean {
    const parent = new Map<string, string>();
    const find = (term: string): string => {
        parent.set(term, parent.get(term) ?? term);
        let root = term;
        while (parent.get(root) !== root) root = parent.get(root) as string;
        let cursor = term;
        while (cursor !== root) {
            const next = parent.get(cursor) as string;
            parent.set(cursor, root);
            cursor = next;
        }
        return root;
    };
    for (const clause of clauses) {
        for (const literal of clause) {
            if (!literal.positive) continue;
            const left = find(literal.left);
            const right = find(literal.right);
            if (left !== right) parent.set(left, right);
        }
    }
    for (const clause of clauses) {
        for (const literal of clause) {
            if (literal.positive) continue;
            if (find(literal.left) !== find(literal.right)) return false;
        }
    }
    return true;
}

function collect(input: unknown): VisualFrame[] {
    return [...superposition.run(input)];
}

describe("SuperpositionSearch", () => {
    it("agrees with the independent oracle on the default clauses", () => {
        const last = collect(superposition.defaultInput).at(-1) as VisualFrame;
        const clauses = (superposition.defaultInput as { clauses: Literal[][] }).clauses;
        expect(last.meta.proved).toBe(oracle(clauses));
    });

    it("agrees with the oracle on other unit equational inputs", () => {
        const cases: Literal[][][] = [
            [
                [{ positive: true, left: "a", right: "b" }],
                [{ positive: true, left: "b", right: "c" }],
                [{ positive: false, left: "a", right: "d" }],
            ],
            [
                [{ positive: true, left: "a", right: "b" }],
                [{ positive: true, left: "b", right: "c" }],
                [{ positive: true, left: "c", right: "d" }],
                [{ positive: false, left: "a", right: "d" }],
            ],
            [
                [{ positive: true, left: "a", right: "b" }],
                [{ positive: false, left: "a", right: "b" }],
            ],
        ];
        for (const clauses of cases) {
            const last = collect({ clauses }).at(-1) as VisualFrame;
            expect(last.meta.proved, JSON.stringify(clauses)).toBe(oracle(clauses));
        }
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(superposition.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("tree");
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(superposition.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line in the default run", () => {
        const used = new Set(
            collect(superposition.defaultInput).map((frame) => frame.codeLineNumber),
        );
        for (let line = 0; line < (superposition.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(superposition.defaultInput);
        const second = collect(superposition.defaultInput);
        expect(first.length).toBeLessThan(2000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("handles malformed input without throwing", () => {
        expect(() => collect(null)).not.toThrow();
        expect(() => collect({ clauses: "nope" })).not.toThrow();
    });
});
