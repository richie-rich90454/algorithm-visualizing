/**
 * rpni-regular-inference.test.ts – Accept/reject oracle over the inferred DFA,
 * frame shape, line coverage, determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./rpni-regular-inference";
import type { VisualFrame } from "@/types";

interface Samples {
    positives: string[];
    negatives: string[];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Read the final DFA out of the last frame's metadata. */
function finalDfa(frames: VisualFrame[]): { transitions: Map<string, Map<string, number>>; accepting: Set<number> } {
    const last = frames[frames.length - 1];
    const accepting = new Set(
        String(last?.meta["dfaAccepting"] ?? "")
            .split(",")
            .filter((text) => text.length > 0)
            .map(Number),
    );
    const transitions = new Map<string, Map<string, number>>();
    const raw = String(last?.meta["dfaTransitions"] ?? "");
    for (const entry of raw.split(";").filter((text) => text.length > 0)) {
        const [fromText, ch, toText] = entry.split(">");
        const from = Number(fromText);
        const to = Number(toText);
        const row = transitions.get(String(from)) ?? new Map<string, number>();
        expect(row.has(ch as string), `${fromText} on ${ch}`).toBe(false);
        row.set(ch as string, to);
        transitions.set(String(from), row);
    }
    return { transitions, accepting };
}

function runDfa(dfa: ReturnType<typeof finalDfa>, text: string): boolean {
    let state = 0;
    for (const ch of text) {
        const next = dfa.transitions.get(String(state))?.get(ch);
        if (next === undefined) return false;
        state = next;
    }
    return dfa.accepting.has(state);
}

describe("RPNI Regular Inference", () => {
    const cases: Samples[] = [
        { positives: ["ab", "abb", "aab"], negatives: ["", "abbb", "ba"] },
        { positives: ["", "ab", "abab", "ababab"], negatives: ["a", "b", "aba", "ba"] },
        { positives: ["a", "aa", "aba", "ba"], negatives: ["", "b", "ab", "bb"] },
    ];

    for (const samples of cases) {
        it(`is consistent with positives and negatives for ${samples.positives.join(",")}`, () => {
            const frames = collect(samples);
            const dfa = finalDfa(frames);
            for (const word of samples.positives) expect(runDfa(dfa, word), `accept ${word}`).toBe(true);
            for (const word of samples.negatives) expect(runDfa(dfa, word), `reject ${word}`).toBe(false);
        });
    }

    it("yields well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
            for (const edge of frame.edges) {
                expect(ids).toContain(edge.sourceId);
                expect(ids).toContain(edge.targetId);
            }
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
