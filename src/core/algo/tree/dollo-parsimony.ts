/**
 * dollo-parsimony.ts - Dollo Parsimony
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Dollo parsimony models irreversibility: a derived character state may be
 * gained at most once, but it may be lost any number of times. Given a rooted
 * tree whose leaves carry binary states, the score of one character is the
 * minimum number of gains plus losses consistent with that rule.
 *
 * The optimal gain sits at the lowest common ancestor (LCA) of the leaves
 * carrying state 1: any gain below it cannot reach every 1 leaf, and any gain
 * above it only adds losses on the side branches. Marking every node on the
 * paths from that LCA to the 1 leaves assigns state 1 to exactly the nodes
 * that must carry it. Every unmarked child hanging off a marked node is then a
 * loss, and the character costs one gain plus those losses.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · m) - n nodes and m characters
 *   Space: O(n + m) for the tree, paths, and marks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The LCA of the 1 leaves is YELLOW (pivot).
 *   - Nodes forced to state 1 are CYAN (path).
 *   - Unmarked children of a forced node are RED (error): these are losses.
 *   - Leaves carrying state 1 are BLUE (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The score is at least one for every character that has a 1 leaf.
 *   - The gain is never inferred below the LCA of the 1 leaves.
 *   - A character with no 1 leaf costs nothing.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type Task = {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    states?: Record<string, string>;
};

const DEFAULT_PARENTS: Record<string, string | null> = {
    A: null,
    B: "A",
    C: "A",
    D: "B",
    E: "B",
    F: "C",
    G: "C",
};

const DEFAULT_STATES: Record<string, string> = {
    D: "00",
    E: "10",
    F: "11",
    G: "01",
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(task.parentMap ?? DEFAULT_PARENTS),
    );
    const ids = task.ids ?? Object.keys(DEFAULT_PARENTS);
    const states = task.states ?? DEFAULT_STATES;
    const characters = Math.max(0, ...Object.values(states).map((value) => value.length));

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap.get(id);
        if (parent && parent !== id && ids.includes(parent)) {
            children.get(parent)?.push(id);
        }
    }
    const root =
        ids.find((id) => {
            const parent = parentMap.get(id);
            return parent === null || parent === undefined || !ids.includes(parent);
        }) ?? ids[0];

    const pathToRoot = (id: string): string[] => {
        const path: string[] = [];
        let cursor: string | null = id;
        let guard = 0;
        while (cursor !== null && guard <= ids.length) {
            path.push(cursor);
            cursor = parentMap.get(cursor) ?? null;
            guard += 1;
        }
        return path;
    };

    const marks = new Map<string, EntityState>();
    let total = 0;
    let step = 0;
    const characterScores: number[] = [];
    const characterLcas: string[] = [];
    const characterLosses: number[] = [];

    const snapshot = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeTreeNodes(parentMap, ids).map((entity) => {
            const id = entity.id.replace("node-", "");
            const leafState = states[id];
            return {
                ...entity,
                label: leafState ? `${id}:${leafState}` : id,
                state: marks.get(id) ?? "unvisited",
            };
        }),
        edges: makeTreeEdges(parentMap, ids),
        description,
        codeLineNumber,
        layout: "tree",
        meta: { characters, totalScore: total, ...extra },
    });

    yield snapshot(
        `Read the rooted tree and ${characters} binary character(s) at its leaves.`,
        0,
        { nodeCount: ids.length },
    );
    step += 1;

    if (ids.length === 0 || characters === 0) {
        yield snapshot("Nothing to score: the tree or the character matrix is empty.", 7, { scores: [] });
        return;
    }

    for (let c = 0; c < characters; c += 1) {
        marks.clear();
        const ones = ids.filter((id) => (states[id] ?? "")[c] === "1");
        for (const id of ones) {
            marks.set(id, "highlight");
        }
        yield snapshot(
            `Character ${c}: leaves [${ones.join(", ")}] carry state 1.`,
            1,
            { character: c, ones: ones.join(",") },
        );
        step += 1;

        if (ones.length === 0) {
            characterScores.push(0);
            characterLcas.push("");
            characterLosses.push(0);
            yield snapshot(`Character ${c}: no 1 leaves, so the score is 0.`, 5, {
                character: c,
                characterScore: 0,
            });
            step += 1;
            yield snapshot(`Character ${c} complete; repeat for the next character.`, 6, {
                character: c,
            });
            step += 1;
            continue;
        }

        const paths = ones.map(pathToRoot);
        const firstPath = paths[0] as string[];
        const lca = firstPath.find((node) => paths.every((path) => path.includes(node))) ?? root;
        marks.set(lca, "pivot");
        yield snapshot(`Character ${c}: the LCA of the 1 leaves is ${lca}.`, 2, {
            character: c,
            lca,
        });
        step += 1;

        const forced = new Set<string>();
        for (const path of paths) {
            for (const node of path) {
                forced.add(node);
                if (node === lca) {
                    break;
                }
            }
        }
        for (const node of forced) {
            if (node !== lca) {
                marks.set(node, "path");
            }
        }
        yield snapshot(
            `Character ${c}: mark the ${forced.size} node(s) on paths from ${lca} to a 1 leaf.`,
            3,
            { character: c, forced: forced.size },
        );
        step += 1;

        let losses = 0;
        for (const node of forced) {
            for (const child of children.get(node) ?? []) {
                if (!forced.has(child)) {
                    losses += 1;
                    marks.set(child, "error");
                }
            }
        }
        const characterScore = 1 + losses;
        total += characterScore;
        characterScores.push(characterScore);
        characterLcas.push(lca);
        characterLosses.push(losses);
        yield snapshot(
            `Character ${c}: one gain at ${lca} plus ${losses} loss(es) gives score ${characterScore}.`,
            4,
            { character: c, losses, characterScore },
        );
        step += 1;
        yield snapshot(`Character ${c} complete; repeat for the next character.`, 6, {
            character: c,
        });
        step += 1;
    }

    yield snapshot(
        `Done: Dollo parsimony total ${total} across ${characters} character(s) [${characterScores.join(", ")}].`,
        7,
        { scores: characterScores, lcas: characterLcas, losses: characterLosses },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Assume a derived trait appears only once in the whole tree, but may disappear repeatedly. Then the single appearance must be at the common ancestor of every leaf that shows the trait, and every branch below it that has no such leaf is a loss. Counting those branches gives the cheapest story.",
        invariants: [
            "Every node marked as forced lies on a path from the LCA to a 1 leaf.",
            "Unmarked children of a forced node have no 1 leaf in their subtree.",
            "The character score equals one gain plus the number of loss branches.",
        ],
        correctness:
            "Any assignment with at most one 0 to 1 transition must place that transition at or above the LCA of the 1 leaves, and every 1 leaf must descend from it through nodes labeled 1. Moving the gain down to the LCA cannot increase losses and keeps all 1 leaves reachable, so the LCA is optimal. With the gain fixed, a node on a path to a 1 leaf must be 1; every other child of a 1 node is entered from 1 and therefore contributes exactly one loss. This accounts for every 1 to 0 transition and attains the lower bound, so the score is minimal.",
        complexityRationale:
            "For each character the tree is walked once per 1 leaf to collect root paths and once to mark nodes and count losses, so a character costs O(n) and all m characters cost O(n · m). The marks and path sets hold O(n) entries.",
        uses: [
            "Phylogenetic inference for morphological characters",
            "Modeling gene loss and gain across species trees",
            "Cultural and linguistic trait evolution where innovations are rare",
        ],
        references: [
            "Dollo, Les lois de l'evolution, Bulletin de la Societe Belge de Geologie, 1893",
            "Farris, Phylogenetic analysis under Dollo's Law, Systematic Zoology, 1977",
            "Felsenstein, Inferring Phylogenies, Sinauer Associates, 2004",
        ],
        workedExample:
            'With tree A(B(D,E), C(F,G)) and states D="00", E="10", F="11", G="01": character 0 has 1s at E and F, LCA A, and two loss branches B-D and C-G, so it scores 3. Character 1 has 1s at F and G, LCA C, and no loss, so it scores 1. The total is 4.',
    },
    id: "dollo-parsimony",
    name: "Dollo Parsimony",
    category: "tree",
    complexity: { time: "O(n·m)", space: "O(n+m)" },
    defaultInput: { parentMap: DEFAULT_PARENTS, ids: Object.keys(DEFAULT_PARENTS), states: DEFAULT_STATES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the rooted tree and the binary states at its leaves",
        "for each character, collect the leaves that carry state 1",
        "find the lowest common ancestor of those leaves",
        "mark every node on a path from that ancestor to a 1 leaf",
        "count a loss for each unmarked child hanging off a marked node",
        "add one gain plus the losses to the character's score",
        "repeat for every character",
        "done: report the total Dollo parsimony score",
    ],
};

export default module;
