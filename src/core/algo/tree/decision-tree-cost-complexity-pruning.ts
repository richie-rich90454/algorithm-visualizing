/**
 * decision-tree-cost-complexity-pruning.ts – Weakest-Link Cost-Complexity Pruning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A fully grown decision tree usually overfits. Cost-complexity pruning
 * scores a subtree T by R(T) + α·|leaves(T)|, where R is its total risk and α
 * is a penalty per leaf. For each internal node t the "weak link" is
 *
 *   α(t) = (R(t) − R(T_t)) / (|leaves(T_t)| − 1),
 *
 * the value of α at which collapsing T_t into the single leaf t becomes as
 * cheap as keeping it. Repeatedly collapsing the smallest weak link produces
 * a nested sequence of subtrees, one optimal for each range of α. This is the
 * pruning step of CART (Breiman, Friedman, Olshen, and Stone).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) – O(n) rounds, each recomputing an O(n) post-order
 *   Space: O(n) – parent map, risks, and per-round tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes being measured are PURPLE (highlight).
 *   - The weakest link is ORANGE (pivot).
 *   - Collapsed nodes are GREEN (sorted); their descendants leave the tree.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Weak-link values are nondecreasing along the collapse sequence.
 *   - The final subtree is the root alone.
 *   - At each threshold the produced subtree minimizes R + α·leaves.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

type Parents = Record<string, string | null>;

const DEFAULT_IDS = ["r", "a", "b", "c", "d", "e", "f", "g", "h"];

const DEFAULT_PARENT_MAP: Parents = {
    r: null,
    a: "r",
    b: "r",
    d: "a",
    e: "a",
    f: "b",
    c: "b",
    g: "c",
    h: "c",
};

const DEFAULT_RISK: Record<string, number> = {
    r: 20,
    a: 6,
    b: 7,
    c: 5,
    d: 2,
    e: 3,
    f: 1,
    g: 2,
    h: 2,
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { ids?: string[]; parentMap?: Parents; risk?: Record<string, number> } | null) ??
        {};
    const ids = task.ids ?? DEFAULT_IDS;
    const parentMap = new Map<string, string | null>(
        Object.entries(task.parentMap ?? DEFAULT_PARENT_MAP),
    );
    const risk = new Map<string, number>(Object.entries(task.risk ?? DEFAULT_RISK));
    breakParentCycles(parentMap);

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    const roots: string[] = [];
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent !== null && children.has(parent)) children.get(parent)?.push(id);
        else roots.push(id);
    }

    const collapsed = new Set<string>();

    const isActive = (id: string): boolean => {
        let cursor: string | null = parentMap.get(id) ?? null;
        while (cursor) {
            if (collapsed.has(cursor)) return false;
            cursor = parentMap.get(cursor) ?? null;
        }
        return true;
    };

    const activeChildren = (id: string): string[] =>
        collapsed.has(id) ? [] : (children.get(id) ?? []).filter((child) => isActive(child));

    let step = 0;
    let marks = new Map<string, EntityState>();
    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const activeIds = ids.filter(isActive);
        const visibleParentMap = new Map<string, string | null>(
            activeIds.map((id) => [id, parentMap.get(id) ?? null]),
        );
        return {
            stepNumber: step++,
            entities: makeTreeNodes(visibleParentMap, activeIds).map((node) => ({
                ...node,
                state: marks.get(node.id) ?? "unvisited",
            })),
            edges: makeTreeEdges(visibleParentMap, activeIds),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta,
        };
    };

    marks = new Map();
    yield snap("Start from the fully grown tree.", 0, {
        nodes: ids.length,
        leaves: ids.filter((id) => (children.get(id) ?? []).length === 0).length,
    });

    if (ids.length === 0) {
        yield snap("Empty tree – nothing to prune.", 7, { thresholds: 0 });
        return;
    }

    const subtreeRisk = new Map<string, number>();
    const leafCount = new Map<string, number>();
    const thresholds: number[] = [];

    for (;;) {
        const activeIds = ids.filter(isActive);
        const activeInternal = activeIds.filter((id) => activeChildren(id).length > 0);

        // Post-order over the current (partially collapsed) tree.
        const order: string[] = [];
        const stack: Array<{ id: string; phase: number }> = roots
            .filter(isActive)
            .map((id) => ({ id, phase: 0 }))
            .reverse();
        while (stack.length > 0) {
            const top = stack[stack.length - 1] as { id: string; phase: number };
            const kids = activeChildren(top.id);
            if (top.phase < kids.length) {
                const kid = kids[top.phase] as string;
                top.phase += 1;
                stack.push({ id: kid, phase: 0 });
            } else {
                stack.pop();
                order.push(top.id);
            }
        }

        for (const id of order) {
            const kids = activeChildren(id);
            if (kids.length === 0) {
                subtreeRisk.set(id, risk.get(id) ?? 0);
                leafCount.set(id, 1);
            } else {
                subtreeRisk.set(
                    id,
                    kids.reduce((sum, kid) => sum + (subtreeRisk.get(kid) ?? 0), 0),
                );
                leafCount.set(
                    id,
                    kids.reduce((sum, kid) => sum + (leafCount.get(kid) ?? 0), 0),
                );
            }
        }

        marks = new Map(activeInternal.map((id) => [`node-${id}`, "comparing"]));
        yield snap(
            `Bottom-up table: ${activeInternal
                .map((id) => `${id}:R=${subtreeRisk.get(id) ?? 0}/L=${leafCount.get(id) ?? 0}`)
                .join(", ")}.`,
            1,
            { internal: activeInternal.length },
        );

        marks = new Map(activeInternal.map((id) => [`node-${id}`, "highlight"]));
        yield snap(`Compare each internal node's leaf risk with its subtree risk.`, 2, {
            internal: activeInternal.length,
        });

        const candidates = activeInternal
            .filter((id) => (leafCount.get(id) ?? 1) > 1)
            .map((id) => ({
                id,
                alpha:
                    ((risk.get(id) ?? 0) - (subtreeRisk.get(id) ?? 0)) /
                    ((leafCount.get(id) ?? 1) - 1),
            }));
        if (candidates.length === 0) {
            marks = new Map();
            yield snap("No collapsible internal node remains.", 6, { internal: 0 });
            break;
        }

        let weakest = candidates[0] as { id: string; alpha: number };
        for (const candidate of candidates) {
            if (
                candidate.alpha < weakest.alpha - 1e-12 ||
                (Math.abs(candidate.alpha - weakest.alpha) <= 1e-12 && candidate.id < weakest.id)
            ) {
                weakest = candidate;
            }
        }

        marks = new Map(
            candidates.map((candidate) => [
                `node-${candidate.id}`,
                candidate.id === weakest.id
                    ? ("pivot" as EntityState)
                    : ("comparing" as EntityState),
            ]),
        );
        yield snap(
            `Weak links: ${candidates
                .map((candidate) => `${candidate.id}=${Math.round(candidate.alpha * 1000) / 1000}`)
                .join(", ")}; smallest is ${weakest.id}.`,
            3,
            { weakest: weakest.id, alpha: Math.round(weakest.alpha * 1000) / 1000 },
        );

        collapsed.add(weakest.id);
        thresholds.push(weakest.alpha);
        marks = new Map([[`node-${weakest.id}`, "sorted"]]);
        yield snap(`Collapse ${weakest.id}; its descendants leave the tree.`, 4, {
            node: weakest.id,
            alpha: Math.round(weakest.alpha * 1000) / 1000,
        });

        const remainingLeaves = ids.filter((id) => isActive(id) && activeChildren(id).length === 0);
        const riskSum = remainingLeaves.reduce((sum, id) => sum + (risk.get(id) ?? 0), 0);
        marks = new Map(
            [...collapsed].map((id) => [`node-${id}`, "sorted"] as [string, EntityState]),
        );
        yield snap(
            `Record α = ${Math.round(weakest.alpha * 1000) / 1000} with ${remainingLeaves.length} leaf/leaves.`,
            5,
            {
                threshold: weakest.alpha,
                leaves: remainingLeaves.join(","),
                riskSum,
            },
        );

        yield snap(`An internal node remains, so repeat.`, 6, {
            internal: ids.filter((id) => isActive(id) && activeChildren(id).length > 0).length,
        });
    }

    const finalLeaves = ids.filter((id) => isActive(id) && activeChildren(id).length === 0);
    marks = new Map(ids.filter(isActive).map((id) => [`node-${id}`, "path"]));
    yield snap(`Done – the pruning sequence has ${thresholds.length} threshold(s).`, 7, {
        thresholds: thresholds.length,
        leaves: finalLeaves.join(","),
    });
}

const module: AlgorithmModule = {
    id: "decision-tree-cost-complexity-pruning",
    name: "Cost-Complexity Tree Pruning",
    category: "tree",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: {
        ids: DEFAULT_IDS,
        parentMap: DEFAULT_PARENT_MAP,
        risk: DEFAULT_RISK,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "start from the fully grown tree",
        "compute each subtree's risk and leaf count bottom-up",
        "for every internal node, compare its leaf risk with its subtree risk",
        "the weak link is (R(node) − R(subtree)) / (leaves − 1)",
        "collapse the node with the smallest weak link",
        "record the pruning threshold α and the current leaves",
        "repeat while an internal node remains",
        "done: the sequence of pruned subtrees",
    ],
    education: {
        intuition:
            "A big tree fits its training data but pays for every leaf. Cost-complexity pruning charges a price α per leaf and asks which subtree is best at that price. Each internal node has a break-even α where collapsing it costs exactly as much as keeping its leaves; collapsing the smallest break-even first yields the whole family of optimal subtrees as α grows.",
        invariants: [
            "Collapsed nodes are leaves of the current tree and their descendants are gone.",
            "For every active node, its subtree risk is the sum of the risks of its current leaves.",
            "Weak-link values are nondecreasing along the collapse sequence.",
        ],
        correctness:
            "For a fixed α, the cost of a pruning is R + α·leaves. Moving from a subtree to its collapsed parent changes the cost by (R(parent) − R(subtree)) − α·(leaves − 1), which is non-positive exactly when α exceeds the parent's weak link. Therefore collapsing the smallest weak link is the first change that can improve the cost as α increases, and repeating produces a nested sequence in which each tree is optimal on an interval of α. Ties only mean several trees share the same cost, which is why the sequence is reported with its thresholds.",
        complexityRationale:
            "Each round recomputes a post-order over the remaining tree in O(n) time and then scans the internal nodes in O(n). There are at most n − 1 collapses, giving O(n^2) time. The parent map, risk table, and per-round arrays are each O(n).",
        uses: [
            "Pruning overfitted CART and random-forest trees",
            "Selecting a decision-tree size by cross-validated α",
            "Simplifying hierarchical models before deployment",
            "Teaching the bias-variance trade-off in tree models",
        ],
        references: [
            "L. Breiman, J. H. Friedman, R. A. Olshen, and C. J. Stone, Classification and Regression Trees, Wadsworth (1984)",
            "T. Hastie, R. Tibshirani, and J. Friedman, The Elements of Statistical Learning, Chapter 9, Springer (2009)",
            "M. Kearns and Y. Mansour, On the boosting ability of top-down decision tree learning algorithms, JCSS 58 (1999)",
        ],
        workedExample:
            "A tree whose root has risk 20 and whose current leaves sum to 10 with 5 leaves has weak link (20 − 10) / (5 − 1) = 2.5. If an internal subtree has risk 5 and leaves summing to 4 with 2 leaves, its weak link is (5 − 4) / (2 − 1) = 1. The subtree is collapsed first, because α = 1 is reached before α = 2.5.",
    },
};

export default module;
