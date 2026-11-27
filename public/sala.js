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
  const personal=new URLSearchParams(location.hash.slice(1)).get('perfil');
  const resume=panel.querySelector('#resume-room');
  resume.hidden=!stored;
  codeInput.value=invited?invite||'':'';
  async function enter(action,code){
    panel.querySelectorAll('button').forEach(b=>b.disabled=true);
    try{
      const data=await roomRequest(action,code,invited&&personal?{pass:personal}:{});
      if(!panel.isConnected||view!==roomView)return;
      localStorage.setItem('skull.room.code',data.code);
      const url=new URL(location.href);url.searchParams.set('sala',data.code);url.hash='';
      window.history.replaceState(null,'',url);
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
  const ownerKey='skull.owner.'+code;
  const owner=code&&JSON.parse(localStorage.getItem(ownerKey)||'null');
  const pass=owner?owner.pass:(extra.pass||localStorage.getItem('skull.pass.'+code));
  token=owner?.token||token;
  const res=await fetch('/api/'+(action==='create'?'crear':'sala'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...extra,token,action,code,pass:pass||undefined})});
  const data=await res.json().catch(()=>({error:'No se pudo conectar con la sala.'}));
  if(!res.ok||data.error)throw Error(data.error||'No se pudo conectar con la sala.');
  if(data.host && data.code)localStorage.setItem('skull.owner.'+data.code,JSON.stringify({token,pass:pass||null}));
  else if(data.code && extra.pass && !owner)localStorage.setItem('skull.pass.'+code,extra.pass);
  return data;
}
function roomWhiteRule(panel,data){
  const box=document.createElement('details');
  box.className='room-rule';
  box.innerHTML='<summary>Cartas en blanco · regla de la mesa</summary><p class="current-rule"></p>';
  let field,feedback;
  if(data.host){
    const form=document.createElement('form');
    form.innerHTML='<label>Efecto acordado<textarea maxlength="500" rows="3" placeholder="Ejemplo: la blanca cuenta como pirata."></textarea></label><small>Déjalo vacío para jugar sin cartas en blanco. Registren en el marcador las bazas y los puntos que correspondan.</small><button>Guardar regla</button><p role="status"></p>';
    box.append(form);field=form.querySelector('textarea');feedback=form.querySelector('[role=status]');
    form.onsubmit=async e=>{
      e.preventDefault();
      const button=form.querySelector('button');button.disabled=true;
      try{
        const next=await roomRequest('whiteRule',data.code,{rule:field.value,previous:panel.dataset.whiteRule});
        field.value=next.whiteRule;show(next.whiteRule);feedback.textContent='Regla guardada para toda la sala.';
      }catch(error){feedback.textContent=error.message;}
      finally{button.disabled=false;}
    };
  }
  panel.append(box);
  function show(rule=''){
    const previous=panel.dataset.whiteRule;
    if(field&&(previous===undefined||field.value===previous))field.value=rule;
    panel.dataset.whiteRule=rule;
    box.querySelector('.current-rule').textContent=rule||'Sin regla de mesa. Las cartas en blanco quedan fuera del mazo.';
    if(document.querySelector('#guide')?.open)refreshWhiteHelp();
  }
  show(data.whiteRule);return show;
}
function roomLobby(data){
  const view=++roomView;
  const mine=data.players.find(p=>p.me);
  let skin=mine.skin,busy=false;
  app.innerHTML='<section class="sala"><h2>Sala de espera</h2><div>Código <strong class="room-code"></strong></div><button id="share-room">Compartir invitación</button><h3>Tripulación</h3><ul></ul><form><h3>Elige tu capitán</h3><div class="crew-options"></div><label>Tu apodo<input name="alias" required maxlength="32" placeholder="¿Cómo te llaman a bordo?"></label><button type="button" id="crew-voice">Escuchar voz</button><button class="primary">Confirmar mi capitán</button></form><p role="status"></p><div class="room-actions"><button class="primary" id="start-room">Iniciar partida</button><button id="leave-room">Salir de la sala</button></div><p role="alert"></p></section>';
  const panel=app.querySelector('.sala'),form=panel.querySelector('form'),alert=panel.querySelector('[role=alert]'),status=panel.querySelector('[role=status]');
  const start=panel.querySelector('#start-room'),leave=panel.querySelector('#leave-room');
  const options=form.querySelector('.crew-options');
  const showRule=roomWhiteRule(panel,data);
  const live=()=>view===roomView&&panel.isConnected;
  form.elements.alias.value=mine.alias;
  panel.querySelector('.room-code').textContent=data.code;
  options.innerHTML=captains.map((name,i)=>'<button type="button" data-skin="'+i+'"><img src="crew/'+i+'.webp" alt="">'+escapeHTML(name)+'</button>').join('');
  function paint(){
    showRule(data.whiteRule);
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
    status.textContent=data.host?'Puedes iniciar cuando haya al menos dos jugadores y todos estén listos.':'Cuando todos estén listos, el administrador iniciará la partida.';
    if(data.started)sharedBoard(data);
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

function sharedBoard(data){
  const view=++roomView;
  app.innerHTML='<section class="sala shared"><p class="room-role"></p><div class="board"></div><p role="alert"></p><details class="device"><summary>Mi perfil en otro dispositivo</summary><p>Este enlace privado abre tu puesto con tus permisos. Úsalo solo en tus dispositivos.</p><button type="button">Obtener mi enlace personal</button><input readonly hidden aria-label="Mi enlace privado"></details></section>';
  const panel=app.querySelector('.shared'),board=panel.querySelector('.board'),notice=panel.querySelector('[role=alert]');
  const live=()=>view===roomView && panel.isConnected;
  panel.querySelector('.room-role').textContent=(data.host?'Administrador':'Jugador')+' · Sala '+data.code;
  const showRule=roomWhiteRule(panel,data);
  let busy=false,seen=data.game?.results.length??0;
  function totals(g,i){return g.results.reduce((sum,r,k)=>sum+games.skullKing.score(k+1,r.players[i]),0);}
  function button(action,label,value,disabled=false){
    return '<button type="button" data-action="'+action+'" data-value="'+value+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
  }
  function paint(){
    const g=data.game;
    if(!g){
      board.innerHTML='<h2>Sincronizar el marcador</h2><p>'+ (data.host?'Recupera las rondas desde el navegador donde llevabas el marcador.':'El administrador debe abrir esta sala en el dispositivo donde llevaba el marcador.')+'</p>';
      if(data.host){
        const old=state.matches.find(m=>m.id==='sala-'+data.code);
        board.innerHTML+=button('sync',old?'Compartir mi marcador guardado':'Empezar marcador compartido desde cero','');
      }
      return;
    }
    const me=data.players.findIndex(p=>p.me);
    const title={bids:'Apuestas',tricks:'Bazas',done:'Clasificación final'}[g.phase];
    const match={game:'skullKing',crew:data.players.map(p=>({skin:p.skin,alias:p.alias})),names:data.players.map(p=>p.alias)};
    board.dataset.briefing=g.phase==='done'?'Partida finalizada. Consulta la clasificación.':'Ronda '+g.round+' de diez. '+title+'. Reparte '+data.players[(g.round-1)%data.players.length].alias+'. '+g.moves.length+' de '+g.round+' bazas registradas.';
    let html='<h2>'+ (g.phase==='done'?title:'Ronda '+g.round+' · '+title)+'</h2>';
    if(g.phase==='bids'&&g.bids[me]===null){
      html+='<h3>Tu apuesta</h3><p>¿Cuántas bazas vas a ganar?</p><div class="rounds">'+Array.from({length:g.round+1},(_,n)=>'<button data-action="bid" data-value="'+n+'" aria-pressed="'+(g.bids[me]===n)+'">'+n+'</button>').join('')+'</div>';
    }else if(g.phase==='tricks')html+='<p>'+g.moves.length+' de '+g.round+' bazas registradas</p>';
    if(g.phase!=='done' && g.bids[me]!==null){
      html+='<div><strong>Tu apuesta: '+g.bids[me]+'</strong> ';
      if(g.corrected?.[me])html+='<span>Corrección utilizada en esta ronda</span>';
      else html+='<details><summary>Corregir mi apuesta</summary><p>Tienes un cambio en esta ronda. Selecciona la nueva apuesta y confírmala.</p><div class="rounds">'+Array.from({length:g.round+1},(_,n)=>button('correctBid',n,n,n===g.bids[me])).join('')+'</div></details>';
      html+='</div>';
    }
    const seats=data.players.map((p,i)=>({p,i,score:totals(g,i)}));
    if(g.phase==='done')seats.sort((a,b)=>b.score-a.score);
    html+='<h3>Marcador</h3>'+seats.map(({p,i,score})=>'<div class="room-seat"><img src="crew/'+p.skin+'.webp" alt=""><div><strong>'+escapeHTML(p.alias)+(p.me?' (tú)':'')+'</strong><br><small>'+escapeHTML(captains[p.skin])+'</small><br>'+ (g.phase==='done'?'':('Apuesta '+(g.bids[i]??'pendiente')+' · Bazas '+g.moves.filter(w=>w===i).length))+'</div><b>'+score+' pts</b></div>').join('');
    if(data.host && g.phase==='bids')html+=button('lock','Cerrar apuestas y empezar bazas','',g.bids.some(n=>n===null));
    if(data.host && g.phase==='tricks'){
      if(g.moves.length<g.round)html+='<h3>¿Quién ganó la baza?</h3><div class="actions">'+data.players.map((p,i)=>button('win',escapeHTML(p.alias),i)).join('')+button('win','Baza anulada',-1)+'</div>';
      if(g.moves.length)html+=button('undo','Deshacer última baza','');
      const wonMoves=g.moves.map((winner,move)=>({winner,move})).filter(m=>m.winner>=0);
      if(wonMoves.length){
        html+='<details class="captures"><summary>Registrar capturas</summary><label>Baza<select name="captureMove">'+wonMoves.map(({winner,move})=>'<option value="'+move+'">Baza '+(move+1)+' · '+escapeHTML(data.players[winner].alias)+'</option>').join('')+'</select></label><p class="capture-list"></p><div class="actions">'+bonusCards.slice(0,5).map(([label,points],card)=>button('capture',label+' +'+points,card)).join('')+button('capture','Deshacer última captura',-1)+'</div></details>';
      }
      if(g.moves.length===g.round)html+='<form class="close-round"><details><summary>Bonos y ajustes</summary><p>Las capturas ya están incluidas. Añade aquí otros bonos o ajustes.</p>'+data.players.map((p,i)=>'<fieldset><legend>'+escapeHTML(p.alias)+'</legend><label>Bono adicional<input type="number" name="b'+i+'" min="0" max="10000" value="0" required></label><label>Ajuste<input type="number" name="a'+i+'" min="-10000" max="10000" value="0" required></label></fieldset>').join('')+'</details><button class="primary">Guardar ronda</button></form>';
    }
    if(g.results.length)html+='<details><summary>Resultados por ronda</summary>'+g.results.map((r,k)=>'<h3>Ronda '+(k+1)+'</h3>'+r.players.map((p,i)=>'<p>'+escapeHTML(data.players[i].alias)+' · Apuesta '+p.bid+' · Bazas '+p.won+' · '+games.skullKing.score(k+1,p)+' pts</p>').join('')).join('')+'</details>';
    const oldForm=board.querySelector('.close-round');
    const draft=oldForm && board.dataset.round===String(g.round)?new FormData(oldForm):null;
    const showExtras=oldForm?.querySelector('details').open;
    const previousCaptures=board.querySelector('.captures');
    const keepCaptures=board.dataset.round===String(g.round)&&previousCaptures?.open;
    const selectedMove=previousCaptures?.querySelector('select').value;
    board.dataset.round=g.round;
    board.innerHTML=html;
    const captures=board.querySelector('.captures');
    if(captures){
      const select=captures.querySelector('select');
      captures.open=Boolean(keepCaptures);
      select.value=keepCaptures&&Array.from(select.options).some(o=>o.value===selectedMove)?selectedMove:select.lastElementChild.value;
      function list(){
        const cards=g.captures?.[select.value]??[];
        captures.querySelector('.capture-list').textContent=cards.length?cards.map(i=>bonusCards[i][0]).join(' · ')+' (+'+cards.reduce((n,i)=>n+bonusCards[i][1],0)+' pts si acierta la apuesta)':'Sin capturas registradas.';
        captures.querySelector('[data-value="-1"]').disabled=!cards.length;
      }
      select.onchange=list;list();
    }
    const newForm=board.querySelector('.close-round');
    if(draft&&newForm){
      for(const [name,value] of draft)newForm.elements.namedItem(name).value=value;
      newForm.querySelector('details').open=showExtras;
    }
    if(g.results.length>seen){seen=g.results.length;battleResult(match,seen,g.results[seen-1]);}
  }
  async function send(action,extra={}){
    if(busy)return;
    busy=true;
    try{
      const next=await roomRequest(action,data.code,{round:data.game?.round,version:data.game?.version,...extra});
      if(live()){data=next;notice.textContent='';paint();}
    }catch(e){if(live())notice.textContent=e.message;}
    finally{busy=false;}
  }
  board.onclick=e=>{
    const b=e.target.closest('[data-action]');if(!b)return;
    const action=b.dataset.action;
    if(action==='capture'){send(action,{move:Number(board.querySelector('.captures select').value),card:Number(b.dataset.value)});return;}
    if(action==='correctBid'){
      const me=data.players.findIndex(p=>p.me);
      const previous=data.game.bids[me],bid=Number(b.dataset.value);
      if(window.confirm('¿Cambiar tu apuesta de '+previous+' a '+bid+'? Este es tu único cambio en la ronda '+data.game.round+'.'))send(action,{previous,bid});
      return;
    }
    if(action==='sync'){
      const old=state.matches.find(m=>m.id==='sala-'+data.code);
      send('sync',{history:old?.results??[],draft:old?.draft??null});return;
    }
    send(action,action==='bid'?{bid:Number(b.dataset.value)}:action==='win'?{winner:Number(b.dataset.value)}:{});
  };
  board.onsubmit=e=>{
    e.preventDefault();const f=e.target.elements;
    send('close',{extras:data.players.map((_,i)=>({bonus:Number(f['b'+i].value),adjustment:Number(f['a'+i].value)}))});
  };
  panel.querySelector('.device button').onclick=async()=>{
    try{const result=await roomRequest('access',data.code);
      const url=new URL(location.pathname,location.origin);url.searchParams.set('sala',data.code);url.hash='perfil='+result.pass;
      const input=panel.querySelector('.device input');input.hidden=false;input.value=url.href;input.select();
    }catch(e){notice.textContent=e.message;}
  };
  paint();
  async function poll(){
    if(!live())return;
    const old=data;
    if(!busy&&!document.hidden)try{
      const next=await roomRequest('read',data.code);
      if(live()&&!busy&&data===old){showRule(next.whiteRule);data=next;if(next.game?.version!==old.game?.version)paint();}
    }catch{if(live())notice.textContent='Reconectando con la sala…';}
    if(live()&&data.game?.phase!=='done')setTimeout(poll,1800);
  }
  setTimeout(poll,800);
}
