const bonusCards=[
  ['14 de color',10],['14 negro',20],['Sirena capturada por pirata',20],
  ['Pirata capturado por Skull King',30],['Skull King capturado por sirena',40],
  ['Alianza de Botín cumplida',20]
];
function roundDraft(match){
  if(!match.draft) match.draft={phase:'bids',players:match.names.map(()=>({bid:'',won:'',bonus:0,adjustment:0})),unclaimed:0};
  return match.draft;
}
function bidCorrection(player,index,round){
  if(player.corrected)return '<small>Corrección de apuesta utilizada</small>';
  const options=Array.from({length:round+1},(_,bid)=>'<button type="button" data-correct-seat="'+index+'" data-new-bid="'+bid+'" '+(bid===Number(player.bid)?'disabled':'')+'>'+bid+'</button>');
  return '<details><summary>Corregir apuesta</summary><p>Elige la nueva apuesta. Tienes un cambio en esta ronda.</p><div class="rounds">'+options.join('')+'</div></details>';
}
function correctLocalBid(player,bid,round,name){
  if(player.corrected||!Number.isInteger(bid)||bid<0||bid>round||bid===Number(player.bid))return false;
  if(!window.confirm('¿Cambiar la apuesta de '+name+' de '+player.bid+' a '+bid+'? Este es su único cambio en esta ronda.'))return false;
  player.bid=bid;
  player.corrected=true;
  return true;
}
function trickTotal(round,morgan){return round+(morgan===true?2:0);}
function morganLabel(active){return active?'Deshacer Morgan':'Se jugó Morgan · +2 bazas';}
function morganSpeech(round,active){return active?'¡Morgan entra en juego! Cada jugador roba dos cartas del mazo. Todos juegan las dos bazas adicionales. La ronda '+round+' tendrá '+(round+2)+' bazas.':'Se deshizo Morgan. La ronda vuelve a '+round+' bazas.';}
function liveRound(match,round,host){
  const d=roundDraft(match);
  const target=trickTotal(round,d.morgan);
  const bidding=d.phase==='bids';
  const moves=d.moves??=[];
  const portrait=i=>match.crew?pennant(match.crew[i].skin)+'<img class="mini" alt="" src="crew/'+match.crew[i].skin+'.webp">':'';
  function refresh(){
    save();
    liveRound(match,round,host);
  }
  host.innerHTML='<section class="'+(bidding?'bid-sheet':'trick-sheet')+'"><h2>Ronda '+round+' <span class="phase-name">· '+(bidding?'Apuestas':'Bazas')+'</span></h2><p>Reparte '+escapeHTML(match.names[(round-1)%match.names.length])+' · '+round+' '+(round===1?'carta':'cartas')+' por persona</p>'+
    (bidding?'':'<div class="mobile-bazas"><span class="sr-only">Bazas</span><b>'+moves.length+' de '+target+' bazas jugadas</b></div>')+
    (bidding?'':'<div><button type="button" data-morgan '+(d.morgan&&moves.length>round?'disabled':'')+'>'+morganLabel(d.morgan)+'</button>'+(d.morgan?' <small>Morgan activa · '+target+' bazas</small>':'')+'</div>')+
    d.players.map((p,i)=>bidding?
      '<div class="player"><h3>'+portrait(i)+escapeHTML(playerLabel(match,i))+'</h3><div class="rounds">'+Array.from({length:round+1},(_,n)=>'<button type="button" data-player="'+i+'" data-bid="'+n+'" aria-pressed="'+(String(n)===String(p.bid))+'">'+n+'</button>').join('')+'</div></div>':
      '<button class="trick-player" data-win="'+i+'" '+(moves.length>=target?'disabled':'')+'>'+portrait(i)+'<span>'+escapeHTML(playerLabel(match,i))+'</span><b class="parchment">'+p.won+' de '+p.bid+'</b></button>'+bidCorrection(p,i,round)).join('')+
    (bidding?'':'<p role="status">'+moves.length+' de '+target+' bazas registradas</p><div class="actions"><button data-extra '+(moves.length>=target?'disabled':'')+'>'+(match.names.length===2?'Anulada / mano ficticia':'Baza anulada')+'</button><button data-undo '+(!moves.length?'disabled':'')+'>Deshacer última</button></div>')+
    '<div class="actions"><button class="primary" data-next '+((bidding?d.players.some(p=>p.bid===''):moves.length!==target)?'disabled':'')+'>'+(bidding?'Confirmar apuestas':'Revisar puntos y bonos')+'</button><button data-manual>Anotar al final</button></div></section>';
  if(!bidding&&moves.some(i=>i>=0)){
    const available=moves.map((winner,move)=>({winner,move})).filter(m=>m.winner>=0);
    const details=document.createElement('details');
    details.innerHTML='<summary>Añadir capturas</summary><label>Baza<select>'+available.map(({winner,move})=>'<option value="'+move+'">Baza '+(move+1)+' · '+escapeHTML(match.names[winner])+'</option>').join('')+'</select></label><div class="counts"></div>';
    host.querySelector('section .actions').before(details);
    const select=details.querySelector('select');select.value=available.at(-1).move;
    function draw(){details.querySelector('.counts').innerHTML=captureCounters(d.captureMoves?.[select.value]??[]);}
    select.onchange=draw;draw();
    details.onclick=e=>{
      e.stopPropagation();const b=e.target.closest('[data-card]');if(!b)return;
      const card=Number(b.dataset.card),delta=Number(b.dataset.step);
      d.captureMoves??={};const cards=d.captureMoves[select.value]??=[];
      if(delta>0&&cards.length>=match.names.length)return;
      const player=d.players[moves[select.value]];player.cards??=[];
      if(delta>0){cards.push(card);player.cards.push(card);}
      else{cards.splice(cards.lastIndexOf(card),1);player.cards.splice(player.cards.lastIndexOf(card),1);}
      player.bonus=Number(player.bonus)+delta*bonusCards[card][1];draw();save();
      announcePlay(captureSpeech(match.names[moves[select.value]],card,delta<0));
    };
  }
  host.onclick=e=>{
    const b=e.target.closest('button');
    if(!b||b.disabled)return;
    if(b.hasAttribute('data-morgan')){
      if(bidding||(d.morgan&&moves.length>round))return;
      d.morgan=!d.morgan;refresh();announcePlay(morganSpeech(round,d.morgan));return;
    }
    if(b.hasAttribute('data-correct-seat')){
      const i=Number(b.dataset.correctSeat);
      if(correctLocalBid(d.players[i],Number(b.dataset.newBid),round,match.names[i]))refresh();
      return;
    }
    if(b.hasAttribute('data-bid')) d.players[Number(b.dataset.player)].bid=Number(b.dataset.bid);
    else if(b.hasAttribute('data-next')||b.hasAttribute('data-manual')){
      if(bidding && b.hasAttribute('data-next')){
        d.phase='live';d.players.forEach(p=>p.won=0);
      }else{ d.lockedBids=d.players.map(p=>!bidding||p.bid!=='');d.phase='review';save();render();return; }
    }else{
      const undo=b.hasAttribute('data-undo');
      const index=undo?moves.pop():b.hasAttribute('data-extra')?-1:Number(b.dataset.win);
      if(undo&&index>=0&&d.captureMoves?.[moves.length]){
        const player=d.players[index];
        for(const card of d.captureMoves[moves.length]){
          player.cards.splice(player.cards.lastIndexOf(card),1);
          player.bonus-=bonusCards[card][1];
        }
        delete d.captureMoves[moves.length];
      }
      if(!undo)moves.push(index);
      announcePlay(undo?'Se deshizo la última baza.':trickSpeech(match.names,index,moves.length-1));
      if(index===-1)d.unclaimed+=undo?-1:1;
      else d.players[index].won+=undo?-1:1;
    }
    refresh();
  };
}
function captureCounters(cards){
  return bonusCards.slice(0,5).map(([label,points],card)=>{
    const count=cards.filter(k=>k===card).length;
    return '<div class="card-count"><span>'+label+' <small>+'+points+'</small></span><button type="button" data-card="'+card+'" data-step="-1" aria-label="Quitar: '+label+'" '+(count?'':'disabled')+'>−</button><b>'+count+'</b><button type="button" data-card="'+card+'" data-step="1" aria-label="Añadir: '+label+'">+</button></div>';
  }).join('');
}
function lootPoints(pairs,seat,hits){
  return 20*pairs.filter(pair=>pair.includes(seat)&&pair.every(i=>hits[i])).length;
}
function allianceEditor(names,pairs,hits,editable=true){
  const opts=names.map((n,i)=>'<option value="'+i+'">'+escapeHTML(n)+'</option>').join('');
  return '<div class="alliance"><h3>Alianzas de Botín</h3>'+pairs.map(([a,b],i)=>'<p>'+escapeHTML(names[a])+' y '+escapeHTML(names[b])+' · '+([a,b].every(j=>hits[j])?'+20 para cada aliado':'Sin bono: ambos deben acertar')+(editable?' <button type="button" data-unpair="'+i+'">Quitar</button>':'')+'</p>').join('')+
    (editable&&pairs.length<2?'<label>Primer aliado<select data-first>'+opts+'</select></label><label>Segundo aliado<select data-second>'+opts.replace('value="1"','value="1" selected')+'</select></label><button type="button" data-pair>Registrar alianza</button>':'')+'</div>';
}
function scoreLine(round,player){
  const base=games.skullKing.score(round,{...player,bonus:0,loot:0,adjustment:0});
  const bonus=player.bid===player.won?player.bonus+(player.loot||0):0;
  return 'Base '+format(base)+' · Bono '+format(bonus)+' · Ajuste '+format(player.adjustment)+' · Total '+format(games.skullKing.score(round,player));
}
function addBonusPickers(form,saved,round,names){
  const breakdown=saved.players.map(p=>[...(p.cards??[])]);
  const pairs=(saved.alliances??[]).map(pair=>[...pair]);
  const rows=[...form.querySelectorAll('.player')];
  const group=document.createElement('div');
  rows.at(-1).after(group);
  const hits=()=>rows.map(row=>row.querySelector('[name=bid]').value!=='' && row.querySelector('[name=bid]').value===row.querySelector('[name=won]').value);
  function update(){
    const exact=hits();
    group.innerHTML=allianceEditor(names,pairs,exact);
    rows.forEach((row,i)=>{
      const f=n=>Number(row.querySelector('[name='+n+']').value);
      row.querySelector('.breakdown').textContent=scoreLine(round,{bid:f('bid'),won:f('won'),bonus:f('bonus'),adjustment:f('adjustment'),loot:lootPoints(pairs,i,exact)});
    });
  }
  rows.forEach((row,i)=>{
    const cards=breakdown[i],input=row.querySelector('[name=bonus]');
    const box=document.createElement('details');row.append(box);
    box.innerHTML='<summary>Bonos por carta</summary><div class="counts">'+captureCounters(cards)+'</div>';
    row.insertAdjacentHTML('beforeend','<p class="breakdown"></p>');
    row.addEventListener('input',e=>{if(e.target===input){cards.length=0;box.querySelector('.counts').innerHTML=captureCounters(cards);}update()});
    box.onclick=e=>{
      const b=e.target.closest('[data-card]');if(!b)return;
      const k=Number(b.dataset.card),delta=Number(b.dataset.step);
      if(delta>0)cards.push(k);else cards.splice(cards.lastIndexOf(k),1);
      input.value=Number(input.value)+delta*bonusCards[k][1];
      announcePlay(captureSpeech(names[i],k,delta<0));
      box.querySelector('.counts').innerHTML=captureCounters(cards);update();form.oninput();
    };
  });
  group.onclick=e=>{
    if(e.target.hasAttribute('data-pair')){
      const a=Number(group.querySelector('[data-first]').value),b=Number(group.querySelector('[data-second]').value);
      if(a===b){window.alert('Elige dos jugadores distintos.');return;}
      pairs.push([a,b]);
    }else if(e.target.hasAttribute('data-unpair'))pairs.splice(Number(e.target.dataset.unpair),1);
    else return;
    update();form.oninput();
  };
  update();return {breakdown,pairs,hits};
}
function podiumPlaces(match,table){
  return '<div class="podium">'+table.map((p,i)=>{
    const place=table.findIndex(q=>q.total===p.total)+1;
    return place>3?'':'<div class="place" data-rank="'+place+'"><img src="crew/'+(match.crew?.[p.index]?.skin??p.index)+'.webp" alt="">'+pennant(match.crew?.[p.index]?.skin??p.index)+'<strong>'+['🥇','🥈','🥉'][place-1]+' '+escapeHTML(p.name)+'</strong><span>'+p.total+' pts</span></div>';
  }).join('')+'</div>';
}
function podium(match,table){
  return podiumPlaces(match,table)+'<label>Primer reparto de la revancha<select id="dealer">'+match.names.map((n,i)=>'<option value="'+i+'">'+escapeHTML(n)+'</option>').join('')+'</select></label><button type="button" class="primary" id="rematch">Revancha con este grupo</button>';
}
function rematch(match,first){
  const rotate=a=>a.slice(first).concat(a.slice(0,first));
  const next={id:crypto.randomUUID(),game:match.game,created:Date.now(),names:rotate(match.names),results:[],draft:null};
  if(match.crew)next.crew=rotate(match.crew);
  state.matches.push(next);openMatch(next.id);announceRound();
}
function animateStandings(match){
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const before=ranking({...match,results:match.results.slice(0,-1)});
  const after=ranking(match);
  const rows=[...document.querySelectorAll('[data-standing]')];
  const positions=rows.map(row=>row.getBoundingClientRect().top);
  rows.forEach((row,i)=>{
    const previous=before.findIndex(p=>p.index===after[i].index);
    if(previous!==i)row.animate([{transform:'translateY('+(positions[previous]-positions[i])+'px)'},{transform:'translateY(0)'}],{duration:650,easing:'ease-out'});
    const output=row.querySelector('.score');
    const start=performance.now(),from=before[previous].total,to=after[i].total;
    function tick(now){
      if(!row.isConnected)return;
      const progress=Math.min(1,(now-start)/650);
      output.textContent=Math.round(from+(to-from)*progress)+' pts';
      if(progress<1)requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
}
