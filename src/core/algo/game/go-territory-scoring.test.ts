/**
 * go-territory-scoring.test.ts - Independent union-find scorer, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./go-territory-scoring";
import type { VisualFrame } from "@/types";

interface Score {
    black: number;
    white: number;
    blackTerritory: number;
    whiteTerritory: number;
}

/** Independent scorer: union-find over empty points, then border colors per root. */
function reference(board: string[], komi: number): Score {
    const n = board.length;
    const parent = Array.from({ length: n * n }, (_, i) => i);
    const find = (x: number): number => {
        let root = x;
        while (parent[root] !== root) root = parent[root]!;
        while (parent[x] !== root) {
            const next = parent[x]!;
            parent[x] = root;
            x = next;
        }
        return root;
    };
    const union = (a: number, b: number): void => {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) parent[ra] = rb;
    };

    let black = 0;
    let white = 0;
    for (let r = 0; r < n; r += 1) {
        for (let c = 0; c < n; c += 1) {
            const ch = board[r]![c];
            if (ch === "B") black += 1;
            else if (ch === "W") white += 1;
            else {
                if (r + 1 < n && board[r + 1]![c] === ".") union(r * n + c, (r + 1) * n + c);
                if (c + 1 < n && board[r]![c + 1] === ".") union(r * n + c, r * n + c + 1);
            }
        }
    }

    const colors = new Map<number, Set<string>>();
    const counts = new Map<number, number>();
    for (let r = 0; r < n; r += 1) {
        for (let c = 0; c < n; c += 1) {
            if (board[r]![c] !== ".") continue;
            const root = find(r * n + c);
            counts.set(root, (counts.get(root) ?? 0) + 1);
            const set = colors.get(root) ?? new Set<string>();
            for (const [dr, dc] of [
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1],
            ] as const) {
                const nr = r + dr;
                const nc = c + dc;
                if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
                const neighbor = board[nr]![nc];
                if (neighbor === "B" || neighbor === "W") set.add(neighbor);
            }
            colors.set(root, set);
        }
    }

    let blackTerritory = 0;
    let whiteTerritory = 0;
    for (const [root, set] of colors) {
        if (set.size !== 1) continue;
        const size = counts.get(root) ?? 0;
        if (set.has("B")) blackTerritory += size;
        else whiteTerritory += size;
    }
    return {
        black: black + blackTerritory,
        white: white + whiteTerritory + komi,
        blackTerritory,
        whiteTerritory,
    };
}

function checkFrames(frames: VisualFrame[], size: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(size * size);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const ids = new Set(frame.entities.map((e) => e.id));
        expect(ids.size).toBe(frame.entities.length);
    });
}

describe("go-territory-scoring", () => {
    it("matches the independent union-find scorer on the default position", () => {
        const input = mod.defaultInput as { board: string[]; komi: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.board.length);
        const expected = reference(input.board, input.komi);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["blackScore"]).toBe(expected.black);
        expect(final?.["whiteScore"]).toBe(expected.white);
        expect(final?.["blackTerritory"]).toBe(expected.blackTerritory);
        expect(final?.["whiteTerritory"]).toBe(expected.whiteTerritory);
    });

    it("scores a board with no neutral region and one with no territory", () => {
        const cases: Array<{ board: string[]; komi: number }> = [
            { board: ["BBBB", "B..B", "B..B", "BBBB"], komi: 0 },
            { board: ["B.W.", "....", "W.B.", "...."], komi: 2.5 },
            { board: ["....", "....", "....", "...."], komi: 7 },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames, testCase.board.length);
            const expected = reference(testCase.board, testCase.komi);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["blackScore"]).toBe(expected.black);
            expect(final?.["whiteScore"]).toBe(expected.white);
        }
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
            (mod.pseudocode ?? []).map((_, index) => index),
        );
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
