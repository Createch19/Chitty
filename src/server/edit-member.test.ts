/** Edit a member's name / mobile in a running chit (same person: ID, history and Aadhaar stay). */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createDb, type Handle } from "@/db/client";
import { auditLog, pushSubscription, seat } from "@/db/schema";
import { verhoeffDigit } from "@/domain/aadhaar";
import { createOrganiser } from "./accounts";
import { addSeat, createChit, getChitDetail, getMonthBoard, setPaid, startChit } from "./chits";
import { connectedSeats, resolveLink } from "./members";
import { saveSubscription } from "./notify";
import { editMember, setAadhaar } from "./people";
import { chitPins, groupToken, joinWithPin, resolveGroup, type Group } from "./pins";

process.env.CHITTY_AADHAAR_KEY = randomBytes(32).toString("base64");

const ADMIN = "00000000-0000-0000-0000-000000000000";
const AADHAAR = "23456789012" + verhoeffDigit("23456789012");
const SUB = { endpoint: "https://push.example/e", keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" } };
let h: Handle;
let org: string;
let otherOrg: string;
let chitId: string;
let draftId: string;
let g: Group;
const ids = async () => Object.fromEntries((await getChitDetail(h.db, org, chitId)).seats.map((s) => [s.code, s]));
const pinOf = async (code: string) => (await chitPins(h.db, org, chitId)).find((p) => p.codes.includes(code))!.pin;
const on = async () => (await connectedSeats(h.db, org, chitId)).map((c) => c.seatId).sort();
const edits = async () => h.db.select().from(auditLog).where(eq(auditLog.action, "seat.edit"));

beforeAll(async () => {
  h = await createDb();
  org = await createOrganiser(h.db, ADMIN, { businessName: "Sri Murugan Chits", ownerName: "Murugan", mobile: "9840012345", password: "password-1" });
  otherOrg = await createOrganiser(h.db, ADMIN, { businessName: "Other", ownerName: "O", mobile: "9840099999", password: "password-2" });
  chitId = await createChit(h.db, org, { totalRupees: 100000, months: 5, code: "ED" });
  await addSeat(h.db, org, chitId, { name: "Ravi", phone: "9700000001" }); // ED02 + ED03: one person
  await addSeat(h.db, org, chitId, { name: "Ravi", phone: "9700000001" });
  await addSeat(h.db, org, chitId, { name: "Selvi", phone: "9700000002" });
  await addSeat(h.db, org, chitId, { name: "Kumar", phone: "9700000003" });
  await startChit(h.db, org, chitId, "2026-11-10");
  draftId = await createChit(h.db, org, { totalRupees: 100000, months: 5, code: "DR" });
  g = (await resolveGroup(h.db, await groupToken(h.db, org, chitId))) as Group;
}, 60_000);
afterAll(() => h.close());

describe("edit member in a running chit", () => {
  it("a name fix keeps the PIN, the signed-in phone, alerts, Aadhaar and history", async () => {
    const s = await ids();
    const pin = await pinOf("ED04");
    const [got] = await joinWithPin(h.db, g, s.ED04.id, pin, "1.1.1.1");
    await saveSubscription(h.db, org, s.ED04.id, SUB, "ta");
    await setAadhaar(h.db, org, s.ED04.id, AADHAAR);
    const m1 = (await getChitDetail(h.db, org, chitId)).months[0].id;
    await setPaid(h.db, org, m1, s.ED04.id, true);

    await editMember(h.db, org, s.ED04.id, { name: "  Selvi   Murugan ", phone: "97000 00002" });

    const after = await ids();
    expect(after.ED04).toMatchObject({ id: s.ED04.id, name: "Selvi Murugan", phone: "9700000002", aadhaarLast4: AADHAAR.slice(8) });
    expect(await pinOf("ED04")).toBe(pin);
    expect(await on()).toEqual([s.ED04.id]);
    expect(await resolveLink(h.db, got.token)).toMatchObject({ seatId: s.ED04.id });
    expect(await h.db.select().from(pushSubscription).where(eq(pushSubscription.seatId, s.ED04.id))).toHaveLength(1);
    expect((await getMonthBoard(h.db, org, m1)).seats.find((x) => x.id === s.ED04.id)!.paid).toBe(true);
    const [a] = await edits();
    expect(a.details).toMatchObject({ seatId: s.ED04.id, from: { name: "Selvi", phone: "9700000002" }, to: { name: "Selvi Murugan", phone: "9700000002" }, linksRevoked: 0 });
  });

  it("a new mobile for all the person's IDs: old PIN, signed-in phone and alerts stop; the new PIN works", async () => {
    const s = await ids();
    const old = await pinOf("ED02");
    const [got] = await joinWithPin(h.db, g, s.ED02.id, old, "2.2.2.2");
    await saveSubscription(h.db, org, s.ED03.id, SUB, "ta");
    expect(await on()).toContain(s.ED03.id);

    await editMember(h.db, org, s.ED02.id, { name: "Ravi", phone: "9800000009", all: true });

    const after = await ids();
    expect([after.ED02.phone, after.ED03.phone]).toEqual(["9800000009", "9800000009"]);
    expect(await resolveLink(h.db, got.token)).toBeNull();
    expect(await on()).toEqual([s.ED04.id]);
    for (const id of [s.ED02.id, s.ED03.id]) {
      expect(await h.db.select().from(pushSubscription).where(eq(pushSubscription.seatId, id))).toHaveLength(0);
      const [row] = await h.db.select({ pinEnc: seat.pinEnc }).from(seat).where(eq(seat.id, id));
      expect(row.pinEnc).toBeNull();
    }
    const fresh = (await chitPins(h.db, org, chitId)).find((p) => p.codes.includes("ED02"))!;
    expect(fresh.codes).toEqual(["ED02", "ED03"]); // still one person
    const back = await joinWithPin(h.db, g, s.ED03.id, fresh.pin, "2.2.2.3");
    expect(back.map((x) => x.code)).toEqual(["ED02", "ED03"]);
    const last = (await edits()).at(-1)!;
    expect(last.details).toMatchObject({ seatIds: expect.arrayContaining([s.ED02.id, s.ED03.id]), linksRevoked: 2 });
  });

  it("just this ID: the person's other ID keeps its mobile and PIN", async () => {
    const s = await ids();
    const pin3 = await pinOf("ED03");
    await editMember(h.db, org, s.ED02.id, { name: "Ravi Kumar", phone: "9800000010" });
    const after = await ids();
    expect(after.ED02).toMatchObject({ name: "Ravi Kumar", phone: "9800000010" });
    expect(after.ED03).toMatchObject({ name: "Ravi", phone: "9800000009" });
    expect(await pinOf("ED03")).toBe(pin3);
    expect(await on()).toEqual([s.ED03.id, s.ED04.id].sort());
  });

  it("no change writes nothing; bad input, drafts and other organisers are refused", async () => {
    const s = await ids();
    const n = (await edits()).length;
    await editMember(h.db, org, s.ED05.id, { name: "Kumar", phone: "9700000003", all: true });
    expect(await edits()).toHaveLength(n);
    await expect(editMember(h.db, org, s.ED05.id, { name: " ", phone: "9700000003" })).rejects.toThrow("INVALID_NAME");
    await expect(editMember(h.db, org, s.ED05.id, { name: "Kumar", phone: "12345" })).rejects.toThrow("INVALID_PHONE");
    await expect(editMember(h.db, otherOrg, s.ED05.id, { name: "X", phone: "9700000003" })).rejects.toThrow("SEAT_NOT_FOUND");
    const [own] = await h.db.select().from(seat).where(and(eq(seat.chitId, draftId), eq(seat.isOrganiser, true)));
    await expect(editMember(h.db, org, own.id, { name: "X", phone: "9700000003" })).rejects.toThrow("CHIT_NOT_ACTIVE");
  });

  it("the organiser's own ID can be fixed too", async () => {
    const s = await ids();
    await editMember(h.db, org, s.ED01.id, { name: "Murugan S", phone: s.ED01.phone });
    expect((await ids()).ED01).toMatchObject({ name: "Murugan S", isOrganiser: true });
  });
});
