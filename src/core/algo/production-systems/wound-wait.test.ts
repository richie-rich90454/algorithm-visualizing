/** wound-wait.test.ts - Acyclic waits, direction invariant, mutual exclusion, frames. */

import { describe, expect, it } from "vitest";
import mod, { simulateWoundWait, type LockOp, type WoundWaitEvent } from "./wound-wait";
import type { VisualFrame } from "@/types";

const transactions = ["T1", "T2", "T3"];

function timestamp(txn: string): number {
    return transactions.indexOf(txn) + 1;
}

function hasCycle(event: WoundWaitEvent): boolean {
    const edges = new Map<string, string[]>();
    for (const [resource, queue] of Object.entries(event.waiters)) {
        const owner = event.owners[resource] ?? null;
        if (!owner) continue;
        for (const waiter of queue) {
            const list = edges.get(waiter) ?? [];
            list.push(owner);
            edges.set(waiter, list);
        }
    }
    const visiting = new Set<string>();
    const done = new Set<string>();
    const visit = (node: string): boolean => {
        if (visiting.has(node)) return true;
        if (done.has(node)) return false;
        visiting.add(node);
        for (const next of edges.get(node) ?? []) if (visit(next)) return true;
        visiting.delete(node);
        done.add(node);
        return false;
    };
    return [...edges.keys()].some(visit);
}

function checkFrames(frames: VisualFrame[], rows: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(rows * 3);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Wound-wait", () => {
    it("keeps wait edges younger-to-older and acyclic", () => {
        const ops: LockOp[] = [
            { type: "lock", txn: "T2", resource: "R" },
            { type: "lock", txn: "T1", resource: "R" },
            { type: "lock", txn: "T3", resource: "R" },
            { type: "lock", txn: "T1", resource: "S" },
            { type: "release", txn: "T1", resource: "R" },
            { type: "lock", txn: "T2", resource: "S" },
            { type: "release", txn: "T1", resource: "S" },
            { type: "release", txn: "T3", resource: "R" },
        ];
        const events = simulateWoundWait(ops, transactions);
        for (const event of events) {
            expect(hasCycle(event)).toBe(false);
            for (const [resource, queue] of Object.entries(event.waiters)) {
                const owner = event.owners[resource] ?? null;
                if (!owner) continue;
                for (const waiter of queue)
                    expect(timestamp(waiter)).toBeGreaterThan(timestamp(owner));
            }
            const heldBy = new Map<string, string>();
            for (const [txn, locks] of Object.entries(event.held)) {
                if (event.status[txn] === "aborted") expect(locks).toHaveLength(0);
                for (const lock of locks) {
                    expect(heldBy.has(lock)).toBe(false);
                    heldBy.set(lock, txn);
                }
            }
            if (event.action === "wounds" && event.victim) {
                expect(timestamp(event.victim)).toBeGreaterThan(timestamp(event.txn));
            }
        }
    });

    it("wounds only younger holders and never blocks an older one", () => {
        const ops: LockOp[] = [
            { type: "lock", txn: "T3", resource: "A" },
            { type: "lock", txn: "T1", resource: "A" },
            { type: "lock", txn: "T2", resource: "A" },
            { type: "release", txn: "T1", resource: "A" },
        ];
        const events = simulateWoundWait(ops, transactions);
        expect(events.some((event) => event.action === "wounds" && event.victim === "T3")).toBe(
            true,
        );
        expect(events.some((event) => event.action === "waits" && event.txn === "T2")).toBe(true);
        expect(events.filter((event) => event.grants.length > 0).length).toBeGreaterThan(0);
        expect(simulateWoundWait(ops, transactions)).toEqual(events);
    });

    it("emits well-formed frames, references every line, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, transactions.length);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
        expect([...mod.run(mod.defaultInput)]).toEqual(frames);
    });
});
