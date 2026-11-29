import assert from "node:assert/strict";
import test from "node:test";
import { GetCommand, PutCommand, UpdateCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { passportEmail } from "../functions/passport-email.mjs";

test("verified email recovers one stable passport without changing encounters or photos", async () => {
  const items=new Map();const key=({pk,sk})=>`${pk}|${sk}`;
  const conditional=()=>{throw Object.assign(new Error("condition"),{name:"ConditionalCheckFailedException"});};
  const database={send:async command=>{
    const input=command.input;const k=key(input.Item || input.Key);const old=items.get(k);
    if(command instanceof GetCommand)return {Item:old?structuredClone(old):undefined};
    if(command instanceof PutCommand){if(input.ConditionExpression && old)conditional();items.set(k,structuredClone(input.Item));return {};}
    if(command instanceof DeleteCommand){if(old?.guestId!==input.ExpressionAttributeValues[":guest"])conditional();items.delete(k);return {};}
    if(command instanceof UpdateCommand){
      if(input.ExpressionAttributeNames["#used"] && (old?.usedAt || !(old?.expiresAt>input.ExpressionAttributeValues[":now"])))conditional();
      if(input.ExpressionAttributeNames["#until"] && old?.expiresAt>input.ExpressionAttributeValues[":now"])conditional();
      const item={...input.Key,...old};
      for(const assignment of input.UpdateExpression.slice(4).split(",")){const [field,value]=assignment.trim().split(/\s*=\s*/);item[input.ExpressionAttributeNames[field]]=input.ExpressionAttributeValues[value];}
      items.set(k,item);return {Attributes:structuredClone(item)};
    }
    throw new Error("unexpected command");
  }};
  let now=Date.now();const original=Date.now;Date.now=()=>now;
  const mails=[];const published=[];
  const deps={database,tableName:"test",eventId:"reinvent-2026",appUrl:"https://reinvent.comunid.app",enabled:true,publish:async guest=>published.push(guest),publicGuest:guest=>({id:guest.guestId,name:guest.name,email:guest.email,countryCode:guest.countryCode,emailVerified:guest.emailVerified,profileId:guest.profileId,photoVersion:guest.photoVersion}),sendLink:async(email,url)=>mails.push({email,url})};
  const service=passportEmail(deps);
  const input={name:"Alice",email:" Alice@Example.com ",countryCode:"AR",profileConsent:true,communityRole:"hero"};
  const token=()=>new URLSearchParams(new URL(mails.at(-1).url).hash.slice(1)).get("passportRecovery");
  try {
    assert.equal((await passportEmail({...deps,enabled:false}).request(input)).status,503);
    assert.equal((await service.request(input)).status,202);
    assert.equal(mails[0].email,"alice@example.com");
    assert.equal(published.length,0);
    assert.equal((await service.request(input)).status,429);
    const firstToken=token();
    assert.equal((await service.complete(firstToken.slice(0,-1)+"!")).status,401);
    assert.equal((await passportEmail({...deps,eventId:"other-event"}).complete(firstToken)).status,401);
    const created=await service.complete(firstToken);assert.equal(created.status,200);assert.equal(created.body.guest.emailVerified,true);
    assert.equal((await service.complete(firstToken)).status,401);
    const id=created.body.guest.id;
    const stored=items.get(`GUEST#${id}|PROFILE`);stored.photoVersion="photo-1";
    items.set(`PLAYER#guest:${id}|ENCOUNTER#1`,{countryCode:"JP"});
    items.set(`MESSAGES#reinvent-2026#member-${id}|MESSAGE#1`,{text:"Hello"});
    const oldHash=stored.tokenHash;
    now+=61000;
    await service.request({...input,name:"Alice Updated",email:"ALICE@example.com",countryCode:"MX"});
    assert.equal(items.get(`GUEST#${id}|PROFILE`).name,"Alice");
    const recovered=await service.complete(token());
    assert.equal(recovered.body.guest.id,id);assert.equal(recovered.body.guest.name,"Alice Updated");assert.equal(recovered.body.guest.countryCode,"MX");
    assert.equal(recovered.body.guest.photoVersion,"photo-1");assert.notEqual(items.get(`GUEST#${id}|PROFILE`).tokenHash,oldHash);
    assert.equal(items.get(`PLAYER#guest:${id}|ENCOUNTER#1`).countryCode,"JP");
    assert.equal(items.get(`MESSAGES#reinvent-2026#member-${id}|MESSAGE#1`).text,"Hello");
    now+=61000;await service.request(input);now+=16*60000;assert.equal((await service.complete(token())).status,401);
    const source={guestId:"existing-guest",profileConsent:true,communityRole:"community-builder"};
    await service.request({...input,email:"new@example.com"},source);
    assert.equal((await service.complete(token())).body.guest.id,"existing-guest");
    const migrated=passportEmail({...deps,lookupLegacyGuest:async()=>"legacy-id"});
    await migrated.request({...input,email:"legacy@example.com"});
    assert.equal((await migrated.complete(token())).body.guest.id,"legacy-id");
  } finally {Date.now=original;}
});
