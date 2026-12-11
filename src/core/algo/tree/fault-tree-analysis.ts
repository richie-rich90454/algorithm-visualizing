/**
 * fault-tree-analysis.ts - Fault Tree Analysis (Minimal Cut Sets)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A fault tree relates an undesired top event to basic events through AND and
 * OR gates. A cut set is a set of basic events whose simultaneous occurrence
 * guarantees the top event. The minimal cut sets are the smallest such sets:
 * no cut set contains another.
 *
 * The analysis works bottom-up. A basic event contributes the cut set {e}.
 * An OR gate unites the cut sets of its children, because any one child
 * suffices. An AND gate takes the cross product, because every child must
 * happen, combining one cut set from each child. A final pass deletes any cut
 * set that contains a smaller one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^k · g) worst case for k basic events and g gates
 *   Space: O(number of cut sets)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The gate being expanded is YELLOW (comparing).
 *   - Gates whose cut sets are finalized are GREEN (sorted).
 *   - The final minimal cut sets are CYAN (path) in the summary.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A singleton minimal cut set is a single point of failure.
 *   - OR gates can only merge cut sets; AND gates can only refine them.
 *   - The result is independent of the order in which gates are visited.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeTreeNodes } from "./tree-util";

type GateType = "AND" | "OR";

interface Gate {
    id: string;
    type: GateType;
    inputs: string[];
}

type Task = { gates?: Gate[]; basic?: string[]; top?: string };

const DEFAULT_GATES: Gate[] = [
    { id: "T", type: "OR", inputs: ["G1", "G2"] },
    { id: "G1", type: "AND", inputs: ["A", "B"] },
    { id: "G2", type: "OR", inputs: ["B", "C"] },
];
const DEFAULT_BASIC = ["A", "B", "C"];
const DEFAULT_TOP = "T";

const normalize = (set: string[]): string[] => [...new Set(set)].sort();
const setKey = (set: string[]): string => set.join(",");

function dedupe(sets: string[][]): string[][] {
    const seen = new Map<string, string[]>();
    for (const set of sets) {
        const sorted = normalize(set);
        const key = setKey(sorted);
        if (!seen.has(key)) {
            seen.set(key, sorted);
        }
    }
    return [...seen.values()];
}

function minimize(sets: string[][]): string[][] {
    const unique = dedupe(sets).sort((a, b) => a.length - b.length || setKey(a).localeCompare(setKey(b)));
    const kept: string[][] = [];
    for (const set of unique) {
        const setMembers = new Set(set);
        const covered = kept.some((smaller) => smaller.every((event) => setMembers.has(event)));
        if (!covered) {
            kept.push(set);
        }
    }
    return kept;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const gates = task.gates ?? DEFAULT_GATES;
    const basic = task.basic ?? DEFAULT_BASIC;
    const top = task.top ?? DEFAULT_TOP;
    const gateMap = new Map(gates.map((gate) => [gate.id, gate]));

    const ids: string[] = [];
    for (const id of [top, ...gates.map((gate) => gate.id), ...basic]) {
        if (!ids.includes(id)) {
            ids.push(id);
        }
    }
    const parentMap = new Map<string, string | null>();
    for (const id of ids) {
        parentMap.set(id, null);
    }
    for (const gate of gates) {
        for (const child of gate.inputs) {
            if (!parentMap.get(child)) {
                parentMap.set(child, gate.id);
            }
        }
    }
    parentMap.set(top, null);

    const edges: VisualEdge[] = [];
    for (const gate of gates) {
        for (const child of gate.inputs) {
            edges.push({
                id: `edge-${gate.id}-${child}`,
                sourceId: `node-${gate.id}`,
                targetId: `node-${child}`,
                label: gate.type,
                state: "idle",
                directed: true,
            });
        }
    }

    const order: string[] = [];
    const seen = new Set<string>();
    const visit = (id: string): void => {
        if (seen.has(id)) {
            return;
        }
        seen.add(id);
        for (const child of gateMap.get(id)?.inputs ?? []) {
            visit(child);
        }
        order.push(id);
    };
    visit(top);

    let step = 0;
    const finalized = new Set<string>();
    const snapshot = (
        description: string,
        codeLineNumber: number,
        hot: string | null,
        cutSets: string[][],
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        const nodes = makeTreeNodes(parentMap, ids).map((entity) => {
            const id = entity.id.replace("node-", "");
            const isGate = gateMap.has(id);
            const state: EntityState =
                hot === id
                    ? "comparing"
                    : finalized.has(id)
                      ? "sorted"
                      : cutSets.length > 0 && isGate
                        ? "visited"
                        : "unvisited";
            const gate = gateMap.get(id);
            return {
                ...entity,
                label: gate ? `${id}(${gate.type})` : id,
                state,
            };
        });
        return {
            stepNumber: step,
            entities: nodes,
            edges: edges.map((edge) => ({
                ...edge,
                state: hot && (edge.sourceId === `node-${hot}` || edge.targetId === `node-${hot}`)
                    ? ("active" as EntityState)
                    : ("idle" as EntityState),
            })),
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                top,
                basicEvents: basic.length,
                cutSetCount: cutSets.length,
                cutSets: cutSets.map((set) => set.slice()),
                ...extra,
            },
        };
    };

    yield snapshot(
        `Read the fault tree rooted at ${top} with ${gates.length} gate(s) and ${basic.length} basic event(s).`,
        0,
        null,
        [],
    );
    step += 1;

    if (ids.length === 0) {
        yield snapshot("Empty fault tree: there is nothing to analyze.", 7, null, []);
        return;
    }

    const cutSets = new Map<string, string[][]>();
    for (const id of order) {
        const gate = gateMap.get(id);
        if (!gate) {
            cutSets.set(id, [[id]]);
            continue;
        }

        yield snapshot(
            `Expand gate ${id} (${gate.type}) from its ${gate.inputs.length} child cut-set famil${gate.inputs.length === 1 ? "y" : "ies"}.`,
            1,
            id,
            cutSets.get(id) ?? [],
        );
        step += 1;

        const childFamilies = gate.inputs.map((child) => cutSets.get(child) ?? []);
        let result: string[][];
        if (gate.type === "OR") {
            result = dedupe(childFamilies.flat());
            yield snapshot(
                `OR gate ${id}: unite the children into ${result.length} cut set(s) ${result.map((set) => `{${set.join(",")}}`).join(" ") || "{}"}.`,
                2,
                id,
                result,
            );
        } else {
            result = [[]];
            for (const family of childFamilies) {
                const next: string[][] = [];
                for (const left of result) {
                    for (const right of family) {
                        next.push([...left, ...right]);
                    }
                }
                result = dedupe(next);
            }
            yield snapshot(
                `AND gate ${id}: the cross product gives ${result.length} cut set(s) ${result.map((set) => `{${set.join(",")}}`).join(" ") || "{}"}.`,
                3,
                id,
                result,
            );
        }
        cutSets.set(id, result);
        finalized.add(id);
        step += 1;
    }

    const raw = cutSets.get(top) ?? [];
    const minimal = minimize(raw);
    yield snapshot(
        `Remove every cut set that contains a smaller one: ${raw.length} raw set(s) become ${minimal.length} minimal set(s).`,
        4,
        null,
        minimal,
    );
    step += 1;

    yield snapshot(
        `The minimal cut sets ${minimal.map((set) => `{${set.join(",")}}`).join(" ")} describe every way the top event ${top} can happen.`,
        5,
        null,
        minimal,
    );
    step += 1;

    const singlePoints = minimal.filter((set) => set.length === 1).map((set) => set[0] as string).sort();
    yield snapshot(
        singlePoints.length > 0
            ? `Minimal cut sets ${minimal.map((set) => `{${set.join(",")}}`).join(" ")}; single points of failure: ${singlePoints.join(", ")}.`
            : `Minimal cut sets ${minimal.map((set) => `{${set.join(",")}}`).join(" ")}; no single point of failure.`,
        6,
        null,
        minimal,
        { singlePoints },
    );
    step += 1;

    yield snapshot(
        `Done: the top event ${top} has ${minimal.length} minimal cut set(s).`,
        7,
        null,
        minimal,
        { singlePoints, stepCount: step },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Follow the logic of the tree. A basic event alone can trigger its own cut set. Any branch of an OR gate can trigger the top event, so OR collects alternatives. Every branch of an AND gate must trigger together, so AND combines alternatives by pairing. Finally, drop alternatives that are needlessly larger than another.",
        invariants: [
            "Every stored cut set is a subset of basic events that can trigger its gate.",
            "OR gates only add alternatives; AND gates only combine them.",
            "After minimization no kept cut set contains another kept cut set.",
        ],
        correctness:
            "By induction over the gate order, the family stored for a gate is exactly the family of subsets that force that gate, because OR is logical disjunction of alternatives and AND is conjunction distributed over them (the cross product). Deduplication changes no subset. Removing a set that contains a kept set is sound because a superset is implied by its subset, and it leaves one representative of every minimal alternative. Hence the final family is exactly the minimal cut sets of the top event.",
        complexityRationale:
            "Each AND gate multiplies the family sizes of its children and each OR gate adds them, so the number of cut sets can grow exponentially in the number of basic events; the final minimization compares families pairwise. With k basic events the worst case is bounded by the 2^k subsets of basic events, and each gate is expanded once.",
        uses: [
            "Reliability and safety analysis of engineering systems",
            "Identifying single points of failure in critical infrastructure",
            "Probabilistic risk assessment when cut sets receive failure probabilities",
        ],
        references: [
            "Vesely, Fault Tree Handbook, U.S. Nuclear Regulatory Commission, 1981",
            "Rauzy, Mathematical foundations of minimal cut sets, IEEE Transactions on Reliability, 2001",
            "Ruijters and Stoelinga, Fault tree analysis: a survey of the state-of-the-art, Computer Science Review, 2015",
        ],
        workedExample:
            "With T = OR(G1, G2), G1 = AND(A, B), and G2 = OR(B, C), the raw cut sets are {A,B}, {B}, {C}. Since {B} is contained in {A,B}, the minimal cut sets are {B} and {C}, so B is a single point of failure.",
    },
    id: "fault-tree-analysis",
    name: "Fault Tree Analysis",
    category: "tree",
    complexity: { time: "O(2^k·g)", space: "O(cut sets)" },
    defaultInput: { gates: DEFAULT_GATES, basic: DEFAULT_BASIC, top: DEFAULT_TOP },
    visualType: "tree",
    run,
    pseudocode: [
        "read the fault tree, its gates, and its basic events",
        "visit gates bottom-up from the basic events to the top",
        "for an OR gate, unite the cut sets of its children",
        "for an AND gate, take the cross product of the children's cut sets",
        "remove any cut set that contains another cut set",
        "the remaining minimal cut sets describe how the top event can happen",
        "a singleton minimal cut set is a single point of failure",
        "done: report the minimal cut sets",
    ],
};

export default module;
