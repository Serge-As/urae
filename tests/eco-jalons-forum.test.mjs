import test from 'node:test';
import assert from 'node:assert/strict';
import {SQLiteD1} from '../scripts/sqlite-d1.mjs';
import {InterestCommunityService,forumWindow} from '../.build/packages/interest-communities/src/index.js';
test('Découverte parcourt 14 sujets proches et 4 autres sans doublons, suivis chronologiques',()=>{
 const mine=[{id:'a',tags:['Cuisine'],locality:'Douala'}];
 const data=Array.from({length:45},(_,i)=>({id:String(i),communityId:i%3===0?'b':'a',communityTags:[],moderationState:'PUBLISHED',createdAt:new Date(100000*i).toISOString()}));
 const page=forumWindow(data,mine);assert.equal(page.items.length,18);
 assert.equal(page.items.filter(x=>x.subscribed).length,14);
 assert.equal(page.items.filter(x=>x.reason==='DISCOVERY').length,4);
 const all=[0,18,36].flatMap(n=>forumWindow(data,mine,false,n).items.map(x=>x.id));assert.equal(all.length,45);assert.equal(new Set(all).size,45);
 const followed=forumWindow(data,mine,true);
 assert.equal(followed.items.length,20);assert.ok(followed.items.every(x=>x.subscribed));
 assert.equal(followed.items[0].id,'44');
 assert.equal(forumWindow([data[1],data[1]],mine).items.length,1);
});
test('Une publication privée ne quitte jamais sa communauté et la modération coupe la diffusion',async()=>{
 const db=new SQLiteD1(':memory:');db.migrate();
 try{
  const s=new InterestCommunityService(db);
  const secret=await s.create('anne',{name:'Coopérative privée',visibility:'PRIVATE',joinPolicy:'REQUEST'});
  const publicGroup=await s.create('anne',{name:'Prix du marché',visibility:'PUBLIC',joinPolicy:'OPEN'});
  await s.createContent('anne',secret.id,{kind:'POST',body:'usage interne'});
  const p=await s.createContent('anne',publicGroup.id,{kind:'POST',body:'Marché de vendredi'});
  assert.equal((await s.forum('anne',true)).items.length,2);
  assert.equal((await s.forum('bob',true)).items.length,0);
  const board=await s.forum('bob');assert.equal(board.items.length,1);
  assert.doesNotMatch(JSON.stringify(board),/usage interne|authorAccountId|creatorAccountId/);
  await s.moderate('anne',publicGroup.id,p.id,'HIDDEN');assert.equal((await s.forum('bob')).items.length,0);
 }finally{db.close();}
});
