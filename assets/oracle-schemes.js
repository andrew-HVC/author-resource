// Select only published drawings. No generated URLs or inferred episteme links.
(()=>{
  "use strict";
  function topic(text){
    const code=/\bgr[-–‑ ](\d{3,5})\b/i.exec(text);
    if(code)return "GR-"+code[1];
    const agro=/агрозон/.test(text);
    const clusters=/кластер/.test(text)&&/виявлен|виявити|виявля|первинн|контур/.test(text);
    if((agro&&/наявн|існуюч|мультикультурн|біотехнологічн/.test(text))||/стаціонарн[а-яіїє]* мультикультурн[а-яіїє]* пол/.test(text))return "GR-010";
    if(clusters)return agro?"GR-009":"GR-007";
    if(agro)return "GR-008";
    if(/відкрит[а-яіїє]* забудов/.test(text))return "GR-006";
    if(/інфраструктурн[а-яіїє]* ядр|поліфункціональн[а-яіїє]* (?:будівельн[а-яіїє]* )?об['’ʼ]єм/.test(text))return "GR-005";
    if(/інфраструктурн[а-яіїє]* каркас|вододіл.*шляхопровод|шляхопровод.*вододіл/.test(text))return "GR-004";
    if(/гідроакумул|резервуар.*гак/.test(text))return "GR-002";
    if(/антропогенн[а-яіїє]* (?:середовищ|вплив)/.test(text))return "GR-003";
    if(/данніст|данност|нативн[а-яіїє]* екосистем/.test(text))return "GR-001";
    if(/структур[а-яіїє]* екологічн[а-яіїє]* каркас/.test(text))return "GR-002";
  }
  function select(items,question,answer,focus,previous){
    const q=question.toLowerCase().replace(/\s+/g," ");
    if(/без (?:\S+ ){0,2}(?:схем|ілюстрац)|не (?:показ|дода|навод|треба|потріб).*схем|лише текст/.test(q))return;
    const request=/схем|ілюстрац|\bgr[-–‑ ]\d/i.test(q);
    if(!answer&&!request)return;
    const direct=topic(q);
    const byId=id=>items.find(item=>item.id===id);
    if(direct)return byId(direct);
    if(!request)return;
    const followup=q.split(/[\s,.!?]+/).every(word=>!word||
      /^(а|тепер|будь|ласка|покажи|покажіть|дай|додай|можна|це|цю|її|на|відповідн.*|планувальн.*|схем.*)$/.test(word));
    if(followup){
      const prior=topic(previous.toLowerCase());
      if(prior)return byId(prior);
      const linked=items.find(item=>focus==="graphic:"+item.id||item.relatedSections?.includes(focus));
      if(linked)return linked;
    }
    const inferred=topic(answer.toLowerCase());
    if(inferred)return byId(inferred);
  }
  window.selectOracleScheme=select;
})();
