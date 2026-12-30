import type {WorkspaceRecord as Row} from '../../contracts/src/index.js';
const fold=(v:unknown)=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const terms=(v:unknown)=>new Set(fold(v).split(' ').filter(t=>t.length>=3&&!/^(les|une|pour|avec|chez|mon|dans|cherche|vends|offre|propose|veux|des|sur|par|disponible|besoin|the|and|for|want|have|vente|achat|vend|deux|tout|tous|frais|prix)$/.test(t)).map(t=>t.replace(/s$/,'')));
const common=(a:Set<string>,b:Set<string>)=>[...a].filter(x=>b.has(x));
export const openAd=(r:Row,at=Date.now())=>r.status==='ACTIVE'&&r.tags.includes('micro-ad')&&r.data.microAdState==='PUBLISHED'&&Date.parse(String(r.data.expiresAt))>at;
export function projectBoard(rows:Row[],feedback:Row[],actor:string,at=Date.now()){
 const byId=new Map<string,Row[]>();
 for(const f of feedback){
   if(!f.tags.includes('micro-ad-response')||f.status!=='ACTIVE')continue;
   const id=String(f.data.adId);if(!byId.has(id))byId.set(id,[]);byId.get(id)!.push(f);
 }
 const live=rows.filter(x=>openAd(x,at)),mine=live.filter(x=>x.createdBy===actor).map(x=>({row:x,topic:terms(x.data.category),words:terms(x.data.text)}));
 const cards=rows.filter(r=>openAd(r,at)||r.createdBy===actor&&r.data.microAdState==='DRAFT').map(r=>{
   const a=r.data,own=r.createdBy===actor,stats=byId.get(r.id)??[];
   const events=(type:string)=>stats.filter(f=>f.data.kind===type);
   const people=(type:string)=>new Set(events(type).map(f=>f.createdBy));
   const views=people('VIEW'),likes=people('LIKE');
   const comments=events('COMMENT').sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)).map(f=>({text:String(f.data.text),at:f.updatedAt,own:f.createdBy===actor,author:f.createdBy===r.createdBy}));
   const matches=[] as {id:string;score:number;why:string}[];
   if(!own&&openAd(r,at)){
     const topic=terms(a.category),words=terms(a.text);
     for(const m of mine){
       const b=m.row.data;
       if(a.microAdType===b.microAdType)continue;
       const shared=common(topic,m.topic),keys=common(words,m.words);
       const exact=fold(a.category)===fold(b.category);
       if(!exact&&!shared.length&&keys.length<2)continue;
       const near=fold(a.locality)===fold(b.locality);
       matches.push({id:m.row.id,score:(exact?60:shared.length?40:15)+Math.min(24,keys.length*8)+(near?15:0),
         why:[exact?'Même catégorie':shared.join(', '),keys.slice(0,3).join(', '),near?'Même localité':''].filter(Boolean).join(' · ')});
     }
   }
   matches.sort((a,b)=>b.score-a.score);
   // Only expose the public, explicitly chosen fields. Never export the originating group, actor, tenant or report.
   return {id:r.id,own,title:r.title,state:a.microAdState,type:a.microAdType,category:a.category,text:a.text,locality:a.locality,
     audience:a.audience??'GROUP',communityId:a.communityId??'',publishedAt:a.publishedAt??r.createdAt,expiresAt:a.expiresAt,
     contact:a.contactMode==='CONSENTED_REF'?String(a.contactRef??''):'',linked:Boolean(a.marketplaceRef),
     comments,views:views.size,likes:likes.size,liked:likes.has(actor),viewed:views.has(actor),matches,
     newMatch:matches.length>0&&!views.has(actor),newResponse:own&&comments.some(x=>!x.own&&x.at>(events('READ').find(y=>y.createdBy===actor)?.updatedAt??''))};
 });
 return cards.sort((a,b)=>(b.matches[0]?.score??0)-(a.matches[0]?.score??0)||String(b.publishedAt).localeCompare(String(a.publishedAt)));
}
