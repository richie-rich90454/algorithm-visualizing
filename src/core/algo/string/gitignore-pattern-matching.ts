/**
 * gitignore-pattern-matching.ts – .gitignore Pattern Matching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every path is tested against the patterns in order, and the last pattern
 * that matches decides the outcome. A leading '!' re-includes a path, a
 * leading '/' anchors the pattern at the repository root, a trailing '/'
 * targets a directory, and '*' and '?' are wildcards that never cross a
 * slash. A pattern without a slash matches at any depth.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(paths * patterns * path length)
 *   Space: O(paths) for the decisions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are paths and columns are patterns.
 *   - A cell shows Y when that pattern matches the path, '.' otherwise.
 *   - The last column shows the current decision: IGN or keep.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Order matters: a later pattern always overrides an earlier one.
 *   - A negated pattern only re-includes what an earlier pattern excluded.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Build one grid cell. */
function cell(row: number, col: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

/** Translate one glob pattern into a regular expression over a path. */
function patternToRegExp(pattern: string, anchored: boolean): RegExp {
    let source = "";
    for (let i = 0; i < pattern.length; i += 1) {
        const ch = pattern[i] ?? "";
        if (ch === "*") {
            if (pattern[i + 1] === "*") {
                i += 1;
                if (pattern[i + 1] === "/") {
                    i += 1;
                    source += "(?:.*/)?";
                } else {
                    source += ".*";
                }
            } else {
                source += "[^/]*";
            }
        } else if (ch === "?") {
            source += "[^/]";
        } else if ("\\^$.|+()[]{}".includes(ch)) {
            source += `\\${ch}`;
        } else {
            source += ch;
        }
    }
    return new RegExp(`${anchored ? "^" : "(?:^|/)"}${source}(?:$|/)`);
}

/** Test one raw .gitignore pattern against a path. */
function matches(raw: string, path: string): boolean {
    const body = raw.startsWith("!") ? raw.slice(1) : raw;
    const cleaned = body.replace(/^\//, "").replace(/\/$/, "");
    const anchored = body.startsWith("/") || cleaned.includes("/");
    return patternToRegExp(cleaned, anchored).test(path);
}

/**
 * The .gitignore matcher generator.
 *
 * @param input `{ patterns, paths }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { patterns?: string[]; paths?: string[] } | null) ?? {};
    const patterns =
        Array.isArray(task.patterns) && task.patterns.length > 0
            ? task.patterns.map((pattern) => String(pattern))
            : ["*.log", "!important.log", "build/", "/root.txt"];
    const paths =
        Array.isArray(task.paths) && task.paths.length > 0
            ? task.paths.map((path) => String(path))
            : ["a.log", "important.log", "build/x", "root.txt", "sub/root.txt", "notes.txt"];

    const results = paths.map(() => false);
    const matrix = paths.map(() => patterns.map(() => false));
    let step = 0;

    const frame = (
        row: number,
        col: number,
        description: string,
        codeLineNumber: number,
        done = false,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        paths.forEach((_, r) => {
            patterns.forEach((_, c) => {
                let state: EntityState = "idle";
                if (done) state = "visited";
                else if (r === row && c === col) state = "comparing";
                else if (r < row || (r === row && c < col)) state = "visited";
                entities.push(cell(r, c, matrix[r]?.[c] ? "Y" : ".", state));
            });
            const resultState: EntityState = done
                ? "sorted"
                : r === row
                  ? "active"
                  : r < row
                    ? "sorted"
                    : "idle";
            entities.push(cell(r, patterns.length, results[r] ? "IGN" : "keep", resultState));
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                path: row >= 0 ? (paths[row] ?? "") : "",
                pattern: col >= 0 && col < patterns.length ? (patterns[col] ?? "") : "",
                ignored: paths.filter((_, index) => results[index]),
            },
        };
    };

    yield frame(-1, -1, "Start with every path marked as not ignored.", 0);

    for (let r = 0; r < paths.length; r += 1) {
        const path = paths[r] ?? "";
        let ignored = false;
        results[r] = false;
        yield frame(r, -1, `Take the next path "${path}".`, 1);

        for (let c = 0; c < patterns.length; c += 1) {
            const raw = patterns[c] ?? "";
            const negate = raw.startsWith("!");
            if (negate) yield frame(r, c, `"${raw}" starts with '!', so it negates.`, 2);
            const body = negate ? raw.slice(1) : raw;
            if (body.startsWith("/")) yield frame(r, c, `"${raw}" is anchored at the root.`, 3);
            if (body.endsWith("/"))
                yield frame(r, c, `"${raw}" ends with '/', so it targets a directory.`, 4);

            const hit = matches(raw, path);
            const matrixRow = matrix[r];
            if (matrixRow) matrixRow[c] = hit;
            yield frame(r, c, `Translate "${raw}" into a matcher and test "${path}".`, 5);
            if (hit) {
                ignored = !negate;
                results[r] = ignored;
                yield frame(
                    r,
                    c,
                    `"${path}" matches "${raw}", so it is ${ignored ? "ignored" : "kept"}.`,
                    6,
                );
            }
        }

        results[r] = ignored;
        yield frame(r, patterns.length, `Finished "${path}": ${ignored ? "ignored" : "kept"}.`, 7);
    }

    yield frame(
        -1,
        -1,
        `Done: ${results.filter(Boolean).length} of ${paths.length} path(s) ignored.`,
        8,
        true,
    );
}

/** The .gitignore matcher module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A .gitignore file is an ordered rule list, not a set. Each rule can include or exclude a path, and the last rule that matches wins. Wildcards are shell-style and never cross a slash, which is why a pattern without a slash can match at any depth.",
        invariants: [
            "After processing pattern k, the decision for a path equals the effect of the last matching pattern among the first k.",
            "A path with no matching pattern stays not ignored.",
            "A negated pattern can only change a decision that an earlier pattern made.",
        ],
        correctness:
            "The algorithm applies the rules in file order and overwrites the decision on every match, which is exactly the last-match-wins semantics of .gitignore. The pattern translation preserves the meaning of '*', '?', '**', anchoring, and directory suffixes, so a path matches the regular expression if and only if it matches the glob. Folding over all patterns therefore produces the documented decision.",
        complexityRationale:
            "Each of the P paths is tested against each of the K patterns, and a test walks the path once, giving O(P * K * L) time for path length L. The decisions and the match matrix need O(P * K) space.",
        uses: [
            "Previewing which files a repository would ignore",
            "Debugging why a file is or is not tracked",
            "Implementing ignore rules in build and sync tools",
        ],
        references: [
            "Git documentation, gitignore(5)",
            "Ruby File.fnmatch documentation for shell wildcard semantics",
        ],
        workedExample:
            "With *.log, !important.log, build/, and /root.txt, the file important.log matches the first rule but is re-included by the second, while sub/root.txt escapes /root.txt because that pattern is anchored at the root.",
    },
    id: "gitignore-pattern-matching",
    name: ".gitignore Pattern Matching",
    category: "string",
    complexity: { time: "O(paths * patterns * path length)", space: "O(paths * patterns)" },
    defaultInput: {
        patterns: ["*.log", "!important.log", "build/", "/root.txt"],
        paths: ["a.log", "important.log", "build/x", "root.txt", "sub/root.txt", "notes.txt"],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with every path marked as not ignored",
        "take the next path",
        "if the pattern starts with '!', remember that it negates",
        "strip a leading '/' so the pattern is anchored at the root",
        "if the pattern ends with '/', match directories only",
        "translate '*' and '?' wildcards into a matcher",
        "if the pattern matches, set the path to ignored or not ignored",
        "move to the next pattern or path",
        "done: return the ignored paths",
    ],
};

export default module;
