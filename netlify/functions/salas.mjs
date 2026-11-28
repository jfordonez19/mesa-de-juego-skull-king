import { getStore } from '@netlify/blobs';
const answer = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const fail = (message,status=409) => answer({error:message},status);
const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function freshGame(room) {
  return {round:1, phase:'bids', bids:room.players.map(()=>null), moves:[], results:[], version:0};
}
const integer=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
// Same capture order as the five capture bonuses in rondas.js.
const capturePoints=[10,20,20,30,40];
function captureBonus(game,seat){
  return game.moves.reduce((sum,winner,index)=>winner===seat
    ? sum+(game.captures?.[index]??[]).reduce((n,card)=>n+capturePoints[card],0)
    : sum,0);
}
const trickTotal=(round,morgan)=>round+(morgan===true?2:0);
function changeGame(room, me, body) {
  const game=room.game;
  const admin=me.token===room.host;
  const seat=room.players.indexOf(me);
  let narration;
  if(body.round!==game.round || game.phase==='done')return fail('La ronda cambió. Actualiza el tablero.');
  if(body.action==='bid'||body.action==='correctBid'){
    if(!integer(body.bid,0,game.round))return fail('Elige una apuesta válida.',400);
    const previous=game.bids[seat];
    if(previous!==body.bid){
      if(body.action==='bid'){
        if(previous!==null||game.phase!=='bids')return fail('Para cambiar tu apuesta, usa Corregir mi apuesta.');
      }else{
        if(previous===null||body.previous!==previous)return fail('La apuesta cambió. Revisa el marcador.');
        if(game.corrected?.[seat])return fail('Ya usaste tu corrección en esta ronda.');
        game.corrected??=game.bids.map(()=>false);
        game.corrected[seat]=true;
      }
    }
    game.bids[seat]=body.bid;
  }else{
    if(!admin)return fail('Se requiere el rol administrador.',403);
    if(body.version!==game.version)return fail('El tablero cambió. Revisa los datos antes de continuar.');
    if(body.action==='lock' && game.phase==='bids' && game.bids.every(n=>n!==null))game.phase='tricks';
    else if(body.action==='morgan' && game.phase==='tricks'){
      if(typeof body.active!=='boolean'||(!body.active&&game.moves.length>game.round))return fail('Deshaz primero las bazas adicionales.');
      if(Boolean(game.morgan)!==body.active)narration={action:'morgan',active:body.active,round:game.round};
      game.morgan=body.active;
    }
    else if(body.action==='win' && game.phase==='tricks' && game.moves.length<trickTotal(game.round,game.morgan) && integer(body.winner,-1,room.players.length-1)){
      narration={action:'win',winner:body.winner,move:game.moves.length};game.moves.push(body.winner);
    }
    else if(body.action==='undo' && game.phase==='tricks' && game.moves.length){narration={action:'undo'};game.moves.pop();if(game.captures)delete game.captures[game.moves.length];}
    else if(body.action==='capture' && game.phase==='tricks'){
      const {move,card}=body;
      if(!integer(move,0,game.moves.length-1)||game.moves[move]<0||!integer(card,-1,capturePoints.length-1))return fail('Selecciona una baza ganada y una captura válida.',400);
      game.captures??={};
      const cards=game.captures[move]??=[];
      narration={action:'capture',winner:game.moves[move],card:card===-1?cards.at(-1):card,removed:card===-1||body.remove===true};
      if(body.action==='capture' && body.remove===true && card>=0){
        const index=cards.lastIndexOf(card);if(index<0)return fail('Esa captura ya está en cero.');cards.splice(index,1);
      }else if(card===-1){if(!cards.length)return fail('No hay capturas para deshacer.');cards.pop();}
      else{if(cards.length>=room.players.length)return fail('Ya registraste una carta por jugador en esta baza.');cards.push(card);}
    }
    else if(body.action==='alliance' && game.phase==='tricks'){
      const {winner,ally,remove}=body;
      if(![winner,ally].every(i=>integer(i,0,room.players.length-1))||winner===ally)return fail('Elige dos aliados distintos.',400);
      const pairs=game.alliances??=[];
      const index=pairs.findIndex(pair=>pair.includes(winner)&&pair.includes(ally));
      if(remove){if(index<0)return fail('Esa alianza ya se retiró.');pairs.splice(index,1);}
      else{if(pairs.length>=2)return fail('Ya se registraron las dos cartas de Botín.');pairs.push([winner,ally]);}
    }
    else if(body.action==='close' && game.phase==='tricks' && game.moves.length===trickTotal(game.round,game.morgan)){
      if(!Array.isArray(body.extras)||body.extras.length!==room.players.length||!body.extras.every(e=>e&&integer(e.bonus,-10000,10000)&&integer(e.adjustment,-10000,10000)))return fail('Revisa los bonos y ajustes.',400);
      const hits=game.bids.map((bid,i)=>bid===game.moves.filter(w=>w===i).length);
      const alliances=game.alliances??[];
      game.results.push({morgan:!!game.morgan,alliances,players:game.bids.map((bid,i)=>({bid,won:game.moves.filter(n=>n===i).length,bonus:body.extras[i].bonus+captureBonus(game,i),loot:20*alliances.filter(pair=>pair.includes(i)&&pair.every(j=>hits[j])).length,adjustment:body.extras[i].adjustment})),captures:game.moves.map((winner,i)=>({winner,cards:game.captures?.[i]??[]})),unclaimed:game.moves.filter(n=>n===-1).length});
      if(game.round===10)game.phase='done';
      else{game.round++;delete game.morgan;game.phase='bids';game.bids.fill(null);game.corrected=game.bids.map(()=>false);game.moves=[];delete game.captures;delete game.alliances;}
    }else return fail('Esta acción no está disponible.');
  }
  game.version++;
  if(narration){
    game.announcements??=[];game.announcements.push({...narration,version:game.version});
    if(game.announcements.length>128)game.announcements.shift();
  }
}
function visible(room, token, code) {
  return {code,whiteRule:room.whiteRule??'',started:room.started,game:room.game??null,host:room.host===token,players:room.players.map(({token:key,pass,...seat})=>({...seat,me:key===token}))};
}
export default async function handler(req) {
  const store=getStore({name:"salas",consistency:"strong"});
  const url=new URL(req.url);
  if (!url.pathname.startsWith('/api/')) return fail('Ruta desconocida.',404);
  if (req.method!=='POST' || req.headers.get('Origin') && req.headers.get('Origin')!==url.origin) return fail('Solicitud inválida.',403);
  const body=await req.json().catch(()=>null);
  if (!body || !/^[a-f0-9-]{36}$/i.test(body.token||'')) return fail('Identificación inválida.',400);
  let {token}=body;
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
    if(room.closed)return fail('La sala se cerró.',410);
    if(body.pass && token!==room.host){
      const seat=room.players.find(p=>p.pass && p.pass===body.pass);
      if(!seat)return fail('El enlace personal es inválido.',403);
      token=seat.token;
    }
    let me=room.players.find(p=>p.token===token);
    if(me && (body.action==='leave'||body.action==='delete')){
      if(body.action==='delete'&&token!==room.host)return fail('Solo el creador puede eliminar la sala.',403);
      if(room.started||token===room.host)me.left=true;
      else room.players=room.players.filter(p=>p!==me);
      const closed=body.action==='delete'||room.players.every(p=>p.left);
      const result=await store.setJSON(code,closed?{closed:true}:room,{onlyIfMatch:row.etag});
      if(!result.modified)continue;
      if(closed)await store.delete(code);
      return answer({left:true});
    }
    if(me?.left){
      if(body.action!=='join')return fail('Saliste de esta sala.',410);
      delete me.left;
    }else if(body.action==='join' && !me){
      if(room.started || room.players.length>=8)return fail('La sala ya empezó o está llena.');
      room.players.push({token,alias:'',skin:null});
    }else{
      if(!me)return fail('Primero entra a la sala.',403);
      if(body.action==='read'||body.action==='join')return answer(visible(room,token,code));
      if(body.action==='whiteRule'){
        if(token!==room.host)return fail('Solo el administrador puede definir la regla.',403);
        if(typeof body.rule!=='string'||body.rule.trim().length>500)return fail('Usa hasta 500 caracteres.',400);
        if(body.previous!==(room.whiteRule??''))return fail('La regla cambió. Revisa la versión guardada.');
        room.whiteRule=body.rule.trim();
      }else if(body.action==='access'){
        if(me.pass)return answer({pass:me.pass});
        me.pass=crypto.randomUUID();
      }else if(room.started){
        if(body.action==='start' && token===room.host)return answer(visible(room,token,code));
        if(!room.game){
          if(body.action!=='sync' || token!==room.host)return fail('El administrador debe sincronizar la partida anterior.');
          const history=body.history;
          if(!Array.isArray(history)||history.length>10||!history.every((r,k)=>r&&Array.isArray(r.players)&&r.players.length===room.players.length&&r.players.every(p=>p&&integer(p.bid,0,k+1)&&integer(p.won,0,trickTotal(k+1,r.morgan))&&integer(p.bonus,-10000,10000)&&integer(p.adjustment,-10000,10000))&&integer(r.unclaimed,0,trickTotal(k+1,r.morgan))&&r.players.reduce((n,p)=>n+p.won,r.unclaimed)===trickTotal(k+1,r.morgan)))return fail('No se pudo validar el historial de esta sala.',400);
          const g=room.game=freshGame(room);g.results=history.map(r=>({morgan:r.morgan===true,players:r.players.map(({bid,won,bonus,adjustment})=>({bid,won,bonus,adjustment})),unclaimed:r.unclaimed}));g.round=Math.min(10,history.length+1);if(history.length===10)g.phase='done';
          const d=body.draft;
          if(d && g.phase!=='done' && Array.isArray(d.players)&&d.players.length===room.players.length){
            g.bids=d.players.map(p=>p&&p.bid!==''&&integer(Number(p.bid),0,g.round)?Number(p.bid):null);
            if(d.phase!=='bids'&&g.bids.every(n=>n!==null)){
              g.phase='tricks';g.morgan=d.morgan===true;
              if(Array.isArray(d.moves)&&d.moves.length<=trickTotal(g.round,g.morgan)&&d.moves.every(i=>integer(i,-1,room.players.length-1)))g.moves=d.moves;
              else{const moves=d.players.flatMap((p,i)=>Array(integer(Number(p.won),0,trickTotal(g.round,g.morgan))?Number(p.won):0).fill(i));moves.push(...Array(integer(Number(d.unclaimed),0,trickTotal(g.round,g.morgan))?Number(d.unclaimed):0).fill(-1));if(moves.length<=trickTotal(g.round,g.morgan))g.moves=moves;}
            }
          }
        }else{const error=changeGame(room,me,body);if(error)return error;}
      }else
      if(body.action==='ready'){
        const alias=typeof body.alias==='string'?body.alias.trim():'';
        if(!alias || alias.length>32 || !Number.isInteger(body.skin)||body.skin<0||body.skin>=8)return fail('Elige un capitán y escribe tu apodo.',400);
        if(room.players.some(p=>p!==me && p.skin===body.skin))return fail('Otro jugador ya eligió ese capitán.');
        if(room.players.some(p=>p!==me && p.alias.toLocaleLowerCase('es')===alias.toLocaleLowerCase('es')))return fail('Ese apodo ya está en uso.');
        Object.assign(me,{alias,skin:body.skin});
      }else if(body.action==='start'){
        if(token!==room.host)return fail('Solo el anfitrión puede empezar.',403);
        if(room.players.length<2 || room.players.some(p=>p.skin===null))return fail('Se necesitan al menos dos jugadores y todos deben estar listos.');
        room.started=true;room.game=freshGame(room);
      }else if(body.action==='leave' && token!==room.host){
        room.players=room.players.filter(p=>p!==me);
      }else return fail('Acción inválida.',400);
    }
    const result=await store.setJSON(code,room,{onlyIfMatch:row.etag});
    if(result.modified)return answer(body.action==='access'?{pass:me.pass}:visible(room,token,code));
  }
  return fail('La sala cambió. Vuelve a intentarlo.');
}
export const config={path:["/api/sala","/api/crear"]};
