/**
 * hilberts-hotel.ts - Hilbert's Hotel
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hilbert's Hotel has infinitely many rooms, all occupied. A new guest can
 * still be seated: shift every guest from room r to room r+1, then use room 0.
 * A bus of k guests fits by shifting k rooms. Infinitely many buses, each with
 * infinitely many seats, fit too: move guest r to the even room 2r, then send
 * bus b seat s to the odd room 2 * pi(b, s) + 1, where pi is the Cantor pairing
 * function. The module simulates a finite window of the hotel so the bijection
 * is visible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rooms + buses * seats) - one move per guest in the window
 *   Space: O(rooms + buses * seats) for the room array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per room; the label is "room:guest" and the value is the guest.
 *   - The room being written is YELLOW (comparing), new guests HIGHLIGHT.
 *   - Empty rooms are IDLE; settled guests are GREEN (sorted).
 *   - meta carries the phase, the room array, and the guest count.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: no randomness, fixed shift order, fixed pairing order.
 *   - Terminates: only a finite window of the infinite hotel is simulated.
 *   - The pairing is injective, so no two (bus, seat) pairs collide.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface HotelInput {
    rooms?: number;
    busGuests?: number;
    buses?: number;
    seats?: number;
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
    const n = typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
    return Math.max(min, Math.min(max, n));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HotelInput | null) ?? {};
    const roomCount = clampInt(task.rooms, 6, 3, 12);
    const busGuests = clampInt(task.busGuests, 2, 1, 4);
    const buses = clampInt(task.buses, 3, 1, 4);
    const seats = clampInt(task.seats, 2, 1, 4);

    let rooms: string[] = Array.from({ length: roomCount }, (_, r) => `g${r}`);
    let step = 0;

    const frame = (
        line: number,
        description: string,
        active: number[],
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = rooms.map((guest, index) => {
            let state: EntityState = guest === "" ? "idle" : "sorted";
            if (active.includes(index)) state = "comparing";
            return {
                id: `room-${index}`,
                type: "bar",
                label: `${index}:${guest === "" ? "-" : guest}`,
                value: guest,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { room: index, guest, occupied: guest !== "" },
            };
        });
        const occupied = rooms.filter((guest) => guest !== "");
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                rooms: rooms.slice(),
                size: rooms.length,
                guests: occupied.length,
                uniqueGuests: new Set(occupied).size,
                ...extra,
            },
        };
    };

    yield frame(0, `Start: rooms 0 to ${roomCount - 1} are full, one guest per room.`, [], {
        phase: "start",
    });

    for (let r = rooms.length - 1; r >= 0; r -= 1) {
        const guest = rooms[r] as string;
        rooms[r + 1] = guest;
        rooms[r] = "";
        yield frame(1, `One arrival: move ${guest} from room ${r} to room ${r + 1}.`, [r, r + 1], {
            phase: "one-shift",
            from: r,
            to: r + 1,
        });
    }
    rooms[0] = "new-0";
    yield frame(2, "Seat the newcomer in the vacated room 0.", [0], {
        phase: "one-seat",
        seated: "new-0",
    });

    for (let r = rooms.length - 1; r >= 0; r -= 1) {
        const guest = rooms[r] as string;
        if (guest === "") continue;
        // Extend with empty rooms instead of jumping past the end, which would
        // leave holes and produce undefined entities in the frame.
        while (rooms.length <= r + busGuests) rooms.push("");
        rooms[r + busGuests] = guest;
        rooms[r] = "";
        yield frame(
            3,
            `Bus of ${busGuests}: move ${guest} from room ${r} to room ${r + busGuests}.`,
            [r, r + busGuests],
            {
                phase: "bus-shift",
                from: r,
                to: r + busGuests,
            },
        );
    }
    for (let j = 0; j < busGuests; j += 1) {
        rooms[j] = `bus0-${j}`;
        yield frame(3, `Seat bus passenger ${j} in the freed room ${j}.`, [j], {
            phase: "bus-seat",
            seated: `bus0-${j}`,
        });
    }

    const doubled: string[] = new Array<string>(rooms.length * 2).fill("");
    rooms.forEach((guest, r) => {
        if (guest !== "") doubled[2 * r] = guest;
    });
    rooms = doubled;
    yield frame(
        4,
        "Infinitely many buses: move the guest in room r to the even room 2r, freeing every odd room.",
        [],
        {
            phase: "even-rooms",
        },
    );

    for (let b = 0; b < buses; b += 1) {
        for (let s = 0; s < seats; s += 1) {
            const pair = ((b + s) * (b + s + 1)) / 2 + s;
            const room = 2 * pair + 1;
            while (rooms.length <= room) rooms.push("");
            rooms[room] = `b${b}s${s}`;
            yield frame(
                5,
                `Bus ${b} seat ${s} maps to pair ${pair}, so it takes odd room ${room}.`,
                [room],
                { phase: "pairing", bus: b, seat: s, pair, room },
            );
        }
    }

    yield frame(
        6,
        `Done: ${rooms.filter((g) => g !== "").length} guests share ${rooms.length} rooms with no duplicates.`,
        [],
        {
            phase: "done",
            done: true,
        },
    );
}

const module: AlgorithmModule = {
    id: "hilberts-hotel",
    name: "Hilbert's Hotel",
    category: "math",
    complexity: { time: "O(rooms + buses * seats)", space: "O(rooms + buses * seats)" },
    defaultInput: { rooms: 6, busGuests: 2, buses: 3, seats: 2 },
    visualType: "array",
    run,
    pseudocode: [
        "start: the hotel is full, guest g occupies room g",
        "one arrival: move the guest in room r to room r+1, from the top room down",
        "seat the newcomer in the vacated room 0",
        "a bus of k arrivals: shift every guest up by k and seat the k newcomers",
        "infinitely many buses: move guest r to room 2r, freeing every odd room",
        "pair bus b and seat s into odd room 2 * (((b+s)(b+s+1))/2 + s) + 1",
        "done: every old guest and every paired guest has a unique room",
    ],
    education: {
        intuition:
            "An infinite set can be in bijection with a proper subset of itself, which is the whole surprise. Shifting every guest up one room leaves room 0 free without doubling anyone up. Even a two-dimensional infinity of bus passengers fits, because a pairing function flattens pairs of integers into single integers.",
        invariants: [
            "No two rooms ever hold the same guest after a shift completes.",
            "A shift is performed from the highest room downward, so no guest is overwritten before it moves.",
            "Even rooms hold the original guests and odd rooms hold paired bus passengers.",
            "The Cantor pairing of distinct (bus, seat) pairs is always distinct.",
        ],
        correctness:
            "For one arrival, the map r -> r+1 is injective on the nonnegative integers and misses exactly room 0, so the newcomer fits. For k arrivals, r -> r+k misses rooms 0 through k-1, exactly k seats. For infinitely many buses, r -> 2r is injective into the even rooms; the Cantor pairing pi(b, s) = ((b+s)(b+s+1))/2 + s is a bijection from pairs to integers (it walks successive diagonals), so 2*pi(b, s) + 1 is injective into the odd rooms. Every assignment therefore gives each guest a unique room.",
        complexityRationale:
            "Each shift touches every occupied room once, and each pair does constant arithmetic, so the finite window costs O(rooms + buses * seats) time. The room array itself is the only structure that grows, with the same bound.",
        uses: [
            "Teaching countable infinity and bijections",
            "Motivating pairing functions in computability and encoding",
            "A memorable picture of why infinite sets behave unlike finite ones",
        ],
        references: [
            "Hilbert, lectures on the infinite (popularized in Gamow, One Two Three ... Infinity, 1947)",
            "Enderton, Elements of Set Theory, Chapter 4 (countable sets)",
            "Cantor, Contributions to the Founding of the Theory of Transfinite Numbers",
        ],
        workedExample:
            "With six full rooms and one arrival: guest 5 moves to 6, guest 4 to 5, and so on down to guest 0 moving to 1. Room 0 is now free, so the newcomer takes it and seven guests occupy rooms 0 through 6. A bus of two repeats the shift by two and seats two passengers in rooms 0 and 1.",
    },
};

export default module;
