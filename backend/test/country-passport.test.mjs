import assert from "node:assert/strict";
import test from "node:test";
import { DynamoDBDocumentClient, DeleteCommand, GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { handler } from "../functions/api.mjs";
const req=(method,path,token,body)=>({rawPath:path,requestContext:{http:{method}},headers:token?{authorization:`Guest ${token}`}:{},body:body?JSON.stringify(body):undefined});
const data=response=>JSON.parse(response.body);

test("reInvent country passport is consented, private, immutable and tenant-scoped", async()=>{
  const items=new Map(); const key=item=>`${item.pk}|${item.sk}`;
  items.set("TENANTS|TENANT#reinvent",{pk:"TENANTS",sk:"TENANT#reinvent",id:"reinvent",name:"re:Invent",eventId:"reinvent-2026"});
  items.set("TENANTS|TENANT#argentina",{pk:"TENANTS",sk:"TENANT#argentina",id:"argentina",name:"Argentina",eventId:"argentina-2026"});
  const original=DynamoDBDocumentClient.prototype.send;
  const originalS3=S3Client.prototype.send; const previousBucket=process.env.MEDIA_BUCKET; process.env.MEDIA_BUCKET="private-test-media";
  const photos=new Map();
  S3Client.prototype.send=async command=>{
    if(command instanceof PutObjectCommand){photos.set(command.input.Key,{bytes:command.input.Body,type:command.input.ContentType});return {};}
    if(command instanceof GetObjectCommand){const photo=photos.get(command.input.Key);assert.ok(photo);return {ContentType:photo.type,Body:{transformToByteArray:async()=>photo.bytes}};}
    throw new Error("Unexpected S3 operation");
  };
  DynamoDBDocumentClient.prototype.send=async command=>{
    const input=command.input;
    if(command instanceof GetCommand)return {Item:items.get(key(input.Key))};
    if(command instanceof PutCommand){if(input.ConditionExpression&&items.has(key(input.Item)))throw Object.assign(new Error("duplicate"),{name:"ConditionalCheckFailedException"});items.set(key(input.Item),structuredClone(input.Item));return {};}
    if(command instanceof DeleteCommand){items.delete(key(input.Key));return {};}
    if(command instanceof QueryCommand)return {Items:[...items.values()].filter(item=>item.pk===input.ExpressionAttributeValues[":pk"]&&item.sk.startsWith(input.ExpressionAttributeValues[":prefix"]))};
    if(command instanceof UpdateCommand){const item={...items.get(key(input.Key))};for(const assignment of input.UpdateExpression.slice(4).split(",")){const [name,value]=assignment.trim().split(/\s*=\s*/);item[input.ExpressionAttributeNames[name]]=input.ExpressionAttributeValues[value];}items.set(key(item),item);return {Attributes:item};}
    throw new Error(`Unexpected ${command.constructor.name}`);
  };
  const call=(method,path,token,body)=>handler(req(method,`/t/reinvent${path}`,token,body));
  try{
    const invalid=await call("POST","/guests",null,{name:"Invalid guest",countryCode:"ZZ",profileConsent:true}); assert.equal(invalid.statusCode,400);
    assert.equal((await call("POST","/guests",null,{name:"No consent",countryCode:"AR"})).statusCode,422);
    assert.equal((await call("POST","/guests",null,{name:"Invalid role",countryCode:"AR",profileConsent:true,communityRole:"admin"})).statusCode,422);
    const create=async(name,country)=>{const response=await call("POST","/guests",null,{name,email:`${name}@example.test`,countryCode:country,profileConsent:true});assert.equal(response.statusCode,201);return data(response);};
    const alice=await create("Alice","AR"),bob=await create("Bob","PY"),carol=await create("Carol","PY");
    assert.equal((await call("PUT","/guests/me/photo",null,{photoDataUrl:"invalid"})).statusCode,401);
    assert.equal((await call("PUT","/guests/me/photo",alice.token,{photoDataUrl:"invalid"})).statusCode,422);
    const photoDataUrl="data:image/jpeg;base64,"+Buffer.from([255,216,255,224]).toString("base64");
    const upload=await call("PUT","/guests/me/photo",alice.token,{photoDataUrl,profileId:bob.guest.profileId});
    assert.equal(upload.statusCode,200);assert.ok(data(upload).guest.photoVersion);
    assert.equal((await call("GET",`/profiles/${alice.guest.profileId}/photo`)).statusCode,200);
    assert.equal((await call("GET",`/profiles/${bob.guest.profileId}/photo`)).statusCode,404);
    assert.equal((await call("GET","/guests/me/messages")).statusCode,401);
    const sent=await call("POST","/guests/me/messages",alice.token,{recipientId:bob.guest.profileId,text:"Hola Bob",senderId:carol.guest.profileId});
    assert.equal(sent.statusCode,201);
    assert.equal(data(sent).message.senderId,alice.guest.profileId);
    assert.equal(data(await call("GET","/guests/me/messages",bob.token)).messages[0].text,"Hola Bob");
    assert.equal(data(await call("GET","/guests/me/messages",alice.token)).messages.length,1);
    assert.equal(data(await call("GET","/guests/me/messages",carol.token)).messages.length,0);
    const receipt={messages:[{id:data(sent).message.id,sentAt:data(sent).message.sentAt}]};
    assert.equal((await call("PUT","/guests/me/messages",alice.token,receipt)).statusCode,200);
    assert.ok(!data(await call("GET","/guests/me/messages",alice.token)).messages[0].readAt);
    assert.equal((await call("PUT","/guests/me/messages",bob.token,receipt)).statusCode,200);
    assert.ok(data(await call("GET","/guests/me/messages",alice.token)).messages[0].readAt);
    assert.ok(data(await call("GET","/guests/me/messages",bob.token)).messages[0].readAt);
    assert.equal((await call("POST","/guests/me/messages",alice.token,{recipientId:bob.guest.profileId,text:"x".repeat(501)})).statusCode,422);
    assert.equal((await handler(req("GET","/t/argentina/guests/me/messages",alice.token))).statusCode,401);
    assert.equal((await call("PUT","/guests/me/presence",null)).statusCode,401);
    assert.equal((await call("PUT","/guests/me/presence",alice.token)).statusCode,200);
    assert.deepEqual(data(await call("GET","/guests/live")).profileIds,[alice.guest.profileId]);
    assert.equal((await handler(req("GET","/t/argentina/guests/live"))).statusCode,401);
    assert.equal((await call("DELETE","/guests/me/presence",alice.token)).statusCode,200);
    assert.deepEqual(data(await call("GET","/guests/live")).profileIds,[]);
    assert.equal(alice.guest.communityRole,"community-member");
    const roleUpdate=await call("PUT","/guests/me/profile",alice.token,{name:"Alice",countryCode:"AR",profileConsent:true,communityRole:"hero"});
    assert.equal(data(roleUpdate).guest.communityRole,"hero");
    const refreshed=await call("GET","/guests/me",alice.token); assert.equal(data(refreshed).guest.communityRole,"hero");
    const profiles=await call("GET","/profiles"); assert.equal(data(profiles).profiles.length,3);assert.ok(data(profiles).profiles.every(profile=>!("faceConsent" in profile)));assert.ok(!profiles.body.includes("@example.test"));assert.ok(!profiles.body.includes("tokenHash"));assert.ok(!profiles.body.includes(alice.token));
    assert.equal((await handler(req("GET","/t/argentina/guests/me",alice.token))).statusCode,401);
    assert.equal((await call("POST","/guests/me/encounters",alice.token,{profileId:alice.guest.profileId})).statusCode,422);
    const first=data(await call("POST","/guests/me/encounters",alice.token,{profileId:bob.guest.profileId,countryCode:"US"}));assert.equal(first.countryCode,"PY");assert.equal(first.profileName,"Bob");
    assert.equal(first.communityRole,"community-member");
    const path=`/guests/me/encounters/${bob.guest.profileId}/photo`;
    assert.equal((await call("GET",path,alice.token)).statusCode,404);
    assert.equal((await call("PUT",path,null,{photoDataUrl})).statusCode,401);
    assert.equal((await call("PUT",path,carol.token,{photoDataUrl})).statusCode,404);
    assert.equal((await call("PUT",path,alice.token,{photoDataUrl:"bad"})).statusCode,400);
    assert.equal((await call("PUT",path,alice.token,{photoDataUrl})).statusCode,200);
    const selfie=await call("GET",path,alice.token);assert.equal(selfie.statusCode,200);assert.equal(selfie.body,photoDataUrl.split(",")[1]);assert.equal(selfie.headers["cache-control"],"private, no-store");
    assert.equal((await call("GET",path,carol.token)).statusCode,404);
    assert.equal((await handler(req("GET",`/t/argentina${path}`,alice.token))).statusCode,401);
    assert.equal(data(await call("GET","/guests/me/encounters",alice.token)).encounters[0].hasPhoto,true);
    const edit=await call("PUT","/guests/me/profile",bob.token,{name:"Bob Updated",email:"",countryCode:"US",profileConsent:true});assert.equal(edit.statusCode,200);assert.equal(data(edit).guest.countryCode,"US");
    const duplicate=data(await call("POST","/guests/me/encounters",alice.token,{profileId:bob.guest.profileId}));assert.equal(duplicate.countryCode,"PY");assert.equal(duplicate.collectedAt,first.collectedAt);
    const second=data(await call("POST","/guests/me/encounters",alice.token,{profileId:carol.guest.profileId}));assert.equal(second.countryCode,"PY");
    const all=data(await call("GET","/guests/me/encounters",alice.token)).encounters;assert.equal(all.length,2);assert.equal(new Set(all.map(item=>item.countryCode)).size,1);
    items.delete(`TENANT#reinvent#EVENT#reinvent-2026|PROFILE#${bob.guest.profileId}`);
    assert.equal(data(await call("GET","/guests/me/encounters",alice.token)).encounters[0].countryCode,"PY");
    // Old private guests continue to work, and other tenants do not gain public profiles.
    assert.equal((await call("POST","/guests",null,{name:"Old app guest"})).statusCode,201);
    const legacy=data(await handler(req("POST","/t/argentina/guests",null,{name:"Argentina guest",countryCode:"AR",profileConsent:true})));assert.ok(!legacy.guest.profileId);
  }finally{DynamoDBDocumentClient.prototype.send=original;S3Client.prototype.send=originalS3;if(previousBucket===undefined)delete process.env.MEDIA_BUCKET;else process.env.MEDIA_BUCKET=previousBucket;}
});
