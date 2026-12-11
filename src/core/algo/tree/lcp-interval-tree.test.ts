/**
 * lcp-interval-tree.test.ts - Correctness, frame shape, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./lcp-interval-tree";
import type { VisualFrame } from "@/types";

interface FinalMeta {
    text: string;
    suffixArray: number[];
    lcp: number[];
    lcps: number[];
    lefts: number[];
    rights: number[];
    parents: number[];
}

/** Brute force: every maximal LCP interval, found by scanning all ranges. */
function bruteIntervals(text: string): { keys: string[]; parentPairs: string[] } {
    const n = text.length;
    if (n === 0) {
        return { keys: [], parentPairs: [] };
    }
    const suffixArray = Array.from({ length: n }, (_, index) => index).sort((a, b) => {
        const left = text.slice(a);
        const right = text.slice(b);
        return left < right ? -1 : left > right ? 1 : 0;
    });
    const lcp: number[] = [];
    for (let k = 0; k + 1 < n; k += 1) {
        const i = suffixArray[k] as number;
        const j = suffixArray[k + 1] as number;
        let m = 0;
        while (i + m < n && j + m < n && text[i + m] === text[j + m]) {
            m += 1;
        }
        lcp.push(m);
    }

    const found = new Map<string, { m: number; i: number; j: number }>();
    found.set(`0|0|${n - 1}`, { m: 0, i: 0, j: n - 1 });
    for (let i = 0; i < n; i += 1) {
        let m = Number.POSITIVE_INFINITY;
        for (let j = i + 1; j < n; j += 1) {
            m = Math.min(m, lcp[j - 1] as number);
            if (m <= 0) {
                continue;
            }
            const maximalLeft = i === 0 || (lcp[i - 1] as number) < m;
            const maximalRight = j === n - 1 || (lcp[j] as number) < m;
            if (maximalLeft && maximalRight) {
                found.set(`${m}|${i}|${j}`, { m, i, j });
            }
        }
    }

    const list = [...found.values()];
    const key = (iv: { m: number; i: number; j: number }): string => `${iv.m}|${iv.i}|${iv.j}`;
    const parentOf = (iv: { m: number; i: number; j: number }): string => {
        let best: { m: number; i: number; j: number } | null = null;
        for (const other of list) {
            if (other.m >= iv.m || other.i > iv.i || other.j < iv.j) {
                continue;
            }
            if (best === null || other.m > best.m) {
                best = other;
            }
        }
        return best === null ? "root" : key(best);
    };
    return {
        keys: list.map(key).sort(),
        parentPairs: list
            .map((iv) => `${key(iv)}<-${parentOf(iv)}`)
            .sort(),
    };
}

function moduleView(meta: FinalMeta): { keys: string[]; parentPairs: string[] } {
    const keys = meta.lcps.map((m, index) => `${m}|${meta.lefts[index]}|${meta.rights[index]}`);
    return {
        keys: keys.slice().sort(),
        parentPairs: keys
            .map((k, index) => {
                const p = meta.parents[index] as number;
                return `${k}<-${p === -1 ? "root" : keys[p]}`;
            })
            .sort(),
    };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("LCP Interval Tree", () => {
    it("matches brute force on the default text", () => {
        const input = mod.defaultInput as { text: string };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta as unknown as FinalMeta;
        const expected = bruteIntervals(input.text);
        expect(moduleView(meta)).toEqual(expected);
    });

    it("matches brute force on random strings", () => {
        let seed = 101;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const alphabet = "abc";
        for (let t = 0; t < 40; t += 1) {
            const n = 1 + Math.floor((rand() / 0x80000000) * 8);
            let text = "";
            for (let i = 0; i < n; i += 1) {
                text += alphabet[Math.floor((rand() / 0x80000000) * alphabet.length)];
            }
            const frames = [...mod.run({ text })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta as unknown as FinalMeta;
            expect(moduleView(meta)).toEqual(bruteIntervals(text));
        }
    });

    it("handles the empty string and terminates cleanly", () => {
        const empty = [...mod.run({ text: "" })];
        checkFrames(empty);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
