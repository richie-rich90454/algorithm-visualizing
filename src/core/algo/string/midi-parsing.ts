/**
 * midi-parsing.ts – Standard MIDI File Event Parsing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Standard MIDI File is a sequence of chunks. The header chunk MThd declares
 * the file format, the number of tracks, and the timing division. Each track
 * chunk MTrk holds a stream of events, and every event begins with a delta time
 * encoded as a variable-length quantity (seven payload bits per byte, high bit
 * set while more bytes follow). After the delta time comes a status byte and
 * its data. A data byte where a status byte is expected reuses the previous
 * channel status, which is called running status. Meta events (0xFF) and SysEx
 * events (0xF0, 0xF7) carry a type and a length-prefixed payload instead.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – every byte is read once
 *   Space: O(e) – one record per parsed event
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every byte of the file is a cell in one row.
 *   - Bytes already consumed are GRAY (visited).
 *   - The delta time, status, and data of the current event are YELLOW.
 *   - The event just recorded is announced in the caption.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Delta times are relative, so absolute ticks are a running sum.
 *   - Running status makes repeated channel messages cheaper to encode.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Cursor {
    pos: number;
}

interface MidiEvent {
    tick: number;
    delta: number;
    kind: string;
    channel: number;
    data: number[];
    metaType: number | null;
}

const CHANNEL_KINDS: Record<number, string> = {
    0x8: "note-off",
    0x9: "note-on",
    0xa: "poly-aftertouch",
    0xb: "control-change",
    0xc: "program-change",
    0xd: "channel-aftertouch",
    0xe: "pitch-bend",
};

function hex(value: number): string {
    return value.toString(16).padStart(2, "0");
}

function readUint(bytes: number[], cursor: Cursor, length: number): number {
    let value = 0;
    for (let i = 0; i < length; i += 1) value = value * 256 + (bytes[cursor.pos + i] ?? 0);
    cursor.pos += length;
    return value;
}

function readAscii(bytes: number[], cursor: Cursor, length: number): string {
    let out = "";
    for (let i = 0; i < length; i += 1) out += String.fromCharCode(bytes[cursor.pos + i] ?? 0);
    cursor.pos += length;
    return out;
}

function readVlq(bytes: number[], cursor: Cursor): { value: number; start: number; end: number } {
    const start = cursor.pos;
    let value = 0;
    let byte = 0;
    do {
        byte = bytes[cursor.pos] ?? 0;
        cursor.pos += 1;
        value = (value << 7) | (byte & 0x7f);
    } while ((byte & 0x80) !== 0);
    return { value, start, end: cursor.pos };
}

function makeBytes(bytes: number[], active: Set<number>, consumed: number): VisualEntity[] {
    return bytes.map((value, index) => ({
        id: `byte-${index}`,
        type: "cell" as const,
        label: hex(value),
        value,
        state: (active.has(index)
            ? "comparing"
            : index < consumed
              ? "visited"
              : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    }));
}

function range(start: number, end: number): number[] {
    return Array.from({ length: Math.max(0, end - start) }, (_, offset) => start + offset);
}

/**
 * The MIDI parsing generator.
 *
 * @param input `{ bytes }` – a Standard MIDI File as a byte array.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { bytes?: number[] } | null) ?? {};
    const bytes = Array.isArray(task.bytes)
        ? task.bytes.map(Number).slice(0, 256)
        : [
              0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 0x60, 0x4d, 0x54, 0x72, 0x6b, 0, 0,
              0, 12, 0, 0x90, 0x3c, 0x64, 0x60, 0x80, 0x3c, 0x40, 0, 0xff, 0x2f, 0,
          ];

    const cursor: Cursor = { pos: 0 };
    const events: MidiEvent[] = [];
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        active: number[],
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const result: VisualFrame = {
            stepNumber: step,
            entities: makeBytes(bytes, new Set(active), cursor.pos),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { cursor: cursor.pos, events: events as unknown as MetaValue, ...extra },
        };
        step += 1;
        return result;
    };

    if (bytes.length < 14) {
        yield frame("Input is too short to contain a MIDI header.", 8, []);
        return;
    }

    const headerId = readAscii(bytes, cursor, 4);
    const headerLength = readUint(bytes, cursor, 4);
    const format = readUint(bytes, cursor, 2);
    const trackCount = readUint(bytes, cursor, 2);
    const division = readUint(bytes, cursor, 2);
    yield frame(
        `Header ${headerId}: format ${format}, ${trackCount} track(s), division ${division}.`,
        0,
        range(0, Math.min(bytes.length, 8 + headerLength)),
    );

    for (let track = 0; track < trackCount; track += 1) {
        if (cursor.pos + 8 > bytes.length) break;
        const trackId = readAscii(bytes, cursor, 4);
        const trackLength = readUint(bytes, cursor, 4);
        // A corrupt or hostile length must not walk past the end of the file.
        const trackEnd = Math.min(bytes.length, cursor.pos + trackLength);
        yield frame(
            `Track ${track}: chunk ${trackId} with ${trackLength} byte(s).`,
            1,
            range(cursor.pos - 8, cursor.pos),
        );

        let tick = 0;
        let running = 0;
        while (cursor.pos < trackEnd) {
            const delta = readVlq(bytes, cursor);
            yield frame(
                `Delta time ${delta.value} encoded in ${delta.end - delta.start} byte(s).`,
                2,
                range(delta.start, delta.end),
            );

            const statusStart = cursor.pos;
            const peek = bytes[cursor.pos] ?? 0;
            let status = running;
            if ((peek & 0x80) !== 0) {
                status = peek;
                cursor.pos += 1;
                running = status < 0xf0 ? status : 0;
            }
            yield frame(
                (peek & 0x80) !== 0
                    ? `Status byte 0x${hex(status)}.`
                    : `Data byte 0x${hex(peek)} reuses running status 0x${hex(status)}.`,
                3,
                range(statusStart, cursor.pos),
            );

            tick += delta.value;
            let event: MidiEvent;
            if (status === 0xff) {
                const metaType = bytes[cursor.pos] ?? 0;
                cursor.pos += 1;
                const length = readVlq(bytes, cursor);
                const data = bytes.slice(cursor.pos, cursor.pos + length.value);
                cursor.pos += length.value;
                event = { tick, delta: delta.value, kind: "meta", channel: -1, data, metaType };
                yield frame(
                    `Meta event 0x${hex(metaType)} with ${length.value} payload byte(s).`,
                    5,
                    range(statusStart, cursor.pos),
                );
            } else if (status === 0xf0 || status === 0xf7) {
                const length = readVlq(bytes, cursor);
                const data = bytes.slice(cursor.pos, cursor.pos + length.value);
                cursor.pos += length.value;
                event = {
                    tick,
                    delta: delta.value,
                    kind: "sysex",
                    channel: -1,
                    data,
                    metaType: null,
                };
                yield frame(
                    `SysEx event with ${length.value} payload byte(s).`,
                    5,
                    range(statusStart, cursor.pos),
                );
            } else {
                const high = status & 0xf0;
                const count = high === 0xc0 || high === 0xd0 ? 1 : 2;
                const data = bytes.slice(cursor.pos, cursor.pos + count);
                cursor.pos += count;
                event = {
                    tick,
                    delta: delta.value,
                    kind: CHANNEL_KINDS[high >> 4] ?? "channel",
                    channel: status & 0x0f,
                    data,
                    metaType: null,
                };
                yield frame(
                    `Channel event ${event.kind} on channel ${event.channel} with data [${data.join(", ")}].`,
                    4,
                    range(statusStart, cursor.pos),
                );
            }

            events.push(event);
            yield frame(`Record event at tick ${tick}: ${event.kind}.`, 6, []);
            yield frame("Advance the cursor to the next event.", 7, []);
        }
        cursor.pos = trackEnd;
    }

    yield frame(`Parsed ${events.length} event(s) from ${trackCount} track(s).`, 8, []);
}

/** The MIDI Parsing module, registered with the engine. */
const module: AlgorithmModule = {
    id: "midi-parsing",
    name: "MIDI File Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(e)" },
    defaultInput: {
        bytes: [
            0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 0x60, 0x4d, 0x54, 0x72, 0x6b, 0, 0,
            0, 12, 0, 0x90, 0x3c, 0x64, 0x60, 0x80, 0x3c, 0x40, 0, 0xff, 0x2f, 0,
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the MThd header: format, track count, division",
        "for each MTrk chunk, read its length and events",
        "read a delta time as a variable-length quantity",
        "read the status byte; reuse running status if it is a data byte",
        "for a channel event, read one or two data bytes",
        "for a meta or SysEx event, read its type and length-prefixed payload",
        "record the absolute tick and the event",
        "advance to the next event and repeat",
        "return every parsed event",
    ],
    education: {
        intuition:
            "MIDI stores time as differences: each event says how long to wait since the previous one, then what happened. Delta times are written in base 128 with a continuation bit so a single byte covers small gaps and several bytes cover large ones. Channel messages repeat a lot, so once a status byte appears the following events may omit it.",
        invariants: [
            "The absolute tick is the running sum of all delta times seen so far.",
            "Running status equals the most recent channel status byte.",
            "Each event consumes exactly its delta, status, and payload bytes.",
        ],
        correctness:
            "The parser reads a delta time, resolves the status byte (explicit or running), and then consumes exactly the number of payload bytes that status requires: two for most channel messages, one for program change and channel pressure, and a length-prefixed block for meta and SysEx events. Since every step advances the cursor by exactly the bytes of one event, the loop terminates at the chunk boundary and records each event once.",
        complexityRationale:
            "Each byte is consumed by exactly one read operation, so time is linear in the file size. One record is stored per event, giving O(e) space for e events.",
        uses: [
            "Reading and analyzing music files and DAW exports",
            "Realtime MIDI stream processing in sequencers",
            "Converting performance data into notation or audio",
        ],
        references: [
            "MIDI Manufacturers Association, Standard MIDI Files 1.0 Specification",
            "Loy, Musicians and Computers: The MIDI Book",
        ],
        workedExample:
            "The track bytes `00 90 3c 64 60 80 3c 40 00 ff 2f 00` hold three events. The first has delta 0, status 0x90 (note on), and data 60 and 100. The second waits 96 ticks, uses status 0x80 (note off), and releases note 60 at velocity 64. The third has delta 0 and is the end-of-track meta event 0xFF 0x2F with an empty payload.",
    },
};

export default module;
