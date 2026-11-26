let roomView=0;
function roomMenu(invited=false){
  const view=++roomView;
  for(const id of ['game-header','guide-button'])document.getElementById(id).hidden=false;
  document.getElementById('scoring-help').hidden=true;
  app.innerHTML='<section class="sala"><h2>La sala de Skull King</h2><button class="primary" id="create-room">Crear sala</button><form id="join-room"><label>Código de sala<input name="code" required maxlength="8" autocapitalize="characters" autocomplete="off" placeholder="Código del anfitrión"></label><button>Unirme a la sala</button></form><div class="room-actions"><button id="resume-room" hidden>Volver a mi sala</button><button id="single-device">Jugar en un solo celular</button></div><p role="alert"></p></section>';
  const panel=app.querySelector('.sala');
  const codeInput=panel.querySelector('input');
  const stored=localStorage.getItem('skull.room.code');
  const invite=new URLSearchParams(location.search).get('sala');
  const resume=panel.querySelector('#resume-room');
  resume.hidden=!stored;
  codeInput.value=invited?invite||'':'';
  async function enter(action,code){
    panel.querySelectorAll('button').forEach(b=>b.disabled=true);
    try{
      const data=await roomRequest(action,code);
      if(!panel.isConnected||view!==roomView)return;
      localStorage.setItem('skull.room.code',data.code);
      roomLobby(data);
    }catch(e){panel.querySelector('[role=alert]').textContent=e.message;}
    finally{panel.querySelectorAll('button').forEach(b=>b.disabled=false);}
  }
  panel.querySelector('#create-room').onclick=()=>enter('create','');
  panel.querySelector('form').onsubmit=e=>{e.preventDefault();enter('join',codeInput.value.trim().toUpperCase());};
  resume.onclick=()=>enter('read',stored);
  panel.querySelector('#single-device').onclick=()=>render();
  if(invited&&invite)enter('join',invite.toUpperCase());
}
async function roomRequest(action,code,extra={}){
  let token=localStorage.getItem('skull.room.identity');
  if(!token){token=crypto.randomUUID();localStorage.setItem('skull.room.identity',token);}
  const res=await fetch('/api/'+(action==='create'?'crear':'sala'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,action,code,...extra})});
  const data=await res.json().catch(()=>({error:'No se pudo conectar con la sala.'}));
  if(!res.ok||data.error)throw Error(data.error||'No se pudo conectar con la sala.');
  return data;
}
function roomLobby(data){
  const view=++roomView;
  const mine=data.players.find(p=>p.me);
  let skin=mine.skin,busy=false;
  app.innerHTML='<section class="sala"><h2>Sala de espera</h2><div>Código <strong class="room-code"></strong></div><button id="share-room">Compartir invitación</button><h3>Tripulación</h3><ul></ul><form><h3>Elige tu capitán</h3><div class="crew-options"></div><label>Tu apodo<input name="alias" required maxlength="32" placeholder="¿Cómo te llaman a bordo?"></label><button type="button" id="crew-voice">Escuchar voz</button><button class="primary">Confirmar mi capitán</button></form><p role="status"></p><div class="room-actions"><button class="primary" id="start-room">Iniciar partida</button><button id="leave-room">Salir de la sala</button></div><p role="alert"></p></section>';
  const panel=app.querySelector('.sala'),form=panel.querySelector('form'),alert=panel.querySelector('[role=alert]'),status=panel.querySelector('[role=status]');
  const start=panel.querySelector('#start-room'),leave=panel.querySelector('#leave-room');
  const options=form.querySelector('.crew-options');
  const live=()=>view===roomView&&panel.isConnected;
  form.elements.alias.value=mine.alias;
  panel.querySelector('.room-code').textContent=data.code;
  options.innerHTML=captains.map((name,i)=>'<button type="button" data-skin="'+i+'"><img src="crew/'+i+'.webp" alt="">'+escapeHTML(name)+'</button>').join('');
  function paint(){
    panel.querySelector('ul').innerHTML=data.players.map((p,i)=>'<li>'+escapeHTML(p.skin===null?'Jugador '+(i+1):p.alias+' · '+captains[p.skin])+(p.me?' (tú)':'')+' — '+(p.skin===null?'eligiendo':'listo')+'</li>').join('');
    for(const b of options.children){
      const i=Number(b.dataset.skin);
      b.disabled=data.players.some(p=>!p.me && p.skin===i);
      b.setAttribute('aria-pressed',String(!b.disabled&&skin===i));
    }
    start.hidden=!data.host||data.started;
    start.disabled=busy||data.players.length<2||data.players.some(p=>p.skin===null);
    form.hidden=data.started;
    leave.hidden=data.host||data.started;
    status.textContent=data.started?'¡La partida comenzó! El anfitrión lleva el marcador.':data.host?'Puedes iniciar cuando haya al menos dos jugadores y todos estén listos.':'Cuando todos estén listos, el anfitrión iniciará la partida.';
    if(data.started && data.host){
      const id='sala-'+data.code;
      if(!state.matches.some(m=>m.id===id))state.matches.push({id,game:'skullKing',created:Date.now(),names:data.players.map(p=>p.alias),crew:data.players.map(p=>({skin:p.skin,alias:''})),results:[],draft:null});
      openMatch(id);
    }
  }
  options.onclick=e=>{const b=e.target.closest('button');if(b&&!b.disabled){skin=Number(b.dataset.skin);paint();}};
  form.querySelector('#crew-voice').onclick=()=>{if(skin===null){alert.textContent='Primero elige un capitán.';return;}preview?.pause();preview=new Audio('crew/'+captainVoiceFiles[skin]);preview.play().catch(()=>alert.textContent='No se pudo reproducir la voz.');};
  async function update(action,extra){
    if(busy)return;
    busy=true;
    try{const next=await roomRequest(action,data.code,extra);if(!live())return;data=next;alert.textContent='';
      if(action==='leave'){localStorage.removeItem('skull.room.code');roomMenu();return;}
    }catch(e){if(live())alert.textContent=e.message;}
    finally{busy=false;if(live())paint();}
  }
  form.onsubmit=e=>{e.preventDefault();update('ready',{skin,alias:form.elements.alias.value});};
  start.onclick=()=>update('start');leave.onclick=()=>update('leave');
  panel.querySelector('#share-room').onclick=async()=>{
    const url=new URL(location.pathname,location.origin);url.searchParams.set('sala',data.code);
    try{if(navigator.share)await navigator.share({title:'Sala de Skull King',url:url.href});else{await navigator.clipboard.writeText(url.href);alert.textContent='Enlace copiado.';}}
    catch(e){if(e.name!=='AbortError')alert.textContent=url.href;}
  };
  paint();
  async function poll(){
    if(!live()||data.started)return;
    if(!busy&&!document.hidden){
      const previous=data;
      try{const next=await roomRequest('read',data.code);if(live()&&!busy&&data===previous){data=next;paint();}}catch{if(live())status.textContent='Reconectando con la sala…';}
    }
    if(live())setTimeout(poll,2500);
  }
  setTimeout(poll,2500);
}
