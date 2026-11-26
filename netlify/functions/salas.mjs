import { getStore } from '@netlify/blobs';
const answer = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const fail = (message,status=409) => answer({error:message},status);
const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function visible(room, token, code) {
  return {code,started:room.started,host:room.host===token,players:room.players.map(({token:key,...seat})=>({...seat,me:key===token}))};
}
export default async function handler(req) {
  const store=getStore({name:"salas",consistency:"strong"});
  const url=new URL(req.url);
  if (!url.pathname.startsWith('/api/')) return fail('Ruta desconocida.',404);
  if (req.method!=='POST' || req.headers.get('Origin') && req.headers.get('Origin')!==url.origin) return fail('Solicitud inválida.',403);
  const body=await req.json().catch(()=>null);
  if (!body || !/^[a-f0-9-]{36}$/i.test(body.token||'')) return fail('Identificación inválida.',400);
  const {token}=body;
  if (url.pathname==='/api/crear') {
    const room={host:token,started:false,players:[{token,skin:null,alias:''}]};
    for(let i=0;i<4;i++){
      const code=Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>letters[n%32]).join('');
      const result=await store.setJSON(code,room,{onlyIfNew:true});
      if(result.modified) return answer(visible(room,token,code));
    }
    return fail('Intenta crear la sala otra vez.');
  }
  if(url.pathname!=='/api/sala')return fail('Ruta desconocida.',404);
  const code=String(body.code||'').toUpperCase();
  if(!/^[A-Z2-9]{8}$/.test(code))return fail('Código inválido.',400);
  for(let attempt=0;attempt<6;attempt++){
    const row=await store.getWithMetadata(code,{type:'json'});
    if(!row)return fail('No encontramos ese código de sala.',404);
    const room=row.data;
    let me=room.players.find(p=>p.token===token);
    if(body.action==='join' && !me){
      if(room.started || room.players.length>=8)return fail('La sala ya empezó o está llena.');
      room.players.push({token,alias:'',skin:null});
    }else{
      if(!me)return fail('Primero entra a la sala.',403);
      if(body.action==='read'||body.action==='join')return answer(visible(room,token,code));
      if(room.started)return body.action==='start' && token===room.host ? answer(visible(room,token,code)) : fail('La partida ya empezó.');
      if(body.action==='ready'){
        const alias=typeof body.alias==='string'?body.alias.trim():'';
        if(!alias || alias.length>32 || !Number.isInteger(body.skin)||body.skin<0||body.skin>=8)return fail('Elige un capitán y escribe tu apodo.',400);
        if(room.players.some(p=>p!==me && p.skin===body.skin))return fail('Otro jugador ya eligió ese capitán.');
        if(room.players.some(p=>p!==me && p.alias.toLocaleLowerCase('es')===alias.toLocaleLowerCase('es')))return fail('Ese apodo ya está en uso.');
        Object.assign(me,{alias,skin:body.skin});
      }else if(body.action==='start'){
        if(token!==room.host)return fail('Solo el anfitrión puede empezar.',403);
        if(room.players.length<2 || room.players.some(p=>p.skin===null))return fail('Se necesitan al menos dos jugadores y todos deben estar listos.');
        room.started=true;
      }else if(body.action==='leave' && token!==room.host){
        room.players=room.players.filter(p=>p!==me);
      }else return fail('Acción inválida.',400);
    }
    const result=await store.setJSON(code,room,{onlyIfMatch:row.etag});
    if(result.modified)return answer(visible(room,token,code));
  }
  return fail('La sala cambió. Vuelve a intentarlo.');
}
export const config={path:["/api/sala","/api/crear"]};
