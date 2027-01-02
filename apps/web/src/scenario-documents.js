import {officeArchive,officeText} from './xlsx-export.js';

// The caller passes only the selected member, never a ledger or the full roster.
// Both outputs consume the same labelled values. No network, external fonts or macros.
export function scenarioDocument({group,who,meeting,title,notice,columns,rows,totals,stamp}){
 if(!group||!who||!title||!notice||!rows.length||!columns.length||rows.some(row=>row.length!==columns.length))throw Error('DOCUMENT');
 return {group,who,meeting,title,notice,columns,rows,totals,stamp};
}

export function scenarioWord(d){
 const txt=s=>officeText(String(s??'').replace(/[\uFFFE\uFFFF]/g,''));
 const p=(text,size=21,color='193E32',bold=false,align='left')=>
   '<w:p><w:pPr><w:spacing w:before="60" w:after="80"/><w:jc w:val="'+align+'"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>'+
   (bold?'<w:b/>':'')+'<w:color w:val="'+color+'"/><w:sz w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+txt(text)+'</w:t></w:r></w:p>';
 const widths=d.columns.length===2?[6100,3750]:[1750,4840,3260];
 const tableRow=(row,i)=>'<w:tr><w:trPr><w:cantSplit/>'+(i===0?'<w:tblHeader/>':'')+'</w:trPr>'+row.map((text,j)=>
   '<w:tc><w:tcPr><w:tcW w:w="'+widths[j]+'" w:type="dxa"/><w:shd w:fill="'+(i===0?'144B3B':i%2?'EAF4EF':'F6F9F7')+'"/></w:tcPr>'+
   p(text,21,i===0?'FFFFFF':'163A30',!i||j===row.length-1,j===row.length-1?'right':'left')+'</w:tc>').join('')+'</w:tr>';
 const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 const body=p('ECO-SYSTEM    /    '+d.stamp,19,'216346',true)+p(d.title,37,'124737',true)+p(d.group,26,'1E4939',true)+
   p(d.who+'  ·  '+d.meeting,23)+p(d.notice,21,'86500B',true)+
   '<w:tbl><w:tblPr><w:tblW w:w="9850" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar>'+
   '<w:left w:w="135" w:type="dxa"/><w:right w:w="135" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+
   widths.map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>'+[d.columns,...d.rows].map(tableRow).join('')+'</w:tbl>'+
   d.totals.map(line=>p(line,23,'155840',true,'right')).join('')+
   '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1020" w:bottom="1000" w:left="1020" w:header="450" w:footer="450" w:gutter="0"/></w:sectPr>';
 return officeArchive([
   ['[Content_Types].xml',xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
   ['_rels/.rels',xml+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
   ['word/document.xml',xml+'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'</w:body></w:document>']
 ]);
}
export function downloadScenario(d){
 const blob=new Blob([scenarioWord(d)],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
 const a=document.createElement('a'),url=URL.createObjectURL(blob);
 a.href=url;a.download='Eco-simulation-'+new Date().toISOString().slice(0,10)+'.docx';
 document.body.append(a);
 try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
}
export function printScenario(d,t){
 const win=window.open('','_blank');
 if(!win)return false;
 win.opener=null;
 const doc=win.document;
 doc.documentElement.lang=document.documentElement.lang;
 doc.title=d.title+' · Eco-System';
 const make=(tag,text)=>{const e=doc.createElement(tag);if(text!=null)e.textContent=text;return e};
 const meta=make('meta');meta.name='viewport';meta.content='width=device-width,initial-scale=1';
 doc.head.append(meta,make('style',`
  *{box-sizing:border-box}body{font:16px/1.5 system-ui,sans-serif;color:#143d30;padding:4%;max-width:900px;margin:auto;overflow-wrap:anywhere}
  h1{font-size:1.6em;line-height:1.17}h2{font-size:1.1em;margin-bottom:0}small{font-weight:bold;letter-spacing:.05em}
  aside{border-left:4px solid #ae750e;padding:8px 14px;color:#724608;margin-bottom:18px;background:#fff8e5}
  table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{text-align:left;vertical-align:top;padding:9px;border-bottom:1px solid #bccfc5}
  th{background:#15543f;color:white}th:last-child,td:last-child{text-align:right;font-weight:600}tbody tr:nth-child(odd){background:#eef7f1}
  footer{font-size:1.02em;font-weight:650;text-align:right}footer p{margin:.5em 0}
  button{font:inherit;background:#15543f;color:white;padding:.8em;border-radius:10px;border:0;cursor:pointer}
  nav{margin:0 0 1.4em}nav p{font-size:.9em}
  @page{size:A4;margin:17mm}@media(max-width:480px){td,th{padding:6px}table{font-size:.86em}}
  @media print{body{font-size:11pt;padding:0}nav{display:none}tr,footer,aside{break-inside:avoid}th{color:#143d30;border-top:2px solid}thead{display:table-header-group}}
 `));
 const nav=make('nav'),print=make('button',t('Imprimer ou enregistrer en PDF','Print or save as PDF'));
 print.onclick=()=>win.print();
 nav.append(print,make('p',t('Choisissez « Enregistrer au format PDF » comme imprimante. Fermez cet onglet pour revenir à la simulation.','Select “Save as PDF” as the printer. Close this tab to return to the simulation.')));
 const table=make('table'),head=make('thead'),body=make('tbody'),footer=make('footer');
 const add=(parent,cells,tag)=>{const row=make('tr');for(const text of cells)row.append(make(tag,text));parent.append(row)};
 add(head,d.columns,'th');for(const row of d.rows)add(body,row,'td');table.append(head,body);
 for(const text of d.totals)footer.append(make('p',text));
 doc.body.append(nav,make('small','ECO-SYSTEM   /   '+d.stamp),make('h1',d.title),make('h2',d.group),make('p',d.who+' · '+d.meeting),make('aside',d.notice),table,footer);
 return true;
}
