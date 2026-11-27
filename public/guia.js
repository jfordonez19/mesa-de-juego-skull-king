const guide = document.querySelector('#guide');
const guideButton = document.querySelector('#guide-button');
const guideStatus = document.querySelector('#guide-status');
const autoVoice = document.querySelector('#auto-voice');
const synth = window.speechSynthesis;
let currentSpeech;
try { autoVoice.checked = localStorage.getItem('mesa-narracion') === 'on'; } catch {}
const topics = [
  ['¿Qué es una baza?', 'Cada persona juega una carta. Esas cartas forman una baza. Antes de jugar la ronda, cada persona dice cuántas bazas cree que ganará. El objetivo es acertar esa cantidad, incluso si apuesta cero.'],
  ['¿Debo seguir el color?', 'Si abren con una amarilla y tienes una amarilla, debes seguir ese color cuando juegues una carta numerada. También puedes jugar una especial. Si te falta el color de salida, puedes jugar otra numerada, incluida una negra de triunfo.'],
  ['¿Quién gana la baza?', 'Entre cartas numeradas, gana la negra más alta. Si no hay negras, gana la más alta del color de salida. Una sirena supera a las numeradas, un pirata supera a la sirena y el Skull King supera a los piratas. Si el Skull King se encuentra con una sirena, gana la sirena, incluso si también hay piratas.'],
  ['¿Cuánto vale mi apuesta?', 'Acertar una apuesta positiva suma 20 puntos por baza. Fallar resta 10 por cada baza de diferencia. Si apuestas cero, ganas o pierdes 10 puntos por carta repartida. Por ejemplo, en la ronda cuatro, acertar cero suma 40 puntos.'],
  ['¿Cómo anoto los bonos?', 'Si aciertas, cada 14 de color capturado suma 10 puntos y el 14 negro suma 20. Un pirata que captura una sirena gana 20, el Skull King gana 30 por pirata capturado y una sirena que captura al Skull King gana 40. Anota la suma en Bono.']
];
function briefing() {
  const shared=document.querySelector('.shared .board');
  if(shared)return shared.dataset.briefing||'Esperando al administrador.';
  const m = activeMatch();
  if (!m || !selectedGame) return 'Elige los jugadores y sus capitanes. En la primera ronda recibirán una carta cada uno.';
  const done = m.results.length;
  const table = ranking(m);
  const first = table.filter(p => p.total === table[0].total);
  const leaders = first.map(p => p.name).join(', ');
  const lead = (first.length > 1 ? 'Empatan en el primer puesto ' : 'Lidera ') + leaders + ' con ' + first[0].total + ' puntos.';
  if (done === games[m.game].rounds) return 'Partida finalizada. ' + lead;
  const round = done + 1;
  return 'Ronda ' + round + ' de diez. Reparte ' + m.names[done % m.names.length] + '. Cada jugador recibe ' + round + (round === 1 ? ' carta.' : ' cartas.') + (done ? ' ' + lead : '');
}
function speakGuide(line) {
  if (!synth || !window.SpeechSynthesisUtterance) return;
  preview?.pause();
  synth.cancel();
  currentSpeech = new SpeechSynthesisUtterance(line);
  currentSpeech.lang = 'es-CO';
  const voices = synth.getVoices().filter(v => /^es\b/i.test(v.lang));
  const voice = voices.find(v => /Paulina|Monica|Mónica|Sabina|Elvira|Helena|Dalia|Salomé/i.test(v.name)) || voices.find(v => v.lang === 'es-CO') || voices[0];
  if (voice) currentSpeech.voice = voice;
  synth.speak(currentSpeech);
}
function announceRound() {
  if (autoVoice.checked) speakGuide(briefing());
}
guideButton.onclick = () => {
  guideStatus.textContent = briefing();
  guide.showModal();
};
guide.querySelector('#close-guide').onclick = () => guide.close();
guide.onclose = () => synth?.cancel();
guide.querySelector('#read-status').onclick = () => speakGuide(briefing());
autoVoice.onchange = () => {
  try { localStorage.setItem('mesa-narracion', autoVoice.checked ? 'on' : 'off'); } catch {}
  if (autoVoice.checked) announceRound(); else synth?.cancel();
};
const cards = [
  ['Skull King', 'Captura piratas y supera las cartas numeradas. Si aparece una sirena, ella gana la baza.'],
  ['Sirena', 'Vence al Skull King y a las numeradas. Un pirata la derrota, salvo cuando también está el Skull King: si salen los tres, gana la primera sirena.'],
  ['Pirata', 'Derrota a sirenas y numeradas. El Skull King lo captura. Entre varios piratas gana el primero, si ninguna carta superior interviene.'],
  ['Tigresa', 'Al jugarla anuncia si será pirata o escape. Su efecto y su valor para las capturas dependen de esa elección.'],
  ['Escape · bandera blanca', 'Cede la baza. Si todos juegan escape, gana el primero. Si abre un escape, espera a que se establezca el palo.'],
  ['Numeradas y triunfo negro', 'Entre numeradas gana la negra más alta. Si nadie juega negro, gana la más alta del palo de salida. Un número alto de otro color no supera al palo de salida.'],
  ['Botín · expansión', 'Actúa como escape y crea una alianza con quien gane la baza. Si ambos aciertan su apuesta, cada uno recibe 20 puntos.'],
  ['Kraken · expansión', 'Destruye la baza: nadie se la anota. Abre la siguiente quien habría ganado sin el Kraken. Si aparecen Kraken y Ballena Blanca, manda el último de los dos.'],
  ['Ballena Blanca · expansión', 'Anula las especiales y los colores. Gana el número mayor; en empate, el primero. Sin numeradas, nadie gana la baza.']
];
function renderEntries(container,entries) {
for (const [title, body] of entries) {
  const item = document.createElement('details');
  item.innerHTML = '<summary></summary><p></p>';
  item.querySelector('summary').textContent = title;
  item.querySelector('p').textContent = body;
  if (synth) {
    const listen = document.createElement('button');
    listen.textContent = 'Escuchar explicación';
    listen.onclick = () => speakGuide(body);
    item.append(listen);
  }
  container.append(item);
}
}
renderEntries(guide.querySelector('#topics'),topics);
renderEntries(guide.querySelector('#card-guide'),cards);
if (!synth) {
  autoVoice.disabled = true;
  guide.querySelector('#read-status').disabled = true;
  guide.querySelector('#voice-info').textContent = 'Este navegador ofrece la guía en texto.';
}

guide.querySelector('.guide-tabs').onclick=e=>{
  const tab=e.target.closest('[data-guide-tab]');
  if(!tab)return;
  guide.querySelectorAll('[data-guide-page]').forEach(page=>page.hidden=page.dataset.guidePage!==tab.dataset.guideTab);
  guide.querySelectorAll('[data-guide-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b===tab)));
  synth?.cancel();
};
guide.querySelector('[data-guide-tab]').setAttribute('aria-pressed','true');
