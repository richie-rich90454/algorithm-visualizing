/**
 * isomorphic-strings.ts – Isomorphic Strings
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two strings are isomorphic when every character of the first can be
 * consistently renamed to a character of the second, and the renaming is a
 * one-to-one correspondence. Scanning left to right, a pair of maps records
 * both directions of every assignment; a conflict in either direction rejects
 * the pair immediately.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – one pass over both strings
 *   Space: O(k) for the two maps, k = number of distinct characters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The index being compared is YELLOW (comparing) in both rows.
 *   - Pairs already matched are BLUE (active).
 *   - A conflicting character is RED (error).
 *   - A successful run turns everything GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Both maps must stay consistent; one direction alone is not enough.
 *   - Strings of different lengths can never be isomorphic.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Build both rows of characters with per-index states.
 *
 * @param s The first string.
 * @param t The second string.
 * @param index The index under inspection.
 * @param sState State for s[index].
 * @param tState State for t[index].
 * @param matched Indices already paired.
 * @param matchedState State used for matched indices.
 * @returns Character entities for both rows.
 */
function makePair(
    s: string,
    t: string,
    index: number,
    sState: EntityState,
    tState: EntityState,
    matched: Set<number>,
    matchedState: EntityState = "active",
): VisualEntity[] {
    const row = (text: string, kind: string, current: EntityState): VisualEntity[] =>
        makeCharacters(text, kind).map((char) => {
            const i = Number(char.metadata["index"]);
            return {
                ...char,
                state: i === index ? current : matched.has(i) ? matchedState : "idle",
            };
        });
    return [...row(s, "s", sState), ...row(t, "t", tState)];
}

