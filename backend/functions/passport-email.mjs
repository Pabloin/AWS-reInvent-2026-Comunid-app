import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { GetCommand, PutCommand, UpdateCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";

const hash = value => createHash("sha256").update(value).digest("hex");
const emailKey = (eventId, email) => ({ pk: `PASSPORT_EMAIL#${eventId}#${hash(email)}`, sk: "PROFILE" });
export function passportEmail({ database, tableName, eventId, appUrl, sendLink, enabled, publish, publicGuest, lookupLegacyGuest = async () => undefined }) {
  const get = async Key => (await database.send(new GetCommand({ TableName: tableName, Key, ConsistentRead: true }))).Item;
  async function request(input, source) {
    if (!enabled) return { status: 503, body: { error: "email_recovery_unavailable" } };
    const email = String(input.email || "").trim().toLowerCase();
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { status: 422, body: { error: "guest_email_invalid" } };
    if (typeof input.name !== "string" || input.name.length < 2 || input.name.length > 60 || !input.countryCode || !(input.profileConsent === true || source?.profileConsent === true)) return { status: 422, body: { error: "public_profile_required" } };
    const now = Date.now();
    try {
      await database.send(new UpdateCommand({ TableName: tableName, Key: { pk: `PASSPORT_EMAIL_RATE#${eventId}#${hash(email)}`, sk: "RATE" }, UpdateExpression: "SET #until = :until", ExpressionAttributeNames: { "#until": "expiresAt" }, ExpressionAttributeValues: { ":until": now + 60000, ":now": now }, ConditionExpression: "attribute_not_exists(pk) OR #until <= :now" }));
    } catch(error) { if(error.name === "ConditionalCheckFailedException") return { status: 429, body: { error: "email_rate_limited" } }; throw error; }
    const id = randomUUID();
    const secret = randomBytes(32).toString("base64url");
    const item = { pk: `PASSPORT_LINK#${id}`, sk: "PROFILE", eventId, email, secretHash: hash(secret), expiresAt: now + 15 * 60000, name: input.name, countryCode: input.countryCode, communityRole: input.communityRole || source?.communityRole || "community-member", profileConsent: input.profileConsent === true || source?.profileConsent === true, ...(source ? { sourceGuestId: source.guestId } : {}) };
    await database.send(new PutCommand({ TableName: tableName, Item: item, ConditionExpression: "attribute_not_exists(pk)" }));
    const url = new URL(appUrl); url.hash = `passportRecovery=${id}.${secret}`;
    await sendLink(email, url.toString(), input.language);
    return { status: 202, body: { emailSent: true } };
  }
  async function complete(token) {
    const match = /^([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/.exec(String(token || ""));
    const invalid = { status: 401, body: { error: "email_link_invalid" } };
    if (!match) return invalid;
    const Key = { pk: `PASSPORT_LINK#${match[1]}`, sk: "PROFILE" };
    const link = await get(Key);
    if (!link || link.eventId !== eventId || link.usedAt || link.expiresAt <= Date.now()) return invalid;
    const actual = Buffer.from(hash(match[2]), "hex"); const expected = Buffer.from(link.secretHash || "", "hex");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return invalid;
    try {
      await database.send(new UpdateCommand({ TableName: tableName, Key, UpdateExpression: "SET #used = :used", ExpressionAttributeNames: { "#used": "usedAt", "#expires": "expiresAt" }, ExpressionAttributeValues: { ":used": Date.now(), ":now": Date.now() }, ConditionExpression: "attribute_not_exists(#used) AND #expires > :now" }));
    } catch(error) { if(error.name === "ConditionalCheckFailedException") return invalid; throw error; }
    const lookup = emailKey(eventId, link.email);
    let identity = await get(lookup);
    if (!identity) {
      const candidate = { ...lookup, guestId: link.sourceGuestId || await lookupLegacyGuest(link.email) || randomUUID() };
      try { await database.send(new PutCommand({ TableName: tableName, Item: candidate, ConditionExpression: "attribute_not_exists(pk)" })); identity = candidate; }
      catch(error) { if(error.name !== "ConditionalCheckFailedException") throw error; identity = await get(lookup); }
    }
    if (!identity?.guestId) throw new Error("email_identity_unavailable");
    const guestKey = { pk: `GUEST#${identity.guestId}`, sk: "PROFILE" };
    const existing = await get(guestKey);
    // Reuse the same ID: encounters, photos and both sides of messages stay attached.
    const secret = randomBytes(32).toString("base64url");
    const fields = { guestId: identity.guestId, entityType: "GUEST", eventId, name: link.name, email: link.email, emailVerified: true, countryCode: link.countryCode, communityRole: link.communityRole, profileConsent: true, profileId: existing?.profileId || `member-${identity.guestId}`, tokenHash: hash(secret), createdAt: existing?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString(), contactConsent: existing?.contactConsent === true };
    const entries = Object.entries(fields);
    const result = await database.send(new UpdateCommand({ TableName: tableName, Key: guestKey, UpdateExpression: "SET " + entries.map(([key],i)=>`#f${i} = :v${i}`).join(", "), ExpressionAttributeNames: Object.fromEntries(entries.map(([key],i)=>[`#f${i}`,key])), ExpressionAttributeValues: Object.fromEntries(entries.map(([,value],i)=>[`:v${i}`,value])), ReturnValues: "ALL_NEW" }));
    const updated = result.Attributes;
    await publish(updated);
    if (existing?.emailVerified && existing.email !== link.email) {
      await database.send(new DeleteCommand({ TableName: tableName, Key: emailKey(eventId, existing.email), ConditionExpression: "guestId = :guest", ExpressionAttributeValues: { ":guest": identity.guestId } })).catch(error=>{if(error.name !== "ConditionalCheckFailedException")throw error;});
    }
    return { status: 200, body: { guest: publicGuest(updated), token: `${identity.guestId}.${secret}` } };
  }
  async function unlink(email, guestId) {
    await database.send(new DeleteCommand({ TableName: tableName, Key: emailKey(eventId, email), ConditionExpression: "guestId = :guest", ExpressionAttributeValues: { ":guest": guestId } })).catch(error=>{if(error.name !== "ConditionalCheckFailedException")throw error;});
  }
  return { request, complete, unlink };
}
