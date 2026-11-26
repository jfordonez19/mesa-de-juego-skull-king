const ensigns=['☠','☾','⚓','✥','✶','♜','✠','✦'];
const inks=['#862f34','#586981','#866124','#1c6873','#65416d','#31624c','#475267','#8c4931'];
function pennant(skin){
  return '<i aria-hidden="true" class="pennant" style="--ink:'+inks[skin]+'">'+ensigns[skin]+'</i>';
}
function pickCaptain(form,i){
  const select=form.querySelector('[data-skin="'+i+'"]');
  const dialog=document.createElement('dialog');
  dialog.className='captain-gallery';
  dialog.setAttribute("aria-labelledby","captain-title");
  dialog.tabIndex=-1;
  let selected=Number(select.value);
  const used=[...form.querySelectorAll('[data-skin]')].map(el=>Number(el.value));
  dialog.innerHTML='<div class="gallery-heading"><button data-cancel aria-label="Volver">‹</button><h2 id="captain-title">Elige tu capitán</h2></div><div class="portrait-grid">'+captains.map((c,k)=>'<button data-captain="'+k+'" type="button"><img alt="" src="crew/'+k+'.webp"><span>'+escapeHTML(c)+'</span>'+(used.includes(k)&&k!==selected?'<small>Ocupado</small>':'')+'</button>').join('')+'</div><p role="status"></p><div class="actions"><button data-sample>Escuchar voz</button><button class="primary" data-ok>Confirmar</button></div>';
  const player=form.querySelectorAll('input[name=player]')[i];
  const alias=form.querySelector('[data-alias="'+i+'"]');
  const profile=document.createElement('div');
  profile.className='gallery-profile';
  profile.innerHTML='<img alt=""><div><label>Jugador<input maxlength="32" class="gallery-name"></label><label>Apodo<input maxlength="32" class="gallery-alias"></label></div>';
  const draftName=profile.querySelector('.gallery-name'),draftAlias=profile.querySelector('.gallery-alias');
  draftName.value=player.value;draftAlias.value=alias.value;
  dialog.querySelector('.actions').before(profile);
  profile.append(dialog.querySelector('[data-sample]'));
  function highlight(){
    profile.querySelector('img').src='crew/'+selected+'.webp';
    draftAlias.placeholder=captains[selected];
    dialog.querySelectorAll('[data-captain]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.captain)===selected)));
    dialog.querySelector('p').textContent=used.includes(selected)&&selected!==used[i]?'Al confirmar, los dos jugadores intercambian sus capitanes.':'';
  }
  dialog.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-captain')){selected=Number(b.dataset.captain);preview?.pause();highlight();}
    if(b.hasAttribute('data-sample')){preview?.pause();preview=new Audio('crew/'+captainVoiceFiles[selected]);preview.play().catch(()=>dialog.querySelector('p').textContent='No se pudo reproducir la voz.');}
    if(b.hasAttribute('data-ok')){player.value=draftName.value;alias.value=draftAlias.value;alias.dispatchEvent(new Event('input',{bubbles:true}));select.value=String(selected);select.dispatchEvent(new Event('change',{bubbles:true}));dialog.close();}
    if(b.hasAttribute('data-cancel'))dialog.close();
  };
  dialog.onclose=()=>{preview?.pause();dialog.remove();};
  highlight();document.body.append(dialog);dialog.showModal();
  dialog.focus({preventScroll:true});
  dialog.scrollTop=0;
  const viewport=window.visualViewport;
  function fit(){
    dialog.style.setProperty('--visible-h',(viewport?.height??window.innerHeight)+'px');
    dialog.style.setProperty('--visible-y',(viewport?.offsetTop??0)+'px');
  }
  fit();viewport?.addEventListener('resize',fit);viewport?.addEventListener('scroll',fit);
  dialog.addEventListener('close',()=>{viewport?.removeEventListener('resize',fit);viewport?.removeEventListener('scroll',fit);},{once:true});
}
