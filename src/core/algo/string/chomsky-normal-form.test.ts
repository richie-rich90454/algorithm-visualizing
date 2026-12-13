/**
 * chomsky-normal-form.test.ts – Chart-parser language equivalence oracle,
 * normal-form validation, frame shape, determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./chomsky-normal-form";

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Rule = [string, string[]];

const ORIGINAL: Rule[] = [
    ["S", ["A", "B", "C"]],
    ["S", ["a", "B"]],
    ["S", ["a"]],
    ["A", ["S"]],
    ["A", ["a"]],
    ["A", []],
    ["B", ["b"]],
    ["B", ["C"]],
    ["C", ["c"]],
];

/** Independent oracle: fixed-point chart recognition for an arbitrary CFG. */
function accepts(rules: Rule[], start: string, text: string): boolean {
    const n = text.length;
    const chart: Array<Array<Set<string>>> = Array.from({ length: n + 1 }, () =>
        Array.from({ length: n + 1 }, () => new Set<string>()),
    );
    let changed = true;
    while (changed) {
        changed = false;
        for (const [lhs, rhs] of rules) {
            for (let begin = 0; begin <= n; begin += 1) {
                let positions = new Set<number>([begin]);
                for (const symbol of rhs) {
                    const next = new Set<number>();
                    for (const position of positions) {
                        if (symbol.length === 1 && symbol >= "a" && symbol <= "z") {
                            if (text[position] === symbol) {
                                next.add(position + 1);
                            }
                        } else {
                            for (let end = position; end <= n; end += 1) {
                                if (chart[position]?.[end]?.has(symbol)) {
                                    next.add(end);
                                }
                            }
                        }
                    }
                    positions = next;
                    if (positions.size === 0) {
                        break;
                    }
                }
                for (const end of positions) {
                    const cell = chart[begin]?.[end];
                    if (cell && !cell.has(lhs)) {
                        cell.add(lhs);
                        changed = true;
                    }
                }
            }
        }
    }
    return chart[0]?.[n]?.has(start) ?? false;
}

/** Parse a "A->B C" display string back into a rule. */
function parseRule(text: string): Rule {
    const arrow = text.indexOf("->");
    const lhs = text.slice(0, arrow);
    const tail = text.slice(arrow + 2).trim();
    return [lhs, tail.length === 0 ? [] : tail.split(" ")];
}

describe("Chomsky Normal Form", () => {
    it("produces an equivalent grammar in normal form", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1];
        const start = String(last?.meta["start"]);
        const cnf = (last?.meta["cnfRules"] as string[]).map(parseRule);

        for (const [lhs, rhs] of cnf) {
            if (rhs.length === 0) {
                expect(lhs).toBe(start);
            } else if (rhs.length === 1) {
                expect(rhs[0]?.length).toBe(1);
                expect(rhs[0]?.toLowerCase()).toBe(rhs[0]);
            } else {
                expect(rhs.length).toBe(2);
                for (const symbol of rhs) {
                    expect(symbol.length > 1 || (symbol >= "A" && symbol <= "Z"), symbol).toBe(true);
                }
            }
        }

        const alphabet = ["a", "b", "c"];
        const words: string[] = [""];
        for (let length = 1; length <= 4; length += 1) {
            const previous = words.filter((word) => word.length === length - 1);
            for (const prefix of previous) {
                for (const ch of alphabet) {
                    words.push(prefix + ch);
                }
            }
        }
        for (const word of words) {
            expect(accepts(cnf, start, word), `word "${word}"`).toBe(accepts(ORIGINAL, "S", word));
        }
    });

    it("yields well-formed, in-range frames with every line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
    });
});
