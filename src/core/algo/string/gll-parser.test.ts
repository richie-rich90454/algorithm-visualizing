/**
 * gll-parser.test.ts – Earley oracle for CFG recognition, frame shape.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import gll from "./gll-parser";

interface Rule {
    lhs: string;
    rhs: string[];
}

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 50000) throw new Error("generator did not terminate");
    }
    return frames;
}

/** Independent Earley recognizer used as the oracle. */
function earley(grammar: Rule[], text: string): boolean {
    const n = text.length;
    const nonterminals = new Set(grammar.map((rule) => rule.lhs));
    const chart: Array<Set<string>> = Array.from({ length: n + 1 }, () => new Set<string>());
    const key = (rule: number, dot: number, origin: number): string => `${rule}|${dot}|${origin}`;

    for (let rule = 0; rule < grammar.length; rule += 1) {
        if ((grammar[rule] as Rule).lhs === "S") chart[0]?.add(key(rule, 0, 0));
    }

    for (let i = 0; i <= n; i += 1) {
        const items = [...(chart[i] ?? [])];
        for (let cursor = 0; cursor < items.length; cursor += 1) {
            const [ruleIndex, dot, origin] = (items[cursor] as string).split("|").map(Number) as [number, number, number];
            const rule = grammar[ruleIndex] as Rule;
            if (dot < rule.rhs.length) {
                const symbol = rule.rhs[dot] as string;
                if (nonterminals.has(symbol)) {
                    for (let r2 = 0; r2 < grammar.length; r2 += 1) {
                        if ((grammar[r2] as Rule).lhs !== symbol) continue;
                        const item = key(r2, 0, i);
                        if (!(chart[i] as Set<string>).has(item)) {
                            (chart[i] as Set<string>).add(item);
                            items.push(item);
                        }
                    }
                } else if (i < n && text[i] === symbol) {
                    (chart[i + 1] as Set<string>).add(key(ruleIndex, dot + 1, origin));
                }
            } else {
                for (const other of [...(chart[origin] ?? [])]) {
                    const [r2, d2, o2] = other.split("|").map(Number) as [number, number, number];
                    const caller = grammar[r2] as Rule;
                    if (d2 < caller.rhs.length && caller.rhs[d2] === rule.lhs) {
                        const item = key(r2, d2 + 1, o2);
                        if (!(chart[i] as Set<string>).has(item)) {
                            (chart[i] as Set<string>).add(item);
                            items.push(item);
                        }
                    }
                }
            }
        }
    }

    for (const item of chart[n] ?? []) {
        const [ruleIndex, dot, origin] = item.split("|").map(Number) as [number, number, number];
        const rule = grammar[ruleIndex] as Rule;
        if (origin === 0 && dot === rule.rhs.length && rule.lhs === "S") return true;
    }
    return false;
}

function accepts(text: string, grammar?: Rule[]): boolean {
    const frames = collect(gll.run(grammar ? { text, grammar } : { text }));
    return Boolean(frames[frames.length - 1]?.meta["accepted"]);
}

describe("GLL Parser", () => {
    const balanced: Rule[] = [
        { lhs: "S", rhs: ["a", "S", "b"] },
        { lhs: "S", rhs: ["a", "b"] },
    ];
    for (const text of ["", "a", "b", "ab", "aabb", "aaabbb", "aabbb", "aaabb", "abab", "ba"]) {
        it(`agrees with Earley on ${JSON.stringify(text)}`, () => {
            expect(accepts(text, balanced)).toBe(earley(balanced, text));
        });
    }

    const expression: Rule[] = [
        { lhs: "E", rhs: ["E", "+", "T"] },
        { lhs: "E", rhs: ["T"] },
        { lhs: "T", rhs: ["n"] },
    ];
    for (const text of ["n", "n+n", "n+n+n", "n+", "+n", "nn", ""]) {
        it(`handles left recursion on ${JSON.stringify(text)}`, () => {
            expect(accepts(text, expression)).toBe(earley(expression, text));
        });
    }

    it("keeps frames well shaped and references every pseudocode line", () => {
        const frames = collect(gll.run(gll.defaultInput));
        const lineCount = gll.pseudocode?.length ?? 0;
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            used.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic and terminates", () => {
        const generator = gll.run(gll.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(collect(gll.run(gll.defaultInput)))).toBe(
            JSON.stringify(collect(gll.run(gll.defaultInput))),
        );
    });
});
