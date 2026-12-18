/**
 * k-induction.test.ts – Cross-checks proofs against breadth-first reachability
 * and validates any reported counterexample.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./k-induction";

interface InductionInput {
    states: number[];
    initial: number[];
    transitions: Array<[number, number]>;
    bad: number[];
    k: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function reachable(input: InductionInput): number[] | null {
    const successors = new Map<number, number[]>();
    for (const state of input.states) successors.set(state, []);
    for (const [from, to] of input.transitions) {
        const list = successors.get(from);
        if (list && !list.includes(to)) list.push(to);
    }
    const bad = new Set(input.bad);
    const queue: number[][] = input.initial.map((state) => [state]);
    const seen = new Set(input.initial);
    while (queue.length > 0) {
        const path = queue.shift() as number[];
        const last = path[path.length - 1] as number;
        if (bad.has(last)) return path;
        for (const next of successors.get(last) ?? []) {
            if (seen.has(next)) continue;
            seen.add(next);
            queue.push([...path, next]);
        }
    }
    return null;
}

function validPath(input: InductionInput, path: number[]): boolean {
    if (path.length === 0) return false;
    if (!input.initial.includes(path[0] as number)) return false;
    if (!input.bad.includes(path[path.length - 1] as number)) return false;
    for (let index = 1; index < path.length; index += 1) {
        const edge = input.transitions.some(
            ([from, to]) => from === path[index - 1] && to === path[index],
        );
        if (!edge) return false;
    }
    return true;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.edges).toEqual([]);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const entity of frame.entities) {
            expect(entity.type).toBe("node");
            const parent = String(entity.metadata["parentId"]);
            if (parent !== "root") expect(ids.has(`node-${parent}`)).toBe(true);
        }
    });
}

describe("k-Induction", () => {
    it("proves the default property and agrees with reachability", () => {
        const input = mod.defaultInput as InductionInput;
        const frames = collect(input);
        checkFrames(frames);
        const last = frames[frames.length - 1] as VisualFrame;
        expect(Boolean(last.meta["proven"])).toBe(true);
        expect(reachable(input)).toBe(null);
    });

    it("never proves a property that is actually violated", () => {
        const cases: InductionInput[] = [
            {
                states: [0, 1, 2, 3, 4, 5, 6, 7],
                initial: [0],
                transitions: [
                    [0, 1],
                    [0, 2],
                    [1, 3],
                    [2, 3],
                    [3, 4],
                    [4, 5],
                    [5, 1],
                    [5, 6],
                    [6, 7],
                ],
                bad: [7],
                k: 6,
            },
            { states: [0, 1], initial: [0], transitions: [[0, 1]], bad: [1], k: 1 },
            {
                states: [0, 1, 2],
                initial: [0],
                transitions: [
                    [0, 1],
                    [1, 2],
                    [2, 2],
                ],
                bad: [2],
                k: 2,
            },
            { states: [0, 1], initial: [0], transitions: [[0, 1]], bad: [0], k: 1 },
        ];
        for (const input of cases) {
            const frames = collect(input);
            checkFrames(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            const proven = Boolean(last.meta["proven"]);
            const witness = reachable(input);
            if (proven) expect(witness).toBe(null);
            if (witness !== null && witness.length - 1 <= input.k) {
                expect(proven).toBe(false);
                expect(validPath(input, last.meta["counterexample"] as number[])).toBe(true);
            }
        }
    });

    it("reports a reachable violation at the exact depth", () => {
        const input: InductionInput = {
            states: [0, 1, 2, 3, 4, 5, 6, 7],
            initial: [0],
            transitions: [
                [0, 1],
                [0, 2],
                [1, 3],
                [2, 3],
                [3, 4],
                [4, 5],
                [5, 1],
                [5, 6],
                [6, 7],
            ],
            bad: [7],
            k: 6,
        };
        const frames = collect(input);
        const last = frames[frames.length - 1] as VisualFrame;
        expect(Boolean(last.meta["proven"])).toBe(false);
        const path = last.meta["counterexample"] as number[];
        expect(validPath(input, path)).toBe(true);
        expect(path.length - 1).toBeLessThanOrEqual(6);
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set(
            collect(mod.defaultInput).map((frame) => frame.codeLineNumber as number),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const a = collect(mod.defaultInput).map((frame) => frame.description);
        const b = collect(mod.defaultInput).map((frame) => frame.description);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
