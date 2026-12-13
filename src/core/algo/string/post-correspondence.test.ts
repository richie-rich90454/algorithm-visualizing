/**
 * post-correspondence.test.ts – Path verification, shortest-solution oracle,
 * frame shape, determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./post-correspondence";

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Pair = [string, string];

/** Verify that a sequence of pair indices really matches top and bottom. */
function verify(pairs: Pair[], path: number[]): boolean {
    let top = "";
    let bottom = "";
    for (const index of path) {
        const pair = pairs[index];
        if (!pair) {
            return false;
        }
        top += pair[0];
        bottom += pair[1];
    }
    return top === bottom;
}

/** Independent oracle: exhaustive depth-limited search for any solution. */
function hasSolutionWithin(pairs: Pair[], maxDepth: number): number[] | null {
    const search = (path: number[], top: string, bottom: string): number[] | null => {
        if (path.length > 0 && top === bottom) {
            return path;
        }
        if (path.length >= maxDepth) {
            return null;
        }
        if (path.length > 0 && !top.startsWith(bottom) && !bottom.startsWith(top)) {
            return null;
        }
        for (let index = 0; index < pairs.length; index += 1) {
            const pair = pairs[index] as Pair;
            const found = search([...path, index], top + pair[0], bottom + pair[1]);
            if (found) {
                return found;
            }
        }
        return null;
    };
    return search([], "", "");
}

describe("Post Correspondence", () => {
    it("returns a verified, shortest solution for the default instance", () => {
        const pairs: Pair[] = [
            ["a", "ab"],
            ["ba", "a"],
            ["ab", "b"],
        ];
        const frames = collect({ pairs });
        const last = frames[frames.length - 1];
        expect(last?.meta["solved"]).toBe(true);
        const path = String(last?.meta["path"] ?? "")
            .split(",")
            .filter((entry) => entry.length > 0)
            .map(Number);
        expect(verify(pairs, path)).toBe(true);
        expect(hasSolutionWithin(pairs, path.length - 1)).toBeNull();
    });

    it("reports no solution within the bound for a one-sided instance", () => {
        const frames = collect({ pairs: [["a", "aa"]], maxStates: 20, maxLength: 12 });
        const last = frames[frames.length - 1];
        expect(last?.meta["solved"]).toBe(false);
    });

    it("yields well-formed, in-range frames with every line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(Array.isArray(frame.entities)).toBe(true);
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
