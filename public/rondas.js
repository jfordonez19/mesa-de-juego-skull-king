const bonusCards=[
  ['14 de color',10],['14 negro',20],['Sirena capturada por pirata',20],
  ['Pirata capturado por Skull King',30],['Skull King capturado por sirena',40],
  ['Alianza de Botín cumplida',20]
];
function roundDraft(match){
  if(!match.draft) match.draft={phase:'bids',players:match.names.map(()=>({bid:'',won:'',bonus:0,adjustment:0})),unclaimed:0};
  return match.draft;
}
function liveRound(match,round,host){
  const d=roundDraft(match);
  const bidding=d.phase==='bids';
  const moves=d.moves??=[];
  const portrait=i=>match.crew?pennant(match.crew[i].skin)+'<img class="mini" alt="" src="crew/'+match.crew[i].skin+'.webp">':'';
  function refresh(){
    save();
    liveRound(match,round,host);
  }
  host.innerHTML='<section class="'+(bidding?'bid-sheet':'trick-sheet')+'"><h2>Ronda '+round+' <span class="phase-name">· '+(bidding?'Apuestas':'Bazas')+'</span></h2><p>Reparte '+escapeHTML(match.names[(round-1)%match.names.length])+' · '+round+' '+(round===1?'carta':'cartas')+' por persona</p>'+
    (bidding?'':'<div class="mobile-bazas"><span class="sr-only">Bazas</span><b>'+moves.length+' de '+round+' bazas jugadas</b></div>')+
    d.players.map((p,i)=>bidding?
      '<div class="player"><h3>'+portrait(i)+escapeHTML(playerLabel(match,i))+'</h3><div class="rounds">'+Array.from({length:round+1},(_,n)=>'<button type="button" data-player="'+i+'" data-bid="'+n+'" aria-pressed="'+(String(n)===String(p.bid))+'">'+n+'</button>').join('')+'</div></div>':
      '<button class="trick-player" data-win="'+i+'" '+(moves.length>=round?'disabled':'')+'>'+portrait(i)+'<span>'+escapeHTML(playerLabel(match,i))+'</span><b class="parchment">'+p.won+' de '+p.bid+'</b></button>').join('')+
    (bidding?'':'<p role="status">'+moves.length+' de '+round+' bazas registradas</p><div class="actions"><button data-extra '+(moves.length>=round?'disabled':'')+'>'+(match.names.length===2?'Anulada / mano ficticia':'Baza anulada')+'</button><button data-undo '+(!moves.length?'disabled':'')+'>Deshacer última</button></div>')+
    '<div class="actions"><button class="primary" data-next '+((bidding?d.players.some(p=>p.bid===''):moves.length!==round)?'disabled':'')+'>'+(bidding?'Confirmar apuestas':'Revisar puntos y bonos')+'</button><button data-manual>Anotar al final</button></div></section>';
  host.onclick=e=>{
    const b=e.target.closest('button');
    if(!b||b.disabled)return;
    if(b.hasAttribute('data-bid')) d.players[Number(b.dataset.player)].bid=Number(b.dataset.bid);
    else if(b.hasAttribute('data-next')||b.hasAttribute('data-manual')){
      if(bidding && b.hasAttribute('data-next')){
        d.phase='live';d.players.forEach(p=>p.won=0);
      }else{ d.phase='review';save();render();return; }
    }else{
      const undo=b.hasAttribute('data-undo');
      const index=undo?moves.pop():b.hasAttribute('data-extra')?-1:Number(b.dataset.win);
      if(!undo)moves.push(index);
      if(index===-1)d.unclaimed+=undo?-1:1;
      else d.players[index].won+=undo?-1:1;
    }
    refresh();
  };
}
function addBonusPickers(form,saved,round){
  const breakdown=saved?.players.map(p=>[...(p.cards??[])])??[];
  form.querySelectorAll('.player').forEach((row,i)=>{
    const input=row.querySelector('[name=bonus]');
    const box=document.createElement('details');
    const list=breakdown[i]??=[];
    box.innerHTML='<summary>Bonos por carta</summary><p>Botín requiere que ambos aliados acierten. Registra el bono para cada aliado.</p><div class="actions">'+bonusCards.map(([label,pts],k)=>'<button type="button" data-card="'+k+'">'+label+' +'+pts+'</button>').join('')+'<button type="button" data-revert>Deshacer bono</button></div><p class="breakdown"></p>';
    row.append(box);
    const desc=box.querySelector('.breakdown');
    function update(){
      const bid=row.querySelector('[name=bid]').value, won=row.querySelector('[name=won]').value;
      const summary=bonusCards.map(([label,pts],k)=>{const n=list.filter(x=>x===k).length;return n?label+' × '+n+' = '+(pts*n):''}).filter(Boolean);
      const manual=Number(input.value)-list.reduce((s,k)=>s+bonusCards[k][1],0);
      if(manual)summary.push('Manual: '+manual);
      if(bid!==''&&won!=='')summary.push('Base '+format(games.skullKing.score(round,{bid:+bid,won:+won,bonus:0,adjustment:0}))+' · Bono aplicado '+(bid===won?Number(input.value):0)+' · Ajuste '+Number(row.querySelector('[name=adjustment]').value));
      desc.textContent=summary.join(' · ');
      box.querySelector('[data-revert]').disabled=!list.length;
    }
    row.addEventListener('input',e=>{if(e.target===input)list.length=0;update()});
    box.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      const undo=b.hasAttribute('data-revert');
      const k=undo?list.pop():Number(b.dataset.card);
      if(k===undefined)return;
      if(!undo)list.push(k);
      input.value=Number(input.value)+(undo?-1:1)*bonusCards[k][1];
      update();form.oninput();
    };
    update();
  });
  return breakdown;
}
function podium(match,table){
  return '<div class="podium">'+table.map((p,i)=>{
    const place=table.findIndex(q=>q.total===p.total)+1;
    return place>3?'':'<div class="place" data-rank="'+place+'"><img src="crew/'+(match.crew?.[p.index]?.skin??p.index)+'.webp" alt="">'+pennant(match.crew?.[p.index]?.skin??p.index)+'<strong>'+['🥇','🥈','🥉'][place-1]+' '+escapeHTML(p.name)+'</strong><span>'+p.total+' pts</span></div>';
  }).join('')+'</div><label>Primer reparto de la revancha<select id="dealer">'+match.names.map((n,i)=>'<option value="'+i+'">'+escapeHTML(n)+'</option>').join('')+'</select></label><button type="button" class="primary" id="rematch">Revancha con este grupo</button>';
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
