/**
 * hashgraph-consensus.test.ts - Independent reachability, round monotonicity,
 * witness uniqueness, fame recount, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hashgraph-consensus";
import type { VisualFrame } from "@/types";

interface NodeInfo {
    id: number;
    creator: number;
    round: number;
    witness: boolean;
    parents: number[];
    ancestors: number;
}

function collect(frame: VisualFrame): NodeInfo[] {
    return frame.entities.map((entity) => ({
        id: Number(entity.metadata["id"] ?? Number(entity.id.replace("event-", ""))),
        creator: Number(entity.metadata["creator"]),
        round: Number(entity.metadata["round"]),
        witness: entity.metadata["witness"] === true,
        parents: [Number(entity.metadata["selfParent"]), Number(entity.metadata["otherParent"])].filter(
            (parent) => parent >= 0,
        ),
        ancestors: Number(entity.metadata["ancestors"]),
    }));
}

function ancestorSets(nodes: NodeInfo[]): Map<number, Set<number>> {
    const parents = new Map(nodes.map((node) => [node.id, node.parents]));
    const sets = new Map<number, Set<number>>();
    for (const node of [...nodes].sort((a, b) => a.id - b.id)) {
        const set = new Set<number>();
        for (const parent of parents.get(node.id) ?? []) {
            set.add(parent);
            for (const entry of sets.get(parent) ?? []) {
                set.add(entry);
            }
        }
        sets.set(node.id, set);
    }
    return sets;
}

describe("Hashgraph consensus (teaching model)", () => {
    it("builds a causal DAG with correct ancestor sets and monotone rounds", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(5);
        const seenLines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            seenLines.add(frame.codeLineNumber ?? -1);
        });
        expect(seenLines.size).toBe(mod.pseudocode?.length);

        const nodes = collect(frames[frames.length - 1] as VisualFrame);
        const sets = ancestorSets(nodes);
        for (const node of nodes) {
            expect((sets.get(node.id) ?? new Set()).size).toBe(node.ancestors);
            for (const parent of node.parents) {
                const parentNode = nodes.find((candidate) => candidate.id === parent);
                expect(parentNode).toBeDefined();
                expect(node.round).toBeGreaterThanOrEqual(parentNode?.round ?? 0);
            }
        }
    });

    it("has one witness per member and round and reproduces the fame vote", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const finalFrame = frames[frames.length - 1] as VisualFrame;
        const nodes = collect(finalFrame);
        const sets = ancestorSets(nodes);
        const witnesses = nodes.filter((node) => node.witness);
        const keys = new Set(witnesses.map((node) => `${node.creator}:${node.round}`));
        expect(keys.size).toBe(witnesses.length);

        const famous = new Set((finalFrame.meta["famous"] as number[]) ?? []);
        for (const witness of witnesses) {
            const voters = witnesses.filter((node) => node.round === witness.round + 1);
            if (voters.length === 0) {
                continue;
            }
            const seen = voters.filter((voter) => (sets.get(voter.id) ?? new Set()).has(witness.id)).length;
            const expected = seen * 3 > voters.length * 2;
            expect(famous.has(witness.id)).toBe(expected);
        }
    });

    it("orders every event after its parents", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const orderFrame = frames.filter((frame) => Array.isArray(frame.meta["order"]) && (frame.meta["order"] as number[]).length > 0).at(-1) as VisualFrame;
        const order = orderFrame.meta["order"] as number[];
        const nodes = collect(orderFrame);
        expect(order.length).toBe(nodes.length);
        expect(new Set(order).size).toBe(nodes.length);
        const position = new Map(order.map((id, index) => [id, index]));
        for (const node of nodes) {
            for (const parent of node.parents) {
                expect(position.get(parent) ?? Infinity).toBeLessThan(position.get(node.id) ?? -1);
            }
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
