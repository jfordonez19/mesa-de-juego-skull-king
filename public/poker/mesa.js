'use strict';
const field=id=>document.getElementById(id);
const key='poker.mesa.v1';
const denominations=[[1,'#69706e'],[5,'#a03745'],[10,'#28578d'],[25,'#217050'],[100,'#322b43']];
let table=null;
let selected=0;
try{table=JSON.parse(localStorage.getItem(key));}catch{}
function persist(){
  try{if(table)localStorage.setItem(key,JSON.stringify(table));else localStorage.removeItem(key);}
  catch{field('notice').textContent='El navegador no permite guardar la mesa en este dispositivo.';}
}
function draw(){
  field('setup').hidden=!!table;
  field('game').hidden=!table;
  if(!table)return;
  field('pot').textContent=table.pot;
  field('players').replaceChildren(...table.names.map((name,i)=>{
    const b=document.createElement('button'),balance=document.createElement('strong');
    b.textContent=name;b.setAttribute('aria-pressed',String(i===selected));balance.textContent=table.balances[i];b.append(balance);
    b.onclick=()=>{selected=i;draw()};return b;
  }));
  field('chips').replaceChildren(...denominations.map(([value,color])=>{
    const b=document.createElement('button'),face=document.createElement('span');
    b.className='chip';b.style.setProperty('--ink',color);b.disabled=value>table.balances[selected];
    b.setAttribute('aria-label','Aportar '+value+' al pozo');face.textContent=value;b.append(face);
    b.onclick=()=>move(-value);return b;
  }));
  field('action').textContent=table.names[selected]+' · aportar al pozo';
  field('award').textContent='Entregar pozo a '+table.names[selected];field('award').disabled=!table.pot;
  field('undo').disabled=!table.moves.length;
}
function move(delta){
  if(!delta||delta>table.pot||-delta>table.balances[selected])return;
  table.balances[selected]+=delta;table.pot-=delta;table.moves.push({seat:selected,delta});
  field('notice').textContent=table.names[selected]+(delta>0?' recibió ':' aportó ')+Math.abs(delta)+' fichas.';
  persist();draw();
}
field('setup').querySelector('form').onsubmit=e=>{
  e.preventDefault();
  const names=e.target.querySelector('textarea').value.split(/\r?\n/).map(n=>n.trim()).filter(Boolean);
  if(names.length<2||new Set(names.map(n=>n.toLocaleLowerCase('es'))).size!==names.length){field('notice').textContent='Escribe al menos dos nombres distintos, uno por línea.';return;}
  const balance=e.target.querySelector('input').valueAsNumber;
  table={names,balances:names.map(()=>balance),pot:0,moves:[]};selected=0;field('notice').textContent='';persist();draw();
};
field('undo').onclick=()=>{
  const m=table.moves.pop();if(!m)return;
  table.balances[m.seat]-=m.delta;table.pot+=m.delta;selected=m.seat;field('notice').textContent='Movimiento deshecho.';persist();draw();
};
field('award').onclick=()=>move(table.pot);
field('reset').onclick=()=>{if(confirm('¿Cerrar esta mesa de fichas y preparar otra?')){table=null;selected=0;field('notice').textContent='';persist();draw();}};
draw();