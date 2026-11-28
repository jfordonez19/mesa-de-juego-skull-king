let roomView=0;
function forgetRoom(code){
  if(localStorage.getItem('skull.room.code')===code)localStorage.removeItem('skull.room.code');
}
function exitRoom(code,message){
  forgetRoom(code);
  const url=new URL(location.href);url.searchParams.delete('sala');url.searchParams.delete('code');url.hash='';
  window.history.replaceState(null,'',url);roomMenu();
  app.querySelector('[role=alert]').textContent=message;
}
function archiveRoom(data){
  const id='sala-'+data.code;
  const match={id,created:Date.now(),game:'skullKing',names:data.players.map(p=>p.alias),crew:data.players.map(p=>({skin:p.skin,alias:p.alias})),results:data.game.results,whiteRule:data.whiteRule};
  const old=state.matches.find(m=>m.id===id);
  if(old?.results.length===10){forgetRoom(data.code);return;}
  if(old)Object.assign(old,match);else state.matches.push(match);
  save();forgetRoom(data.code);
}
function roomExitControls(panel,data){
  const buttons=document.createElement('div');buttons.className='actions';
  buttons.innerHTML='<button data-leave>Salir de la sala</button>'+(data.host?'<button data-delete>Eliminar sala</button>':'');
  panel.append(buttons);
  buttons.onclick=async e=>{
    const b=e.target.closest('button');if(!b)return;
    const erase=b.hasAttribute('data-delete');
    if(!window.confirm(erase?'¿Eliminar esta sala para todos?':'¿Salir de esta sala? Si eres la última persona, la sala se cerrará.'))return;
    b.disabled=true;
    try{await roomRequest(erase?'delete':'leave',data.code);exitRoom(data.code,erase?'Sala eliminada.':'Saliste de la sala.');}
    catch(err){if(err.gone)exitRoom(data.code,err.message);else panel.querySelector('[role=alert]').textContent=err.message;}
    finally{b.disabled=false;}
  };
}
function roomMenu(invited=false){
  const view=++roomView;
  for(const id of ['game-header','guide-button'])document.getElementById(id).hidden=false;
  document.getElementById('scoring-help').hidden=true;
  app.innerHTML='<section class="sala"><h2>La sala de Skull King</h2><button class="primary" id="create-room">Crear sala</button><form id="join-room"><label>Código de sala<input name="code" required maxlength="8" autocapitalize="characters" autocomplete="off" placeholder="Código del anfitrión"></label><button>Unirme a la sala</button></form><div class="room-actions"><button id="resume-room" hidden>Volver a mi sala</button><button id="single-device">Jugar en un solo celular</button></div><p role="alert"></p></section>';
  const panel=app.querySelector('.sala');
  const historyButton=document.createElement('details');historyButton.innerHTML='<summary>Historial de partidas</summary>'+matchHistory();
  panel.append(historyButton);
  const codeInput=panel.querySelector('input');
  const stored=localStorage.getItem('skull.room.code');
  const invite=new URLSearchParams(location.search).get('sala');
  const personal=new URLSearchParams(location.hash.slice(1)).get('perfil');
  const resume=panel.querySelector('#resume-room');
  resume.hidden=true;
  if(stored&&!invited)roomRequest('read',stored).then(data=>{
    if(view!==roomView||!panel.isConnected)return;
    if(data.game?.phase==='done'){archiveRoom(data);historyButton.innerHTML='<summary>Historial de partidas</summary>'+matchHistory();}else resume.hidden=false;
  }).catch(err=>{if(err.gone)forgetRoom(stored);else resume.hidden=false;});
  codeInput.value=invited?invite||'':'';
  async function enter(action,code){
    panel.querySelectorAll('button').forEach(b=>b.disabled=true);
    try{
      const data=await roomRequest(action,code,invited&&personal?{pass:personal}:{});
      if(!panel.isConnected||view!==roomView)return;
      localStorage.setItem('skull.room.code',data.code);
      const url=new URL(location.href);url.searchParams.delete('code');url.searchParams.set('sala',data.code);url.hash='';
      window.history.replaceState(null,'',url);
      roomLobby(data);
    }catch(e){if(e.gone){forgetRoom(code);resume.hidden=true;}panel.querySelector('[role=alert]').textContent=e.message;}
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
  if(!res.ok||data.error)throw Object.assign(Error(data.error||'No se pudo conectar con la sala.'),{gone:[404,410].includes(res.status)});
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
  roomExitControls(panel,data);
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
    leave.hidden=true;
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
      try{const next=await roomRequest('read',data.code);if(live()&&!busy&&data===previous){data=next;paint();}}catch(err){if(live()&&err.gone){exitRoom(data.code,err.message);return;}if(live())status.textContent='Reconectando con la sala…';}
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
  roomExitControls(panel,data);
  let busy=false,seen=data.game?.results.length??0,spokenGame=data.game;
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
    const target=trickTotal(g.round,g.morgan);
    const me=data.players.findIndex(p=>p.me);
    const title={bids:'Apuestas',tricks:'Bazas',done:'Clasificación final'}[g.phase];
    const match={game:'skullKing',results:g.results,crew:data.players.map(p=>({skin:p.skin,alias:captains[p.skin]})),names:data.players.map(p=>p.alias)};
    board.dataset.briefing=g.phase==='done'?'Partida finalizada. Consulta la clasificación.':'Ronda '+g.round+' de diez. '+title+'. Reparte '+data.players[(g.round-1)%data.players.length].alias+'. '+g.moves.length+' de '+target+' bazas registradas.';
    board.dataset.briefing+=' '+standingsSpeech(ranking(match));
    if(spokenGame)narrateEvents(match.names,g.announcements,spokenGame.version);
    spokenGame=g;
    let bidControls='';
    if(g.phase==='bids'&&g.bids[me]===null){
      bidControls+='<h3>Tu apuesta</h3><p>¿Cuántas bazas vas a ganar?</p><div class="rounds">'+Array.from({length:g.round+1},(_,n)=>'<button data-action="bid" data-value="'+n+'" aria-pressed="'+(g.bids[me]===n)+'">'+n+'</button>').join('')+'</div>';
    }
    if(g.phase!=='done' && g.bids[me]!==null){
      bidControls+='<div><strong>Tu apuesta: '+g.bids[me]+'</strong> ';
      if(g.corrected?.[me])bidControls+='<span>Corrección utilizada en esta ronda</span>';
      else bidControls+='<details><summary>Corregir mi apuesta</summary><p>Tienes un cambio en esta ronda. Selecciona la nueva apuesta y confírmala.</p><div class="rounds">'+Array.from({length:g.round+1},(_,n)=>button('correctBid',n,n,n===g.bids[me])).join('')+'</div></details>';
      bidControls+='</div>';
    }
    const seats=data.players.map((p,i)=>({p,i,score:totals(g,i)}));
    const wins=seats.map(({i})=>g.moves.filter(w=>w===i).length);
    const hits=wins.map((n,i)=>g.bids[i]===n);
    const pairs=g.alliances??[];
    function points(i){
      return g.moves.reduce((n,w,m)=>n+(w===i?(g.captures?.[m]??[]).reduce((sum,k)=>sum+bonusCards[k][1],0):0),0);
    }
    let html='<section class="'+(g.phase==='tricks'?'trick-sheet':'bid-sheet')+'"><h2>'+(g.phase==='done'?'Podio final':'Ronda '+g.round+' de 10')+'</h2>';
    if(g.phase==='done'){
      archiveRoom(data);
      const sorted=[...seats].sort((a,b)=>b.score-a.score);
      html+=podiumPlaces(match,sorted.map(({i,score,p})=>({index:i,total:score,name:p.alias})));
      html+='<h3>'+sorted.filter(s=>s.score===sorted[0].score).map(s=>escapeHTML(s.p.alias)).join(' y ')+' · '+sorted[0].score+' pts</h3>';
    }else{
      html+='<p>Reparte '+escapeHTML(data.players[(g.round-1)%seats.length].alias)+' · '+g.round+ (g.round===1?' carta':' cartas')+' por persona</p>';
      if(g.phase==='tricks')html+='<div class="mobile-bazas"><span class="sr-only">Bazas</span><b>'+g.moves.length+' de '+target+' bazas jugadas</b></div>';
      if(g.phase==='tricks'){
        if(g.morgan)html+='<p>Morgan activa · '+target+' bazas</p>';
        if(data.host)html+=button('morgan',morganLabel(g.morgan),'',g.morgan&&g.moves.length>g.round);
      }
      html+='<h3>'+title+'</h3>';
      for(const {p,i} of seats){
        const canWin=data.host&&g.phase==='tricks'&&g.moves.length<target;
        const tag=canWin?'button':'div';
        html+='<'+tag+' class="trick-player" '+(canWin?'data-action="win" data-value="'+i+'"':'')+'>'+pennant(p.skin)+'<img class="mini" src="crew/'+p.skin+'.webp" alt=""><span>'+escapeHTML(p.alias)+' · '+escapeHTML(captains[p.skin])+(p.me?' (tú)':'')+'</span><b class="parchment">'+wins[i]+' de '+(g.bids[i]??'—')+'</b></'+tag+'>';
        if(i===me)html+=bidControls;
      }
    }
    if(data.host && g.phase==='bids')html+=button('lock','Cerrar apuestas y empezar bazas','',g.bids.some(n=>n===null));
    if(data.host && g.phase==='tricks'){
      if(g.moves.length<target)html+=button('win','Baza anulada',-1);
      if(g.moves.length)html+=button('undo','Deshacer última baza','');
      const wonMoves=g.moves.map((winner,move)=>({winner,move})).filter(m=>m.winner>=0);
      if(wonMoves.length){
        html+='<details class="captures"><summary>Añadir capturas</summary><label>Baza<select name="captureMove">'+wonMoves.map(({winner,move})=>'<option value="'+move+'">Baza '+(move+1)+' · '+escapeHTML(data.players[winner].alias)+'</option>').join('')+'</select></label><p class="capture-list"></p><div class="actions"></div></details>';
      }
      if(g.moves.length===target)html+=allianceEditor(match.names,pairs,hits);
      if(g.moves.length===target)html+='<form class="close-round"><details open><summary>Revisar puntos y bonos</summary><p>Las capturas ya están incluidas. Añade aquí otros bonos o ajustes.</p>'+data.players.map((p,i)=>'<fieldset><legend>'+escapeHTML(p.alias)+'</legend><label>Bono adicional<input type="number" name="b'+i+'" min="-10000" max="10000" value="0" required></label><label>Ajuste<input type="number" name="a'+i+'" min="-10000" max="10000" value="0" required></label><p class="score-line"></p></fieldset>').join('')+'</details><button class="primary">Guardar ronda</button></form>';
    }
    html+='</section><section class="room-ranking"><h2>Clasificación</h2><button type="button" data-action="readTable">Escuchar clasificación</button><p>'+g.results.length+' de 10 rondas guardadas</p><ol>'+[...seats].sort((a,b)=>b.score-a.score).map(({p,score})=>'<li>'+pennant(p.skin)+'<span>'+escapeHTML(p.alias)+' · '+escapeHTML(captains[p.skin])+'</span><strong>'+score+' pts</strong></li>').join('')+'</ol>';
    if(!data.host&&g.phase==='tricks'&&g.moves.length===target){
      html+=allianceEditor(match.names,pairs,hits,false)+'<h3>Tus puntos provisionales</h3><p>'+scoreLine(g.round,{bid:g.bids[me],won:wins[me],bonus:points(me),loot:lootPoints(pairs,me,hits),adjustment:0})+'</p>';
    }
    if(g.results.length)html+='<details><summary>Resultados por ronda</summary>'+g.results.map((r,k)=>'<h3>Ronda '+(k+1)+'</h3>'+r.players.map((p,i)=>'<p>'+escapeHTML(data.players[i].alias)+' · Apuesta '+p.bid+' · Bazas '+p.won+' · '+scoreLine(k+1,p)+'</p>').join('')).join('')+'</details>';
    const oldForm=board.querySelector('.close-round');
    const draft=oldForm && board.dataset.round===String(g.round)?new FormData(oldForm):null;
    const showExtras=oldForm?.querySelector('details').open;
    const previousCaptures=board.querySelector('.captures');
    const keepCaptures=board.dataset.round===String(g.round)&&previousCaptures?.open;
    const selectedMove=previousCaptures?.querySelector('select').value;
    board.dataset.round=g.round;
    board.innerHTML=html+'</section>';
    const captures=board.querySelector('.captures');
    if(captures){
      const select=captures.querySelector('select');
      captures.open=Boolean(keepCaptures);
      select.value=keepCaptures&&Array.from(select.options).some(o=>o.value===selectedMove)?selectedMove:select.lastElementChild.value;
      function list(){
        const cards=g.captures?.[select.value]??[];
        captures.querySelector('.capture-list').textContent=cards.length?cards.map(i=>bonusCards[i][0]).join(' · ')+' (+'+cards.reduce((n,i)=>n+bonusCards[i][1],0)+' pts si acierta la apuesta)':'Sin capturas registradas.';
        captures.querySelector('.actions').innerHTML=captureCounters(cards);
      }
      select.onchange=list;list();
    }
    const newForm=board.querySelector('.close-round');
    if(draft&&newForm){
      for(const [name,value] of draft)newForm.elements.namedItem(name).value=value;
      newForm.querySelector('details').open=showExtras;
    }
    if(newForm){
      function review(){
        newForm.querySelectorAll('.score-line').forEach((out,i)=>{
          out.textContent=scoreLine(g.round,{bid:g.bids[i],won:wins[i],bonus:points(i)+Number(newForm.elements['b'+i].value),loot:lootPoints(pairs,i,hits),adjustment:Number(newForm.elements['a'+i].value)});
        });
      }
      review();newForm.oninput=review;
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
    const card=e.target.closest('[data-card]');
    if(card){send('capture',{move:Number(board.querySelector('.captures select').value),card:Number(card.dataset.card),remove:card.dataset.step==='-1'});return;}
    if(e.target.closest('[data-pair]')){send('alliance',{winner:Number(board.querySelector('[data-first]').value),ally:Number(board.querySelector('[data-second]').value)});return;}
    const unpair=e.target.closest('[data-unpair]');
    if(unpair){const [winner,ally]=data.game.alliances[Number(unpair.dataset.unpair)];send('alliance',{winner,ally,remove:true});return;}
    const b=e.target.closest('[data-action]');if(!b)return;
    const action=b.dataset.action;
    if(action==='morgan'){send(action,{active:!data.game.morgan});return;}
    if(action==='readTable'){speakGuide(standingsSpeech(data.players.map((p,i)=>({name:p.alias,total:totals(data.game,i)})).sort((a,b)=>b.total-a.total)));return;}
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
    }catch(err){if(live()&&err.gone){exitRoom(data.code,err.message);return;}if(live())notice.textContent='Reconectando con la sala…';}
    if(live())setTimeout(poll,data.game?.phase==='done'?6000:1800);
  }
  setTimeout(poll,800);
}
