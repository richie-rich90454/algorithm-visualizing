/** Independent reference interpreter, rule-order and terminal semantics, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./markov-algorithm-string-rewriting";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], requireCoverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

interface Rule {
    from: string;
    to: string;
    terminal?: boolean;
}

function reference(text: string, rules: Rule[], cap = 500): string {
    let current = text;
    for (let steps = 0; steps < cap; steps += 1) {
        const rule = rules.find((candidate) => candidate.from.length > 0 && current.includes(candidate.from));
        if (!rule) return current;
        const at = current.indexOf(rule.from);
        current = current.slice(0, at) + rule.to + current.slice(at + rule.from.length);
        if (rule.terminal) return current;
    }
    return current;
}

function finalText(text: string, rules?: Rule[]): string {
    const frames = [...mod.run({ text, rules })];
    checkFrames(frames, false);
    return String(frames[frames.length - 1]?.meta["text"] ?? "");
}

describe("Markov Algorithm", () => {
    it("adds unary numbers with the default rules", () => {
        expect(finalText("111+11")).toBe("11111");
        expect(finalText("1+1")).toBe("11");
        expect(finalText("+")).toBe("");
    });

    it("matches an independent interpreter", () => {
        const systems: Array<{ text: string; rules: Rule[] }> = [
            { text: "aaaa", rules: [{ from: "aa", to: "a" }, { from: "a", to: "b", terminal: true }] },
            { text: "abcabc", rules: [{ from: "ab", to: "x" }, { from: "c", to: "y", terminal: true }] },
            { text: "0101", rules: [{ from: "01", to: "10" }, { from: "10", to: "1", terminal: true }] },
            { text: "hello", rules: [{ from: "zz", to: "q" }] },
        ];
        for (const system of systems) {
            expect(finalText(system.text, system.rules)).toBe(reference(system.text, system.rules));
        }
    });

    it("uses the first matching rule and the leftmost occurrence", () => {
        expect(finalText("ab", [{ from: "ab", to: "x" }, { from: "a", to: "y" }])).toBe("x");
        expect(finalText("aa", [{ from: "a", to: "b", terminal: true }])).toBe("ba");
    });

    it("stops on a terminal rule", () => {
        expect(finalText("a", [{ from: "a", to: "b", terminal: true }, { from: "b", to: "c" }])).toBe("b");
    });

    it("returns the input when no rule matches", () => {
        expect(finalText("keep", [{ from: "x", to: "y" }])).toBe("keep");
    });

    it("caps non-terminating rule sets", () => {
        const frames = [...mod.run({ text: "a", rules: [{ from: "a", to: "aa" }] })];
        checkFrames(frames, false);
        const last = frames[frames.length - 1];
        expect(last?.meta["capped"]).toBe(true);
        expect(String(last?.meta["text"]).length).toBe(501);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        checkFrames(first, true);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
