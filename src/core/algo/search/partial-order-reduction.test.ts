/**
 * partial-order-reduction.test.ts – Companion test for Partial Order Reduction.
 */
import { describe, expect, it } from "vitest";
import mod from "./partial-order-reduction";

function collect(input: unknown) {
    return [...mod.run(input)];
}

interface State {
    pcA: number;
    pcB: number;
    s: number;
}

const initial: State = { pcA: 0, pcB: 0, s: 0 };
const transitions = (state: State): State[] => {
    const next: State[] = [];
    if (state.pcA === 0) next.push({ ...state, pcA: 1 });
    if (state.pcA === 1) next.push({ ...state, pcA: 2, s: 1 });
    if (state.pcB === 0) next.push({ ...state, pcB: 1 });
    if (state.pcB === 1) next.push({ ...state, pcB: 2, s: 2 });
    return next;
};
const key = (state: State) => `${state.pcA}${state.pcB}${state.s}`;

describe("Partial Order Reduction", () => {
    it("preserves every terminal shared value of the full state space", () => {
        const frames = collect(mod.defaultInput);
        const final = frames[frames.length - 1]!;

        const reached = new Map<string, State>([[key(initial), initial]]);
        const queue: State[] = [initial];
        while (queue.length > 0) {
            const state = queue.shift()!;
            for (const next of transitions(state)) {
                if (!reached.has(key(next))) {
                    reached.set(key(next), next);
                    queue.push(next);
                }
            }
        }
        const expected = [
            ...new Set(
                [...reached.values()]
                    .filter((state) => state.pcA === 2 && state.pcB === 2)
                    .map((state) => state.s),
            ),
        ].sort((a, b) => a - b);

        expect(final.meta.terminalShared).toEqual(expected);
        expect(Number(final.meta.pruned)).toBeGreaterThan(0);
        expect(Number(final.meta.visited)).toBeLessThanOrEqual(reached.size);
    });

    it("emits well-formed frames with edges that reference present entities", () => {
        const frames = collect(mod.defaultInput);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber!);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...referenced].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates", () => {
        expect(collect(mod.defaultInput).length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
