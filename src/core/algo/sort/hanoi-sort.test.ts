/**
 * hanoi-sort.test.ts – Independent breadth-first oracle, move replay, frame
 * shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import hanoiSort from "./hanoi-sort";
import type { VisualFrame } from "@/types";

/** Brute-force breadth-first search over the same legal-move state space. */
function oracle(discs: number[]): number {
    const sizes = discs;
    const key = (stacks: number[][]): string => stacks.map((stack) => stack.join(".")).join("|");
    const isGoal = (stacks: number[][]): boolean => {
        const occupied = stacks.filter((stack) => stack.length > 0);
        if (occupied.length !== 1) {
            return false;
        }
        const stack = occupied[0] as number[];
        for (let i = 0; i + 1 < stack.length; i += 1) {
            if ((sizes[stack[i] as number] ?? 0) < (sizes[stack[i + 1] as number] ?? 0)) {
                return false;
            }
        }
        return true;
    };

    const start = [discs.map((_, index) => index), [], []];
    const queue: Array<{ stacks: number[][]; depth: number }> = [{ stacks: start, depth: 0 }];
    const seen = new Set<string>([key(start)]);
    let head = 0;

    while (head < queue.length) {
        const { stacks, depth } = queue[head] as { stacks: number[][]; depth: number };
        head += 1;
        if (isGoal(stacks)) {
            return depth;
        }
        for (let from = 0; from < 3; from += 1) {
            for (let to = 0; to < 3; to += 1) {
                const source = stacks[from] as number[];
                if (from === to || source.length === 0) {
                    continue;
                }
                const disc = source[source.length - 1] as number;
                const destination = stacks[to] as number[];
                const top =
                    destination.length > 0 ? destination[destination.length - 1] : undefined;
                if (top !== undefined && (sizes[top] ?? 0) < (sizes[disc] ?? 0)) {
                    continue;
                }
                const child = stacks.map((stack) => [...stack]);
                (child[from] as number[]).pop();
                (child[to] as number[]).push(disc);
                const childKey = key(child);
                if (!seen.has(childKey)) {
                    seen.add(childKey);
                    queue.push({ stacks: child, depth: depth + 1 });
                }
            }
        }
    }
    return -1;
}

/** Replay the recorded move sequence, checking every move is legal. */
function replay(discs: number[], moves: string[]): number[][] {
    const stacks: number[][] = [discs.map((_, index) => index), [], []];
    for (const move of moves) {
        const [fromName, toName] = move.split("→");
        const from = "ABC".indexOf(fromName ?? "");
        const to = "ABC".indexOf(toName ?? "");
        expect(from).toBeGreaterThanOrEqual(0);
        expect(to).toBeGreaterThanOrEqual(0);
        const source = stacks[from] as number[];
        expect(source.length).toBeGreaterThan(0);
        const disc = source[source.length - 1] as number;
        const destination = stacks[to] as number[];
        const top = destination.length > 0 ? destination[destination.length - 1] : undefined;
        if (top !== undefined) {
            expect(discs[top] as number).toBeGreaterThanOrEqual(discs[disc] as number);
        }
        source.pop();
        destination.push(disc);
    }
    return stacks;
}

function checkFrames(frames: VisualFrame[], discs: number[]): void {
    const code = hanoiSort.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(discs.length * 3);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        expect(frame.meta["discs"]).toBe(discs.length);
        for (const entity of frame.entities) {
            expect(entity.type).toBe("cell");
            expect(entity.metadata["peg"]).toBeGreaterThanOrEqual(0);
            expect(entity.metadata["peg"]).toBeLessThan(3);
            expect(entity.metadata["row"]).toBeGreaterThanOrEqual(0);
            expect(entity.metadata["row"]).toBeLessThan(discs.length);
        }
    });
}

describe("Hanoi Sort", () => {
    const cases: number[][] = [
        [3, 1, 4, 2],
        [1, 2, 3],
        [5, 4, 3, 2, 1],
        [2, 2, 1],
    ];

    it("matches the independent breadth-first oracle", () => {
        for (const discs of cases) {
            const frames = [...hanoiSort.run({ discs })];
            checkFrames(frames, discs);
            const final = frames[frames.length - 1] as VisualFrame;
            const expected = oracle(discs);
            expect(Number(final.meta["moves"])).toBe(expected);
            expect((final.meta["path"] as string[]).length).toBe(expected);
        }
    });

    it("replays the recorded moves into a single sorted peg", () => {
        for (const discs of cases) {
            const frames = [...hanoiSort.run({ discs })];
            const final = frames[frames.length - 1] as VisualFrame;
            const stacks = replay(discs, final.meta["path"] as string[]);
            const occupied = stacks.filter((stack) => stack.length > 0);
            expect(occupied.length).toBe(1);
            const stack = occupied[0] as number[];
            expect(stack.length).toBe(discs.length);
            for (let i = 0; i + 1 < stack.length; i += 1) {
                expect(discs[stack[i] as number] as number).toBeGreaterThanOrEqual(
                    discs[stack[i + 1] as number] as number,
                );
            }
        }
    });

    it("references every pseudocode line at least once", () => {
        const frames = [...hanoiSort.run(hanoiSort.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (hanoiSort.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...hanoiSort.run({ discs: [3, 1, 4, 2] })];
        const second = [...hanoiSort.run({ discs: [3, 1, 4, 2] })];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = hanoiSort.run(hanoiSort.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
