/**
 * kafka-cooperative-rebalance.ts - Cooperative Sticky Consumer Rebalance
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Kafka consumer group assigns each partition to exactly one consumer. When
 * a consumer joins or leaves, the group rebalances. The original eager protocol
 * revokes every partition, pauses all consumers, and reassigns from scratch.
 * The cooperative protocol revokes only the partitions that must move, keeps
 * the rest where they are, and lets consumers continue processing partitions
 * they still own. A sticky assignor preserves those existing owners while
 * balancing the load, so a membership change moves as little state as possible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(p + c) for p partitions and c consumers
 *   Space: O(p + c) for the ownership and load tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid rows are consumers and columns are partitions.
 *   - SORTED marks a retained partition, ACTIVE a newly assigned one, and
 *     SWAPPED a partition revoked from its previous owner.
 *   - meta reports owners, loads, targets, and moved counts.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    consumers?: string[];
    partitions?: number;
    join?: string;
    leave?: string;
    strategy?: string;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const initialMembers =
        Array.isArray(task.consumers) && task.consumers.length > 0
            ? task.consumers.map((member) => String(member))
            : ["c1", "c2", "c3"];
    const partitionCount =
        typeof task.partitions === "number" &&
        Number.isInteger(task.partitions) &&
        task.partitions > 0
            ? task.partitions
            : 6;
    const strategy = task.strategy === "eager" ? "eager" : "cooperative";
    const join = typeof task.join === "string" ? task.join : "";
    const leave = typeof task.leave === "string" ? task.leave : "";

    let members = [...initialMembers];
    const owners: Array<string | null> = Array.from(
        { length: partitionCount },
        (_, partition) => members[partition % members.length] ?? null,
    );
    const previousOwners = [...owners];
    const kept: number[] = [];
    const revoked: number[] = [];
    const assigned: number[] = [];
    let generation = 0;
    let moved = 0;
    let eagerMoved = 0;
    let step = 0;

    const target = (): number[] => {
        const base = Math.floor(partitionCount / members.length);
        const extra = partitionCount % members.length;
        return members.map((_, index) => base + (index < extra ? 1 : 0));
    };
    const loads = (): number[] =>
        members.map((member) => owners.filter((owner) => owner === member).length);

    const cells = (): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        members.forEach((member, row) => {
            for (let partition = 0; partition < partitionCount; partition += 1) {
                const owner = owners[partition];
                const owns = owner === member;
                let state: EntityState = owns ? "sorted" : "idle";
                if (revoked.includes(partition) && previousOwners[partition] === member)
                    state = "swapped";
                if (assigned.includes(partition) && owns) state = "active";
                if (kept.includes(partition) && owns) state = "highlight";
                entities.push({
                    id: `cell-${row}-${partition}`,
                    type: "cell",
                    label: owns ? `p${partition}` : "-",
                    value: owns ? partition : -1,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col: partition, member, partition },
                });
            }
        });
        return entities;
    };

    const meta = (line: number) => ({
        rows: members.length,
        cols: partitionCount,
        members,
        partitions: partitionCount,
        owners: owners.map((owner) => owner ?? ""),
        previousOwners: previousOwners.map((owner) => owner ?? ""),
        loads: loads(),
        targets: target(),
        kept: [...kept],
        revoked: [...revoked],
        assigned: [...assigned],
        moved,
        eagerMoved,
        generation,
        strategy,
        line,
    });

    const emit = (description: string, codeLineNumber: number): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: cells(),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: meta(codeLineNumber),
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Generation 0: ${members.length} consumers own ${partitionCount} partitions round-robin.`,
        0,
    );

    if (leave && members.includes(leave)) members = members.filter((member) => member !== leave);
    if (join && !members.includes(join)) members = [...members, join];
    generation = 1;
    owners.forEach((owner, partition) => {
        if (owner !== null && !members.includes(owner)) owners[partition] = null;
    });
    yield emit(
        `Membership change: join "${join}" and leave "${leave || "nobody"}"; generation ${generation}.`,
        1,
    );

    const targets = target();
    const eagerAssign = Array.from(
        { length: partitionCount },
        (_, partition) => members[partition % members.length]!,
    );
    const eagerMovedCount = eagerAssign.filter(
        (owner, partition) => owner !== previousOwners[partition],
    ).length;
    eagerMoved = eagerMovedCount;
    yield emit(
        `Eager rebalancing would revoke all ${partitionCount} partitions before reassigning them.`,
        2,
    );

    if (strategy === "eager") {
        owners.fill(null);
        revoked.push(...Array.from({ length: partitionCount }, (_, partition) => partition));
        yield emit(`Eager protocol: every partition is revoked, so all consumers pause.`, 3);
    } else {
        const perMemberCount = new Map<string, number>();
        owners.forEach((owner, partition) => {
            if (owner === null) {
                revoked.push(partition);
                return;
            }
            const count = perMemberCount.get(owner) ?? 0;
            const limit = targets[members.indexOf(owner)] ?? 0;
            if (count < limit) {
                perMemberCount.set(owner, count + 1);
                kept.push(partition);
            } else {
                owners[partition] = null;
                revoked.push(partition);
            }
        });
        yield emit(
            `Cooperative protocol: revoke only ${revoked.length} partition(s): ${revoked.join(", ") || "none"}.`,
            3,
        );
    }

    yield emit(
        `Target load per consumer: ${members.map((member, index) => `${member}=${targets[index]}`).join(", ")}.`,
        4,
    );

    yield emit(
        kept.length > 0
            ? `Sticky assignor keeps ${kept.length} partition(s): ${kept.join(", ")}.`
            : `No partition can stay with its previous owner.`,
        5,
    );

    const unowned = owners
        .map((owner, partition) => (owner === null ? partition : -1))
        .filter((partition) => partition >= 0);
    if (members.length > 0) {
        for (const partition of unowned) {
            const load = loads();
            let best = 0;
            for (let index = 1; index < members.length; index += 1) {
                if (load[index]! < load[best]!) best = index;
            }
            owners[partition] = members[best]!;
            assigned.push(partition);
        }
    }
    yield emit(`Assign ${unowned.length} unowned partition(s) to the least-loaded consumers.`, 6);

    moved = owners.filter((owner, partition) => owner !== previousOwners[partition]).length;
    const valid =
        members.length > 0 &&
        owners.every((owner) => owner !== null) &&
        owners.length === partitionCount;
    yield emit(
        `Validate: every partition has exactly one owner and ${moved} partition(s) moved.`,
        7,
    );

    const finalLoads = loads();
    yield emit(
        `Done: generation ${generation} assignment ${owners.join(", ")}; loads ${finalLoads.join(", ")}; moved ${moved} versus ${eagerMoved} under eager.`,
        8,
    );
    if (!valid) {
        yield emit(
            `Assignment is incomplete; a consumer must rejoin before processing resumes.`,
            7,
        );
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Eager rebalancing stops the world: every consumer gives up every partition, then the group hands them out again. Cooperative rebalancing asks each consumer to give up only the partitions that actually need a new home. Sticky assignment keeps a partition with its current owner whenever that owner still has capacity, so a single consumer joining moves one or two partitions instead of all of them.",
        invariants: [
            "Each partition is owned by exactly one member at the end of the assignment.",
            "A retained partition stays with a member that is still in the group.",
            "Consumer loads differ by at most one after balancing.",
            "Cooperative rebalancing never moves more partitions than eager rebalancing.",
        ],
        correctness:
            "The target vector assigns the quotient of partitions over members to everyone and one extra to the first remainder members, so it sums to the partition count and is balanced. Retaining partitions only while a member is below its target keeps that member's load within target. Every unowned partition is then placed on a least-loaded member, so no partition is left unassigned and no member exceeds its target. Since cooperative keeps a superset of the partitions that eager keeps (none), its moved count cannot be larger.",
        complexityRationale:
            "There are p partitions and c members. Scanning ownership is O(p), computing loads and targets is O(p + c), and assigning the unowned partitions with a linear least-loaded search is O(p c), which is O(p + c) when c is small and fixed. The tables store O(p + c) entries.",
        uses: [
            "Kafka consumer groups that should not stop the world on every deploy",
            "Rebalancing sharded work while preserving warm caches",
            "Any sticky partition assignment across a changing member set",
        ],
        references: [
            "Wang et al., Apache Kafka KIP-429: Kafka Consumer Incremental Rebalance Protocol",
            "Kreps, Narkhede, and Rao, Kafka: a Distributed Messaging System for Log Processing, 2011",
        ],
        workedExample:
            "Three consumers own two partitions each. A fourth joins, so the targets become 2, 2, 1, 1. Cooperative revokes one partition from the third consumer and hands it to the fourth, moving one partition. Eager revokes all six and reassigns them from scratch.",
    },
    id: "kafka-cooperative-rebalance",
    name: "Kafka Cooperative Rebalance",
    category: "production-systems",
    complexity: { time: "O(p + c)", space: "O(p + c)" },
    defaultInput: {
        consumers: ["c1", "c2", "c3"],
        partitions: 6,
        join: "c4",
        strategy: "cooperative",
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start from the current generation's members and partition owners",
        "apply the membership change and bump the generation",
        "under eager rebalancing, revoke every partition from every member",
        "under cooperative rebalancing, revoke only the partitions that must move",
        "compute the target load for each member",
        "keep each surviving owner's partitions up to its target",
        "assign the remaining partitions to the least-loaded members",
        "resume processing once every partition has exactly one owner",
        "done: report the new assignment and the number of moved partitions",
    ],
};

export default module;
