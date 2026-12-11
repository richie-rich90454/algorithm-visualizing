/**
 * glr-parsing.test.ts
 * The module's accepted-parse count is checked against an independent
 * brute-force recursive enumerator over the same expression grammar, plus
 * frame-shape, determinism, and termination invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./glr-parsing";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(text: string): VisualFrame["meta"] {
    const all = frames({ text });
    return all[all.length - 1]!.meta;
}

function tokensOf(text: string): string[] {
    const out: string[] = [];
    for (const ch of text) {
        if (ch === " ") continue;
        out.push(ch >= "0" && ch <= "9" ? "n" : ch);
    }
    return out;
}

/** Independent top-down enumeration of every parse tree of E. */
function bruteForce(text: string): number {
    const tokens = tokensOf(text);
    const memo = new Map<string, number>();
    const count = (i: number, j: number): number => {
        const key = `${i},${j}`;
        const hit = memo.get(key);
        if (hit !== undefined) return hit;
        let total = 0;
        if (j - i === 1) {
            total = tokens[i] === "n" ? 1 : 0;
        } else {
            for (let k = i + 1; k < j - 1; k += 2) {
                if (tokens[k] === "+" || tokens[k] === "*") total += count(i, k) * count(k + 1, j);
            }
        }
        memo.set(key, total);
        return total;
    };
    return count(0, tokens.length);
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.edges.length).toBe(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        lines.add(frame.codeLineNumber as number);
        for (const entity of frame.entities) {
            expect(entity.type).toBe("character");
        }
    });
    for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("GLR Parsing", () => {
    it("counts exactly the parse trees found by brute force", () => {
        const inputs = [
            "",
            "1",
            "1+2",
            "1+2+3",
            "1+2*3",
            "1*2+3*4",
            "1+2*3+4",
            "12+34*56",
            "1+",
            "+1",
            "1++2",
            "abc",
            "1+2)",
        ];
        for (const text of inputs) {
            const expected = bruteForce(text);
            const meta = finalMeta(text);
            expect(meta["accepted"], text).toBe(expected);
            expect(meta["ambiguous"], text).toBe(expected > 1);
        }
    });

    it("flags the ambiguous expression and a unique one", () => {
        expect(finalMeta("1+2*3")["ambiguous"]).toBe(true);
        expect(finalMeta("1+2+3")["ambiguous"]).toBe(true);
        expect(finalMeta("1")["ambiguous"]).toBe(false);
        expect(finalMeta("1+")["accepted"]).toBe(0);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
        checkShape(frames({ text: "1" }));
        checkShape(frames({ text: "" }));
    });

    it("terminates, is deterministic, and tolerates odd inputs", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
            expect(count).toBeLessThan(300);
        }
        expect(count).toBeGreaterThan(4);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
        for (const odd of [null, undefined, {}, { text: 42 }, { text: "(((" }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});
