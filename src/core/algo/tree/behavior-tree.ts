/**
 * behavior-tree.ts – Tick a game AI behavior tree.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A behavior tree is a hierarchical control structure used by game AI and
 * robotics. Each leaf is either a condition that reads the blackboard or an
 * action that writes it. Composite nodes combine child results: a sequence
 * succeeds only when every child succeeds, while a selector succeeds as soon as
 * one child succeeds. A tick walks the tree depth-first and returns the status
 * of the root.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) per tick in the worst case, n = nodes in the tree
 *   Space: O(h) for the recursion stack, h = tree height
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node currently ticking is YELLOW (comparing).
 *   - Nodes that succeeded are GREEN (sorted).
 *   - Nodes that failed are RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A sequence short-circuits on the first failure.
 *   - A selector short-circuits on the first success.
 *   - Actions mutate the blackboard; conditions only read it.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type Status = "success" | "failure";

interface BehaviorSpec {
    id: string;
    kind: "sequence" | "selector" | "condition" | "action";
    key?: string;
    children?: BehaviorSpec[];
}

interface Task {
    tree?: BehaviorSpec;
    blackboard?: Record<string, boolean>;
}

const DEFAULT_TREE: BehaviorSpec = {
    id: "root",
    kind: "selector",
    children: [
        {
            id: "combat",
            kind: "sequence",
            children: [
                { id: "enemy-visible", kind: "condition", key: "enemy-visible" },
                { id: "attack", kind: "action", key: "attacking" },
            ],
        },
        {
            id: "patrol",
            kind: "sequence",
            children: [
                { id: "has-waypoint", kind: "condition", key: "has-waypoint" },
                { id: "move", kind: "action", key: "moving" },
            ],
        },
    ],
};

const DEFAULT_BLACKBOARD: Record<string, boolean> = {
    "enemy-visible": false,
    "has-waypoint": true,
};

/**
 * The Behavior Tree generator.
 *
 * @param input `{ tree, blackboard }` – an optional tree spec and flags.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const tree = task.tree ?? DEFAULT_TREE;
    const blackboard: Record<string, boolean> = {
        ...(task.blackboard ?? DEFAULT_BLACKBOARD),
    };

    const ids: string[] = [];
    const parentMap = new Map<string, string | null>();
    const flatten = (node: BehaviorSpec, parent: string | null): void => {
        ids.push(node.id);
        parentMap.set(node.id, parent);
        for (const child of node.children ?? []) {
            flatten(child, node.id);
        }
    };
    flatten(tree, null);

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const byId = new Map(nodes.map((node) => [node.id.slice("node-".length), node]));

    let step = 0;
    const frame = (description: string, line: number, meta: VisualFrame["meta"]): VisualFrame => {
        const result: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta,
        };
        step += 1;
        return result;
    };

    yield frame("Load the behavior tree and the blackboard flags.", 0, {
        status: "running",
        blackboard: { ...blackboard },
    });
    yield frame(`Tick the root ${tree.id} and descend depth-first.`, 1, {
        status: "running",
        blackboard: { ...blackboard },
    });

    function* tick(node: BehaviorSpec): Generator<VisualFrame, Status, unknown> {
        const entity = byId.get(node.id);
        if (entity) {
            entity.state = "comparing";
        }
        const entryLine =
            node.kind === "sequence"
                ? 2
                : node.kind === "selector"
                  ? 3
                  : node.kind === "condition"
                    ? 4
                    : 5;
        yield frame(`Tick ${node.kind} ${node.id}.`, entryLine, {
            status: "running",
            node: node.id,
            blackboard: { ...blackboard },
        });

        if (node.kind === "condition") {
            const ok = blackboard[node.key ?? ""] === true;
            if (entity) {
                entity.state = ok ? "sorted" : "error";
            }
            yield frame(
                `Condition ${node.key ?? node.id} is ${ok} → ${ok ? "success" : "failure"}.`,
                4,
                { status: ok ? "success" : "failure", node: node.id, blackboard: { ...blackboard } },
            );
            return ok ? "success" : "failure";
        }

        if (node.kind === "action") {
            blackboard[node.key ?? node.id] = true;
            if (entity) {
                entity.state = "sorted";
            }
            yield frame(`Action ${node.id} sets ${node.key ?? node.id}=true → success.`, 5, {
                status: "success",
                node: node.id,
                blackboard: { ...blackboard },
            });
            return "success";
        }

        for (const child of node.children ?? []) {
            const status = yield* tick(child);
            if (node.kind === "sequence" && status === "failure") {
                if (entity) {
                    entity.state = "error";
                }
                yield frame(`Sequence ${node.id} stops because ${child.id} failed.`, 2, {
                    status: "failure",
                    node: node.id,
                    blackboard: { ...blackboard },
                });
                return "failure";
            }
            if (node.kind === "selector" && status === "success") {
                if (entity) {
                    entity.state = "sorted";
                }
                yield frame(`Selector ${node.id} stops because ${child.id} succeeded.`, 3, {
                    status: "success",
                    node: node.id,
                    blackboard: { ...blackboard },
                });
                return "success";
            }
        }

        const success = node.kind === "sequence";
        if (entity) {
            entity.state = success ? "sorted" : "error";
        }
        yield frame(`${node.kind} ${node.id} → ${success ? "success" : "failure"}.`, success ? 2 : 3, {
            status: success ? "success" : "failure",
            node: node.id,
            blackboard: { ...blackboard },
        });
        return success ? "success" : "failure";
    }

    const status = yield* tick(tree);
    yield frame(`Root tick finished with ${status}.`, 6, {
        status,
        blackboard: { ...blackboard },
        nodes: ids.length,
    });
}

/** The Behavior Tree module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A behavior tree organizes AI decisions as a hierarchy of small tasks. Composite nodes such as sequences and selectors decide how child results combine, while leaves read or write a shared blackboard. Ticking the root once performs a depth-first evaluation and returns success or failure for that whole decision.",
        invariants: [
            "A sequence returns failure as soon as one child fails.",
            "A selector returns success as soon as one child succeeds.",
            "Conditions never modify the blackboard; only actions do.",
        ],
        correctness:
            "The tick is defined recursively on the tree structure. A leaf returns its own status and, for actions, updates the blackboard. A sequence succeeds exactly when every child succeeds, which is precisely the conjunction of child statuses, and a selector succeeds exactly when at least one child succeeds, the disjunction. Because each composite returns as soon as its result is determined, the root status equals a full evaluation of the tree under the same blackboard.",
        complexityRationale:
            "Each node is visited at most once per tick and short-circuiting only skips nodes that cannot change the result, so the worst case is linear in the number of nodes. The recursion depth is bounded by the tree height, and the blackboard is a fixed-size map.",
        uses: [
            "Enemy and NPC decision making in games",
            "Robot task coordination with reactive fallbacks",
            "Simulation agents that combine conditions and actions",
        ],
        references: [
            "Isla, Hacking AI: Building a Better Behavior Tree, GDC 2005",
            "Millington and Funge, Artificial Intelligence for Games, Chapter 6",
        ],
        workedExample:
            "With enemy-visible false and has-waypoint true, the root selector tries the combat sequence first. Its condition fails, so combat fails and the selector moves on. The patrol sequence then passes its condition, the move action sets moving=true, and patrol succeeds, so the root reports success.",
    },
    id: "behavior-tree",
    name: "Behavior Tree Tick",
    category: "tree",
    complexity: { time: "O(n)", space: "O(h)" },
    defaultInput: {
        tree: DEFAULT_TREE,
        blackboard: DEFAULT_BLACKBOARD,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "build the tree and load the blackboard flags",
        "tick the root node and descend depth-first",
        "sequence: tick children until one fails",
        "selector: tick children until one succeeds",
        "condition: succeed when its blackboard flag is set",
        "action: set its flag and succeed",
        "return the root status as the tick result",
    ],
};

export default module;
