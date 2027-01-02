import {test} from 'node:test';
import assert from 'node:assert/strict';
import {passageStatus} from '../.build/apps/web/src/individual-sheet-nav.js';
import {scenarioDocument,scenarioWord} from '../.build/apps/web/src/scenario-documents.js';

const status=(...values)=>passageStatus(values.map((_,id)=>({id})),id=>values[id]);
test('Aucun versement visible ne signifie pas dette, et les montants négatifs ou annulés ne comptent pas',()=>{
 assert.equal(status({amount:0},{amount:-4500}),'EMPTY');
 assert.equal(status({amount:200},{amount:-4500}),'RECEIVED');
 assert.equal(status({amount:0},{amount:0}),'EMPTY');
});
test('Une saisie non confirmée prime sur un montant affiché, quel que soit l’ordre des rubriques',()=>{
 const draft={amount:500,draft:true},pending={amount:100,pending:true},paid={amount:4567},review={review:true};
 assert.equal(status(draft,paid),'DRAFT');
 assert.equal(status(paid,draft),'DRAFT');
 assert.equal(status(pending,draft,paid),'PENDING');
 assert.equal(status(paid,pending,review),'REVIEW');
 assert.equal(status(review,pending,draft,paid),'REVIEW');
});
const sample={title:'Prévision',group:'Étoile & <Soleil>',who:'Nom de test',meeting:'Séance 2',notice:'Aucun reçu',stamp:'02/01/2027',
 columns:['Rubrique','Montant'],rows:[['<w:br/> Épargne','7 500 F CFA']],totals:['Total 7 500 F CFA']};
test('Le document Open XML contient des valeurs échappées, sans autres données de groupe',()=>{
 const d=scenarioDocument({...sample,privateRoster:'exclu',ledger:'confidentiel'});
 assert.equal(d.privateRoster,undefined);
 const result=Buffer.from(scenarioWord(d));
 assert.equal(result.readUInt32LE(0),0x04034b50);
 const x=result.toString('utf8');
 assert.match(x,/word\/document.xml/);assert.match(x,/Étoile &amp; &lt;Soleil&gt;/);
 assert.match(x,/&lt;w:br\/&gt; Épargne/);
 assert.doesNotMatch(x,/exclu|confidentiel|<w:br\/>|TargetMode="External"/);
 assert.match(x,/Aucun reçu/);assert.match(x,/Total 7 500 F CFA/);
});
test('Une proposition vide ou une ligne incomplète ne produit aucun fichier',()=>{
 assert.throws(()=>scenarioDocument({...sample,rows:[]}),/DOCUMENT/);
 assert.throws(()=>scenarioDocument({...sample,rows:[['incomplet']]}),/DOCUMENT/);
});
