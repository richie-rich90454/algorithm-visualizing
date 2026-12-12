/**
 * gitignore-pattern-matching.test.ts – Oracle and invariants for .gitignore rules.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import gitignore from "./gitignore-pattern-matching";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

/** Match one path segment against a segment glob, character by character. */
function segmentMatch(pattern: string, segment: string): boolean {
    const memo = new Map<string, boolean>();
    const go = (i: number, j: number): boolean => {
        const key = `${i},${j}`;
        const cached = memo.get(key);
        if (cached !== undefined) return cached;
        let result: boolean;
        if (i === pattern.length) result = j === segment.length;
        else if (pattern[i] === "*") result = go(i + 1, j) || (j < segment.length && go(i, j + 1));
        else if (pattern[i] === "?") result = j < segment.length && go(i + 1, j + 1);
        else result = j < segment.length && pattern[i] === segment[j] && go(i + 1, j + 1);
        memo.set(key, result);
        return result;
    };
    return go(0, 0);
}

/** Match pattern segments against path segments, with ** spanning any run. */
function matchSegments(pattern: string[], path: string[]): boolean {
    if (pattern.length === 0) return true;
    if (pattern[0] === "**") {
        for (let k = 0; k <= path.length; k += 1) {
            if (matchSegments(pattern.slice(1), path.slice(k))) return true;
        }
        return false;
    }
    if (path.length === 0) return false;
    if (!segmentMatch(pattern[0] ?? "", path[0] ?? "")) return false;
    return matchSegments(pattern.slice(1), path.slice(1));
}

/** Independent reference implementation of the last-match-wins rule. */
function oracle(patterns: string[], paths: string[]): string[] {
    return paths.filter((path) => {
        const segments = path.split("/");
        let ignored = false;
        for (const raw of patterns) {
            const negate = raw.startsWith("!");
            const body = negate ? raw.slice(1) : raw;
            const cleaned = body.replace(/^\//, "").replace(/\/$/, "");
            const anchored = body.startsWith("/") || cleaned.includes("/");
            const pattern = cleaned.split("/");
            const starts = anchored ? [0] : segments.map((_, index) => index);
            const hit = starts.some((start) => matchSegments(pattern, segments.slice(start)));
            if (hit) ignored = !negate;
        }
        return ignored;
    });
}

describe(".gitignore Pattern Matching", () => {
    it("matches the independent reference implementation", () => {
        const cases: Array<{ patterns: string[]; paths: string[] }> = [
            {
                patterns: ["*.log", "!important.log", "build/", "/root.txt"],
                paths: [
                    "a.log",
                    "important.log",
                    "build/x",
                    "root.txt",
                    "sub/root.txt",
                    "notes.txt",
                ],
            },
            {
                patterns: ["logs/**/*.txt"],
                paths: ["logs/a.txt", "logs/x/b.txt", "other/a.txt"],
            },
            {
                patterns: ["*.tmp", "!keep.tmp", "keep.tmp"],
                paths: ["keep.tmp", "other.tmp"],
            },
            {
                patterns: ["/docs", "docs/*.md", "!docs/index.md"],
                paths: ["docs", "docs/a.md", "docs/index.md", "sub/docs/a.md"],
            },
            { patterns: [], paths: ["a", "b/c"] },
        ];
        for (const { patterns, paths } of cases) {
            const frames = collect(gitignore.run({ patterns, paths }));
            const last = frames[frames.length - 1];
            expect(last?.meta["ignored"]).toEqual(oracle(patterns, paths));
        }
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(gitignore.run(gitignore.defaultInput));
        const lineCount = gitignore.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("grid");
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("never throws on unusual patterns", () => {
        for (const patterns of [["["], ["**"], ["!"], ["/"], [""], ["a?b"], ["!**/x"]]) {
            const frames = collect(gitignore.run({ patterns, paths: ["a/b", "", "x"] }));
            expect(frames.length).toBeGreaterThan(0);
        }
    });

    it("is deterministic", () => {
        const first = collect(gitignore.run(gitignore.defaultInput));
        const second = collect(gitignore.run(gitignore.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
