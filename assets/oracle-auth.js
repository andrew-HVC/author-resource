/* Oracle client access: one trial/browser, email OTP, opt-in analytics.
 * No OpenAI keys or billing secrets are stored on this client. */
(function(){
  "use strict";
  const API="https://oracle-api.andrewdonenko.workers.dev";
  const GUEST_KEY="oracle-guest-credential-v1";
  const MEMBER_KEY="oracle-member-session-v1";
  const EMAIL_KEY="oracle-member-email-v1";
  const state={mode:"legacy",credential:"",config:null,challengeToken:"",
    widget:null,ready:false,remaining:null,role:null,guestPending:false,guestStarting:false};
  const $ = id => document.getElementById(id);
  const hex = n => [...crypto.getRandomValues(new Uint8Array(n))]
    .map(x=>x.toString(16).padStart(2,"0")).join("");
  const api = async (path,body,auth)=>{
    const controller=new AbortController();
    const abort=setTimeout(()=>controller.abort(),20000);
    try{
      const r=await fetch(API+path,{
        method:body===undefined?"GET":"POST",
        headers:{"Content-Type":"application/json",...(auth?{Authorization:"Bearer "+auth}:{})},
        ...(body===undefined?{}:{body:JSON.stringify(body)}),
        signal:controller.signal,cache:"no-store"
      });
      const data=await r.json();
      if(!r.ok)throw Object.assign(Error(data?.error||("HTTP "+r.status)),{status:r.status});
      return data;
    }finally{clearTimeout(abort)}
  };
  function announceSessionChange(){
    // Same-origin embedded Oracle can refresh the parent page's unread badge.
    window.dispatchEvent(new Event("oracle-login"));
    if(window.parent!==window){
      try{window.parent.dispatchEvent(new Event("oracle-login"));}catch{}
    }
  }
  function status(text,kind="info"){
    const el=$("access-status");
    if(el){el.textContent=text;el.dataset.state=kind;}
  }
  function limit(value){
    state.remaining=typeof value==="number"?value:null;
    const el=$("access-remaining");
    if(el)el.textContent=state.mode==="member"&&state.role==="admin"
      ?"Адміністратор · без ліміту запитань"
      :state.remaining===null?"":(
      state.remaining>0?"Залишилося запитань: "+state.remaining:
      state.mode==="guest"
        ? "Ви використали пробні запитання. Для продовження потрібні вхід або реєстрація."
        : "Денний ліміт запитань вичерпано. Спробуйте наступного дня."
    );
  }
  function showMode(mode,credential){
    if (mode !== state.mode) state.guestPending=false;
    state.mode=mode;
    if(mode!=="member")state.role=null;
    state.credential=credential||"";
    const input=$("token");
    if(input){
      input.required=mode==="legacy";
      input.disabled=mode!=="legacy";
    }
    const tabs=$("access-tabs");
    if(tabs)tabs.querySelectorAll("[data-mode]").forEach(b=>{
      b.setAttribute("aria-pressed",String(b.dataset.mode===mode));
    });
    const guest=$("access-guest");
    const member=$("access-member");
    if(guest)guest.hidden=mode!=="guest";
    if(member)member.hidden=mode!=="member";
    const legacy=$("legacy-auth");
    if(legacy)legacy.open=mode==="legacy";
    const info=$("access-identity");
    if(info)info.textContent=mode==="member"?"Зареєстрований користувач":
      mode==="guest"?"Гостьова пробна сесія":"Тестовий доступ";
  }
  function turnstileDone(token){
    state.challengeToken=token;
    if(state.mode==="guest"&&state.guestPending&&!state.guestStarting){
      void startGuest();
      return;
    }
    if(!state.credential)status("Перевірку пройдено. Можна продовжувати.");
  }
  function prepareTurnstile(){
    if(!state.config?.turnstile_site_key)return;
    if(state.widget!==null)return;
    const node=$("access-turnstile");
    if(!node)return;
    if(window.turnstile && typeof window.turnstile.render==="function"){
      state.widget=window.turnstile.render(node,{
        sitekey:state.config.turnstile_site_key,
        callback:turnstileDone,
        "expired-callback":()=>{state.challengeToken="";status("Повторіть перевірку.");},
        "error-callback":()=>{state.challengeToken="";state.guestPending=false;status("Перевірка Turnstile недоступна. Перевірте, чи дозволено цей домен у Cloudflare, та оновіть сторінку.","error");}
      });
      return;
    }
    if(document.getElementById("turnstile-script"))return;
    const script=document.createElement("script");
    script.id="turnstile-script";
    script.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async=true;
    script.onload=()=>prepareTurnstile();
    script.onerror=()=>status("Сервіс перевірки тимчасово недоступний.","error");
    document.head.append(script);
  }
  function resetChallenge(){
    state.challengeToken="";
    if(state.widget!==null&&window.turnstile)window.turnstile.reset(state.widget);
  }
  // Only a preference flag goes into localStorage. The durable cookie is HttpOnly.
  const rememberKey="oracle-remember-admin-v1";
  const remembered=()=>{try{return localStorage.getItem(rememberKey)==="yes";}catch{return false;}};
  async function persistent(action,token){
    const response=await fetch("/oracle-session",{
      method:"POST",credentials:"same-origin",redirect:"error",cache:"no-store",
      headers:{"X-Oracle-Session":"1",...(token?{Authorization:"Bearer "+token}:{})},
      body:action,signal:AbortSignal.timeout(10000),keepalive:action==="forget"
    });
    if(!response.ok)throw Object.assign(Error("Session unavailable"),{status:response.status});
    const data=await response.json();
    if(data.ok!==true)throw Error("Session unavailable");
    return data;
  }
  function lastLogout(){try{return localStorage.getItem("oracle-signout-v1");}catch{return null;}}
  function signalLogout(){try{localStorage.setItem("oracle-signout-v1",String(Date.now()));}catch{}}
  function forgetDevice(){
    if(remembered()){
      localStorage.removeItem(rememberKey);
      void persistent("forget").catch(()=>{});
    }
    $("access-remember").checked=false;
  }
  function clearMember(){
    sessionStorage.removeItem(MEMBER_KEY);
    sessionStorage.removeItem(EMAIL_KEY);
    state.credential="";
    state.role=null;
    $("access-signed-in").hidden=true;
    $("access-signin-fields").hidden=false;
    announceSessionChange();
  }
  async function changeRemember(){
    const box=$("access-remember");
    if(!box.checked){forgetDevice();status("Автоматичний вхід вимкнено.");return;}
    const token=state.credential;
    if(!token||state.role!=="admin"){box.checked=false;return;}
    box.disabled=true;
    try{
      await persistent("save",token);
      if(state.credential!==token||!box.checked)return;
      const saved=await persistent("restore");
      if(saved.token!==token)throw Error("Cookie unavailable");
      if(state.credential!==token||!box.checked)return;
      localStorage.setItem(rememberKey,"yes");
      status("Вхід збережено на цьому пристрої до завершення поточної сесії.");
    }catch{
      void persistent("forget").catch(()=>{});
      box.checked=false;
      status("Не вдалося зберегти вхід. Поточна вкладка залишається активною.","error");
    }finally{box.disabled=false;}
  }
  async function restoreMember(){
    let token=sessionStorage.getItem(MEMBER_KEY);
    if(!token&&!remembered())return false;
    try{
      if(!token){
        const saved=await persistent("restore");
        if(!remembered()||!saved.token)return false;
        token=saved.token;
      }
      await memberStatus(token);
      announceSessionChange();
      return true;
    }catch(error){
      if(error.status!==401&&error.status!==403)throw error;
      clearMember();
      if(!token)forgetDevice();
      else if(remembered())return restoreMember();
      return false;
    }
  }
  async function memberStatus(credential){
    const signout=lastLogout();
    const data=await api("/access/me",undefined,credential);
    if(signout!==lastLogout())throw Error("Session changed");
    if(data.kind!=="member")throw Error("Invalid login session");
    sessionStorage.setItem(MEMBER_KEY,credential);
    sessionStorage.setItem(EMAIL_KEY,data.email||"");
    showMode("member",credential);
    $("access-remember-row").hidden=data.role!=="admin";
    $("access-remember").checked=data.role==="admin"&&remembered();
    state.role=data.role==="admin"?"admin":"member";
    limit(data.remaining);
    status(state.role==="admin"
      ?"Ви увійшли як адміністратор. Ліміту запитань немає."
      :"Ви увійшли. Можна ставити запитання.");
    const signin=$("access-signin-fields");
    if(signin)signin.hidden=true;
    const active=$("access-signed-in");
    if(active)active.hidden=false;
  }
  async function resume(){
    if(await restoreMember())return true;
    const guest=localStorage.getItem(GUEST_KEY);
    if(guest){
      try{
        const data=await api("/access/me",undefined,guest);
        if(data.kind==="guest"){
          showMode("guest",guest);limit(data.remaining);
          status(data.remaining?"Продовжуйте пробний діалог.":(state.config?.member_enabled
            ?"Пробна сесія завершена. Увійдіть або зареєструйтеся."
            :"Пробна сесія завершена. Реєстрація наразі ще налаштовується."));
          return true;
        }
      }catch{/* Initial guest session may not have been activated. */}
    }
    return false;
  }
  async function startGuest(){
    if(!state.config?.guest_enabled){status("Гостьовий доступ поки не налаштовано.","error");return}
    if(state.mode!=="guest"||state.guestStarting)return;
    if(state.credential){
      status(state.remaining===0?"Пробна сесія завершена. Увійдіть або зареєструйтеся.":"Пробну сесію відкрито. Поставте своє питання.");
      return;
    }
    // A new guest must pass Turnstile before the server request. Starting
    // the guest session is an explicit action; complete it when the widget
    // returns its token rather than requiring another click.
    state.guestPending=true;
    if(!state.challengeToken){
      status("Проходимо перевірку для відкриття гостьової сесії…");
      prepareTurnstile();
      return;
    }
    state.guestStarting=true;
    const guestButton=$("access-start-guest");
    if(guestButton)guestButton.disabled=true;
    try{
      let key=localStorage.getItem(GUEST_KEY);
      if(!key){key=hex(32);localStorage.setItem(GUEST_KEY,key);}
      status("Перевіряємо доступ до гостьової сесії…");
      const data=await api("/access/guest",{guest_key:key,turnstile_token:state.challengeToken});
      if(data.kind!=="guest"||typeof data.remaining!=="number")throw Error("Гостьову сесію не підтверджено.");
      state.guestPending=false;
      if(state.mode==="guest"){
        showMode("guest",key);limit(data.remaining);
        if(data.remaining>0)status("Пробну сесію відкрито. Поставте своє питання.");
        else status("Гостьову сесію завершено. Увійдіть або зареєструйтеся.");
      }
      resetChallenge();
    }catch(e){
      state.guestPending=false;
      status("Не вдалося відкрити гостьову сесію: "+e.message+". Повторіть перевірку та натисніть кнопку ще раз.","error");
      resetChallenge();
      prepareTurnstile();
    }finally{
      state.guestStarting=false;
      if(guestButton)guestButton.disabled=!state.config?.guest_enabled;
    }
  }
  // Google Identity Services only loads when the server advertises a
  // configured Google OAuth client. Never claim login without a verified
  // member token issued by our Worker.
  let googleLoading=false;
  function showGoogleLogin(){
    const wrapper=$("access-google-wrap");
    const target=$("access-google-button");
    const clientId=String(state.config?.google_client_id||"");
    if(!wrapper||!target||!clientId)return;
    wrapper.hidden=false;
    if(googleLoading||target.dataset.rendered==="true")return;
    googleLoading=true;
    const ready=()=>{
      try{
        google.accounts.id.initialize({
          client_id:clientId,
          auto_select:false,
          callback:async response=>{
            if(!response?.credential)return;
            status("Перевіряємо вхід через Google…");
            try{
              const data=await api("/access/google",
                {credential:response.credential});
              if(!data.token)throw Error("No member session returned");
              forgetDevice();
              await memberStatus(data.token);
              announceSessionChange();
            }catch(error){
              status("Не вдалося увійти через Google: "+error.message,"error");
            }
          }
        });
        google.accounts.id.renderButton(target,{
          type:"standard",theme:"outline",size:"large",text:"signin_with",
          shape:"rectangular",width:260,locale:"uk"
        });
        target.dataset.rendered="true";
      }catch(error){
        status("Вхід через Google наразі недоступний.","error");
      }finally{googleLoading=false;}
    };
    if(window.google?.accounts?.id){ready();return;}
    const script=document.createElement("script");
    script.src="https://accounts.google.com/gsi/client";
    script.async=true;
    script.onload=ready;
    script.onerror=()=>{
      googleLoading=false;
      status("Не вдалося завантажити вхід через Google.","error");
    };
    document.head.append(script);
  }
  async function startEmail(){
    if(!state.config?.member_enabled){status("Реєстрацію ще не налаштовано.","error");return}
    const email=String($("access-email")?.value||"").trim();
    if(!email){status("Вкажіть email.","error");return;}
    if(!state.challengeToken){prepareTurnstile();status("Пройдіть перевірку нижче й повторіть.","error");return}
    status("Надсилаємо код для входу…");
    try{
      await api("/access/email/start",{email,turnstile_token:state.challengeToken});
      $("access-code-wrap").hidden=false;
      status("Перевірте пошту. Код дійсний 10 хвилин.");
      resetChallenge();
    }catch(e){status(e.message,"error");resetChallenge();}
  }
  async function verifyEmail(){
    const email=String($("access-email")?.value||"").trim();
    const code=String($("access-code")?.value||"").trim();
    if(!/^\d{6}$/.test(code)){status("Введіть 6 цифр коду.","error");return}
    status("Перевіряємо код…");
    try{
      const data=await api("/access/email/verify",{email,code});
      forgetDevice();
      await memberStatus(data.token);
      announceSessionChange();
      $("access-code").value="";
    }catch(e){status(e.message,"error");}
  }
  function feedback(node,id){
    if(!id||!state.credential||!node)return;
    const box=document.createElement("div");box.className="oracle-feedback";
    const label=document.createElement("span");label.textContent="Відповідь була корисною?";
    box.append(label);
    for(const [value,caption] of [[1,"Так"],[-1,"Ні"]]){
      const btn=document.createElement("button");
      btn.type="button";btn.textContent=caption;
      btn.addEventListener("click",async()=>{
        try{
          await api("/access/feedback",{question_id:id,value},state.credential);
          box.replaceChildren(document.createTextNode("Дякуємо за оцінку."));
        }catch{box.replaceChildren(document.createTextNode("Оцінку не вдалося зберегти."));}
      });
      box.append(btn);
    }
    node.append(box);
  }
  async function init(){
    if(!$("access-panel"))return;
    try{
      state.config=await api("/access/config");
      if(!state.config.db_enabled){
        status("Гостьовий доступ і реєстрація ще налаштовуються. Поки доступний тестовий пароль.");
        showMode("legacy");
        state.ready=true;
        return;
      }
      await resume();
      const guest=$("access-start-guest");
      const signup=$("access-start-email");
      if(guest)guest.disabled=!state.config.guest_enabled;
      if(signup)signup.disabled=!state.config.member_enabled;
      const explanation=$("access-config-note");
      if(explanation)explanation.textContent=
        "Без реєстрації: "+state.config.guest_limit+" запитань у пробній сесії. "+
        "Після входу: до "+state.config.member_daily_limit+" запитань на день.";
      if(!state.credential){
        showMode(state.config.guest_enabled?"guest":"member");
        status("Оберіть спосіб входу до Оракула.");
      }
      showGoogleLogin();
      state.ready=true;
      if(!state.credential&&state.mode==="guest")prepareTurnstile();
    }catch(e){
      showMode("legacy");
      state.ready=true;
      status("Сервіс авторизації недоступний. Для адміністрування використовуйте тестовий пароль.","error");
    }
  }
  document.addEventListener("DOMContentLoaded",()=>{
    $("access-tabs")?.addEventListener("click",event=>{
      const button=event.target.closest("[data-mode]");
      if(!button)return;
      const mode=button.dataset.mode;
      if(mode==="member"&&state.credential&&state.mode==="member"){return}
      if(mode==="guest"&&state.credential&&state.mode==="guest"){return}
      showMode(mode);
      limit(null);
      if(mode==="guest"||mode==="member")prepareTurnstile();
      if(mode==="member"){
        $("access-signin-fields").hidden=false;
        $("access-signed-in").hidden=true;
        status("Увійдіть через Google або email.");
        restoreMember().catch(()=>status("Не вдалося перевірити збережений вхід.","error"));
      }
      if(mode==="guest"){
        const saved=localStorage.getItem(GUEST_KEY);
        status("Розпочніть або продовжіть гостьову сесію.");
        if(saved)api("/access/me",undefined,saved).then(data=>{
          if(state.mode==="guest"&&data.kind==="guest"){
            showMode("guest",saved);limit(data.remaining);
            status(data.remaining>0?"Продовжуйте пробний діалог.":"Пробна сесія завершена. Увійдіть або зареєструйтеся.");
          }
        }).catch(()=>{});
      }
    });
    $("access-start-guest")?.addEventListener("click",startGuest);
    $("access-delete-guest")?.addEventListener("click",async()=>{
      const key=localStorage.getItem(GUEST_KEY);
      if(!key){status("Гостьової сесії у цьому браузері не знайдено.","error");return}
      if(!confirm("Видалити збережені тексти пробної сесії? Ліміт запитань залишиться чинним."))return;
      try{
        await api("/access/privacy/delete",{},key);
        $("access-consent").checked=false;
        status("Збережені тексти видалено. Ліміт запитань не змінено.");
      }catch(e){status("Видалення не виконано: "+e.message,"error");}
    });
    $("access-start-email")?.addEventListener("click",startEmail);
    $("access-verify-email")?.addEventListener("click",verifyEmail);
    $("access-remember").addEventListener("change",changeRemember);
    window.addEventListener("storage",event=>{
      if(event.key===rememberKey&&!event.newValue)$("access-remember").checked=false;
      if(event.key==="oracle-signout-v1"&&sessionStorage.getItem(MEMBER_KEY)){
        showMode("member");
        clearMember();limit(null);status("Ви вийшли з облікового запису.");
      }
    });
    $("access-logout")?.addEventListener("click",async()=>{
      const current=state.credential;
      forgetDevice();
      clearMember();
      signalLogout();
      limit(null);status("Ви вийшли з облікового запису.");
      try{await api("/access/logout",{},current);}catch{}
    });
    $("access-delete")?.addEventListener("click",async()=>{
      if(!confirm("Видалити обліковий запис і пов'язані з ним записи діалогів?"))return;
      try{
        await api("/access/privacy/delete",{},state.credential);
        forgetDevice();
        clearMember();
        signalLogout();
        location.reload();
      }catch(e){status("Видалення не виконано: "+e.message,"error");}
    });
    init();
  });
  window.OracleAccess={
    credential:()=>state.mode==="legacy"?String($("token")?.value||"").trim():state.credential,
    requestAccess:()=>{
      const msg=!state.ready?"Завантажуємо налаштування доступу.":state.mode==="guest"
        ?"Спочатку розпочніть або продовжіть гостьову сесію."
        :state.mode==="member"?"Спочатку увійдіть через Google або email.":"Введіть службовий тестовий пароль.";
      status(msg,"error");
      (state.mode==="legacy"&&state.ready?$("legacy-auth"):$("access-panel"))?.scrollIntoView({behavior:"smooth",block:"center"});
      return msg;
    },
    memberEnabled:()=>state.config?.member_enabled===true,
    consent:()=>$("access-consent")?.checked===true,
    source:()=>{const v=new URLSearchParams(location.search).get("source");
      return ["model","feniks","demo"].includes(v)?v:"oracle";},
    onAnswer:data=>{
      if(typeof data.remaining==="number")limit(data.remaining);
      else if(state.mode==="member"&&state.role==="admin")limit(null);
      if(state.mode==="guest"&&data.remaining===0)
        status(state.config?.member_enabled
          ?"Пробна сесія завершена. Для наступних запитань увійдіть через email."
          :"Пробна сесія завершена. Реєстрація ще налаштовується.");
    },
    onError:(statusCode,message)=>{
      if(statusCode===401&&state.mode!=="legacy"){
        state.credential="";
        limit(null);
        if(state.mode==="member"){
          clearMember();
          $("access-signin-fields").hidden=false;$("access-signed-in").hidden=true;
        }
        status("Сесія не підтверджена. Повторно відкрийте гостьову сесію або увійдіть.","error");
        $("access-panel")?.scrollIntoView({behavior:"smooth",block:"center"});
      }
      if(statusCode===429)status(/guest trial is finished/i.test(message)
        ?(state.config?.member_enabled
          ?"Ви використали 5 безкоштовних запитань. Для продовження увійдіть або зареєструйтеся."
          :"Ви використали 5 безкоштовних запитань. Реєстрація ще налаштовується.")
        :"Досягнуто ліміту запитань.","error");
    },
    feedback
  };
})();