/**
 * The isomorphism-check generator.
 *
 * @param input `{ s, t }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { s?: string; t?: string } | null) ?? {};
    const s = typeof task.s === "string" ? task.s : "egg";
    const t = typeof task.t === "string" ? task.t : "add";
    const n = Math.min(s.length, t.length);

    let step = 0;
    const matched = new Set<number>();
    const sToT = new Map<string, string>();
    const tToS = new Map<string, string>();

    const frame = (
        index: number,
        sState: EntityState,
        tState: EntityState,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
        matchedState: EntityState = "active",
    ): VisualFrame => ({
        stepNumber: step,
        entities: makePair(s, t, index, sState, tState, matched, matchedState),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: {
            lengthS: s.length,
            lengthT: t.length,
            sToT: [...sToT.entries()].map(([a, b]) => `${a}->${b}`).join(" "),
            tToS: [...tToS.entries()].map(([a, b]) => `${a}->${b}`).join(" "),
            ...extra,
        },
    });

    yield frame(-1, "idle", "idle", `Are "${s}" and "${t}" isomorphic?`, 0);
    step += 1;

    const equalLength = s.length === t.length;
    yield frame(
        -1,
        equalLength ? "idle" : "error",
        equalLength ? "idle" : "error",
        equalLength
            ? `Lengths agree (${s.length}), so a bijection is possible.`
            : `Lengths differ (${s.length} versus ${t.length}), so no bijection exists.`,
        1,
        equalLength ? {} : { isomorphic: false },
    );
    step += 1;

    if (!equalLength) {
        for (let i = 0; i < Math.max(s.length, t.length); i += 1) {
            matched.add(i);
        }
        yield frame(
            -1,
            "idle",
            "idle",
            "The strings are not isomorphic.",
            6,
            { isomorphic: false },
            "error",
        );
        return;
    }

    for (let i = 0; i < n; i += 1) {
        const a = s[i] as string;
        const b = t[i] as string;

        yield frame(
            i,
            "comparing",
            "comparing",
            `Compare s[${i}] = '${a}' with t[${i}] = '${b}'.`,
            2,
        );
        step += 1;

        const mappedB = sToT.get(a);
        if (mappedB !== undefined && mappedB !== b) {
            yield frame(
                i,
                "error",
                "error",
                `'${a}' already maps to '${mappedB}', not '${b}'.`,
                3,
                {
                    isomorphic: false,
                },
            );
            step += 1;
            for (let k = 0; k < n; k += 1) {
                matched.add(k);
            }
            yield frame(
                -1,
                "idle",
                "idle",
                "The strings are not isomorphic.",
                6,
                { isomorphic: false },
                "error",
            );
            return;
        }
        yield frame(
            i,
            "comparing",
            "comparing",
            mappedB === undefined
                ? `'${a}' has no mapping yet.`
                : `'${a}' consistently maps to '${b}'.`,
            3,
        );
        step += 1;

        const mappedA = tToS.get(b);
        if (mappedA !== undefined && mappedA !== a) {
            yield frame(
                i,
                "error",
                "error",
                `'${b}' already maps to '${mappedA}', not '${a}'.`,
                4,
                {
                    isomorphic: false,
                },
            );
            step += 1;
            for (let k = 0; k < n; k += 1) {
                matched.add(k);
            }
            yield frame(
                -1,
                "idle",
                "idle",
                "The strings are not isomorphic.",
                6,
                { isomorphic: false },
                "error",
            );
            return;
        }
        yield frame(
            i,
            "comparing",
            "comparing",
            mappedA === undefined
                ? `'${b}' has no mapping yet.`
                : `'${b}' consistently maps to '${a}'.`,
            4,
        );
        step += 1;

        if (mappedB === undefined || mappedA === undefined) {
            sToT.set(a, b);
            tToS.set(b, a);
            matched.add(i);
            yield frame(
                i,
                "highlight",
                "highlight",
                `Record the pair '${a}' <-> '${b}' in both maps.`,
                5,
            );
            step += 1;
        }
    }

    for (let i = 0; i < n; i += 1) {
        matched.add(i);
    }
    yield frame(
        -1,
        "idle",
        "idle",
        "No conflict was found: the strings are isomorphic.",
        6,
        {
            isomorphic: true,
        },
        "sorted",
    );
}

/** The Isomorphic Strings module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Renaming letters must be consistent in both directions. If 'e' becomes 'a', then 'a' must become 'e' and nothing else may claim either letter. Two maps enforce exactly that while scanning once.",
        invariants: [
            "Every recorded pair maps one character to exactly one partner.",
            "The two maps are inverses of each other on their domains.",
            "No index is paired until both directions are conflict-free.",
        ],
        correctness:
            "If the strings are isomorphic, the true bijection agrees with every pair, so neither map ever conflicts and the scan completes. If the scan completes, the recorded pairs define a bijection that matches the strings position by position, which is exactly isomorphism. A conflict in either direction witnesses two positions that would need the same character to map to different ones, so rejecting is correct.",
        complexityRationale:
            "Each index performs a constant number of map operations, so the pass is O(n). The maps store at most one entry per distinct character, so space is O(k).",
        uses: [
            "Detecting the same structure under different alphabets",
            "Pattern matching between a pattern and words",
            "Validating substitution-cipher keys",
        ],
        references: [
            "LeetCode, Problem 205: Isomorphic Strings",
            "Sedgewick and Wayne, Algorithms, symbol-table chapters",
        ],
        workedExample:
            'For "egg" and "add": e->a and g->d are recorded at index 0 and 1; at index 2 g already maps to d and d already maps to g, so the strings are isomorphic.',
    },
    id: "isomorphic-strings",
    name: "Isomorphic Strings",
    category: "string",
    complexity: { time: "O(n)", space: "O(k)" },
    defaultInput: { s: "egg", t: "add" },
    visualType: "text",
    run,
    pseudocode: [
        "initialize empty maps from s to t and from t to s",
        "if the lengths differ, the strings are not isomorphic",
        "for each index i",
        "if s[i] already maps to some character, it must equal t[i]",
        "if t[i] already maps to some character, it must equal s[i]",
        "otherwise record the pair s[i] <-> t[i] in both maps",
        "done: no conflict, so the strings are isomorphic",
    ],
};

export default module;
