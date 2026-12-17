/**
 * multi-granularity-locking.test.ts - Independent lock-manager simulation,
 * per-frame compatibility and intention invariants, queue ordering, frame
 * shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./multi-granularity-locking";
import type { VisualFrame } from "@/types";

type Mode = "IS" | "IX" | "S" | "X" | "SIX";

const HIERARCHY = [
    "db",
    "db.t0",
    "db.t1",
    "db.t0.p0",
    "db.t0.p1",
    "db.t0.p0.r0",
    "db.t0.p0.r1",
    "db.t0.p1.r2",
    "db.t1.p2",
];

const MATRIX: Record<Mode, Record<Mode, boolean>> = {
    IS: { IS: true, IX: true, S: true, X: false, SIX: true },
    IX: { IS: true, IX: true, S: false, X: false, SIX: false },
    S: { IS: true, IX: false, S: true, X: false, SIX: false },
    X: { IS: false, IX: false, S: false, X: false, SIX: false },
    SIX: { IS: true, IX: false, S: false, X: false, SIX: false },
};

interface Entry {
    node: string;
    txn: string;
    mode: Mode;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function parentOf(node: string): string | null {
    const index = node.lastIndexOf(".");
    return index < 0 ? null : node.slice(0, index);
}

function pathTo(node: string): string[] {
    const path: string[] = [];
    let cursor: string | null = node;
    while (cursor !== null) {
        path.unshift(cursor);
        cursor = parentOf(cursor);
    }
    return path;
}

function upgrade(current: Mode, requested: Mode): Mode {
    const caps = new Set<string>();
    for (const mode of [current, requested]) {
        if (mode === "IS") caps.add("is");
        else if (mode === "IX") caps.add("ix");
        else if (mode === "S") caps.add("s");
        else if (mode === "X") caps.add("x");
        else {
            caps.add("s");
            caps.add("ix");
        }
    }
    if (caps.has("x")) return "X";
    if (caps.has("s") && caps.has("ix")) return "SIX";
    if (caps.has("s")) return "S";
    if (caps.has("ix")) return "IX";
    return "IS";
}

/** Independent lock manager written with maps instead of the module's arrays. */
function reference(operations: string[]): { locks: string[]; queue: string[] } {
    const locks = new Map<string, Map<string, Mode>>();
    const queue: Array<{ txn: string; node: string; mode: Mode }> = [];
    const group = (node: string): Map<string, Mode> => locks.get(node) ?? new Map<string, Mode>();
    const descendants = (node: string): string[] =>
        HIERARCHY.filter((other) => other.startsWith(`${node}.`));
    const covers = (node: string, txn: string, needed: Mode): boolean => {
        const current = group(node).get(txn);
        if (current === undefined) return false;
        return needed === "IS" ? true : ["IX", "X", "SIX"].includes(current);
    };
    const compatible = (node: string, txn: string, mode: Mode): boolean =>
        [...group(node)].every(([other, held]) => other === txn || MATRIX[mode][held]);

    const tryLock = (txn: string, node: string, mode: Mode): boolean => {
        for (const ancestor of pathTo(node)) {
            const needed: Mode =
                ancestor === node ? mode : mode === "S" || mode === "IS" ? "IS" : "IX";
            if (covers(ancestor, txn, needed)) continue;
            if (!compatible(ancestor, txn, needed)) {
                queue.push({ txn, node, mode });
                return false;
            }
            const current = group(ancestor).get(txn);
            const updated = current === undefined ? needed : upgrade(current, needed);
            const table = locks.get(ancestor) ?? new Map<string, Mode>();
            table.set(txn, updated);
            locks.set(ancestor, table);
        }
        return true;
    };

    const release = (txn: string, node: string): void => {
        locks.get(node)?.delete(txn);
        let cursor = parentOf(node);
        while (cursor !== null) {
            if (descendants(cursor).some((other) => group(other).has(txn))) break;
            if (!group(cursor).has(txn)) break;
            locks.get(cursor)?.delete(txn);
            cursor = parentOf(cursor);
        }
        const pending = queue.splice(0, queue.length);
        for (const request of pending) tryLock(request.txn, request.node, request.mode);
    };

    for (const operation of operations) {
        const [kind, txn, modeOrNode, maybeNode] = operation.split(/\s+/);
        if (kind === "lock")
            tryLock(
                txn as string,
                maybeNode as string,
                (modeOrNode as string).toUpperCase() as Mode,
            );
        else if (kind === "unlock") release(txn as string, modeOrNode as string);
    }

    return {
        locks: HIERARCHY.flatMap((node) =>
            [...group(node)].map(([txn, mode]) => `${node}:${txn}:${mode}`),
        ),
        queue: queue.map((request) => `${request.txn}:${request.node}:${request.mode}`),
    };
}

function parseEntries(entries: string[]): Entry[] {
    return entries.map((entry) => {
        const [node, txn, mode] = entry.split(":");
        return { node: node as string, txn: txn as string, mode: mode as Mode };
    });
}

describe("Multi-Granularity Locking", () => {
    const operations = (mod.defaultInput as { operations: string[] }).operations;

    it("matches an independent lock-manager simulation", () => {
        const expected = reference(operations);
        const final = collect().at(-1)!;
        expect((final.meta["locks"] as string[]).slice().sort()).toEqual(
            expected.locks.slice().sort(),
        );
        expect(final.meta["queue"]).toEqual(expected.queue);
        expect(final.meta["queue"]).toEqual([]);
    });

    it("keeps compatibility and ancestor intentions on every frame", () => {
        for (const frame of collect()) {
            const entries = parseEntries(frame.meta["locks"] as string[]);
            const keys = entries.map((entry) => `${entry.node}|${entry.txn}`);
            expect(new Set(keys).size).toBe(keys.length);
            for (let i = 0; i < entries.length; i += 1) {
                for (let j = i + 1; j < entries.length; j += 1) {
                    const a = entries[i] as Entry;
                    const b = entries[j] as Entry;
                    if (a.node !== b.node || a.txn === b.txn) continue;
                    expect(MATRIX[a.mode][b.mode]).toBe(true);
                }
            }
            for (const entry of entries) {
                let cursor = parentOf(entry.node);
                while (cursor !== null) {
                    const ancestor = entries.find(
                        (other) => other.node === cursor && other.txn === entry.txn,
                    );
                    expect(ancestor).toBeDefined();
                    if (entry.mode === "IS" || entry.mode === "S") {
                        expect(ancestor?.mode).toBeDefined();
                    } else {
                        expect(["IX", "X", "SIX"]).toContain(ancestor?.mode);
                    }
                    cursor = parentOf(cursor);
                }
            }
        }
    });

    it("queues a conflicting table request and grants it after the releases", () => {
        const frames = collect();
        const queued = frames.filter((frame) => (frame.meta["queue"] as string[]).length > 0);
        expect(queued.length).toBeGreaterThan(0);
        expect(queued[0]?.meta["queue"]).toContain("T3:db.t0:X");
        const final = frames.at(-1)!;
        expect(final.meta["locks"]).toContain("db.t0:T3:X");
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(HIERARCHY.length);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
