/* Illustrations for authorial pages.
   Source: assets/visuals.json. Never generate placeholder content.
   Every item names its editorial section, caption, alt and evidence status. */
(()=>{
  "use strict";
  const page=(location.pathname.split("/").pop()||"").replace(/\.html$/,"");
  if(!["model","feniks","demo","schemes","oracle"].includes(page))return;
  const gallery=page==="schemes"||page==="oracle";
  const asset=/^assets\/media\/[a-zA-Z0-9_\-/]+\.(?:avif|webp|png|jpe?g|gif|svg|mp4|webm)$/i;
  const sectionName=/^[a-z][a-z0-9-]{0,49}$/;
  const label=(value,max=300)=>typeof value==="string"?value.trim().slice(0,max):"";
  const valid=(item)=>{
    if(!item||typeof item!=="object"||(!gallery&&item.page!==page)||
       !sectionName.test(String(item.section||""))||
       !asset.test(String(item.src||""))||String(item.src).includes(".."))return false;
    if(!label(item.title,100)||!label(item.caption,600)||!label(item.alt,300))return false;
    if(!["image","video"].includes(item.type))return false;
    if(item.type==="video"&&!/\.(mp4|webm)$/i.test(item.src))return false;
    if(item.type==="image"&&/\.(mp4|webm)$/i.test(item.src))return false;
    if(item.id!==undefined&&!/^GR-[0-9]{3,5}$/.test(String(item.id)))return false;
    return gallery ? item.type==="image" : Boolean(document.getElementById(item.section));
  };
  const element=(tag,cls,text)=>{
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!==undefined)el.textContent=text;
    return el;
  };
  function openImage(item){
    const viewer=element("dialog","visual-viewer");
    viewer.setAttribute("aria-label",item.title);
    viewer.style.cssText="inset:0;width:100%;height:100%;max-height:none;max-width:none;border:0;border-radius:0;margin:0;overflow:hidden";
    const panel=element("div","visual-panel");
    panel.style.cssText="display:flex;flex-direction:column;height:100%;background:#15201d";
    const toolbar=element("div","visual-tools");
    toolbar.style.cssText="display:flex;flex-wrap:wrap;align-items:center;gap:6px;background:white;color:#20322a;padding:5px 8px;font:14px system-ui";
    const viewport=element("div","visual-viewport");
    viewport.style.cssText="flex:1;min-height:0;position:relative;overflow:hidden;touch-action:none;user-select:none";
    viewport.tabIndex=0;
    viewport.setAttribute("aria-label","Клік або Enter — максимальний масштаб чи вся схема. Стрілки — переміщення.");
    const image=element("img");
    image.alt=label(item.alt);
    image.draggable=false;
    image.style.cssText="position:absolute;max-width:none;max-height:none;display:block";
    const control=(title,fn)=>{
      const b=element("button",null,title);
      b.type="button";
      b.style.cssText="font:inherit;color:inherit;background:#eff4ef;border:1px solid #cedbd1;border-radius:6px;min-width:34px;padding:5px 8px;cursor:pointer";
      b.addEventListener("click",fn);
      toolbar.append(b);
      return b;
    };
    const max=8;
    let zoom=1,cx=.5,cy=.5,drag=null;
    const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
    // Keep the focal point in image coordinates across screen rotations.
    function render(){
      const w=viewport.clientWidth,h=viewport.clientHeight;
      if(!image.naturalWidth||!image.naturalHeight||!w||!h)return;
      const fit=Math.min(w/image.naturalWidth,h/image.naturalHeight);
      const iw=image.naturalWidth*fit*zoom,ih=image.naturalHeight*fit*zoom;
      const bound=(c,size,frame)=>size<=frame ? .5 : clamp(c,frame/(2*size),1-frame/(2*size));
      cx=bound(cx,iw,w);cy=bound(cy,ih,h);
      Object.assign(image.style,{width:iw+"px",height:ih+"px",left:(w/2-cx*iw)+"px",top:(h/2-cy*ih)+"px",
        cursor:drag?.moved?"grabbing":zoom===max?"zoom-out":"zoom-in"});
      scale.textContent=Math.round(zoom*100)+"%";
      minus.disabled=zoom===1;plus.disabled=zoom===max;
    }
    function resize(next){
      zoom=clamp(next,1,max);
      if(zoom===1)cx=cy=.5;
      render();
    }
    const minus=control("−",()=>resize(zoom/1.25));
    const scale=element("span",null,"100%");
    scale.style.cssText="min-width:5ch;text-align:center";
    toolbar.append(scale);
    const plus=control("+",()=>resize(zoom*1.25));
    control("Вся схема",()=>resize(1));
    if(/^assets\/media\/[a-zA-Z0-9_\-/]+\.pdf$/i.test(item.pdf||"")&&!item.pdf.includes("..")){
      const pdf=element("a",null,"PDF");pdf.href=item.pdf;pdf.download="";toolbar.append(pdf);
    }
    const close=control("Закрити ×",()=>viewer.close());
    close.style.marginLeft="auto";
    viewport.addEventListener("wheel",e=>{
      if(e.ctrlKey)return;
      e.preventDefault();
      const r=image.getBoundingClientRect();
      if(!r.width)return;
      const next=clamp(zoom*Math.exp(-e.deltaY*.002),1,max);
      cx+=((e.clientX-r.left)/r.width-cx)*(1-zoom/next);
      cy+=((e.clientY-r.top)/r.height-cy)*(1-zoom/next);
      resize(next);
    },{passive:false});
    image.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx,cy,moved:false};
      image.setPointerCapture(e.pointerId);
    };
    image.onpointermove=e=>{
      if(drag?.id!==e.pointerId)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moved&&Math.hypot(dx,dy)<5)return;
      drag.moved=true;
      cx=drag.cx-dx/image.offsetWidth;cy=drag.cy-dy/image.offsetHeight;
      render();
    };
    image.onpointerup=e=>{
      if(drag?.id!==e.pointerId)return;
      const moved=drag.moved;
      drag=null;
      if(moved)return render();
      const r=image.getBoundingClientRect();
      cx=(e.clientX-r.left)/r.width;cy=(e.clientY-r.top)/r.height;
      resize(zoom===max?1:max);
    };
    image.onlostpointercapture=image.onpointercancel=()=>{drag=null;render();};
    viewport.onkeydown=e=>{
      const step=60;
      switch(e.key){
        case "Enter":case " ":resize(zoom===max?1:max);break;
        case "ArrowLeft":cx-=step/image.offsetWidth;break;
        case "ArrowRight":cx+=step/image.offsetWidth;break;
        case "ArrowUp":cy-=step/image.offsetHeight;break;
        case "ArrowDown":cy+=step/image.offsetHeight;break;
        default:return;
      }
      e.preventDefault();render();
    };
    const observer=new ResizeObserver(render);
    viewer.onclose=()=>{
      observer.disconnect();
      if(document.fullscreenElement===panel)document.exitFullscreen().catch(()=>{});
      viewer.remove();
    };
    image.onload=render;
    image.src=item.src;
    viewport.append(image);panel.append(toolbar,viewport);viewer.append(panel);
    document.body.append(viewer);
    viewer.showModal();
    viewport.focus({preventScroll:true});
    observer.observe(viewport);
    // The dialog already fills the browser window if native fullscreen is unavailable.
    if(document.fullscreenEnabled&&!document.fullscreenElement&&panel.requestFullscreen)
      panel.requestFullscreen().catch(()=>{});
  }
  function drawItem(item){
    const figure=element("figure","visual-item");
    const visualBox=element("div","visual-media");
    if(item.type==="video"){
      const video=document.createElement("video");
      video.src=item.src;video.controls=true;video.preload="metadata";
      video.playsInline=true;video.setAttribute("aria-label",label(item.alt));
      visualBox.append(video);
    }else{
      const button=element("button","visual-expand");
      button.type="button";button.title="Збільшити графічний матеріал";
      button.setAttribute("aria-label","Збільшити: "+label(item.title,100));
      const image=document.createElement("img");
      // Reserve the drawing’s space before resolving a gallery fragment or reading focus.
      if(gallery&&Number.isInteger(item.width)&&Number.isInteger(item.height)&&item.width>0&&item.height>0){
        image.width=item.width;
        image.height=item.height;
      }
      image.src=item.src;image.alt=label(item.alt);image.loading="lazy";image.decoding="async";
      button.append(image);
      button.addEventListener("click",()=>openImage(item));
      visualBox.append(button);
    }
    figure.append(visualBox);
    const meta=element("figcaption","visual-caption");
    meta.append(element("strong",null,label(item.title,100)));
    meta.append(element("span",null,label(item.caption)));
    if(Array.isArray(item.legend)){
      const entries=item.legend.map(entry=>label(entry,150)).filter(Boolean);
      if(entries.length){
        const legend=element("div","visual-legend");
        legend.setAttribute("role","group");
        legend.setAttribute("aria-label","Умовні позначення");
        for(const entry of entries){
          legend.append(element("div",null,entry));
        }
        meta.append(legend);
      }
    }
    const status=label(item.status,120);
    if(status)meta.append(element("small","visual-status",status));
    const attribution=label(item.credit,150);
    if(attribution)meta.append(element("small","visual-credit",attribution));
    if(item.id&&page!=="oracle"){
      const discuss=element("a","visual-discuss","Обговорити з Оракулом ↗");
      discuss.href="oracle.html?source="+item.page+"&focus="+encodeURIComponent("graphic:"+item.id);
      discuss.target="_blank";discuss.rel="noopener noreferrer";
      discuss.setAttribute("aria-label","Обговорити з Оракулом: "+label(item.title,100));
      meta.append(discuss);
    }
    figure.append(meta);
    return figure;
  }
  async function linkSections(grid,items){
    const linked=items.filter(item=>item.id&&Array.isArray(item.relatedSections));
    if(!linked.length)return;
    const response=await fetch("assets/context.json",{cache:"no-cache"});
    if(!response.ok)return;
    const catalog=await response.json();
    if(catalog?.version!==1||!Array.isArray(catalog.items))return;
    const sections=new Map(catalog.items.filter(x=>x?.type==="text").map(x=>[x.id,x]));
    for(const item of linked){
      const caption=grid.querySelector(page==="oracle"?"figcaption":"#"+item.id+" figcaption");
      if(!caption)continue;
      for(const id of new Set(item.relatedSections)){
        const section=sections.get(id);
        const match=/^(ms-\d{3,5})-(s\d+)$/.exec(section?.section);
        if(!match||section.page!==item.page||id!=="text:"+item.page+":"+section.section)continue;
        const title=label(section.title);
        if(!title)continue;
        const row=element("span","visual-section");
        const link=element("a",null,title);
        link.href=match[1]+".html#"+match[2];
        if(page==="oracle"){link.target="_blank";link.rel="noopener noreferrer";}
        row.append(link);
        caption.insertBefore(row,caption.querySelector(".visual-discuss"));
      }
    }
  }
  if(page==="oracle"){
    window.findOracleScheme=async (question,answer,focus,previous)=>{
      try{
        const response=await fetch("assets/visuals.json",{cache:"no-cache",signal:AbortSignal.timeout(2500)});
        if(!response.ok)return;
        const manifest=await response.json();
        if(manifest?.version!==1||!Array.isArray(manifest.items))return;
        const items=manifest.items.filter(item=>valid(item)&&item.page==="model"&&item.id);
        return window.selectOracleScheme(items,question,answer,focus,previous);
      }catch{return undefined;}
    };
    window.showOracleScheme=async (anchor,question,answer,focus,previous,chosen)=>{
      try{
        const item=chosen||await window.findOracleScheme(question,answer,focus,previous);
        if(!item||!anchor.isConnected)return;
        const figure=drawItem(item);
        figure.classList.add("oracle-scheme");
        figure.querySelector("figcaption").prepend(element("small",null,
          (answer?"Планувальна схема":"З каталогу сайту · відповідь Оракула недоступна")+" · "+item.id));
        const pageLink=element("a",null,"Відкрити "+item.id+" у каталозі ↗");
        pageLink.href="schemes.html#"+item.id;
        pageLink.target="_blank";
        pageLink.rel="noopener noreferrer";
        figure.querySelector("figcaption").append(pageLink);
        anchor.append(figure);
        await linkSections(figure,[item]);
      }catch{/* The dialogue remains usable without illustrations. */}
    };
    return;
  }
  async function init(){
    let response;
    try{
      response=await fetch("assets/visuals.json",{cache:"no-cache"});
      if(!response.ok)return;
      const manifest=await response.json();
      if(manifest?.version!==1||!Array.isArray(manifest.items))return;
      if(page==="schemes"){
        const grid=document.getElementById("schemes-grid");
        if(!grid)return;
        const items=manifest.items.filter(valid).sort((a,b)=>(a.order??9999)-(b.order??9999));
        for(const item of items){
          const card=drawItem(item);
          if(item.id)card.id=item.id;
          if(["model","feniks","demo"].includes(item.page)){
            const link=element("a","visual-discuss","До пов’язаного матеріалу");
            link.href=item.page+".html#"+item.section;
            card.querySelector("figcaption").append(link);
          }
          grid.append(card);
        }
        document.getElementById("schemes-empty").hidden=items.length>0;
        // Render the gallery even if the related text catalog is unavailable.
        linkSections(grid,items).catch(()=>{});
        // The target did not exist when the browser first resolved the hash.
        if(/^#GR-\d{3,5}$/.test(location.hash)){
          const target=document.getElementById(location.hash.slice(1));
          if(target&&grid.contains(target))target.scrollIntoView({block:"start",behavior:"instant"});
        }
        return;
      }
      const grouped=new Map();
      for(const item of manifest.items){
        if(!valid(item))continue;
        const list=grouped.get(item.section)||[];
        if(list.length<20){list.push(item);grouped.set(item.section,list);}
      }
      for(const [section,items] of grouped){
        const target=document.getElementById(section);
        if(!target)continue;
        const region=element("div","visual-gallery");
        region.setAttribute("aria-label","Графічні матеріали до розділу");
        region.append(element("h3","visual-gallery-title","Графічні матеріали"));
        const grid=element("div","visual-gallery-grid");
        for(const item of items)grid.append(drawItem(item));
        region.append(grid);
        // Draw just below the text of the related section, not in a separate unrelated gallery.
        target.append(region);
      }
    }catch{/* Never obstruct the article if the illustration catalog is unavailable. */}
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});
  else init();
})();
