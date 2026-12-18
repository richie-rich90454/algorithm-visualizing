/**
 * tree-hackenbush-nim-value.ts - Green Hackenbush on a Rooted Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A rooted tree stands on the ground at its root. A move cuts one edge, and
 * everything that is no longer connected to the ground disappears. The normal
 * play convention (the player with no move loses) makes this an impartial
 * game, so its value is the Sprague-Grundy number: the mex of the values of
 * every position reachable in one cut.
 *
 * A position is a downward-closed set of vertices containing the root. The
 * module solves each position recursively, memoizes by that vertex set, and
 * returns the value of the full tree. A stalk of n edges has value n, a star
 * with k leaves has value k mod 2, and a root with two legs of lengths a and b
 * has value a xor b.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S * V * E) where S is the number of reachable positions, S <= 2^(V-1)
 *   Space: O(S * V) for the memo table and the recursion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The position being solved is BLUE (visited).
 *   - The edge being cut is YELLOW (comparing); the removed subtree is ORANGE
 *     (unvisited).
 *   - An option with a known value is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The value is always a nonnegative integer.
 *   - Every option value is distinct from the mex by construction.
 *   - The full tree's value is the only number reported at the end.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface HackenbushInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
}

const DEFAULT_PARENT_MAP: Record<string, string | null> = {
    B: "A",
    C: "A",
    D: "B",
    E: "B",
    F: "C",
};
const DEFAULT_IDS = ["A", "B", "C", "D", "E", "F"];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HackenbushInput | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(task.parentMap ?? DEFAULT_PARENT_MAP),
    );
    const ids = task.ids ?? DEFAULT_IDS;
    const idSet = new Set(ids);
    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    const root =
        ids.find((id) => {
            const parent = parentMap.get(id) ?? null;
            return parent === null || !idSet.has(parent);
        }) ??
        ids[0] ??
        "";
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent && idSet.has(parent)) children.get(parent)?.push(id);
    }

    const descendants = new Map<string, string[]>();
    const collecting = new Set<string>();
    const collect = (vertex: string): string[] => {
        if (collecting.has(vertex)) return [];
        collecting.add(vertex);
        const result: string[] = [];
        for (const child of children.get(vertex) ?? []) {
            result.push(child, ...collect(child));
        }
        collecting.delete(vertex);
        descendants.set(vertex, result);
        return result;
    };
    if (root) collect(root);

    let step = 0;
    let active: string | null = null;
    let removed: string[] = [];
    let currentState = new Set<string>(ids);
    let lastValue = 0;

    const snap = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
        final = false,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => {
            let state: EntityState;
            if (final) state = "sorted";
            else if (node.label === active) state = "comparing";
            else if (removed.includes(node.label)) state = "unvisited";
            else if (currentState.has(node.label)) state = "visited";
            else state = "idle";
            return { ...node, state };
        }),
        edges: edges.map((edge) => {
            const child = edge.targetId.replace(/^node-/, "");
            const parent = edge.sourceId.replace(/^node-/, "");
            const inState = currentState.has(child) && currentState.has(parent);
            const cut = active === child;
            return {
                ...edge,
                state: cut
                    ? ("comparing" as const)
                    : inState
                      ? ("path" as const)
                      : ("idle" as const),
            };
        }),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta: {
            root,
            remaining: [...currentState].sort().join(","),
            value: lastValue,
            ...extra,
        },
    });

    yield snap(`Read the rooted tree with ground at ${root}.`, 0);

    const memo = new Map<string, number>();
    const keyOf = (state: Set<string>): string => [...state].sort().join(",");

    function* solve(state: Set<string>): Generator<VisualFrame, number, unknown> {
        const key = keyOf(state);
        const cached = memo.get(key);
        if (cached !== undefined) {
            currentState = state;
            active = null;
            removed = ids.filter((id) => !state.has(id));
            lastValue = cached;
            yield snap(`Position {${key}} is memoized with value ${cached}.`, 5, { memo: true });
            return cached;
        }

        currentState = state;
        removed = ids.filter((id) => !state.has(id));
        active = null;
        yield snap(`Solve position {${key}}: list every legal cut.`, 1);

        const optionValues: number[] = [];
        const ordered = [...state].sort();
        for (const vertex of ordered) {
            if (vertex === root) continue;
            const gone = new Set((descendants.get(vertex) ?? []).filter((id) => state.has(id)));
            gone.add(vertex);
            const next = new Set(state);
            for (const id of gone) next.delete(id);
            active = vertex;
            removed = ids.filter((id) => !next.has(id));
            currentState = state;
            yield snap(
                `Cut ${parentMap.get(vertex) ?? root}-${vertex}: remove {${[...gone].sort().join(",")}}.`,
                2,
                { cut: vertex, removedCount: gone.size },
            );
            currentState = next;
            const value = yield* solve(next);
            optionValues.push(value);
            currentState = state;
            active = vertex;
            removed = ids.filter((id) => !state.has(id));
            lastValue = value;
            yield snap(`That cut leaves a position of value ${value}.`, 3, {
                option: vertex,
                optionValue: value,
            });
        }

        const seen = new Set(optionValues);
        let mex = 0;
        while (seen.has(mex)) mex += 1;
        memo.set(key, mex);
        currentState = state;
        active = null;
        removed = ids.filter((id) => !state.has(id));
        lastValue = mex;
        yield snap(
            `Options {${[...new Set(optionValues)].sort((a, b) => a - b).join(",")}}: mex is ${mex}.`,
            4,
            { mex, options: [...optionValues] },
        );
        yield snap(`Memoize position {${key}} with value ${mex}.`, 5, { memo: false, stored: mex });
        return mex;
    }

    const full = new Set(ids);
    lastValue = yield* solve(full);
    currentState = full;
    active = null;
    removed = [];
    yield snap(`The green Hackenbush value of the tree is ${lastValue}.`, 6, {}, true);
}

const module: AlgorithmModule = {
    id: "tree-hackenbush-nim-value",
    name: "Green Hackenbush on a Tree",
    category: "tree",
    complexity: { time: "O(S * V * E), S <= 2^(V-1)", space: "O(S * V)" },
    defaultInput: { parentMap: DEFAULT_PARENT_MAP, ids: DEFAULT_IDS },
    visualType: "tree",
    run,
    pseudocode: [
        "read the rooted tree and put the ground at the root",
        "for a position, list every edge whose cut is a legal move",
        "cutting an edge removes the whole subtree above it",
        "recursively compute the value of each resulting position",
        "the value is the mex of the option values",
        "memoize each position by its remaining vertex set",
        "return the value of the full tree",
    ],
    education: {
        intuition:
            "Cutting an edge deletes everything above it, so the game is played on nested subtrees. Each position is a set of vertices closed under taking parents. A position's value is the smallest nonnegative integer not attained by any one-cut option, the Sprague-Grundy mex rule, and memoizing positions avoids solving the same shape twice.",
        invariants: [
            "Every reachable position contains the root and is closed under parents.",
            "The value of a position is the mex of its option values.",
            "A memoized value is always the exact value of that vertex set.",
        ],
        correctness:
            "Green Hackenbush is an impartial normal-play game, so the Sprague-Grundy theorem assigns each position the mex of its options' values and the value determines the winner: zero is a loss for the player to move. The recursion enumerates exactly the positions reachable by one cut and computes the mex exactly. Memoization returns a stored value only for an identical remaining vertex set, so it cannot change any result.",
        complexityRationale:
            "There are at most 2^(V-1) downward-closed vertex sets containing the root. Each is solved once, and solving one lists at most V cuts and copies at most V vertices per cut, so the total is O(S * V * E) with S positions. The memo table stores one integer per position and the recursion holds O(V) frames.",
        uses: [
            "Teaching the Sprague-Grundy theorem on a tree-shaped game",
            "Computing winning moves for impartial tree games",
            "A combinatorial model for network dismantling problems",
        ],
        references: [
            "J. H. Conway, On Numbers and Games, Academic Press, 1976",
            "E. R. Berlekamp, J. H. Conway, and R. K. Guy, Winning Ways for Your Mathematical Plays, Volume 1, 2001",
        ],
        workedExample:
            "For a root with two leaf children, the only cuts leave a single edge of value 1, so the mex of {1} is 0 and the position is a loss. For a root with three leaves, a cut leaves the two-leaf position of value 0, so the mex of {0} is 1 and the first player wins by cutting one leaf. A stalk of three edges has options of values 0, 1, and 2, so its value is 3.",
    },
};

export default module;
