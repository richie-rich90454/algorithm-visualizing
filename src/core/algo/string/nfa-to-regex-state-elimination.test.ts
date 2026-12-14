/**
 * nfa-to-regex-state-elimination.test.ts – Language-equivalence oracle,
 * frame shape, line coverage, determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./nfa-to-regex-state-elimination";
import type { VisualFrame } from "@/types";

interface Transition {
    from: number;
    to: number;
    label: string;
}

interface Machine {
    states: number;
    start: number;
    accept: number;
    transitions: Transition[];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: simulate the automaton over literal labels. */
function accepts(machine: Machine, text: string): boolean {
    const queue: Array<[number, number]> = [[machine.start, 0]];
    const seen = new Set<string>();
    while (queue.length > 0) {
        const [state, position] = queue.pop() as [number, number];
        const key = `${state}:${position}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (state === machine.accept && position === text.length) return true;
        for (const transition of machine.transitions) {
            if (transition.from === state && text.startsWith(transition.label, position)) {
                queue.push([transition.to, position + transition.label.length]);
            }
        }
    }
    return false;
}

/** Independent oracle: run the emitted expression through the JS regex engine. */
function regexAccepts(raw: string, text: string): boolean {
    if (raw === "∅") return false;
    return new RegExp(`^(?:${raw})$`).test(text);
}

function allStrings(alphabet: string[], maxLength: number): string[] {
    const result: string[] = [""];
    let frontier = [""];
    for (let length = 0; length < maxLength; length += 1) {
        const next: string[] = [];
        for (const prefix of frontier) {
            for (const ch of alphabet) next.push(prefix + ch);
        }
        result.push(...next);
        frontier = next;
    }
    return result;
}

function compare(machine: Machine, alphabet: string[], maxLength: number): void {
    const frames = collect(machine);
    const last = frames[frames.length - 1];
    const raw = String(last?.meta["rawAnswer"]);
    for (const text of allStrings(alphabet, maxLength)) {
        expect(regexAccepts(raw, text), `${text} via ${raw}`).toBe(accepts(machine, text));
    }
}

describe("NFA to Regex (State Elimination)", () => {
    it("matches the automaton language for the default machine", () => {
        compare(mod.defaultInput as Machine, ["a", "b"], 5);
    });

    it("matches the automaton language when edges merge", () => {
        compare(
            {
                states: 3,
                start: 0,
                accept: 2,
                transitions: [
                    { from: 0, to: 1, label: "a" },
                    { from: 0, to: 1, label: "b" },
                    { from: 1, to: 1, label: "a" },
                    { from: 1, to: 2, label: "c" },
                ],
            },
            ["a", "b", "c"],
            4,
        );
    });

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
