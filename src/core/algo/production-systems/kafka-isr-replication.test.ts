/**
 * kafka-isr-replication.test.ts - Independent offset reference, ISR invariants, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod, {
    isrFetch,
    isrInit,
    isrRejoin,
    isrTimeout,
    recomputeHighWatermark,
} from "./kafka-isr-replication";
import type { VisualFrame } from "@/types";

interface IsrEvent {
    type: "produce" | "fetch" | "timeout" | "failover" | "rejoin";
    replica?: number;
}

/** Independent offset bookkeeping with plain arrays. */
function reference(replicas: number, events: IsrEvent[]) {
    const leo = Array.from({ length: replicas }, () => 0);
    const online = Array.from({ length: replicas }, () => true);
    let leader = 0;
    let isr = Array.from({ length: replicas }, (_unused, i) => i);
    let hw = 0;
    let committed = 0;
    let epoch = 0;
    let unclean = false;
    for (const event of events) {
        if (event.type === "produce") {
            leo[leader]! += 1;
        } else if (event.type === "fetch" && event.replica !== undefined) {
            const r = event.replica;
            if (r !== leader && online[r]) {
                leo[r] = leo[leader]!;
                if (!isr.includes(r) && leo[r]! >= hw) isr.push(r);
            }
        } else if (event.type === "timeout" && event.replica !== undefined) {
            const r = event.replica;
            if (r !== leader && isr.includes(r) && leo[r]! < leo[leader]!) {
                isr = isr.filter((member) => member !== r);
            }
        } else if (event.type === "failover") {
            online[leader] = false;
            isr = isr.filter((member) => member !== leader);
            if (isr.length > 0) {
                leader = isr.reduce((best, r) => (leo[r]! > leo[best]! ? r : best), isr[0]!);
                unclean = false;
            } else {
                const candidates = online.map((up, r) => ({ up, r })).filter((entry) => entry.up);
                leader = candidates.reduce(
                    (best, entry) => (leo[entry.r]! > leo[best.r]! ? entry : best),
                    candidates[0]!,
                ).r;
                unclean = true;
            }
            epoch += 1;
        } else if (event.type === "rejoin" && event.replica !== undefined) {
            const r = event.replica;
            online[r] = true;
            leo[r] = Math.min(leo[r]!, hw);
        }
        if (isr.length > 0) {
            hw = Math.min(...isr.map((r) => leo[r]!));
            committed = hw;
        }
    }
    return { leader, isr: [...isr].sort((a, b) => a - b), leo, hw, committed, epoch, unclean };
}

function checkFrames(frames: VisualFrame[], cols: number): void {
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(4 * cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(4);
        const isr = frame.meta["isr"] as number[];
        const leo = frame.meta["leo"] as number[];
        const hw = Number(frame.meta["hw"]);
        if (isr.length > 0) {
            expect(hw).toBe(Math.min(...isr.map((replica) => leo[replica]!)));
            expect(isr).toContain(Number(frame.meta["leader"]));
        }
        expect(Number(frame.meta["committed"])).toBe(hw);
    });
}

describe("Kafka in-sync replica replication", () => {
    const events: IsrEvent[] = (mod.defaultInput as { events: IsrEvent[] }).events;

    it("matches an independent offset reference on the default events", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 3);
        const expected = reference(3, events);
        const final = frames[frames.length - 1]!.meta;
        expect(final["leader"]).toBe(expected.leader);
        expect(final["isr"]).toEqual(expected.isr);
        expect(final["leo"]).toEqual(expected.leo);
        expect(final["hw"]).toBe(expected.hw);
        expect(final["committed"]).toBe(expected.committed);
        expect(final["epoch"]).toBe(expected.epoch);
        expect(final["unclean"]).toBe(expected.unclean);
    });

    it("never lets the high watermark fall in the default run", () => {
        let previous = 0;
        for (const frame of mod.run(mod.defaultInput)) {
            const hw = Number(frame.meta["hw"]);
            expect(hw).toBeGreaterThanOrEqual(previous);
            previous = hw;
        }
    });

    it("removes lagging followers and readmits them after they catch up", () => {
        const cluster = isrInit(3);
        cluster.leo = [4, 4, 0];
        expect(isrTimeout(cluster, 0)).toBe(false);
        expect(isrTimeout(cluster, 2)).toBe(true);
        expect(cluster.isr).toEqual([0, 1]);
        expect(isrFetch(cluster, 2)).toBe(true);
        expect(cluster.isr).toEqual([0, 1, 2]);
        expect(recomputeHighWatermark(cluster)).toBe(4);
    });

    it("truncates a returning replica to the high watermark", () => {
        const cluster = isrInit(3);
        cluster.leo = [5, 3, 3];
        cluster.isr = [0];
        cluster.hw = 3;
        isrRejoin(cluster, 1);
        expect(cluster.leo[1]).toBe(3);
        expect(cluster.online[1]).toBe(true);
    });

    it("emits well-formed frames covering every pseudocode line and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 3);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(first).toEqual(second);
    });
});
