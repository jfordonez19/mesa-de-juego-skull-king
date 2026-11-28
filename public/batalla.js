function battleResult(match, round, data) {
  const ships = data.players.map((p,i) => ({
    skin: match.crew?.[i]?.skin ?? i,
    name: match.crew?.[i]?.alias || (match.crew ? captains[match.crew[i].skin] : match.names[i]),
    won: p.bid === p.won,
    points: games[match.game].score(round,p)
  }));
  const count = ships.filter(s => s.won).length;
  const salute = count === ships.length;
  const summary = salute ? '¡Toda la flota a salvo!' : count === 0 ? 'La flota se hunde' : count === 1 ? 'Un barco sigue a flote' : count + ' barcos siguen a flote';
  const dialog = document.createElement('dialog');
  dialog.className = 'sea-battle';
  dialog.setAttribute('aria-labelledby','battle-title');

  dialog.innerHTML = '<h2 id="battle-title">Batalla de la ronda '+round+'</h2><div class="sea-grid">'+ships.map((s,i) =>
    '<article class="vessel '+(s.won?'survives':'lost')+'" style="--flag:'+inks[s.skin]+';--lag:'+((i%3)*0.12)+'s"><div class="waters"><div class="hull"><img alt="" src="galeon.webp"><i></i></div><div class="shot"></div><div class="impact"></div><div class="mist"></div></div><div class="crew-result"><img alt="" src="crew/'+s.skin+'.webp"><div><b>'+escapeHTML(s.name)+'</b><small>'+(s.won?'A flote':'Hundido')+' · '+format(s.points)+' pts</small></div></div></article>'
  ).join('')+'</div><footer><strong>'+summary+'</strong><button type="button">Saltar</button></footer>';
  dialog.style.setProperty('--ships',Math.min(ships.length,4));
  dialog.style.setProperty('--mobile-ships',ships.length>4?Math.ceil(ships.length/2):Math.min(ships.length,2));
  if(salute) dialog.classList.add('salute');
  document.body.append(dialog);
  dialog.showModal();
  const ocean=dialog.querySelector('.sea-grid');
  const hulls=[...dialog.querySelectorAll('.waters')];
  if(!salute && !window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    const bounds=ocean.getBoundingClientRect();
    const centers=hulls.map(el=>{
      const r=el.getBoundingClientRect();
      return {x:r.left+r.width/2-bounds.left,y:r.top+r.height*.64-bounds.top};
    });
    const winners=ships.map((ship,i)=>ship.won?i:-1).filter(i=>i>=0);
    ships.forEach((ship,i)=>{
      if(ship.won)return;
      const from=centers[winners.length?winners[i%winners.length]:(i+1)%ships.length],to=centers[i];
      const ball=document.createElement('i');ball.className='cannonball';ocean.append(ball);
      const point=(x,y)=>'translate('+x+'px,'+y+'px)';
      ball.animate([{transform:point(from.x,from.y),opacity:0},{transform:point(from.x,from.y),opacity:1,offset:.05},{transform:point((from.x+to.x)/2,(from.y+to.y)/2-30),opacity:1},{transform:point(to.x,to.y),opacity:1}],{duration:500,delay:850+i%3*120});
    });
  }

  dialog.querySelector('button').onclick=()=>dialog.close();
  const timer=setTimeout(()=>{if(dialog.open)dialog.close();},4600);
  let sound;
  if(autoVoice.checked && !window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    try {
      const AudioEngine=window.AudioContext||window.webkitAudioContext;
      sound=new AudioEngine();
      const oscillator=sound.createOscillator(), gain=sound.createGain();
      const t=sound.currentTime+1;
      oscillator.frequency.setValueAtTime(96,t); oscillator.frequency.exponentialRampToValueAtTime(34,t+.38);
      gain.gain.setValueAtTime(.15,t); gain.gain.exponentialRampToValueAtTime(.001,t+.45);
      oscillator.connect(gain); gain.connect(sound.destination); oscillator.start(t); oscillator.stop(t+.46);
    } catch {}
  }
  const best=Math.max(...ships.map(s=>s.points));
  const winners=ships.flatMap((s,i)=>s.points===best?[match.names[i]]:[]);
  announcePlay((winners.length===1?'Ganó la ronda ':'Empataron en la ronda ')+round+', '+winners.join(' y ')+', con '+best+' puntos. '+standingsSpeech(ranking(match)));
  dialog.onclose=()=>{clearTimeout(timer);sound?.close().catch(()=>{});dialog.remove();animateStandings(match);};
}
