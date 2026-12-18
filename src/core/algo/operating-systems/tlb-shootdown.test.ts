/**
 * tlb-shootdown.test.ts - Independent TLB/page-table replay oracle, stale
 * entry safety, frame shape, line coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./tlb-shootdown";
import type { VisualFrame } from "@/types";

interface Operation {
    op: "map" | "unmap" | "access";
    page: number;
    frame?: number;
    cpu?: number;
}

interface Task {
    cpus: number;
    tlbSize: number;
    operations: Operation[];
}

interface TlbEntry {
    page: number;
    frame: number;
}

interface AccessRecord {
    cpu: number;
    page: number;
    frame: number | null;
    source: "tlb" | "walk" | "fault";
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent replay: a plain page table and FIFO TLBs. */
function oracle(task: Task): {
    pageTable: Record<string, number>;
    tlbs: string[][];
    log: AccessRecord[];
} {
    const pageTable = new Map<number, number>();
    const tlbs: TlbEntry[][] = Array.from({ length: task.cpus }, () => []);
    const log: AccessRecord[] = [];
    for (const operation of task.operations) {
        if (operation.op === "map") {
            pageTable.set(operation.page, operation.frame ?? operation.page + 10);
        } else if (operation.op === "unmap") {
            pageTable.delete(operation.page);
            for (const tlb of tlbs) {
                const at = tlb.findIndex((entry) => entry.page === operation.page);
                if (at >= 0) tlb.splice(at, 1);
            }
        } else {
            const cpu = Math.min(operation.cpu ?? 0, task.cpus - 1);
            const tlb = tlbs[cpu] as TlbEntry[];
            const hit = tlb.find((entry) => entry.page === operation.page);
            if (hit) {
                log.push({ cpu, page: operation.page, frame: hit.frame, source: "tlb" });
            } else if (pageTable.has(operation.page)) {
                const frame = pageTable.get(operation.page) as number;
                if (tlb.length >= task.tlbSize) tlb.shift();
                tlb.push({ page: operation.page, frame });
                log.push({ cpu, page: operation.page, frame, source: "walk" });
            } else {
                log.push({ cpu, page: operation.page, frame: null, source: "fault" });
            }
        }
    }
    return {
        pageTable: Object.fromEntries([...pageTable].map(([page, frame]) => [String(page), frame])),
        tlbs: tlbs.map((tlb) => tlb.map((entry) => `${entry.page}:${entry.frame}`)),
        log,
    };
}

function checkFrames(frames: VisualFrame[], task: Task): void {
    const lines = mod.pseudocode ?? [];
    const seen = new Set<number>();
    const pages = new Set(task.operations.map((operation) => operation.page)).size;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(task.cpus * task.tlbSize + pages);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        expect(frame.meta["rows"]).toBe(task.cpus + 1);
        seen.add(frame.codeLineNumber as number);
    });
    expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, i) => i));
}

describe("TLB Shootdown", () => {
    const task = mod.defaultInput as Task;

    it("matches an independent TLB and page-table replay", () => {
        const expected = oracle(task);
        const last = collect().at(-1)!;
        const pageTable = last.meta["pageTable"] as Record<string, number>;
        for (const page of Object.keys(pageTable)) {
            expect(pageTable[page]).toBe(expected.pageTable[page] ?? -1);
        }
        expect(last.meta["tlbs"]).toEqual(expected.tlbs);
        expect(last.meta["accessLog"]).toEqual(expected.log);
    });

    it("keeps stale copies visible only while acknowledgments are pending", () => {
        const frames = collect();
        let sawPending = false;
        for (const frame of frames) {
            const pending = frame.meta["pendingAcks"] as number[];
            const stale = frame.entities.filter((entity) => entity.metadata["stale"] === true);
            for (const cell of stale) expect(pending).toContain(Number(cell.metadata["row"]));
            if (frame.codeLineNumber === 4) expect(stale).toHaveLength(pending.length);
            if (pending.length === 0) expect(stale).toHaveLength(0);
            if (pending.length > 0) sawPending = true;
        }
        expect(sawPending).toBe(true);
    });

    it("never serves a stale translation after an unmap", () => {
        const last = collect().at(-1)!;
        const log = last.meta["accessLog"] as unknown as AccessRecord[];
        expect(log).toEqual(oracle(task).log);
        const sources = new Set(log.map((record) => record.source));
        expect(sources.has("tlb")).toBe(true);
        expect(sources.has("walk")).toBe(true);
        expect(sources.has("fault")).toBe(true);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames(collect(), task);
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
