/* Illustrations for authorial pages.
   Source: assets/visuals.json. Never generate placeholder content.
   Every item names its editorial section, caption, alt and evidence status. */
(()=>{
  "use strict";
  const page=(location.pathname.split("/").pop()||"").replace(/\.html$/,"");
  if(!["model","feniks","demo","schemes"].includes(page))return;
  const asset=/^assets\/media\/[a-zA-Z0-9_\-/]+\.(?:avif|webp|png|jpe?g|gif|svg|mp4|webm)$/i;
  const sectionName=/^[a-z][a-z0-9-]{0,49}$/;
  const label=(value,max=300)=>typeof value==="string"?value.trim().slice(0,max):"";
  const valid=(item)=>{
    if(!item||typeof item!=="object"||(page!=="schemes"&&item.page!==page)||
       !sectionName.test(String(item.section||""))||
       !asset.test(String(item.src||""))||String(item.src).includes(".."))return false;
    if(!label(item.title,100)||!label(item.caption,600)||!label(item.alt,300))return false;
    if(!["image","video"].includes(item.type))return false;
    if(item.type==="video"&&!/\.(mp4|webm)$/i.test(item.src))return false;
    if(item.type==="image"&&/\.(mp4|webm)$/i.test(item.src))return false;
    if(item.id!==undefined&&!/^GR-[0-9]{3,5}$/.test(String(item.id)))return false;
    return page==="schemes" ? item.type==="image" : Boolean(document.getElementById(item.section));
  };
  const element=(tag,cls,text)=>{
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!==undefined)el.textContent=text;
    return el;
  };
  let viewer=null;
  function openImage(item){
    if(!viewer){
      viewer=document.createElement("dialog");
      viewer.className="visual-viewer";
      viewer.setAttribute("aria-label","Збільшений графічний матеріал");
      const close=element("button","visual-viewer-close","Закрити ×");
      close.type="button";
      close.addEventListener("click",()=>viewer.close());
      const panel=element("div","visual-panel");
      panel.style.cssText="background:white;color:var(--ink);overflow:auto";
      panel.append(close);
      viewer.append(panel);
      viewer.addEventListener("close",()=>{
        if(document.fullscreenElement===panel)document.exitFullscreen().catch(()=>{});
      });
      viewer.addEventListener("click",e=>{
        if(e.target===viewer)viewer.close();
      });
      document.body.append(viewer);
    }
    viewer.querySelectorAll(".visual-viewer-content").forEach(el=>el.remove());
    const content=element("figure","visual-viewer-content");
    const image=document.createElement("img");
    image.src=item.src;image.alt=label(item.alt);image.decoding="async";
    const toolbar=element("div","visual-tools");
    const viewport=element("div","visual-viewport");
    viewport.tabIndex=0;
    viewport.setAttribute("aria-label","Схема: масштабування та переміщення");
    viewport.style.cssText="overflow:auto;max-height:65dvh;overscroll-behavior:contain;cursor:grab";
    image.style.cssText="width:100%;max-width:none;max-height:none;height:auto;margin:0 auto;display:block;user-select:none";
    image.draggable=false;
    let zoom=1;
    const resize=(next,x=viewport.clientWidth/2,y=viewport.clientHeight/2)=>{
      const old=zoom;
      zoom=Math.max(1,Math.min(8,next));
      const left=(viewport.scrollLeft+x)*zoom/old-x;
      const top=(viewport.scrollTop+y)*zoom/old-y;
      image.style.width=(zoom*100)+"%";
      viewport.scrollLeft=left;viewport.scrollTop=top;
      scale.textContent=Math.round(zoom*100)+"%";
    };
    const control=(title,fn)=>{
      const b=element("button",null,title);b.type="button";
      b.addEventListener("click",fn);toolbar.append(b);return b;
    };
    control("−",()=>resize(zoom/1.25));
    const scale=element("span",null,"100%");toolbar.append(scale);
    control("+",()=>resize(zoom*1.25));
    control("Скинути",()=>resize(1));
    const panel=viewer.querySelector(".visual-panel");
    if(document.fullscreenEnabled && panel.requestFullscreen){
      const full=control("На весь екран",async ()=>{
        try{
          if(document.fullscreenElement===panel)await document.exitFullscreen();
          else await panel.requestFullscreen();
        }catch{
          full.textContent="Повноекранний режим недоступний";
        }
      });
      panel.onfullscreenchange=()=>{
        const active=document.fullscreenElement===panel;
        full.textContent=active?"Вийти з повноекранного режиму":"На весь екран";
        viewport.style.maxHeight=active?"calc(100dvh - 140px)":"65dvh";
      };
    }
    if(/^assets\/media\/[a-zA-Z0-9_\-/]+\.pdf$/i.test(item.pdf||"")&&!item.pdf.includes("..")){
      const pdf=element("a",null,"PDF");pdf.href=item.pdf;pdf.download="";toolbar.append(pdf);
    }
    toolbar.style.cssText="display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:8px 0";
    viewport.addEventListener("wheel",e=>{
      e.preventDefault();const rect=viewport.getBoundingClientRect();
      resize(zoom*Math.exp(-e.deltaY*.002),e.clientX-rect.left,e.clientY-rect.top);
    },{passive:false});
    let drag=null;
    viewport.addEventListener("pointerdown",e=>{
      if(e.pointerType==="touch"||e.button!==0)return;
      drag=[e.clientX,e.clientY,viewport.scrollLeft,viewport.scrollTop];
      viewport.setPointerCapture(e.pointerId);viewport.style.cursor="grabbing";
    });
    viewport.addEventListener("pointermove",e=>{
      if(!drag)return;
      viewport.scrollLeft=drag[2]+drag[0]-e.clientX;
      viewport.scrollTop=drag[3]+drag[1]-e.clientY;
    });
    const endDrag=()=>{drag=null;viewport.style.cursor="grab";};
    viewport.addEventListener("pointerup",endDrag);
    viewport.addEventListener("pointercancel",endDrag);
    viewport.addEventListener("lostpointercapture",endDrag);
    viewport.append(image);content.append(toolbar,viewport);
    content.append(element("figcaption",null,label(item.caption)));
    panel.append(content);
    viewer.showModal();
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
      image.src=item.src;image.alt=label(item.alt);image.loading="lazy";image.decoding="async";
      button.append(image);
      button.addEventListener("click",()=>openImage(item));
      visualBox.append(button);
    }
    figure.append(visualBox);
    const meta=element("figcaption","visual-caption");
    meta.append(element("strong",null,label(item.title,100)));
    meta.append(element("span",null,label(item.caption)));
    const status=label(item.status,120);
    if(status)meta.append(element("small","visual-status",status));
    const attribution=label(item.credit,150);
    if(attribution)meta.append(element("small","visual-credit",attribution));
    if(item.id){
      const discuss=element("a","visual-discuss","Обговорити з Оракулом ↗");
      discuss.href="oracle.html?source="+item.page+"&focus="+encodeURIComponent("graphic:"+item.id);
      discuss.target="_blank";discuss.rel="noopener noreferrer";
      discuss.setAttribute("aria-label","Обговорити з Оракулом: "+label(item.title,100));
      meta.append(discuss);
    }
    figure.append(meta);
    return figure;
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
