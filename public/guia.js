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
  refreshWhiteHelp();
  guide.showModal();
};
guide.querySelector('#close-guide').onclick = () => guide.close();
guide.onclose = () => synth?.cancel();
guide.querySelector('#read-status').onclick = () => speakGuide(briefing());
autoVoice.onchange = () => {
  try { localStorage.setItem('mesa-narracion', autoVoice.checked ? 'on' : 'off'); } catch {}
  if (autoVoice.checked) announceRound(); else synth?.cancel();
};
function refreshWhiteHelp(){
  const panel=app.querySelector('.sala');
  const rule=panel?panel.dataset.whiteRule:document.querySelector('#setup')?localWhiteRule:activeMatch()?.whiteRule;
  guide.querySelector('#white-rule-help').textContent=rule||'Sin regla de mesa. Dejen las cartas en blanco fuera del mazo o úsenlas como repuesto.';
}
const cards = [
  ['Cartas en blanco · personalizables', 'La mesa puede darles un efecto propio. Acuerden cuándo se activa, quién gana si hay empate y si cambia los puntos. Consulten arriba la regla vigente. La bandera blanca impresa identifica una carta de Escape.'],
  ['Cartas del 1 al 14', 'Si solo hay cartas numeradas del palo de salida, gana la mayor. Por ejemplo, un 5 amarillo supera a un 14 verde cuando manda amarillo. Si tienes amarillo, debes seguirlo al jugar una numerada. Siempre puedes elegir una especial.'],
  ['Los cuatro 14 · bonos', 'Al ganar una baza con un 14 de color entre las cartas capturadas, anota 10 de bono por cada uno. El 14 negro vale 20. Puedes capturar tu propio 14. El bono cuenta si aciertas tu apuesta de la ronda.'],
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
const piratePowers=[
  ['Rosie D’Laney', 'Elige quién abre la siguiente baza. Puedes elegirte.'],
  ['Bendt el Bandido', 'Toma dos cartas del mazo, míralas junto con tu mano y descarta dos.'],
  ['Rascal de Roatán', 'Arriesga 0, 10 o 20 puntos. Súmalos si aciertas tu apuesta de la ronda o réstalos si fallas.'],
  ['Juanita Jade', 'Mira en secreto las cartas que quedaron sin repartir. Así sabrás cuáles no están en juego.'],
  ['Harry el Gigante', 'Puedes subir o bajar tu apuesta en una baza, o conservarla. También puedes usar este poder al ganar la última baza de la ronda.']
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
const cardGuide=guide.querySelector('#card-guide');
renderEntries(cardGuide,cards);
const powerTitle=document.createElement('h3');powerTitle.textContent='Piratas · habilidades avanzadas';
const powerIntro=document.createElement('p');powerIntro.textContent='Si activan esta variante, usa el poder al ganar una baza con ese pirata. Solo Harry puede activarlo en la última baza de la ronda.';
cardGuide.append(powerTitle,powerIntro);
renderEntries(cardGuide,piratePowers);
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
