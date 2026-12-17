/**
 * kafka-cooperative-rebalance.test.ts - Assignment validity, balance, sticky
 * movement, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./kafka-cooperative-rebalance";
import type { VisualFrame } from "@/types";

interface Case {
    consumers: string[];
    partitions: number;
    join?: string;
    leave?: string;
    strategy?: string;
}

function framesFor(input: unknown): VisualFrame[] {
    return [...mod.run(input)] as VisualFrame[];
}

function checkFrames(frames: VisualFrame[], partitions: number, requireAllLines = false): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBe((frame.meta["rows"] as number) * partitions);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
    });
    if (requireAllLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(used.size).toBe(mod.pseudocode?.length ?? 0);
    }
}

/** Eager round-robin assignment after the membership change. */
function eagerOwners(members: string[], partitions: number): string[] {
    return Array.from(
        { length: partitions },
        (_, partition) => members[partition % members.length]!,
    );
}

describe("Kafka cooperative rebalance", () => {
    const cases: Case[] = [
        { consumers: ["c1", "c2", "c3"], partitions: 6, join: "c4", strategy: "cooperative" },
        { consumers: ["c1", "c2", "c3"], partitions: 6, leave: "c3", strategy: "cooperative" },
        { consumers: ["a", "b"], partitions: 7, join: "c", strategy: "cooperative" },
        { consumers: ["c1", "c2", "c3"], partitions: 6, join: "c4", strategy: "eager" },
    ];

    it("assigns every partition exactly once and balances the load", () => {
        for (const input of cases) {
            const frames = framesFor(input);
            const members = [...input.consumers];
            if (input.leave) members.splice(members.indexOf(input.leave), 1);
            if (input.join && !members.includes(input.join)) members.push(input.join);
            checkFrames(frames, input.partitions, input === cases[0]);
            const final = frames.at(-1)!;
            const owners = final.meta["owners"] as string[];
            expect(owners).toHaveLength(input.partitions);
            expect(owners.every((owner) => owner.length > 0)).toBe(true);
            const loads = members.map(
                (member) => owners.filter((owner) => owner === member).length,
            );
            expect(Math.max(...loads) - Math.min(...loads)).toBeLessThanOrEqual(1);
            expect(loads.reduce((sum, load) => sum + load, 0)).toBe(input.partitions);
        }
    });

    it("never leaves a partition with a departed consumer", () => {
        const frames = framesFor({ consumers: ["c1", "c2", "c3"], partitions: 6, leave: "c2" });
        const owners = frames.at(-1)!.meta["owners"] as string[];
        expect(owners).not.toContain("c2");
    });

    it("moves no more partitions than eager rebalancing", () => {
        const input: Case = {
            consumers: ["c1", "c2", "c3"],
            partitions: 6,
            join: "c4",
            strategy: "cooperative",
        };
        const frames = framesFor(input);
        const final = frames.at(-1)!;
        const previous = final.meta["previousOwners"] as string[];
        const owners = final.meta["owners"] as string[];
        const eager = eagerOwners(["c1", "c2", "c3", "c4"], 6);
        const eagerMoved = eager.filter((owner, partition) => owner !== previous[partition]).length;
        const cooperativeMoved = owners.filter(
            (owner, partition) => owner !== previous[partition],
        ).length;
        expect(cooperativeMoved).toBeLessThanOrEqual(eagerMoved);
        expect(Number(final.meta["moved"])).toBe(cooperativeMoved);
    });

    it("is deterministic across runs", () => {
        const first = framesFor(mod.defaultInput).at(-1)!;
        const second = framesFor(mod.defaultInput).at(-1)!;
        expect(first.meta["owners"]).toEqual(second.meta["owners"]);
        expect(first.meta["moved"]).toBe(second.meta["moved"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});
