import test from 'node:test';
import assert from 'node:assert/strict';
import {Manager,collectData} from '../worker/manager.js';
const A='200000000000000001',B='200000000000000002',C='200000000000000003',OWNER='200000000000000004',UNKNOWN='200000000000000005',PROTECTED='200000000000000006';
const GUILD='300000000000000001',SECRET='actor';
function fixture() {
 const old=discordId=>({discordId,iriamName:'sample '+discordId,discordName:'sample',inServer:false,joinedAt:1,lastCheckedAt:2,badges:{'2026-10':{star:0},'2026-11':{star:0}},rewardStatus:'完了'});
 let data={revision:7,users:{[A]:old(A),[B]:old(B),[C]:{...old(C),inServer:true},[OWNER]:old(OWNER),[UNKNOWN]:{...old(UNKNOWN),joinedAt:null},[PROTECTED]:old(PROTECTED)},history:{old:{type:'kick',discordId:A,at:123}},plans:{p:{revision:7,rows:[{discordId:A}],status:'pending'}},invites:{1:{url:'unchanged'}}};
 const env={DISCORD_GUILD_ID:GUILD,PROTECTED_DISCORD_IDS:PROTECTED};
 const actual={[OWNER]:{discordId:OWNER},[C]:{discordId:C}};
 const ctx={guild:{id:GUILD,owner_id:OWNER},starIds:[null]};
 let commits=0,requests=0;
 const db={locked:async fn=>fn(),readVersion:async()=>({data:structuredClone(data),etag:'etag'}),commit:async(v,etag)=>{assert.equal(etag,'etag');data=structuredClone(v);commits++;}};
 const discord={context:async()=>ctx,members:async()=>{requests++;return structuredClone(actual);},call:async()=>{throw Error('no Discord writes allowed');}};
 const manager=new Manager(db,discord,env,SECRET);
 const go=(discordIds=[A,B],opts={})=>manager.execute('/api/members/delete',{revision:7,discordIds,confirmDelete:true,...opts});
 return {get data(){return data;},get commits(){return commits;},get requests(){return requests;},actual,ctx,go,discord,db,manager};
}
test('manual bulk removal removes selected records only and retains operation history',async()=>{const f=fixture(),before=structuredClone(f.data);assert.deepEqual(await f.go(),{deleted:2,revision:8});assert.equal(f.commits,1);assert.equal(f.requests,1);assert.equal(f.data.users[A],undefined);assert.equal(f.data.users[B],undefined);for(const id of [C,OWNER,UNKNOWN,PROTECTED])assert.deepEqual(f.data.users[id],before.users[id]);assert.deepEqual(f.data.history.old,before.history.old);const entry=Object.values(f.data.history).find(x=>x.type==='member-delete');assert.equal(entry.members.length,2);assert.equal(entry.members[0].discordId,A);assert.notEqual(entry.members[0].iriamName,'');assert(!('badges' in entry.members[0]));assert.deepEqual(f.data.plans,before.plans);assert.deepEqual(f.data.invites,before.invites);});
for(const [name,ids,opts] of [['missing confirmation',[A],{confirmDelete:false}],['stale revision',[A],{revision:6}],['malformed ID',['bad'],{}],['duplicate ID',[A,A],{}],['no selection',[],{}],['active member',[A,C],{}],['never joined',[UNKNOWN],{}],['protected member',[A,PROTECTED],{}],['owner',[A,OWNER],{}]])test(name+' rejects without deleting anything',async()=>{const f=fixture(),before=structuredClone(f.data);await assert.rejects(f.go(ids,opts));assert.equal(f.commits,0);assert.deepEqual(f.data,before);});
test('rejoined member rejects entire batch after fresh snapshot',async()=>{const f=fixture(),before=structuredClone(f.data);f.actual[B]={discordId:B};await assert.rejects(f.go(),/現在在籍/);assert.equal(f.commits,0);assert.deepEqual(f.data,before);});
test('failed or incomplete Discord snapshot rejects entire batch',async()=>{for(const mode of ['fail','incomplete','wrong guild']){const f=fixture(),before=structuredClone(f.data);if(mode==='fail')f.discord.members=async()=>{throw Error('network')};else if(mode==='incomplete')delete f.actual[OWNER];else f.ctx.guild.id='wrong';await assert.rejects(f.go());assert.equal(f.commits,0);assert.deepEqual(f.data,before);}});
test('collection after deleted person rejoins creates new member without prior stars',async()=>{const f=fixture();await f.go([A]);const d=structuredClone(f.data);collectData(d,{[A]:{discordId:A,discordName:'rejoined',joinedAt:1234,roles:[],roleIds:[]}},[null],SECRET);assert.equal(d.users[A].inServer,true);assert.equal(d.users[A].badges,undefined);assert.equal(d.history.old.discordId,A);});
