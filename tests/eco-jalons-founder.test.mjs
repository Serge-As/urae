import test from 'node:test';
import assert from 'node:assert/strict';
import {SQLiteD1} from '../scripts/sqlite-d1.mjs';
import {FounderControlStore} from '../.build/packages/founder-control/src/index.js';
import {D1PlatformRepository} from '../.build/packages/repositories/src/index.js';
test('Pilotage distinct, plusieurs mandats et aucun identifiant individuel dans les compteurs',async()=>{
 const db=new SQLiteD1(':memory:');db.migrate();
 try{
  const repo=new D1PlatformRepository(db),store=new FounderControlStore(db);
  for(const kind of ['association','rotating_tontine']){
   await repo.saveGroup({id:kind,tenantId:'t',status:'active',createdAt:new Date().toISOString(),kind,createdBy:'sensitive-owner'});
   await repo.saveMembership({id:'m-'+kind,tenantId:'t',groupId:kind,userId:'sensitive-owner',status:'active',roles:['founder','admin']});
  }
  const m=await store.operations();
  assert.equal(m.groups.length,2);assert.equal(m.accounts.linked,1);
  assert.equal(m.memberships.managers,2);assert.equal(m.memberships.administrators,2);
  assert.equal(m.memberships.founders,2);assert.equal(m.commercial.earned,0);
  assert.equal(JSON.stringify(m).includes('sensitive-owner'),false);
 }finally{db.close();}
});
