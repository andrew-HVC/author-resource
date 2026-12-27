// Same-origin bridge for the existing Oracle bearer session. Never extend its server TTL.
const endpoint="https://oracle-api.andrewdonenko.workers.dev/access/me";
const name="__Host-oracle-admin";
const ttl=14*86400;

export async function onRequest({request}){
  const origin=new URL(request.url).origin;
  const reply=(status,data,cookie)=>{
    const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
    if(cookie!==undefined){
      headers["Set-Cookie"]=name+"="+cookie+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+(cookie?ttl:0);
    }
    return Response.json(data,{status,headers});
  };
  if(request.method!=="POST"||request.headers.get("Origin")!==origin||
     request.headers.get("X-Oracle-Session")!=="1")return reply(403,{});
  const action=await request.text();
  if(action==="forget")return reply(200,{ok:true},"");
  if(action!=="save"&&action!=="restore")return reply(400,{});
  const saved=(request.headers.get("Cookie")||"").split(/;\s*/)
    .find(part=>part.startsWith(name+"="))?.slice(name.length+1);
  const token=action==="save"?request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]:saved;
  if(!token||!/^[a-f0-9]{64}$/.test(token))return reply(401,{});
  try{
    const response=await fetch(endpoint,{redirect:"error",headers:{Origin:origin,Authorization:"Bearer "+token}});
    if(response.status===401||response.status===403)return reply(401,{},"");
    if(!response.ok)return reply(503,{});
    const user=await response.json();
    if(user.kind!=="member"||user.role!=="admin")return reply(403,{},"");
    return action==="save"?reply(200,{ok:true},token):reply(200,{ok:true,token});
  }catch{return reply(503,{});}
}
