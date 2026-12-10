/**
 * firefighter-greedy.ts – Firefighter Containment (Greedy)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A fire starts at one vertex and spreads each turn to every unprotected
 * neighbor of a burning vertex. Between spreads, one vertex may be protected
 * forever. Choosing perfectly is NP-hard, so this module uses a deterministic
 * greedy rule: protect the front vertex whose unburned component is largest,
 * breaking ties by label. That saves as much of the still-reachable graph as
 * possible in the next turn.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V · (V + E)) – at most V turns, each scanning a component
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Burning vertices are RED (error).
 *   - Protected vertices are GREEN (sorted).
 *   - Front vertices are YELLOW (comparing); the candidate being scored is
 *     PURPLE (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The burning set is always connected and contains the source.
 *   - A protected vertex never burns.
 *   - With no protection, exactly the source's connected component burns.
 *   - The greedy choice can be suboptimal, but it never saves more than the
 *     best possible strategy.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adjacency; start?: string } | null) ?? {};
    const raw: Adjacency = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "D", "E"],
        C: ["A", "F", "G"],
        D: ["B"],
        E: ["B"],
        F: ["C"],
        G: ["C"],
    };

    const neighbors = new Map<string, Set<string>>();
    for (const [from, targets] of Object.entries(raw)) {
        if (!neighbors.has(from)) {
            neighbors.set(from, new Set());
        }
        for (const to of targets) {
            if (from === to) {
                continue;
            }
            neighbors.get(from)?.add(to);
            if (!neighbors.has(to)) {
                neighbors.set(to, new Set());
            }
            neighbors.get(to)?.add(from);
        }
    }
    const labels = [...neighbors.keys()].sort();
    const undirected: Adjacency = {};
    for (const label of labels) {
        undirected[label] = [...(neighbors.get(label) ?? [])].sort();
    }
    const start = task.start && neighbors.has(task.start) ? task.start : (labels[0] ?? "A");

    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(undirected);
    const byId = new Map(nodes.map((node) => [node.id, node]));

    const burning = new Set<string>([start]);
    const protectedSet = new Set<string>();
    const protectionOrder: string[] = [];
    let front: string[] = [];
    let candidate: string | null = null;
    let turn = 0;

    const threat = (v: string): number => {
        const seen = new Set<string>([v]);
        const queue: string[] = [v];
        while (queue.length > 0) {
            const x = queue.shift() as string;
            for (const y of neighbors.get(x) ?? []) {
                if (burning.has(y) || protectedSet.has(y) || seen.has(y)) {
                    continue;
                }
                seen.add(y);
                queue.push(y);
            }
        }
        return seen.size;
    };

    let step = 0;
    const emit = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const label = String(node.value);
            node.state = burning.has(label)
                ? "error"
                : protectedSet.has(label)
                  ? "sorted"
                  : candidate === label
                    ? "highlight"
                    : front.includes(label)
                      ? "comparing"
                      : "unvisited";
        }
        for (const edge of edges) {
            const s = String(byId.get(edge.sourceId)?.value);
            const t = String(byId.get(edge.targetId)?.value);
            edge.state =
                burning.has(s) || burning.has(t)
                    ? "error"
                    : protectedSet.has(s) && protectedSet.has(t)
                      ? "path"
                      : front.includes(s) || front.includes(t)
                        ? "comparing"
                        : "idle";
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                turn,
                burned: [...burning].sort(),
                saved: labels.filter((label) => !burning.has(label)).length,
                protected: [...protectedSet].sort(),
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`Fire starts at ${start}; nothing is protected yet.`, 0);
    if (labels.length === 0) {
        yield emit("Done: empty graph – there is nothing to save.", 7, {
            protectedOrder: [],
            turns: 0,
        });
        return;
    }

    while (turn < labels.length) {
        front = labels.filter(
            (label) =>
                !burning.has(label) &&
                !protectedSet.has(label) &&
                [...(neighbors.get(label) ?? [])].some((other) => burning.has(other)),
        );
        yield emit(
            front.length === 0
                ? `Turn ${turn}: no unprotected vertex borders the fire – it is contained.`
                : `Turn ${turn}: the fire front is [${front.join(", ")}].`,
            1,
        );
        if (front.length === 0) {
            break;
        }

        yield emit(`Front after scanning burning neighborhoods: [${front.join(", ")}].`, 2);

        const scored = front.map((label) => ({ label, value: threat(label) }));
        for (const entry of scored) {
            candidate = entry.label;
            yield emit(
                `Threat(${entry.label}) = ${entry.value} vertices reachable in its unburned component.`,
                3,
                { candidate: entry.label, threat: entry.value },
            );
        }
        candidate = null;

        const chosen = [...scored].sort(
            (a, b) => b.value - a.value || a.label.localeCompare(b.label),
        )[0] as { label: string; value: number };
        protectedSet.add(chosen.label);
        protectionOrder.push(chosen.label);
        yield emit(
            `Protect ${chosen.label}: it has the largest threat (${chosen.value}), ties by label.`,
            4,
            { chosen: chosen.label, threat: chosen.value },
        );

        const spread = front.filter((label) => !protectedSet.has(label));
        for (const label of spread) {
            burning.add(label);
        }
        yield emit(
            spread.length === 0
                ? `The fire has nowhere to spread this turn.`
                : `Fire spreads to [${spread.join(", ")}].`,
            5,
        );

        turn += 1;
        yield emit(
            `End of turn ${turn - 1}; ${labels.filter((l) => !burning.has(l)).length} vertices saved so far.`,
            6,
        );
    }

    yield emit(
        `Done: ${labels.filter((l) => !burning.has(l)).length} of ${labels.length} vertices saved; protected [${protectionOrder.join(", ")}].`,
        7,
        { protectedOrder: protectionOrder, turns: turn },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Fire spreads one ring per turn while you can wall off a single vertex. A wall is only worth building where the fire would otherwise reach a large untouched region, so the greedy rule scores each front vertex by the size of the unburned component behind it and protects the largest. The strategy is fast and deterministic but not guaranteed optimal.",
        invariants: [
            "The burning set stays connected and contains the source.",
            "Protected vertices are never burned.",
            "Saved vertices are exactly those outside the burning set at the end.",
        ],
        correctness:
            "The simulation follows the problem rules exactly: protection happens before each spread, and the fire then enters every unprotected front vertex. The greedy choice is a heuristic, so the module claims only a valid strategy, not an optimal one. The saved count is correct for the strategy that was actually played.",
        complexityRationale:
            "There are at most V turns. Each turn scans the front and runs one BFS per candidate over the unburned graph, so the worst case is O(V · (V + E)). Sets for burning, protected, and the search frontier use O(V + E) space.",
        uses: [
            "Modeling fire, epidemic, and rumor containment",
            "Budget allocation for vaccination or network defense",
            "Teaching greedy heuristics on NP-hard problems",
            "Comparing heuristics against exact search on small graphs",
        ],
        references: [
            "Hartnell, Firefighter! An application of domination (1995)",
            "Finbow and MacGillivray, The firefighter problem: a survey (2009)",
            "Anshelevich, Bhardwaj, and Zhang, Approximating the firefighter problem on trees (2009)",
        ],
        workedExample:
            "On a binary tree rooted at the source with two children, the first turn protects one child and the other burns. The next turn protects one of the two grandchildren under the burning child while its sibling burns. Four of the seven vertices survive, which matches the best possible play on this tree.",
    },
    id: "firefighter-greedy",
    name: "Firefighter Containment (Greedy)",
    category: "graph",
    complexity: { time: "O(V · (V + E))", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "D", "E"],
            C: ["A", "F", "G"],
            D: ["B"],
            E: ["B"],
            F: ["C"],
            G: ["C"],
        },
        start: "A",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start the fire at s; nothing is protected",
        "while unburned vertices border the fire",
        "front ← unprotected neighbors of burning vertices",
        "for each v in front, threat(v) ← size of its unburned component",
        "protect the front vertex with the largest threat (ties by label)",
        "spread the fire to every unprotected front vertex",
        "advance to the next turn",
        "done: report the saved vertices and the protected set",
    ],
};

export default module;
