/**
 * combinatorial-game-canonical-form.ts - Canonical form of a short partizan game
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A short game is written G = { L1, L2, ... | R1, R2, ... }, where each option
 * is again a short game and the empty set is written { | } = 0. Two games are
 * equivalent when each is at least as good as the other, where
 *
 *   G <= H  iff  no left option G^L satisfies G^L >= H
 *           and  no right option H^R satisfies H^R <= G.
 *
 * Every game has a unique canonical form obtained by repeatedly:
 *   1. removing dominated options: a left option is dropped when another left
 *      option is at least as large, and a right option is dropped when another
 *      right option is at least as small;
 *   2. bypassing reversible options: if a left option x has a right option
 *      x^R <= G, replace x by the left options of x^R (and symmetrically for a
 *      right option x with a left option x^L >= G).
 *
 * The module records every pass and every replacement as a frame.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N^2) order tests on a game of N option nodes, each test recursive
 *   Space: O(N^2) memoized order and canonical-form entries
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The input game graph is drawn with L and R option edges.
 *   - The option under test is YELLOW (comparing).
 *   - A removed option is RED (error) and a dominating or bypassing option is
 *     GREEN (sorted).
 *   - The final frame draws the canonical game with GREEN nodes.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The canonical form is equivalent to the input game.
 *   - No canonical game has a dominated or reversible option.
 *   - Numbers are totally ordered, but general games such as * are not.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Game {
    L: Game[];
    R: Game[];
}

interface GameNodeSpec {
    id: string;
    left: string[];
    right: string[];
}

type TraceEvent =
    | { kind: "recurse"; game: string }
    | { kind: "domination-pass"; game: string }
    | { kind: "dominated"; side: "L" | "R"; removed: string; by: string }
    | { kind: "reversible-test"; side: "L" | "R"; option: string; through: string }
    | {
          kind: "reversible-replace";
          side: "L" | "R";
          option: string;
          through: string;
          replacements: string[];
      }
    | { kind: "stable"; game: string };

const keyCache = new WeakMap<Game, string>();

function key(g: Game): string {
    const cached = keyCache.get(g);
    if (cached !== undefined) return cached;
    const left = g.L.map(key).sort().join(",");
    const right = g.R.map(key).sort().join(",");
    const k = `{${left}|${right}}`;
    keyCache.set(g, k);
    return k;
}

function dedupe(list: Game[]): Game[] {
    const seen = new Set<string>();
    const out: Game[] = [];
    for (const g of list) {
        const k = key(g);
        if (!seen.has(k)) {
            seen.add(k);
            out.push(g);
        }
    }
    return out;
}

function toMeta(g: Game): MetaValue {
    return { left: g.L.map(toMeta), right: g.R.map(toMeta) };
}

function shortKey(g: Game, limit = 18): string {
    const k = key(g);
    return k.length <= limit ? k : `${k.slice(0, limit - 1)}...`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            nodes?: GameNodeSpec[];
            root?: string;
        } | null) ?? {};
    const specs: GameNodeSpec[] = task.nodes ?? [
        { id: "z", left: [], right: [] },
        { id: "neg1", left: [], right: ["z"] },
        { id: "pos1", left: ["z"], right: [] },
        { id: "root", left: ["neg1"], right: ["pos1"] },
    ];
    const rootId = task.root ?? specs[specs.length - 1]?.id ?? "root";

    const specById = new Map(specs.map((spec) => [spec.id, spec]));
    const buildMemo = new Map<string, Game>();
    const build = (id: string, stack: Set<string>): Game => {
        const cached = buildMemo.get(id);
        if (cached) return cached;
        if (stack.has(id)) return { L: [], R: [] };
        const spec = specById.get(id);
        if (!spec) return { L: [], R: [] };
        stack.add(id);
        const game: Game = {
            L: spec.left.map((child) => build(child, stack)),
            R: spec.right.map((child) => build(child, stack)),
        };
        stack.delete(id);
        buildMemo.set(id, game);
        return game;
    };

    const root = build(rootId, new Set());
    const keyToId = new Map<string, string>();
    for (const spec of specs) keyToId.set(key(build(spec.id, new Set())), spec.id);

    const leqMemo = new Map<string, boolean>();
    const leq = (g: Game, h: Game): boolean => {
        const memoKey = `${key(g)}<=${key(h)}`;
        const cached = leqMemo.get(memoKey);
        if (cached !== undefined) return cached;
        for (const gl of g.L) {
            if (leq(h, gl)) return false;
        }
        for (const hr of h.R) {
            if (leq(hr, g)) return false;
        }
        leqMemo.set(memoKey, true);
        return true;
    };

    const trace: TraceEvent[] = [];
    const canonMemo = new Map<string, Game>();
    const canon = (g: Game): Game => {
        const k = key(g);
        trace.push({ kind: "recurse", game: k });
        const cached = canonMemo.get(k);
        if (cached) return cached;

        let L = dedupe(g.L.map(canon));
        let R = dedupe(g.R.map(canon));
        let changed = true;
        while (changed) {
            changed = false;
            trace.push({ kind: "domination-pass", game: k });

            const keptL: Game[] = [];
            for (const x of L) {
                const by = L.find((y) => y !== x && leq(x, y));
                if (by) {
                    trace.push({ kind: "dominated", side: "L", removed: key(x), by: key(by) });
                    changed = true;
                } else {
                    keptL.push(x);
                }
            }
            L = keptL;

            const keptR: Game[] = [];
            for (const x of R) {
                const by = R.find((y) => y !== x && leq(y, x));
                if (by) {
                    trace.push({ kind: "dominated", side: "R", removed: key(x), by: key(by) });
                    changed = true;
                } else {
                    keptR.push(x);
                }
            }
            R = keptR;

            const replacedL: Game[] = [];
            for (const x of L) {
                const through = x.R.find((xr) => leq(xr, g));
                if (through) {
                    trace.push({
                        kind: "reversible-test",
                        side: "L",
                        option: key(x),
                        through: key(through),
                    });
                    trace.push({
                        kind: "reversible-replace",
                        side: "L",
                        option: key(x),
                        through: key(through),
                        replacements: through.L.map(key),
                    });
                    replacedL.push(...through.L);
                    changed = true;
                } else {
                    replacedL.push(x);
                }
            }
            L = dedupe(replacedL);

            const replacedR: Game[] = [];
            for (const x of R) {
                const through = x.L.find((xl) => leq(g, xl));
                if (through) {
                    trace.push({
                        kind: "reversible-test",
                        side: "R",
                        option: key(x),
                        through: key(through),
                    });
                    trace.push({
                        kind: "reversible-replace",
                        side: "R",
                        option: key(x),
                        through: key(through),
                        replacements: through.R.map(key),
                    });
                    replacedR.push(...through.R);
                    changed = true;
                } else {
                    replacedR.push(x);
                }
            }
            R = dedupe(replacedR);
        }
        trace.push({ kind: "stable", game: k });
        const result: Game = { L, R };
        canonMemo.set(k, result);
        return result;
    };

    const canonical = canon(root);

    let step = 0;
    const nodeEntity = (
        id: string,
        label: string,
        state: EntityState,
        meta: Record<string, number | string | boolean>,
    ): VisualEntity => ({
        id,
        type: "node",
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: meta,
    });

    const originalEntities = (states: Map<string, EntityState> = new Map()): VisualEntity[] =>
        specs.map((spec) =>
            nodeEntity(
                `g-${spec.id}`,
                shortKey(build(spec.id, new Set())),
                states.get(spec.id) ?? "unvisited",
                { kind: "game", id: spec.id },
            ),
        );
    const originalEdges = (highlight: Set<string> = new Set()): VisualEdge[] => {
        const out: VisualEdge[] = [];
        for (const spec of specs) {
            for (const [side, list] of [
                ["L", spec.left],
                ["R", spec.right],
            ] as const) {
                for (const child of list) {
                    out.push({
                        id: `e-${spec.id}-${side}-${child}`,
                        sourceId: `g-${spec.id}`,
                        targetId: `g-${child}`,
                        label: side,
                        state: highlight.has(spec.id) || highlight.has(child) ? "active" : "idle",
                        directed: true,
                    });
                }
            }
        }
        return out;
    };

    const emit = (
        description: string,
        line: number,
        states: Map<string, EntityState>,
        highlight: Set<string>,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: originalEntities(states),
        edges: originalEdges(highlight),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield emit(
        `Input game with ${specs.length} option nodes; root is ${rootId}.`,
        0,
        new Map([[rootId, "active"]]),
        new Set([rootId]),
        { root: rootId },
    );

    for (const event of trace) {
        if (event.kind === "recurse") {
            const nodeId = keyToId.get(event.game);
            yield emit(
                `Canonicalize ${shortKeyFromKey(event.game)} recursively.`,
                2,
                nodeId ? new Map([[nodeId, "comparing"]]) : new Map(),
                nodeId ? new Set([nodeId]) : new Set(),
                { game: event.game },
            );
        } else if (event.kind === "domination-pass") {
            const nodeId = keyToId.get(event.game);
            yield emit(
                `Domination pass on ${shortKeyFromKey(event.game)}: compare left options for a larger one and right options for a smaller one.`,
                3,
                nodeId ? new Map([[nodeId, "active"]]) : new Map(),
                nodeId ? new Set([nodeId]) : new Set(),
                { game: event.game },
            );
        } else if (event.kind === "dominated") {
            const removed = keyToId.get(event.removed);
            const by = keyToId.get(event.by);
            yield emit(
                `Remove dominated ${event.side === "L" ? "left" : "right"} option ${shortKeyFromKey(event.removed)} because ${shortKeyFromKey(event.by)} is at least as good for ${event.side === "L" ? "Left" : "Right"}.`,
                3,
                new Map([
                    [removed ?? "", "error"],
                    [by ?? "", "sorted"],
                ]),
                new Set([removed ?? "", by ?? ""]),
                { removed: event.removed, by: event.by },
            );
        } else if (event.kind === "reversible-test") {
            const option = keyToId.get(event.option);
            const through = keyToId.get(event.through);
            const relation =
                event.side === "L"
                    ? `${shortKeyFromKey(event.through)} <= G`
                    : `G <= ${shortKeyFromKey(event.through)} (so ${shortKeyFromKey(event.through)} >= G)`;
            yield emit(
                `Option ${shortKeyFromKey(event.option)} is reversible: its ${event.side === "L" ? "right" : "left"} option satisfies ${relation}.`,
                event.side === "L" ? 1 : 7,
                new Map([
                    [option ?? "", "comparing"],
                    [through ?? "", "highlight"],
                ]),
                new Set([option ?? "", through ?? ""]),
                { option: event.option, through: event.through },
            );
        } else if (event.kind === "reversible-replace") {
            const option = keyToId.get(event.option);
            const through = keyToId.get(event.through);
            yield emit(
                `Replace ${shortKeyFromKey(event.option)} with the ${event.side === "L" ? "left" : "right"} options of ${shortKeyFromKey(event.through)}: {${event.replacements.map(shortKeyFromKey).join(", ")}}.`,
                event.side === "L" ? 4 : 6,
                new Map([
                    [option ?? "", "error"],
                    [through ?? "", "sorted"],
                ]),
                new Set([option ?? "", through ?? ""]),
                { replacements: event.replacements },
            );
        } else if (event.kind === "stable") {
            const nodeId = keyToId.get(event.game);
            yield emit(
                `No dominated or reversible option remains for ${shortKeyFromKey(event.game)}; it is canonical.`,
                5,
                nodeId ? new Map([[nodeId, "visited"]]) : new Map(),
                nodeId ? new Set([nodeId]) : new Set(),
                { game: event.game },
            );
        }
    }

    const canonicalEntities: VisualEntity[] = [];
    const canonicalEdges: VisualEdge[] = [];
    const walk = (g: Game, path: string): void => {
        const id = `c-${path || "root"}`;
        canonicalEntities.push(
            nodeEntity(id, shortKey(g), "sorted", { depth: path.length, kind: "canonical" }),
        );
        g.L.forEach((child, i) => {
            const childId = `c-${path}L${i}`;
            canonicalEdges.push({
                id: `ce-${path}-L-${i}`,
                sourceId: id,
                targetId: childId,
                label: "L",
                state: "path",
                directed: true,
            });
            walk(child, `${path}L${i}`);
        });
        g.R.forEach((child, i) => {
            const childId = `c-${path}R${i}`;
            canonicalEdges.push({
                id: `ce-${path}-R-${i}`,
                sourceId: id,
                targetId: childId,
                label: "R",
                state: "path",
                directed: true,
            });
            walk(child, `${path}R${i}`);
        });
    };
    walk(canonical, "");

    yield {
        stepNumber: step++,
        entities: canonicalEntities,
        edges: canonicalEdges,
        description: `Answer: the canonical form is ${key(canonical)}, equivalent to the input game.`,
        codeLineNumber: 8,
        layout: "graph",
        meta: { canonical: toMeta(canonical), canonicalKey: key(canonical) },
    };
}

function shortKeyFromKey(k: string, limit = 18): string {
    return k.length <= limit ? k : `${k.slice(0, limit - 1)}...`;
}

const module: AlgorithmModule = {
    id: "combinatorial-game-canonical-form",
    name: "Combinatorial Game Canonical Form",
    category: "dynamic-programming",
    complexity: { time: "O(N^2) order tests", space: "O(N^2)" },
    defaultInput: {
        nodes: [
            { id: "z", left: [], right: [] },
            { id: "neg1", left: [], right: ["z"] },
            { id: "pos1", left: ["z"], right: [] },
            { id: "root", left: ["neg1"], right: ["pos1"] },
        ],
        root: "root",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the game graph with left and right options",
        "test each left option x: if some right option x^R satisfies x^R <= G, x is reversible",
        "canonicalize every option recursively in post-order",
        "remove dominated options: keep the best left options and the best right options",
        "replace a reversible left option x by the left options of x^R",
        "repeat the passes until no option is dominated or reversible",
        "replace a reversible right option x by the right options of x^L",
        "test each right option x: if some left option x^L satisfies x^L >= G, x is reversible",
        "answer: the canonical game, equivalent to the input",
    ],
    education: {
        intuition:
            "Combinatorial games are compared by who can move to a better position, so an option that is never useful can be deleted. A dominated option is one that another option beats from the same player's point of view. A reversible option is a move the opponent can immediately undo to reach a position at least as good as the original, so it can be bypassed. Repeating these cleanups yields a unique smallest representative of the game's equivalence class.",
        invariants: [
            "Every replacement preserves the game's equivalence class.",
            "Domination keeps the maximum left options and the minimum right options.",
            "The recursion compares only strictly smaller games, so it terminates.",
        ],
        correctness:
            "The order relation is defined by the standard inductive condition G <= H. A dominated option can never be chosen optimally, so deleting it does not change the game's value. If a left option x has a right option x^R <= G, any move to x can be answered by moving to x^R, after which the position is no worse than before for Right; replacing x with x^R's left options preserves equivalence. The symmetric argument handles right options. Each pass preserves equivalence and lowers the total game rank, so the process terminates at an equivalent game with no dominated or reversible options, which is the unique canonical form.",
        complexityRationale:
            "Order tests recurse over option pairs and are memoized, with O(N^2) distinct pairs for N option nodes. Each canonicalization pass can remove or replace at least one option, and the memo tables use O(N^2) space.",
        uses: [
            "Normalizing positions in combinatorial game analysis",
            "Comparing games in surreal-number and partizan theory",
            "Reducing game trees before evaluation in game AI",
        ],
        references: [
            "Conway, On Numbers and Games, Academic Press, 1976",
            "Berlekamp, Conway, and Guy, Winning Ways for Your Mathematical Plays, A K Peters, 2001",
            "Siegel, Combinatorial Game Theory, American Mathematical Society, 2013",
        ],
        workedExample:
            "The game G = {-1 | 1} has a left option -1 = { | 0} and a right option 1 = {0 | }. The right option of -1 is 0, and 0 <= G, so -1 is reversible and is replaced by the left options of 0, namely none. Symmetrically 1 is replaced by none. The canonical form is { | } = 0, matching the simplest number between -1 and 1.",
    },
};

export default module;
