(function(){
  "use strict";
  // Public counters: total recorded views and distinct anonymous browser IDs.
  // The server persists only an HMAC of the browser's random ID, not an IP/name.
  const currentPage=location.pathname.endsWith("/feniks.html")?"feniks":
    location.pathname.endsWith("/demo.html")?"demo":
    location.pathname.endsWith("/model.html")?"model":null;
  const counter=document.querySelector("[data-public-counter]");
  if(counter&&currentPage){
    const API="https://oracle-api.andrewdonenko.workers.dev";
    const totalEl=counter.querySelector("[data-counter-total]");
    const uniqueEl=counter.querySelector("[data-counter-unique]");
    const note=counter.querySelector("[data-counter-note]");
    const modes=[...counter.querySelectorAll("[data-counter-scope]")];
    const format=new Intl.NumberFormat("uk-UA");
    let stats=null,scope="page";
    function render(){
      for(const button of modes)button.setAttribute("aria-pressed",
        String(button.dataset.counterScope===scope));
      const values=scope==="site"?stats?.site:stats?.current_page;
      totalEl.textContent=Number.isFinite(values?.total_views)?
        format.format(values.total_views):"—";
      uniqueEl.textContent=Number.isFinite(values?.unique_browsers)?
        format.format(values.unique_browsers):"—";
      if(stats&&note){
        const date=stats.started_at?
          new Date(stats.started_at*1000).toLocaleDateString("uk-UA"):"дня запуску";
        note.textContent="Облік із "+date+" · Унікальні — браузери, не окремі люди.";
      }
    }
    for(const button of modes)button.addEventListener("click",()=>{
      scope=button.dataset.counterScope==="site"?"site":"page";
      render();
    });
    function visitorId(){
      const key="ms-public-visitor-v1";
      let value=localStorage.getItem(key);
      if(!/^[a-f0-9]{64}$/.test(value||"")){
        const bytes=crypto.getRandomValues(new Uint8Array(32));
        value=Array.from(bytes,x=>x.toString(16).padStart(2,"0")).join("");
        localStorage.setItem(key,value);
      }
      return value;
    }
    async function recordAndLoad(){
      let identifier=null;
      try{identifier=visitorId();}catch{/* Private storage may be blocked. */}
      // Each page load is a view; stable browser ID is deduplicated in D1.
      if(identifier){
        try{
          const response=await fetch(API+"/access/pageview",{
            method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({source_page:currentPage,visitor_id:identifier}),
            cache:"no-store"
          });
          if(response.ok)stats=await response.json();
        }catch{/* The public page remains readable during outages. */}
      }
      if(!stats){
        try{
          const response=await fetch(API+"/access/counters?page="+currentPage,
            {cache:"no-store"});
          if(response.ok)stats=await response.json();
        }catch{}
      }
      if(!stats&&note)note.textContent=
        "Дані з’являться після підключення статистики.";
      render();
    }
    recordAndLoad();
  }
  // The same Oracle test interface is displayed inside a single retained iframe.
  // Keeping the iframe mounted when folded preserves the active dialog on this page.
  const oracleShell=document.querySelector("[data-oracle-shell]");
  if(oracleShell){
    const toggle=oracleShell.querySelector("[data-oracle-trigger]");
    const drawer=oracleShell.querySelector("[data-oracle-drawer]");
    const close=oracleShell.querySelector("[data-oracle-close]");
    const iframe=oracleShell.querySelector("[data-oracle-frame]");
    if(toggle&&drawer&&close&&iframe){
      let hasLoaded=false;
      let loadedFocus="";
      const slug=location.pathname.split("/").pop().replace(/\.html$/,"");
      const source=["feniks","demo"].includes(slug)?slug:"model";
      const article=/^ms-\d{3,5}$/.test(slug);
      const gallery=slug==="schemes";
      if(article){
        for(const section of document.querySelectorAll("article section[id]")){
          if(!/^s\d+$/.test(section.id))continue;
          const a=document.createElement("a");
          a.className="focus-discuss";
          a.href=oracleURL("text:model:"+slug+"-"+section.id,false);
          a.target="_blank";
          a.rel="noopener noreferrer";
          a.textContent="Обговорити з Оракулом ↗";
          a.setAttribute("aria-label","Обговорити з Оракулом: "+section.querySelector("h2")?.textContent);
          section.append(a);
        }
      }
      function readingFocus(){
        if(!article&&!gallery)return "";
        const nodes=document.querySelectorAll(article?"article section[id]":"#schemes-grid > [id]");
        const top=Math.max(0,oracleShell.getBoundingClientRect().bottom);
        const line=top+(innerHeight-top)*0.28;
        let selected="",best=Infinity;
        for(const node of nodes){
          const box=node.getBoundingClientRect();
          if(box.bottom<=top||box.top>=innerHeight)continue;
          if(location.hash==="#"+node.id&&box.top>=top-10){selected=node.id;break;}
          const d=Math.max(0,box.top-line,line-box.bottom);
          if(d<best){selected=node.id;best=d;}
        }
        if(article&&!selected&&nodes.length)selected=nodes[0].id;
        if(article&&/^s\d+$/.test(selected))return "text:model:"+slug+"-"+selected;
        if(gallery&&/^GR-\d{3,5}$/.test(selected))return "graphic:"+selected;
        return "";
      }
      function oracleURL(focus,embedded){
        const params=new URLSearchParams({source});
        if(embedded)params.set("embedded","1");
        if(focus)params.set("focus",focus);
        return "oracle.html?"+params;
      }
      function refreshLinks(){
        const focus=drawer.hidden?readingFocus():loadedFocus;
        for(const a of oracleShell.querySelectorAll(".oracle-standalone-link,.oracle-drawer-open"))
          a.href=oracleURL(focus,false);
      }
      if(article||gallery){
        for(const event of ["pointerdown","focusin","click","contextmenu"])
          oracleShell.addEventListener(event,refreshLinks,true);
        refreshLinks();
      }
      let lastFocus=null;
      function updateHeaderHeight(){
        document.documentElement.style.setProperty("--oracle-header-height",
          Math.ceil(oracleShell.getBoundingClientRect().bottom)+"px");
      }
      function focusOracleInput(){
        try{
          if(drawer.hidden||!iframe.contentDocument)return;
          const doc=iframe.contentDocument;
          const token=doc.getElementById("token");
          const question=doc.getElementById("question");
          const target=(token&&!token.value)?token:question;
          if(target)target.focus({preventScroll:true});
        }catch(error){
          // Browser privacy rules may prevent access if the hosting origin changes.
          iframe.focus({preventScroll:true});
        }
      }
      function fold(returnFocus=true){
        if(drawer.hidden)return;
        drawer.hidden=true;
        toggle.setAttribute("aria-expanded","false");
        if(returnFocus)toggle.focus({preventScroll:true});
      }
      function unfold(){
        const focus=readingFocus();
        lastFocus=document.activeElement;
        updateHeaderHeight();
        drawer.hidden=false;
        toggle.setAttribute("aria-expanded","true");
        if(!hasLoaded||loadedFocus!==focus){
          const doc=iframe.contentDocument;
          const busy=doc?.querySelector("#thread .user")||doc?.getElementById("question")?.value;
          if(!hasLoaded||!busy||window.confirm("Ви перейшли до іншого матеріалу. Почати новий діалог? Попередня розмова й чернетка в цій панелі зникнуть. Скасувати — продовжити попередню розмову.")){
            loadedFocus=focus;
            iframe.src=oracleURL(focus,true);
            hasLoaded=true;
          }
          refreshLinks();
        }else{
          window.requestAnimationFrame(focusOracleInput);
        }
      }
      iframe.addEventListener("load",()=>{
        if(!drawer.hidden)window.requestAnimationFrame(focusOracleInput);
      });
      toggle.addEventListener("click",()=>{
        if(drawer.hidden)unfold();
        else fold();
      });
      close.addEventListener("click",()=>fold());
      document.addEventListener("keydown",event=>{
        if(event.key==="Escape"&&!drawer.hidden)fold();
      });
      document.addEventListener("pointerdown",event=>{
        if(!drawer.hidden&&!oracleShell.contains(event.target))fold(false);
      });
      window.addEventListener("resize",updateHeaderHeight,{passive:true});
      updateHeaderHeight();
    }
  }
  const panel = document.querySelector("[data-inquiry]");
  if(!panel) return;
  const interest=panel.querySelector("[name=interest]");
  const intent=panel.querySelector("[name=intent]");
  const message=panel.querySelector("[name=message]");
  const copy=panel.querySelector("[data-copy]");
  const status=panel.querySelector("[role=status]");
  const params=new URLSearchParams(location.search);
  const selected=params.get("topic");
  if(selected&&selected.trim()&&selected.length<=160){
    if(![...interest.options].some(o=>o.value===selected))interest.add(new Option(selected,selected));
    interest.value=selected;
  }
  const intentParam=params.get("intent");
  if(intentParam&&[...intent.options].some(o=>o.value===intentParam))intent.value=intentParam;
  function draft(){
    const issue=params.get("issue");
    const lines=["Вітаю!","", "Мене цікавить «"+interest.value+"».","Формат участі: "+intent.value+"."];
    if(params.get("focus")==="author")lines.push("Маю питання до автора Моделі середовища.");
    if(params.get("focus")==="demo")lines.push("Мене цікавить участь у розробленні Демонстраційної моделі середовища.");
    if(params.get("focus")==="recovery")lines.push("Мене цікавить сприяння формуванню вимог та умов конкурсу проектів організації тотально зруйнованих територій України та ініціюванню створення Робочої групи.");
    if(issue)lines.push("Предмет уточнення з Оракула: "+issue.slice(0,250));
    lines.push("", "Моє питання або можливий внесок: ");
    message.value=lines.join("\n");status.textContent="";
  }
  interest.addEventListener("change",draft);
  intent.addEventListener("change",draft);
  draft();
  // Preserve the intent of older Oracle links after the root homepage was removed.
  if(["demo","author","recovery"].includes(params.get("focus")) || params.has("issue") || location.hash==="#cooperation") {
    requestAnimationFrame(()=>{
      const target=document.getElementById("participate");
      if(target) target.scrollIntoView({block:"start"});
    });
  }
  copy.addEventListener("click",async()=>{
    if(!message.value.trim()){status.textContent="Спочатку додайте текст звернення.";return}
    try {await navigator.clipboard.writeText(message.value);status.textContent="Текст скопійовано. Це ще не надсилання звернення.";}
    catch {message.focus();message.select();status.textContent="Текст виділено. Натисніть Ctrl+C або Command+C.";}
  });

  // The form is a draft; posting happens only after email-verified login
  // in messages.html. No arbitrary contact email can claim someone else's chat.
  const contact=panel.querySelector(".contact-delivery");
  if(contact){
    const launch=contact.querySelector("[data-start-chat]");
    const statusText=contact.querySelector("[data-delivery-status]");
    const consent=contact.querySelector("#contact-consent");
    if(launch)launch.addEventListener("click",()=>{
      const draftMessage=message.value.trim();
      if(draftMessage.length<15||draftMessage.length>5000){
        statusText.textContent="Звернення має містити 15–5000 символів.";
        return;
      }
      if(!consent.checked){
        statusText.textContent="Потрібна згода на приватну переписку.";
        return;
      }
      const source=currentPage||"model";
      try{
        sessionStorage.setItem("ms-chat-draft-v1",JSON.stringify({
          source_page:source,interest:interest.value,intent:intent.value,
          message:draftMessage,created:Date.now()
        }));
        location.href="messages.html?source="+encodeURIComponent(source)+"&compose=1";
      }catch{
        statusText.textContent="Не вдалося зберегти чернетку в браузері. Скопіюйте її та відкрийте сторінку «Повідомлення».";
      }
    });
  }
})();