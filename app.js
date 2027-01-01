'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const eur=n=>(Math.round(n*100)/100).toLocaleString('es-ES',{style:'currency',currency:'EUR'});
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const store={
 get(k,d){try{const v=localStorage.getItem('cuentasclaras_'+k);return v?JSON.parse(v):d}catch(e){return d}},
 set(k,v){localStorage.setItem('cuentasclaras_'+k,JSON.stringify(v));if(window.SyncApp)SyncApp.changed()}
};
let movimientos=store.get('movimientos',[]);
let ahorros=store.get('ahorros',[]);
let fijos=store.get('fijos',[]);
let efectivo=store.get('efectivo',0);
let editandoAhorro=null;
let tipo='gasto', editando=null;
function claveConcepto(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim()}
function unificarConceptos(){
 movimientos=store.get('movimientos',[]);fijos=store.get('fijos',[]);
 const variantes={};
 [...movimientos,...fijos].forEach(x=>{
  const nombre=String(x.concepto||'').replace(/\s+/g,' ').trim();if(!nombre)return;
  const clave=claveConcepto(nombre);variantes[clave]=variantes[clave]||{};
  variantes[clave][nombre]=(variantes[clave][nombre]||0)+1;
 });
 const canonico={};
 Object.entries(variantes).forEach(([clave,ops])=>{
  canonico[clave]=Object.entries(ops).sort((a,b)=>b[1]-a[1]||(/^[A-ZÁÉÍÓÚÑ][^A-ZÁÉÍÓÚÑ]*$/.test(b[0])?1:0)-(/^[A-ZÁÉÍÓÚÑ][^A-ZÁÉÍÓÚÑ]*$/.test(a[0])?1:0))[0][0];
 });
 let cambios=false;
 [movimientos,fijos].forEach(lista=>lista.forEach(x=>{
  const nuevo=canonico[claveConcepto(x.concepto)];
  if(nuevo&&x.concepto!==nuevo){x.concepto=nuevo;cambios=true}
 }));
 if(cambios){store.set('movimientos',movimientos);store.set('fijos',fijos)}
}
const hoy=new Date();
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const HOY=iso(hoy);
let semanaRef=new Date(hoy), mesRef=new Date(hoy.getFullYear(),hoy.getMonth(),1);

$('#fecha-hoy').textContent=hoy.toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
$('#f-fecha').value=HOY;

function show(view){
 ['gastos','hoy','semana','mes','ahorro','efectivo','balance','fijos','analisis','gemini'].forEach(v=>$('#view-'+v).classList.toggle('hidden',v!==view));
 $$('.tabs button').forEach(b=>b.classList.toggle('on',b.dataset.view===view));
 window.scrollTo({top:0,behavior:'smooth'});
 render();
}
$$('.tabs button').forEach(b=>b.onclick=()=>show(b.dataset.view));
document.addEventListener('click',e=>{if(e.target.closest('#casilla-efectivo'))show('efectivo')});

function totales(lista){
 const ing=lista.filter(m=>m.tipo==='ingreso').reduce((a,m)=>a+m.cantidad,0);
 const gas=lista.filter(m=>m.tipo==='gasto').reduce((a,m)=>a+m.cantidad,0);
 return{ing,gas,bal:ing-gas};
}
function htmlTotales(t){const balTotal=balancePeriodo().bal;
 return `<div class="total"><small>Ingresos</small><b class="pos">+${eur(t.ing)}</b></div>
 <div class="total"><small>Gastos</small><b class="neg">−${eur(t.gas)}</b></div>
 <div class="total" id="casilla-efectivo" style="cursor:pointer"><small>Efectivo</small><b class="pos">${eur(efectivo)}</b></div>
 <div class="total"><small>Balance</small><b class="${balTotal>=0?'pos':'neg'}">${balTotal>=0?'+':'−'}${eur(Math.abs(balTotal))}</b></div>`;
}
function htmlMov(m){
 return `<div class="mov"><div><div class="concepto">${esc(m.concepto)}</div>
 <div class="detalle">${m.cobro?'Empieza tu mes · ':''}${m.metodo?esc(m.metodo)+' · ':''}${m.tipo==='gasto'?'Gasto':'Ingreso'}</div></div>
 <div style="display:flex;align-items:center;gap:8px"><span class="cantidad ${m.tipo}">${m.tipo==='gasto'?'−':'+'}${eur(m.cantidad)}</span>
 <span class="acciones"><button data-edit="${m.id}" title="Editar">✏️</button><button data-del="${m.id}" title="Borrar">🗑️</button></span></div></div>`;
}
function bindMovs(box){
 box.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{
  const m=movimientos.find(x=>x.id===b.dataset.del);
  if(m&&confirm(`¿Borrar «${m.concepto}» (${eur(m.cantidad)})?`)){
   movimientos=movimientos.filter(x=>x.id!==m.id);store.set('movimientos',movimientos);render();
  }});
 box.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{
  const m=movimientos.find(x=>x.id===b.dataset.edit);if(!m)return;
  editando=m.id;setTipo(m.tipo);
  $('#f-concepto').value=m.concepto;$('#f-cantidad').value=m.cantidad;
  $('#f-metodo').value=m.metodo||'';$('#f-categoria').value=m.categoria||'';$('#f-fecha').value=m.fecha;
  $('#form-titulo').textContent='Editar movimiento';
  $('#guardar').textContent='Guardar cambios';
  $('#cancelar-edicion').classList.remove('hidden');
  show('hoy');$('#form-card').scrollIntoView({behavior:'smooth'});
 });
}
function renderDia(fecha,listaBox,totBox){
 const lista=movimientos.filter(m=>m.fecha===fecha).sort((a,b)=>b.ts-a.ts);
 totBox.innerHTML=htmlTotales(totales(lista));
 listaBox.innerHTML=lista.length?lista.map(htmlMov).join(''):'<p class="vacio">Nada apuntado este día. Dicta con el micro o escríbelo abajo.</p>';
 bindMovs(listaBox);
}
function lunesDe(d){const x=new Date(d);const dia=(x.getDay()+6)%7;x.setDate(x.getDate()-dia);x.setHours(0,0,0,0);return x}
function renderSemana(){
 const lun=lunesDe(semanaRef), dom=new Date(lun);dom.setDate(dom.getDate()+6);
 $('#sem-titulo').textContent='Semana del '+lun.toLocaleDateString('es-ES',{day:'numeric',month:'long'})+' al '+dom.toLocaleDateString('es-ES',{day:'numeric',month:'long'});
 const dias=[...Array(7)].map((_,i)=>{const d=new Date(lun);d.setDate(d.getDate()+i);return d});
 const lista=movimientos.filter(m=>dias.some(d=>iso(d)===m.fecha));
 $('#totales-semana').innerHTML=htmlTotales(totales(lista));
 $('#lista-semana').innerHTML=dias.map(d=>{
  const f=iso(d), delDia=movimientos.filter(m=>m.fecha===f).sort((a,b)=>b.ts-a.ts), t=totales(delDia);
  return `<div class="dia-bloque"><h3><span>${d.toLocaleDateString('es-ES',{weekday:'long',day:'numeric'})}${f===HOY?' · hoy':''}</span><span class="${t.bal>=0?'':'neg'}" style="${t.bal<0?'color:var(--rojo)':'color:var(--verde2)'}">${t.bal>=0?'+':'−'}${eur(Math.abs(t.bal))}</span></h3>
  ${delDia.length?delDia.map(htmlMov).join(''):'<p class="vacio">Sin movimientos.</p>'}</div>`;
 }).join('');
 bindMovs($('#lista-semana'));
}
function renderMes(){
 const y=mesRef.getFullYear(), mo=mesRef.getMonth();
 $('#mes-titulo').textContent=mesRef.toLocaleDateString('es-ES',{month:'long',year:'numeric'});
 const prefijo=y+'-'+String(mo+1).padStart(2,'0');
 const lista=movimientos.filter(m=>m.fecha.startsWith(prefijo));
 $('#totales-mes').innerHTML=htmlTotales(totales(lista));
 const diasEnMes=new Date(y,mo+1,0).getDate();
 const filas=[];
 for(let d=1;d<=diasEnMes;d++){
  const f=prefijo+'-'+String(d).padStart(2,'0');
  const delDia=movimientos.filter(m=>m.fecha===f);
  if(!delDia.length)continue;
  const t=totales(delDia);
  filas.push(`<tr><td>${new Date(y,mo,d).toLocaleDateString('es-ES',{weekday:'short',day:'numeric'})}</td><td>${eur(t.ing)}</td><td>${eur(t.gas)}</td><td style="font-weight:800;color:${t.bal>=0?'var(--verde2)':'var(--rojo)'}">${t.bal>=0?'+':'−'}${eur(Math.abs(t.bal))}</td></tr>`);
 }
 $('#tabla-mes tbody').innerHTML=filas.length?filas.join(''):'<tr><td colspan="4" class="vacio">Sin movimientos este mes.</td></tr>';
 const ordenados=[...lista].sort((a,b)=>b.fecha.localeCompare(a.fecha)||b.ts-a.ts);
 $('#lista-mes').innerHTML=ordenados.length?`<div class="card"><h2>Movimientos del mes</h2>${ordenados.map(m=>htmlMov(m).replace('class="detalle">','class="detalle">'+new Date(m.fecha+'T12:00').toLocaleDateString('es-ES',{day:'numeric',month:'short'})+' · ')).join('')}</div>`:'';
 bindMovs($('#lista-mes'));
}
function totalAhorro(){return ahorros.reduce((a,x)=>a+x.cantidad,0)}
function inicioPeriodo(){
 const cobros=movimientos.filter(m=>m.cobro&&m.tipo==='ingreso'&&m.fecha<=HOY).sort((a,b)=>a.fecha.localeCompare(b.fecha)||a.ts-b.ts);
 if(cobros.length)return cobros[cobros.length-1].fecha;
 // Sin cobro marcado todavia: desde el dia 1 del ultimo mes con ingresos,
 // para que al cambiar de mes natural no se ponga todo a cero.
 const ingresos=movimientos.filter(m=>m.tipo==='ingreso'&&m.fecha<=HOY).sort((a,b)=>a.fecha.localeCompare(b.fecha)||a.ts-b.ts);
 if(ingresos.length)return ingresos[ingresos.length-1].fecha.slice(0,8)+'01';
 const movs=[...movimientos].filter(m=>m.fecha<=HOY).sort((a,b)=>a.fecha.localeCompare(b.fecha)||a.ts-b.ts);
 return movs.length?movs[0].fecha:HOY;
}
function movimientosPeriodo(){const ini=inicioPeriodo();return movimientos.filter(m=>m.fecha>=ini)}
function balancePeriodo(){return totales(movimientosPeriodo())}
function fechaCorta(f){return new Date(f+'T12:00').toLocaleDateString('es-ES',{day:'numeric',month:'short'})}
function registrarCobro(cantidad,fecha){
 const datos={tipo:'ingreso',concepto:'Nómina',cantidad:Math.round(cantidad*100)/100,metodo:'Transferencia',fecha:fecha||HOY,categoria:'Ingresos',cobro:true};
 const mov={id:uid(),ts:Date.now(),...datos};
 movimientos.push(mov);store.set('movimientos',movimientos);render();sonidoCaja();
 return mov;
}
function renderBalanceMes(){
 const t=balancePeriodo();
 $('#balance-mes').innerHTML=`<small>Balance desde el ${fechaCorta(inicioPeriodo())} · lo que te queda de tus ingresos</small>
 <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px"><div class="grande ${t.bal>=0?'pos':'neg'}">${t.bal>=0?'+':'−'}${eur(Math.abs(t.bal))}</div><button id="cero-ingresos" title="Poner a cero ingresos y gastos" style="background:#c62828;color:#fff;border:none;border-radius:50%;width:52px;height:52px;font-weight:900;font-size:15px;flex:none">0 €</button></div>
 <div class="detalle">Ingresos +${eur(t.ing)} · Gastos −${eur(t.gas)}</div>`;
}
function renderAhorro(){
 const ah=totalAhorro();
 $('#balance-ahorro').innerHTML=`<small>Ahorro total en bancos</small>
 <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px"><div class="grande pos">${eur(ah)}</div><button id="cero-ahorro" title="Poner a cero el ahorro" style="background:#c62828;color:#fff;border:none;border-radius:50%;width:52px;height:52px;font-weight:900;font-size:15px;flex:none">0 €</button></div>
 <div class="detalle">Solo tu ahorro, independiente de tus ingresos y gastos del mes.</div>`;
 const box=$('#lista-ahorro');
 box.innerHTML=ahorros.length?ahorros.map(x=>`<div class="mov"><div><div class="concepto">🏦 ${esc(x.banco)}</div></div>
 <div style="display:flex;align-items:center;gap:8px"><span class="cantidad ingreso">${eur(x.cantidad)}</span>
 <span class="acciones"><button data-edit-ahorro="${x.id}" title="Editar">✏️</button><button data-del-ahorro="${x.id}" title="Borrar">🗑️</button></span></div></div>`).join('')
 :'<p class="vacio">Todavía no has apuntado ningún banco. Añade el primero abajo, por voz o escrito.</p>';
 box.querySelectorAll('[data-del-ahorro]').forEach(b=>b.onclick=()=>{
  const x=ahorros.find(y=>y.id===b.dataset.delAhorro);
  if(x&&confirm(`¿Borrar «${x.banco}» (${eur(x.cantidad)}) del ahorro?`)){
   ahorros=ahorros.filter(y=>y.id!==x.id);store.set('ahorros',ahorros);render();
  }});
 box.querySelectorAll('[data-edit-ahorro]').forEach(b=>b.onclick=()=>{
  const x=ahorros.find(y=>y.id===b.dataset.editAhorro);if(!x)return;
  editandoAhorro=x.id;$('#a-banco').value=x.banco;$('#a-cantidad').value=x.cantidad;
  $('#ahorro-form-titulo').textContent='Editar banco o cuenta';
  $('#ahorro-guardar').textContent='Guardar cambios';
  $('#ahorro-cancelar').classList.remove('hidden');
  $('#ahorro-form-card').scrollIntoView({behavior:'smooth'});
 });
}
function renderBalance(){
 const t=balancePeriodo(), ah=totalAhorro(), total=t.bal+ah+efectivo;
 $('#balance-total').innerHTML=`<small>Balance total · todo sumado</small>
 <div class="grande ${total>=0?'pos':'neg'}">${total>=0?'+':'−'}${eur(Math.abs(total))}</div>
 <div class="detalle">Lo que te queda desde el ${fechaCorta(inicioPeriodo())} ${t.bal>=0?'+':'−'}${eur(Math.abs(t.bal))} + ahorro ${eur(ah)} + efectivo ${eur(efectivo)}</div>`;
 $('#balance-detalle').innerHTML=
  `<div class="mov"><div><div class="concepto">Ingresos desde el ${fechaCorta(inicioPeriodo())}</div></div><span class="cantidad ingreso">+${eur(t.ing)}</span></div>`+
  `<div class="mov"><div><div class="concepto">Gastos desde el ${fechaCorta(inicioPeriodo())}</div></div><span class="cantidad gasto">−${eur(t.gas)}</span></div>`+
  `<div class="mov"><div><div class="concepto">Lo que te queda desde el ${fechaCorta(inicioPeriodo())}</div></div><span class="cantidad ${t.bal>=0?'ingreso':'gasto'}">${t.bal>=0?'+':'−'}${eur(Math.abs(t.bal))}</span></div>`+
  (ahorros.length?ahorros.map(x=>`<div class="mov"><div><div class="concepto">🏦 ${esc(x.banco)}</div><div class="detalle">Ahorro</div></div><span class="cantidad ingreso">${eur(x.cantidad)}</span></div>`).join(''):'<p class="vacio">Todavía no has apuntado ahorro en ningún banco.</p>')+
  `<div class="mov"><div><div class="concepto">💶 Efectivo de bolsillo</div></div><span class="cantidad ingreso">${eur(efectivo)}</span></div>`+
  `<div class="mov"><div><div class="concepto"><strong>Total general</strong></div></div><span class="cantidad ${total>=0?'ingreso':'gasto'}"><strong>${total>=0?'+':'−'}${eur(Math.abs(total))}</strong></span></div>`;
}
function limpiarAhorroForm(){
 editandoAhorro=null;$('#a-banco').value='';$('#a-cantidad').value='';
 $('#ahorro-form-titulo').textContent='Añadir banco o cuenta';
 $('#ahorro-guardar').textContent='Guardar';
 $('#ahorro-cancelar').classList.add('hidden');
}
$('#ahorro-cancelar').onclick=limpiarAhorroForm;

function cambiarEfectivoManual(signo){
 const inp=$('#e-cantidad'),msg=$('#efectivo-msg');
 const v=parseFloat((inp.value||'').replace(',','.'));
 if(!(v>0)){msg.textContent='Escribe primero la cantidad.';return}
 guardarCopia();
 efectivo=Math.round((efectivo+signo*v)*100)/100;store.set('efectivo',efectivo);inp.value='';render();sonidoCaja();
 const texto=(signo>0?'Metidos ':'Sacados ')+eur(v)+' de efectivo. Llevas '+eur(efectivo)+' en efectivo.';
 mostrarDeshacer(msg,texto);hablar(texto);
}
$('#efectivo-meter').onclick=()=>cambiarEfectivoManual(1);
$('#efectivo-sacar').onclick=()=>cambiarEfectivoManual(-1);
document.addEventListener('click',e=>{if(e.target.closest('#cero-ingresos'))ponerACero('ingresos',$('#voice-msg'))});
document.addEventListener('click',e=>{if(e.target.closest('#cero-ahorro'))ponerACero('ahorro',$('#ahorro-voice-msg'))});
$('#cero-todo').onclick=()=>ponerACero('todo',$('#balance-msg'));
const btnCobrado=$('#he-cobrado');if(btnCobrado)btnCobrado.onclick=()=>{
 const yaHoy=movimientos.find(m=>m.cobro&&m.tipo==='ingreso'&&m.fecha===HOY);
 if(yaHoy&&!confirm('Hoy ya hay un cobro apuntado de '+eur(yaHoy.cantidad)+'. ¿Añadir otro cobro hoy?'))return;
 const respuesta=prompt('¿Cuánto has cobrado? Escribe la cantidad de la nómina en euros.');
 if(respuesta===null)return;
 const limpio=String(respuesta).replace(/[^\d.,]/g,'');const cantidad=parseFloat(limpio.includes(',')?limpio.replace(/\./g,'').replace(',','.'):limpio);
 if(!(cantidad>0)){alert('Pon la cantidad cobrada en euros, por ejemplo 2500.');return}
 registrarCobro(cantidad,HOY);
 const msg=$('#voice-msg');
 msg.textContent='💶 Cobrado '+eur(cantidad)+'. Tu mes empieza hoy, '+fechaCorta(HOY)+'.';
 hablar('Cobrado '+eur(cantidad).replace('€','euros')+'. Tu mes empieza hoy.');
 if(navigator.vibrate)navigator.vibrate(60);
};
$('#ahorro-guardar').onclick=()=>{
 const banco=$('#a-banco').value.trim();
 const cantidad=parseFloat(String($('#a-cantidad').value).replace(',','.'));
 if(!banco){alert('Pon el banco o la cuenta: por ejemplo, BBVA.');$('#a-banco').focus();return}
 if(!(cantidad>=0)){alert('Pon la cantidad que hay.');$('#a-cantidad').focus();return}
 const datos={banco,cantidad:Math.round(cantidad*100)/100};
 if(editandoAhorro){const x=ahorros.find(y=>y.id===editandoAhorro);if(x)Object.assign(x,datos)}
 else ahorros.push({id:uid(),ts:Date.now(),...datos});
 store.set('ahorros',ahorros);
 $('#ahorro-voice-msg').textContent='✅ Guardado: '+banco+' · '+eur(datos.cantidad);
 limpiarAhorroForm();render();
};
function parseVozAhorro(texto){
 const p=parseVoz(texto);
 let banco=p.concepto.replace(/\bahorro\b/gi,'').replace(/\bbanco\b/gi,'').replace(/\s+/g,' ').trim();
 if(banco)banco=banco.charAt(0).toUpperCase()+banco.slice(1);
 return{banco,cantidad:p.cantidad};
}
function guardarAhorroDesdeVoz(texto){
 const p=parseVozAhorro(texto);
 const msg=$('#ahorro-voice-msg');
 if(!p.banco||p.cantidad==null){
  if(p.banco)$('#a-banco').value=p.banco;
  if(p.cantidad!=null)$('#a-cantidad').value=p.cantidad;
  msg.textContent='🎤 «'+texto+'» → no he pillado '+(p.banco?'la cantidad':'el banco')+'. Dilo otra vez: «ahorro, BBVA, 5000 euros».';
  hablar('No lo he pillado. Dilo otra vez.');
  return false;
 }
 const existente=ahorros.find(x=>x.banco.toLowerCase()===p.banco.toLowerCase());
 if(existente)existente.cantidad=Math.round(p.cantidad*100)/100;
 else ahorros.push({id:uid(),ts:Date.now(),banco:p.banco,cantidad:Math.round(p.cantidad*100)/100});
 store.set('ahorros',ahorros);limpiarAhorroForm();render();
 msg.textContent='✅ Guardado solo: '+p.banco+' · '+eur(p.cantidad);
 hablar('Guardado. '+p.banco+', '+eur(p.cantidad).replace('€','euros')+'.');
 return true;
}
$('#ahorro-mic').onclick=async()=>{
 const btn=$('#ahorro-mic'),msg=$('#ahorro-voice-msg');
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR){msg.textContent='Este navegador no permite dictar por voz. Prueba con Chrome en el móvil, o escríbelo.';return}
 if(!(await pedirPermisoMicro(msg)))return;
 const rec=new SR();rec.lang='es-ES';rec.interimResults=true;rec.maxAlternatives=1;
 btn.textContent='🔴 Escuchando… di el banco y la cantidad';
 rec.onresult=e=>{
  for(let i=e.resultIndex;i<e.results.length;i++){
   const texto=e.results[i][0].transcript;
   if(e.results[i].isFinal)guardarAhorroDesdeVoz(texto.trim());
   else msg.textContent='🎤 '+texto+'…';
  }
 };
 rec.onerror=e=>{msg.textContent=errorVoz(e.error)};
 rec.onend=()=>{btn.textContent='🎤 Dictar banco y cantidad'};
 try{rec.start()}catch(e){msg.textContent='No se ha podido abrir el micrófono.'}
};
const CATEGORIAS=[
 ['Tabaco',/tabaco|cigarr|marlboro|winston|chester|ducados|vape|mechero/i],
 ['Cafés y bares',/caf[eé]|bar\b|cerveza|caña|almuerzo|desayuno|tapa|vermut/i],
 ['Comida y supermercado',/mercadona|consum|charter|carrefour|lidl|dia\b|supermercado|comida|panader|carne|pescado|fruta|verdura|compra/i],
 ['Limpieza y hogar',/limpieza|lej[ií]a|detergente|suavizante|papel|hogar|ferreter/i],
 ['Coche y gasolina',/gasolina|gasolinera|di[eé]sel|coche|taller|itv|parking|peaje|multa/i],
 ['Salud y farmacia',/farmacia|medicina|m[eé]dico|dentista|salud|pastillas/i],
 ['Ropa',/ropa|zapatos|zapatillas|camiseta|pantal|chaqueta|calvin/i],
 ['Ocio',/cine|restaurante|cena|comida fuera|viaje|hotel|ocio|libro|juego/i],
 ['Recibos y casa',/luz|agua|gas\b|internet|m[oó]vil|jazztel|alquiler|hipoteca|seguro|recibo|comunidad/i],
 ['Bizum y transferencias',/bizum|transferencia/i],
];
function categoriaDe(m){
 if(m.categoria)return m.categoria;
 if(m.tipo==='ingreso')return 'Ingresos';
 for(const [nombre,rx] of CATEGORIAS)if(rx.test(m.concepto))return nombre;
 return 'Otros';
}
let periodoGastos='mes';
function rangoPeriodo(){
 const y=hoy.getFullYear(),mo=hoy.getMonth();
 if(periodoGastos==='mes'){const ini=inicioPeriodo();return[f=>f>=ini,'desde el '+fechaCorta(ini)]}
 if(periodoGastos==='mespasado'){const d=new Date(y,mo-1,1);const p=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');return[f=>f.startsWith(p),'el mes pasado']}
 if(periodoGastos==='semana'){const ini=lunesDe(HOY);const fin=sumaDias(ini,6);return[f=>f>=ini&&f<=fin,'esta semana']}
 return[()=>true,'en total'];
}
function fechaLarga(f){return new Date(f+'T12:00').toLocaleDateString('es-ES',{weekday:'short',day:'numeric',month:'short'})}

function renderAnalisis(){
 const box=$('#analisis-contenido');if(!box)return;
 const ini=inicioPeriodo();
 const gastos=movimientos.filter(m=>m.tipo==='gasto'&&m.fecha>=ini);
 const ingresos=movimientos.filter(m=>m.tipo==='ingreso'&&m.fecha>=ini).reduce((a,m)=>a+m.cantidad,0);
 const total=gastos.reduce((a,m)=>a+m.cantidad,0);
 if(!gastos.length){box.innerHTML='<p class="vacio">Todavía no hay gastos desde el '+fechaCorta(ini)+' para analizar.</p>';return}
 const grupos={};gastos.forEach(m=>{const c=categoriaDe(m);grupos[c]=(grupos[c]||0)+m.cantidad});
 const orden=Object.entries(grupos).sort((a,b)=>b[1]-a[1]);
 const mayor=orden[0],menor=orden[orden.length-1];
 const recortables=['Tabaco','Cafés y bares','Ocio','Ropa','Otros'];
 const recorte=orden.filter(([c])=>recortables.includes(c));
 let html='<p>Desde el '+fechaCorta(ini)+' llevas gastados <b>'+eur(total)+'</b>'+(ingresos?' de <b>'+eur(ingresos)+'</b> de ingresos ('+Math.round(total/ingresos*100)+'%).':'.')+'</p>';
 html+='<h3>🔴 Donde más gastas</h3><p><b>'+esc(mayor[0])+'</b>: '+eur(mayor[1])+' ('+Math.round(mayor[1]/total*100)+'% de tus gastos).</p>';
 html+='<h3>🟢 Donde menos gastas</h3><p><b>'+esc(menor[0])+'</b>: '+eur(menor[1])+' ('+Math.round(menor[1]/total*100)+'%).</p>';
 html+='<h3>Todas tus categorías, de mayor a menor</h3>'+orden.map(([c,suma])=>{const pct=Math.round(suma/total*100);return '<div class="cat"><div class="cat-top"><span class="concepto">'+esc(c)+'</span><span class="cantidad gasto">'+eur(suma)+' · '+pct+'%</span></div><div class="barra"><div style="width:'+pct+'%"></div></div></div>'}).join('');
 if(recorte.length){const sumaRec=recorte.reduce((a,[,v])=>a+v,0);html+='<h3>✂️ Donde podrías gastar menos</h3><p>En '+recorte.map(([c,v])=>'<b>'+esc(c)+'</b> ('+eur(v)+')').join(', ')+' llevas '+eur(sumaRec)+' este mes. Si recortaras un 20% ahí, ahorrarías unos <b>'+eur(sumaRec*0.2)+'</b> al mes, '+eur(sumaRec*0.2*12)+' al año.</p>'}
 const fijosMes=fijos.filter(f=>f.tipo==='gasto').reduce((a,f)=>a+f.cantidad,0);
 if(fijosMes)html+='<p>Tus gastos fijos son <b>'+eur(fijosMes)+'</b> al mes: eso no se recorta sin cambiar de contrato o de casa.</p>';
 box.innerHTML=html;
}
function renderGastos(){
 const [enRango,etiqueta]=rangoPeriodo();
 const gastos=movimientos.filter(m=>m.tipo==='gasto'&&enRango(m.fecha));
 const total=gastos.reduce((a,m)=>a+m.cantidad,0);
 const grupos={};
 gastos.forEach(m=>{const c=categoriaDe(m);(grupos[c]=grupos[c]||[]).push(m)});
 const orden=Object.entries(grupos).map(([c,ms])=>[c,ms.reduce((a,m)=>a+m.cantidad,0),ms]).sort((a,b)=>b[1]-a[1]);
 $('#gastos-resumen').textContent=gastos.length?`Gastos de ${etiqueta}: ${eur(total)} en ${gastos.length} movimientos. Toca una categoría para ver el detalle.`:`Sin gastos apuntados ${etiqueta}.`;
 $('#lista-categorias').innerHTML=orden.length?orden.map(([c,suma,ms])=>{
  const pct=total?Math.round(suma/total*100):0;
  return `<div class="cat" data-cat="${esc(c)}"><div class="cat-top"><span class="concepto">${esc(c)}</span><span class="cantidad gasto">${eur(suma)} · ${pct}%</span></div>
  <div class="barra"><div style="width:${pct}%"></div></div>
  <div class="detalle">${ms.length} ${ms.length===1?'movimiento':'movimientos'}</div></div>`}).join('')
 :'<p class="vacio">Apunta gastos y aquí verás en qué se va: tabaco, cafés, comida, limpieza…</p>';
 $('#lista-categorias').querySelectorAll('[data-cat]').forEach(el=>el.onclick=()=>{
  const c=el.dataset.cat;const ms=(grupos[c]||[]).slice().sort((a,b)=>b.fecha.localeCompare(a.fecha));
  $('#categoria-detalle-card').classList.remove('hidden');
  $('#categoria-detalle-titulo').textContent=c+' · '+eur(ms.reduce((a,m)=>a+m.cantidad,0));
  const porConcepto={};
  ms.forEach(m=>{const k=claveConcepto(m.concepto);(porConcepto[k]=porConcepto[k]||{nombre:m.concepto,ms:[]}).ms.push(m)});
  const conceptos=Object.values(porConcepto).map(g=>[g.nombre,g.ms.reduce((a,m)=>a+m.cantidad,0),g.ms]).sort((a,b)=>b[1]-a[1]);
  $('#categoria-detalle').innerHTML=conceptos.map(([nombre,suma,gms])=>
   `<div class="mov"><div><div class="concepto"><strong>${esc(nombre)}</strong></div><div class="detalle">${gms.length} ${gms.length===1?'vez':'veces'}</div></div><span class="cantidad gasto"><strong>${eur(suma)}</strong></span></div>`+
   gms.map(m=>`<div class="mov"><div><div class="detalle">${fechaLarga(m.fecha)}${m.metodo?' · '+esc(m.metodo):''}</div></div><span class="cantidad gasto">−${eur(m.cantidad)}</span></div>`).join('')+
   `<div class="mov"><div><div class="concepto">Total ${esc(nombre)}</div></div><span class="cantidad gasto"><strong>${eur(suma)}</strong></span></div>`
  ).join('');

 });
}
$('#categoria-detalle-cerrar').onclick=()=>$('#categoria-detalle-card').classList.add('hidden');
$('#categoria-detalle-card').onclick=e=>{if(e.target.id==='categoria-detalle-card')e.target.classList.add('hidden')};
document.querySelectorAll('.periodo').forEach(b=>b.onclick=()=>{
 periodoGastos=b.dataset.periodo;
 $('#categoria-detalle-cerrar').onclick=()=>$('#categoria-detalle-card').classList.add('hidden');
$('#categoria-detalle-card').onclick=e=>{if(e.target.id==='categoria-detalle-card')e.target.classList.add('hidden')};
document.querySelectorAll('.periodo').forEach(x=>x.classList.toggle('on-gasto',x===b));
 $('#categoria-detalle-card').classList.add('hidden');
 renderGastos();
});

function aplicarFijos(){
 fijos=store.get('fijos',[]);
 let cambios=false;
 fijos.forEach(f=>{
  // Meses pendientes desde el último aplicado hasta hoy: aunque no entres en la app, al volver se apuntan todos
  let [y,m]=(f.ultimoMes||HOY.slice(0,7)).split('-').map(Number);
  for(let i=0;i<240;i++){
   m++;if(m>12){m=1;y++}
   const mes=y+'-'+String(m).padStart(2,'0');
   if(mes>HOY.slice(0,7))break;
   if(mes===HOY.slice(0,7)&&hoy.getDate()<f.dia)break;
   const ultimoDia=new Date(y,m,0).getDate();
   const fecha=mes+'-'+String(Math.min(f.dia,ultimoDia)).padStart(2,'0');
   const datos={tipo:f.tipo||'gasto',concepto:f.concepto,cantidad:f.cantidad,metodo:'Domiciliado',fecha};
   datos.categoria=categoriaDe(datos);
   movimientos.push({id:uid(),ts:Date.now(),...datos});
   f.ultimoMes=mes;cambios=true;
  }
 });
 if(cambios){store.set('movimientos',movimientos);store.set('fijos',fijos)}
}
function renderFijos(){
 const box=$('#lista-fijos');if(!box)return;
 fijos=store.get('fijos',[]);
 box.innerHTML=fijos.length?fijos.map(f=>'<div class="mov"><span>'+(f.tipo==='ingreso'?'🟢':'🔴')+' <b>'+esc(f.concepto)+'</b> · día '+f.dia+' de cada mes</span><span>'+(f.tipo==='ingreso'?'+':'−')+eur(f.cantidad)+' <button type="button" data-borra-fijo="'+f.id+'">Borrar</button></span></div>').join(''):'<p class="hint">Todavía no tienes fijos. Dicta: «gasto fijo alquiler 600 euros día 1».</p>';
 box.querySelectorAll('[data-borra-fijo]').forEach(b=>b.onclick=()=>{
  fijos=fijos.filter(x=>x.id!==b.dataset.borraFijo);store.set('fijos',fijos);render();
 });
}
function anadirFijo(tipo,concepto,cantidad,dia){
 fijos=store.get('fijos',[]);
 const mesAnterior=(()=>{const d=new Date(hoy.getFullYear(),hoy.getMonth()-1,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')})();
 const f={id:uid(),tipo,concepto,cantidad,dia,ultimoMes:hoy.getDate()>=dia?HOY.slice(0,7):mesAnterior};
 fijos.push(f);store.set('fijos',fijos);render();
 return f;
}
function render(){
 unificarConceptos();
 aplicarFijos();
 movimientos=store.get('movimientos',[]);
 ahorros=store.get('ahorros',[]);
 renderBalanceMes();
 renderDia(HOY,$('#lista-hoy'),$('#totales-hoy'));
 renderSemana();renderMes();renderAhorro();renderBalance();renderGastos();renderFijos();renderAnalisis();
 const be=$('#balance-efectivo');if(be)be.innerHTML=`<small>Efectivo de bolsillo</small><div class="grande pos">${eur(efectivo)}</div><div class="detalle">El dinero que llevas encima.</div>`;
}
window.__cuentasRefresh=render;

$('#sem-antes').onclick=()=>{semanaRef.setDate(semanaRef.getDate()-7);renderSemana()};
$('#sem-despues').onclick=()=>{semanaRef.setDate(semanaRef.getDate()+7);renderSemana()};
$('#mes-antes').onclick=()=>{mesRef=new Date(mesRef.getFullYear(),mesRef.getMonth()-1,1);renderMes()};
$('#mes-despues').onclick=()=>{mesRef=new Date(mesRef.getFullYear(),mesRef.getMonth()+1,1);renderMes()};

function setTipo(t){
 tipo=t;
 $('#tipo-gasto').className='tipo'+(t==='gasto'?' on-gasto':'');
 $('#tipo-ingreso').className='tipo'+(t==='ingreso'?' on-ingreso':'');
}
$('#tipo-gasto').onclick=()=>setTipo('gasto');
$('#tipo-ingreso').onclick=()=>setTipo('ingreso');

function limpiarForm(){
 editando=null;setTipo('gasto');
 $('#f-concepto').value='';$('#f-cantidad').value='';$('#f-metodo').value='';$('#f-categoria').value='';$('#f-fecha').value=HOY;
 $('#form-titulo').textContent='Añadir movimiento';$('#guardar').textContent='Guardar';
 $('#cancelar-edicion').classList.add('hidden');
}
$('#cancelar-edicion').onclick=limpiarForm;
$('#fijo-guardar').onclick=()=>{
 const concepto=$('#fijo-concepto').value.trim();
 const cantidad=parseFloat(String($('#fijo-cantidad').value).replace(',','.'));
 const dia=parseInt($('#fijo-dia').value,10);
 if(!concepto||!(cantidad>0)||!(dia>=1&&dia<=31)){alert('Pon concepto, cantidad y día del mes (1-31).');return}
 anadirFijo($('#fijo-tipo').value,concepto,Math.round(cantidad*100)/100,dia);
 $('#fijo-concepto').value='';$('#fijo-cantidad').value='';$('#fijo-dia').value='';
 $('#voice-msg').textContent='🔁 Fijo guardado: '+concepto+' · '+eur(cantidad)+' · día '+dia+' de cada mes.';
};
$('#guardar').onclick=()=>{
 const concepto=$('#f-concepto').value.trim();
 const cantidad=parseFloat(String($('#f-cantidad').value).replace(',','.'));
 if(!concepto){alert('Pon el concepto: por ejemplo, Mercadona.');$('#f-concepto').focus();return}
 if(!(cantidad>0)){alert('Pon la cantidad en euros.');$('#f-cantidad').focus();return}
 const datos={tipo,concepto,cantidad:Math.round(cantidad*100)/100,metodo:$('#f-metodo').value,categoria:$('#f-categoria').value||undefined,fecha:$('#f-fecha').value||HOY};
 if(editando){
  const m=movimientos.find(x=>x.id===editando);
  if(m)Object.assign(m,datos);
 }else{
  movimientos.push({id:uid(),ts:Date.now(),...datos});sonidoCaja();
 }
 store.set('movimientos',movimientos);
 $('#voice-msg').textContent='✅ Guardado: '+(datos.tipo==='gasto'?'−':'+')+eur(datos.cantidad)+' · '+concepto;
 limpiarForm();render();
};


/* Sonido de caja registradora al guardar ingreso o gasto */
const SONIDO_CAJA='data:audio/mpeg;base64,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GVTdyXMtMew/aBINqNHevrVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//uURO0IwuY5tQuVpDBRZObDY5UcSszozsxqcQlklFmFjeRrVVVVVVVVVVVVVVVVVVVVVVVVVQAGQGJAFMmiuxG6SZgKDXYgRvmmp1IKlkjMdMnAEejE5hLAJdEhcT2wfJpFKpuWT9FFnJdJ43fc11ndcprKtyRoyQVCC148CkU3GISuSCRJicb3Z3peIzpUuQrouxGC3oQq1haZVcpUiwOc26aYgBCAzYyTmw9xoMnMT0mQkQ7y2KNUOcSPSn/+rQZJLxJ5nJWnMOUdpMDTQhbcI8S5/9AMix+aChJMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//uUZKSP83MrJksmfoI3o2T1AS8YAAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV';
let audioCaja=null;
function sonidoCaja(){
 try{
  if(!audioCaja)audioCaja=new Audio(SONIDO_CAJA);
  audioCaja.currentTime=0;
  const p=audioCaja.play();if(p&&p.catch)p.catch(()=>{});
 }catch(e){}
}

/* ---- Voz: dictar gasto o ingreso, se guarda solo ---- */
const NUM_WORDS={cero:0,un:1,uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,dieciséis:16,dieciseis:16,diecisiete:17,dieciocho:18,diecinueve:19,veinte:20,veintiuno:21,veintiún:21,veintiun:21,veintidós:22,veintidos:22,veintitrés:23,veintitres:23,veinticuatro:24,veinticinco:25,veintiséis:26,veintiseis:26,veintisiete:27,veintiocho:28,veintinueve:29,treinta:30,cuarenta:40,cincuenta:50,sesenta:60,setenta:70,ochenta:80,noventa:90,cien:100,ciento:100,doscientos:200,doscientas:200,trescientos:300,trescientas:300,cuatrocientos:400,cuatrocientas:400,quinientos:500,quinientas:500,seiscientos:600,setecientos:700,ochocientos:800,novecientos:900,mil:1000};
function numeroDePalabras(frase){
 const palabras=frase.split(/\s+/).filter(p=>p&&p!=='y');
 if(!palabras.length||!palabras.every(p=>p in NUM_WORDS))return null;
 let total=0,actual=0;
 for(const p of palabras){
  const v=NUM_WORDS[p];
  if(v===1000){actual=(actual||1)*1000;total+=actual;actual=0}
  else actual+=v;
 }
 return total+actual;
}
function parseVoz(texto){
 let t=' '+texto.toLowerCase().normalize('NFC').replace(/€/g,' euros ').replace(/[;:]/g,' ').replace(/\s+/g,' ')+' ';
 t=t.replace(/(\d+)\s+con\s+(\d{1,2})\s*(?:euros?|céntimos|centimos)\b/g,'$1,$2 euros').replace(/\b(bizu|bisum|bizun|bizún|bizzum|bizum)\b/g,'bizum').replace(/\b(nomina|nómina)\b/g,'nómina').replace(/\b(ingresa|ingresan|ingresame|ingrésame)\b/g,'ingreso');
 const out={tipo:'gasto',metodo:'',cantidad:null,concepto:''};
 if(/\b(ingreso|ingresado|ingresada|cobrado|cobrada|cobro|me han pagado|me han ingresado|me han hecho un bizum|bizum recibido|nómina|nomina|sueldo|pensión|pension)\b/.test(t)&&!/\bgasto\b/.test(t))out.tipo='ingreso';
 if(/\bbizum\b/.test(t))out.metodo='Bizum';
 else if(/\btransferencia\b/.test(t))out.metodo='Transferencia';
 else if(/\btarjeta\b/.test(t))out.metodo='Tarjeta';
 else if(/\befectivo\b/.test(t))out.metodo='Efectivo';
 else if(/\bdomiciliado\b/.test(t))out.metodo='Domiciliado';
 let resto=t;
 const digitos=t.match(/(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:euros?)?\b(?:\s*(?:con|y)\s*(\d{1,2})\s*(?:céntimos|centimos)?)?/);
 if(digitos){
  let entero=digitos[1].replace(/\.(?=\d{3}\b)/g,'').replace(',','.');
  out.cantidad=parseFloat(entero);
  if(digitos[2]&&!/[.,]/.test(digitos[1]))out.cantidad+=parseInt(digitos[2].padEnd(2,'0'),10)/100;
  resto=t.replace(digitos[0],' ');
 }else{
  const conEuros=t.match(/([a-záéíóúñ]+(?:\s+(?:y\s+)?[a-záéíóúñ]+){0,5})\s+euros?\b/);
  if(conEuros){
   const palabras=conEuros[1].split(/\s+/);
   for(let i=0;i<palabras.length&&out.cantidad==null;i++){
    const n=numeroDePalabras(palabras.slice(i).join(' '));
    if(n!=null){out.cantidad=n;resto=t.replace(new RegExp(palabras.slice(i).join(' ')+' euros?\\b'),' ');break}
   }
   if(out.cantidad!=null){
    const tras=resto.match(/\b(?:con|y)\s+([a-záéíóúñ]+(?:\s+y\s+[a-záéíóúñ]+)?)(\s+(?:céntimos|centimos))?\b/);
    if(tras){
     const cent=numeroDePalabras(tras[1]);
     if(cent!=null&&cent<100&&(tras[2]||cent>=5)){out.cantidad+=cent/100;resto=resto.replace(tras[0],' ')}
    }
   }
  }
 }
 resto=resto
  .replace(/\b(me han hecho|me han pagado|me han ingresado|gasto|gastado|gastada|me he gastado|he gastado|ingreso|ingresado|ingresada|he pagado|pagado|pagada|he cobrado|cobrado|cobrada|apunta|apúntame|apuntame|añade|anade|mete|pon|ponme|concepto|conceptos|motivo|por concepto de|transferencia|tarjeta|efectivo|domiciliado|euros?|céntimos|centimos|compra|comprado|comprada)\b/g,' ')
  .replace(/\b(de|en|por|con|un|una|a|al|para|del|la|el|los|las)\b/g,' ')
  .replace(/[.,]/g,' ')
  .replace(/\s+/g,' ').trim();
 out.concepto=resto?resto.charAt(0).toUpperCase()+resto.slice(1):(out.metodo||'');
 if(out.concepto.toLowerCase()==='concepto')out.concepto=out.metodo||'';
 if(out.cantidad!=null)out.cantidad=Math.round(out.cantidad*100)/100;
 return out;
}
function hablar(texto){
 try{
  if(!('speechSynthesis' in window))return;
  speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(texto);u.lang='es-ES';u.rate=1.05;
  speechSynthesis.speak(u);
 }catch(e){}
}
function errorVoz(error){
 if(error==='not-allowed'||error==='service-not-allowed')return 'Sin permiso de micrófono. En el móvil: Ajustes → Aplicaciones → Chrome (o Cuentas claras) → Permisos → Micrófono → Permitir. Luego vuelve y toca el micro.';
 if(error==='audio-capture')return 'No se detecta micrófono. Revisa que ninguna otra aplicación lo esté usando y toca el micro otra vez.';
 if(error==='network')return 'El dictado necesita internet y ahora no llega. Revisa la conexión y toca el micro otra vez.';
 if(error==='no-speech')return 'No te he oído. Toca el micro y di, por ejemplo: «gasto, 20 euros, Mercadona».';
 return 'No se ha podido escuchar. Toca el micro otra vez y di: «gasto, 20 euros, Mercadona».';
}
async function pedirPermisoMicro(msg){
 try{
  if(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia){
   const stream=await navigator.mediaDevices.getUserMedia({audio:true});
   stream.getTracks().forEach(tr=>tr.stop());
  }
  return true;
 }catch(e){
  if(e&&(e.name==='NotAllowedError'||e.name==='SecurityError')){msg.textContent=errorVoz('not-allowed');return false}
  return true;
 }
}

/* ---- Poner a cero y órdenes de ahorro, con deshacer ---- */
let copiaAntesDeCero=null;
function guardarCopia(){copiaAntesDeCero={movimientos:JSON.parse(JSON.stringify(movimientos)),ahorros:JSON.parse(JSON.stringify(ahorros)),efectivo:efectivo};try{localStorage.setItem('cuentasclaras_copia_cero',JSON.stringify(copiaAntesDeCero))}catch(e){}}
function mostrarDeshacer(msg,texto){
 msg.innerHTML='✅ '+esc(texto)+' <button id="deshacer-cero" type="button">Deshacer</button>';
 const b=msg.querySelector('#deshacer-cero');
 if(b)b.onclick=()=>{
  let c=copiaAntesDeCero;
  if(!c){try{c=JSON.parse(localStorage.getItem('cuentasclaras_copia_cero')||'null')}catch(e){}}
  if(!c){msg.textContent='No hay nada que deshacer.';return}
  movimientos=c.movimientos||[];ahorros=c.ahorros||[];efectivo=c.efectivo||0;
  store.set('movimientos',movimientos);store.set('ahorros',ahorros);store.set('efectivo',efectivo);
  copiaAntesDeCero=null;try{localStorage.removeItem('cuentasclaras_copia_cero')}catch(e){}
  render();msg.textContent='↩️ Deshecho. Todo ha vuelto como estaba.';
  hablar('Deshecho. Todo ha vuelto como estaba.');
 };
}
function ponerACero(que,msg){
 const textos={todo:'todo: ingresos, gastos y ahorro',ingresos:'los ingresos y gastos',ahorro:'el ahorro'};
 if(!confirm('¿Seguro que quieres poner a cero '+textos[que]+'? Podrás deshacerlo después.'))return false;
 guardarCopia();
 if(que==='todo'||que==='ingresos'){movimientos=[];store.set('movimientos',movimientos)}
 if(que==='todo'||que==='ahorro'){ahorros=[];store.set('ahorros',ahorros)}
 render();
 const texto=que==='todo'?'Todo a cero. Puedes empezar de nuevo.':que==='ingresos'?'Ingresos y gastos a cero.':'Ahorro a cero.';
 mostrarDeshacer(msg,texto);hablar(texto);
 if(navigator.vibrate)navigator.vibrate(80);
 return true;
}
function cambiarAhorro(delta,msg,bancoBuscado){
 if(!ahorros.length&&delta<0){msg.textContent='No tienes ahorro apuntado todavía.';hablar('No tienes ahorro apuntado todavía.');return false}
 if(!ahorros.length&&delta>0){ahorros.push({id:uid(),ts:Date.now(),banco:bancoBuscado||'Trade Republic',cantidad:0})}
 guardarCopia();
 let restante=Math.abs(delta);
 let orden=[...ahorros].sort((a,b)=>b.cantidad-a.cantidad);
 const tr=ahorros.find(x=>/trade republic/i.test(x.banco));if(tr&&delta>0)orden=[tr];
 if(bancoBuscado){
  const m=ahorros.find(x=>x.banco.toLowerCase().includes(bancoBuscado.toLowerCase()));
  if(m)orden=[m];
 }
 if(delta<0){
  for(const x of orden){if(restante<=0)break;const quita=Math.min(x.cantidad,restante);x.cantidad=Math.round((x.cantidad-quita)*100)/100;restante-=quita}
 }else{
  orden[0].cantidad=Math.round((orden[0].cantidad+delta)*100)/100;
 }
 store.set('ahorros',ahorros);render();
 const texto=(delta<0?'Quitados ':'Añadidos ')+eur(Math.abs(delta))+(delta<0?' de ahorro. Ahorro total: ':' al ahorro. Ahorro total: ')+eur(totalAhorro())+'.';
 mostrarDeshacer(msg,texto);hablar(texto);
 return true;
}
function ordenDeVoz(texto){
 const t=texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const msg=$('#voice-msg');
 if(/\b(he cobrado|cobrada la nomina|cobrado la nomina|me han pagado la nomina|nomina cobrada)\b/.test(t)){
  const p=parseVoz(texto);
  const conceptoCobro=claveConcepto(p.concepto);
  if(conceptoCobro&&!/^(mi |la )?nomina$/.test(conceptoCobro)&&!/^(mi |el )?sueldo$/.test(conceptoCobro))return null;
  if(p.cantidad==null||!(p.cantidad>0)){msg.textContent='🎤 «'+texto+'» → no he pillado la cantidad. Di: «he cobrado 2500 euros».';hablar('No he pillado la cantidad. Di: he cobrado, y la cantidad.');return true}
  const mov=registrarCobro(p.cantidad,HOY);show('hoy');
  msg.innerHTML='💶 Cobrado '+eur(p.cantidad)+'. Tu mes empieza hoy, '+fechaCorta(HOY)+'. <button id="deshacer-voz" type="button">Deshacer</button>';
  const deshacer=$('#deshacer-voz');
  if(deshacer)deshacer.onclick=()=>{movimientos=movimientos.filter(m=>m.id!==mov.id);store.set('movimientos',movimientos);render();msg.textContent='↩️ Deshecho el cobro de '+eur(p.cantidad)+'.'};
  hablar('Cobrado '+eur(p.cantidad).replace('€','euros')+'. Tu mes empieza hoy.');
  if(navigator.vibrate)navigator.vibrate(60);
  return true;
 }
 if(/\bcero\b/.test(t)&&/(pon|poner|deja|borra|borrar|quita|quitar|empieza|empezar)/.test(t)){
  if(/(todo|todas|cuentas|aplicacion)/.test(t)){show('balance');return ponerACero('todo',$('#balance-msg'))}
  if(/ahorro/.test(t)){show('ahorro');return ponerACero('ahorro',$('#ahorro-voice-msg'))}
  if(/(ingreso|gasto|nomina|bbva)/.test(t)){show('hoy');return ponerACero('ingresos',msg)}
 }

 if(/(mueve|mueveme|mover|pasa|pasame|pasar|traslada|trasladar|transfiere|transferir|traspaso|traspasa|traspasame|traspasar|quita|quitame|quitar|saca|sacame|sacar|ingresa|ingresame|ingresar|ingreso|mete|meteme|meter|pon|ponme|poner|suma|sumame|sumar|resta|restame|restar|anade|añade|añademe|guarda|guardame|guardar)/.test(t)&&/ahorro/.test(t)&&/(ingreso|ingresos|cuenta|bbva|dia a dia|gastos)/.test(t)&&/(de|a|al|hacia|para|en)/.test(t)){
  const p=parseVoz(texto);
  if(p.cantidad==null||!(p.cantidad>0)){msg.textContent='🎤 «'+texto+'» → no he pillado la cantidad. Di: «mueve 100 euros de ingresos a ahorro».';hablar('No he pillado la cantidad.');return true}
  const aAhorro=/de (ingresos|ingreso|gastos) a/.test(t)||(/(a|al|hacia|para|en)\s+(el\s+|la\s+)?(ahorro|cuenta ahorro)/.test(t)&&!/de ahorro a/.test(t));
  guardarCopia();
  if(aAhorro){
   movimientos.push({id:uid(),ts:Date.now(),tipo:'gasto',concepto:'A ahorro',cantidad:p.cantidad,metodo:'Transferencia',fecha:HOY,categoria:'Bizum y transferencias'});
   store.set('movimientos',movimientos);
   if(!ahorros.length)ahorros.push({id:uid(),ts:Date.now(),banco:'Trade Republic',cantidad:0});
   const destino=ahorros.find(x=>/trade republic/i.test(x.banco))||ahorros[0];
   destino.cantidad=Math.round((destino.cantidad+p.cantidad)*100)/100;
  }else{
   if(!ahorros.length||totalAhorro()<p.cantidad){msg.textContent='No hay tanto en el ahorro para mover '+eur(p.cantidad)+'.';hablar('No hay tanto en el ahorro.');return true}
   let restante=p.cantidad;
   for(const x of [...ahorros].sort((a,b)=>b.cantidad-a.cantidad)){if(restante<=0)break;const q=Math.min(x.cantidad,restante);x.cantidad=Math.round((x.cantidad-q)*100)/100;restante-=q}
   movimientos.push({id:uid(),ts:Date.now(),tipo:'ingreso',concepto:'Desde ahorro',cantidad:p.cantidad,metodo:'Transferencia',fecha:HOY,categoria:'Ingresos'});
   store.set('movimientos',movimientos);
  }
  store.set('ahorros',ahorros);render();sonidoCaja();
  const texto2='Movidos '+eur(p.cantidad)+(aAhorro?' de ingresos a ahorro. Ahorro total: ':' de ahorro a ingresos. Ahorro total: ')+eur(totalAhorro())+'.';
  mostrarDeshacer(msg,texto2);hablar(texto2);
  return true;
 }

 if(/efectivo|bolsillo/.test(t)&&/(quita|quitame|quitar|resta|restame|restar|retira|retirar|saca|sacame|sacar|anade|añade|añademe|añadir|anadir|suma|sumame|sumar|mete|meteme|meter|ingreso|ingresa|ingresar|guarda|guardar|pon|ponme|poner|gasto|gasta|gastar|paga|pagar)/.test(t)){
  const p=parseVoz(texto);
  if(p.cantidad==null||!(p.cantidad>0)){msg.textContent='🎤 «'+texto+'» → no he pillado la cantidad. Di: «pon 100 de efectivo» o «quita 20 de efectivo».';hablar('No he pillado la cantidad.');return true}
  const negativo=/(quita|quitame|quitar|resta|restame|restar|retira|retirar|saca|sacame|sacar|gasto|gasta|gastar|paga|pagar)/.test(t);
  guardarCopia();
  efectivo=Math.round((efectivo+(negativo?-p.cantidad:p.cantidad))*100)/100;
  store.set('efectivo',efectivo);
  render();sonidoCaja();show('hoy');
  const texto2=(negativo?'Quitados ':'Puestos ')+eur(p.cantidad)+(negativo?' de efectivo. Te quedan ':' de efectivo. Llevas ')+eur(efectivo)+' en efectivo.';
  mostrarDeshacer(msg,texto2);hablar(texto2);
  return true;
 }
 if(/(quita|borra|elimina|deshaz)/.test(t)&&/(ultimo|último|ultima|última)/.test(t)){
  if(!movimientos.length){msg.textContent='No hay movimientos que quitar.';return true}
  guardarCopia();
  const ultimo=[...movimientos].sort((a,b)=>b.ts-a.ts)[0];
  movimientos=movimientos.filter(m=>m.id!==ultimo.id);store.set('movimientos',movimientos);render();
  mostrarDeshacer(msg,'Quitado el último: '+ultimo.concepto+' · '+eur(ultimo.cantidad)+'.');
  hablar('Quitado el último movimiento.');
  return true;
 }
 if(/ahorro/.test(t)&&/(quita|quitar|resta|restar|retira|retirar|saca|sacar|anade|añade|suma|sumar|mete|meter|ingreso|ingresa|ingresar|guarda|guardar|ahorra|ahorrar|pasa|pasar|mueve|mover|pon|ponme|deposita|depositar)/.test(t)){
  const p=parseVoz(texto);
  if(p.cantidad==null||!(p.cantidad>0)){msg.textContent='🎤 «'+texto+'» → no he pillado la cantidad. Di: «ingreso en ahorro, 100 euros» o «quita 50 euros de ahorro».';hablar('No he pillado la cantidad.');return true}
  const negativo=/(quita|quitar|resta|restar|retira|retirar|saca|sacar)/.test(t);
  let banco=ahorros.map(x=>x.banco).find(b=>t.includes(b.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')))||'';
  if(!banco&&/trade republic|treid republic|trade/.test(t))banco='Trade Republic';
  return cambiarAhorro(negativo?-p.cantidad:p.cantidad,msg,banco);
 }
 return null;
}

let pendienteVoz='',pendienteTimer=null,ultimaVoz='',ultimaVozTs=0;



function variosFijosDesdeVoz(texto){
 const msg=$('#voice-msg');
 const plural=texto.match(/^(gastos|ingresos)\s+fijos\s*(.*)$/i);
 const repetidos=(texto.match(/\b(gasto|ingreso)\s+fijo\b/gi)||[]).length;
 if(!plural&&repetidos<2)return null;
 let tipo=plural?(plural[1].toLowerCase()==='ingresos'?'ingreso':'gasto'):(/ingreso\s+fijo/i.test(texto)?'ingreso':'gasto');
 let resto=plural?plural[2]:texto;
 const mdGlobal=resto.match(/\bd[ií]a\s+(\d{1,2})\b/i);
 const diaGlobal=mdGlobal?parseInt(mdGlobal[1],10):1;
 resto=resto.replace(/\b(gasto|ingreso)\s+fijo\b/gi,'|').replace(/\bd[ií]a\s+\d{1,2}\b(\s+de cada mes)?/gi,'|').replace(/\bde cada mes\b/gi,'');
 const segmentos=resto.split('|').map(x=>x.trim()).filter(Boolean);
 const creados=[];
 segmentos.forEach(seg=>{
  // un segmento puede traer varios: concepto cantidad concepto cantidad
  const re=/([a-záéíóúñ][a-záéíóúñ\s]*?)\s+(\d+(?:[.,]\d+)?)\s*(?:euros?|€)?(?=\s+[a-záéíóúñ]|\s*$)/gi;
  let mm;let alguno=false;
  while((mm=re.exec(seg))!==null){
   const concepto=mm[1].replace(/\b(concepto|de|el|la)\b/gi,' ').replace(/\s+/g,' ').trim();
   const cantidad=parseFloat(mm[2].replace(',','.'));
   if(concepto&&cantidad>0){creados.push(anadirFijo(tipo,concepto.charAt(0).toUpperCase()+concepto.slice(1),cantidad,diaGlobal));alguno=true}
  }
  if(!alguno){
   const p=parseVoz(tipo+' '+seg);
   if(p.cantidad>0&&p.concepto)creados.push(anadirFijo(tipo,p.concepto,p.cantidad,diaGlobal));
  }
 });
 if(!creados.length){msg.textContent='🎤 Di los fijos así: «gastos fijos día 1 de cada mes, alquiler 600 euros, préstamo 200 euros».';return true}
 show('fijos');
 msg.textContent='🔁 '+creados.length+' fijos guardados para siempre, día '+diaGlobal+' de cada mes: '+creados.map(f=>f.concepto+' '+eur(f.cantidad)).join(' · ');
 hablar('Guardados '+creados.length+' fijos para siempre, día '+diaGlobal+' de cada mes.');
 return true;
}
function fijoDesdeVoz(texto){
 const varios=variosFijosDesdeVoz(texto);if(varios!==null)return varios;
 const msg=$('#voice-msg');
 let m=texto.match(/^(?:borra|borrar|quita|quitar|elimina)\s+(?:el\s+)?(?:gasto|ingreso)?\s*fijo\s+(.+)$/i);
 if(m){
  fijos=store.get('fijos',[]);
  const antes=fijos.length;
  fijos=fijos.filter(f=>!f.concepto.toLowerCase().includes(m[1].trim().toLowerCase()));
  store.set('fijos',fijos);render();show('fijos');
  msg.textContent=fijos.length<antes?'🗑️ Fijo borrado: '+m[1].trim():'No encuentro ese fijo.';
  return true;
 }
 if(/^(qué|que|cuáles|cuales)\s+(gastos\s+)?fijos/i.test(texto)||/lista.*fijos/i.test(texto)){
  fijos=store.get('fijos',[]);show('fijos');
  msg.textContent=fijos.length?'🔁 Tus fijos: '+fijos.map(f=>f.concepto+' '+eur(f.cantidad)+' día '+f.dia).join(' · '):'No tienes fijos todavía.';
  hablar(msg.textContent);return true;
 }
 m=texto.match(/^(gasto|ingreso)\s+fijo\s+(.+)$/i);
 if(!m)return null;
 const tipo=m[1].toLowerCase();
 let resto=m[2];
 const md=resto.match(/\bd[ií]a\s+(\d{1,2})\b/i);
 const dia=md?parseInt(md[1],10):1;
 resto=resto.replace(/\bd[ií]a\s+\d{1,2}\b.*$/i,'').replace(/\bde cada mes\b.*$/i,'');
 const p=parseVoz(tipo+' '+resto);
 if(!(p.cantidad>0)||!p.concepto){msg.textContent='🎤 Di el fijo completo: «gasto fijo alquiler 600 euros día 1».';return true}
 const concepto=p.concepto.replace(/^Fijo\s+/i,'');
 anadirFijo(tipo,concepto,p.cantidad,Math.min(31,Math.max(1,dia)));
 show('fijos');
 msg.textContent='🔁 Fijo guardado: '+concepto+' · '+(tipo==='ingreso'?'+':'−')+eur(p.cantidad)+' · día '+dia+' de cada mes. Se apuntará solo.';
 hablar('Fijo guardado. '+concepto+', '+eur(p.cantidad).replace('€','euros')+', día '+dia+' de cada mes.');
 return true;
}
function guardarVariosDesdeVoz(texto){
 const limpio=texto.replace(/^(añadir|anadir|añade|anade|apunta|apuntar|mete|varios|varias)\s+(varios\s+|varias\s+)?(gastos|ingresos)\s*/i,'');
 const partes=limpio.split(/(?=\b(?:gasto|gastos|ingreso|ingresos|ingresa)\s+(?:de\s+)?[\d])/i).map(x=>x.trim()).filter(Boolean);
 if(partes.length<2)return null;
 const parsed=partes.map(parseVoz).filter(p=>p.cantidad>0&&p.concepto);
 if(parsed.length<2)return null;
 const movs=parsed.map(p=>{
  const datos={tipo:p.tipo,concepto:p.concepto,cantidad:p.cantidad,metodo:p.metodo,fecha:HOY};
  datos.categoria=categoriaDe(datos);
  return {id:uid(),ts:Date.now(),...datos};
 });
 movimientos.push(...movs);store.set('movimientos',movimientos);limpiarForm();render();sonidoCaja();show('hoy');
 const msg=$('#voice-msg');
 const tHoy=totales(movimientos.filter(m=>m.fecha===HOY));
 msg.innerHTML='✅ Guardados '+movs.length+' de una vez:<br>'+movs.map(m=>(m.tipo==='gasto'?'−':'+')+eur(m.cantidad)+' · '+esc(m.concepto)).join('<br>')+'<br>Balance de hoy: '+(tHoy.bal>=0?'+':'−')+eur(Math.abs(tHoy.bal))+' <button id="deshacer-voz" type="button">Deshacer todos</button>';
 const deshacer=$('#deshacer-voz');
 if(deshacer)deshacer.onclick=()=>{
  const ids=new Set(movs.map(m=>m.id));
  movimientos=movimientos.filter(m=>!ids.has(m.id));store.set('movimientos',movimientos);render();
  msg.textContent='↩️ Deshechos los '+movs.length+' movimientos.';
 };
 if(navigator.vibrate)navigator.vibrate(60);
 hablar('Guardados '+movs.length+' movimientos de una vez.');
 return true;
}
function guardarDesdeVoz(textoOriginal){
 let texto=textoOriginal.trim().replace(/ __fin__$/,'');
 const esFin=/__fin__$/.test(textoOriginal.trim());
 const ahora=Date.now();
 if(texto.toLowerCase()===ultimaVoz&&ahora-ultimaVozTs<3000)return true;
 ultimaVoz=texto.toLowerCase();ultimaVozTs=ahora;
 if(pendienteVoz){texto=pendienteVoz+' '+texto;pendienteVoz='';clearTimeout(pendienteTimer)}
 const fijo=fijoDesdeVoz(texto);if(fijo!==null)return fijo;
 const varios=guardarVariosDesdeVoz(texto);if(varios!==null)return varios;
 const orden=ordenDeVoz(texto);if(orden!==null)return orden;
 const p=parseVoz(texto),msg=$('#voice-msg');
 show('hoy');
 if(p.cantidad==null||!(p.cantidad>0)||!p.concepto){
  // La frase puede llegar partida en dos trozos: esperamos el resto unos segundos
  if(!esFin&&!pendienteVoz&&texto.split(/\s+/).length<=8){
   pendienteVoz=texto;
   const msg2=$('#voice-msg');msg2.textContent='🎤 «'+texto+'»… sigue, te escucho.';
   clearTimeout(pendienteTimer);
   pendienteTimer=setTimeout(()=>{if(pendienteVoz){const t2=pendienteVoz;pendienteVoz='';guardarDesdeVoz(t2+' __fin__')}},6000);
   return true;
  }
  setTipo(p.tipo);
  if(p.concepto)$('#f-concepto').value=p.concepto;
  if(p.cantidad!=null)$('#f-cantidad').value=p.cantidad;
  if(p.metodo)$('#f-metodo').value=p.metodo;
  $('#f-fecha').value=HOY;
  const falta=p.cantidad==null?'la cantidad':'el concepto';
  msg.textContent='🎤 «'+texto+'» → no he pillado '+falta+', no lo he guardado. Dilo otra vez completo: «gasto, 20 euros, Mercadona».';
  hablar('No he pillado '+falta+'. Dilo otra vez completo.');
  return false;
 }
 const datos={tipo:p.tipo,concepto:p.concepto,cantidad:p.cantidad,metodo:p.metodo,fecha:HOY};
 datos.categoria=categoriaDe(datos);
 const mov={id:uid(),ts:Date.now(),...datos};
 movimientos.push(mov);store.set('movimientos',movimientos);limpiarForm();render();sonidoCaja();
 const tHoy=totales(movimientos.filter(m=>m.fecha===HOY));
 msg.innerHTML='✅ Guardado solo: '+(datos.tipo==='gasto'?'−':'+')+eur(datos.cantidad)+' · '+esc(datos.concepto)+(datos.metodo?' · '+esc(datos.metodo):'')+'<br>Balance de hoy: '+(tHoy.bal>=0?'+':'−')+eur(Math.abs(tHoy.bal))+' <button id="deshacer-voz" type="button">Deshacer</button>';
 const deshacer=$('#deshacer-voz');
 if(deshacer)deshacer.onclick=()=>{
  movimientos=movimientos.filter(m=>m.id!==mov.id);store.set('movimientos',movimientos);render();
  msg.textContent='↩️ Deshecho: '+datos.concepto+' · '+eur(datos.cantidad);
 };
 if(navigator.vibrate)navigator.vibrate(60);
 hablar('Guardado. '+(datos.tipo==='gasto'?'Gasto':'Ingreso')+' de '+eur(datos.cantidad).replace('€','euros')+', '+datos.concepto+'.');
 return true;
}
let escuchando=false,recActual=null,temporizadorSilencio=null;
function pararEscucha(mensaje){
 escuchando=false;clearTimeout(temporizadorSilencio);
 const btn=$('#mic-btn');btn.classList.remove('listening');btn.innerHTML='🎤';btn.setAttribute('aria-label','Dictar gasto o ingreso por voz');
 if(recActual){try{recActual.stop()}catch(e){}recActual=null}
 if(mensaje)$('#voice-msg').textContent=mensaje;
}
function armarSilencio(){
 clearTimeout(temporizadorSilencio);
 temporizadorSilencio=setTimeout(()=>pararEscucha('🎤 Micro apagado por silencio. Tócalo cuando quieras dictar otro gasto.'),30000);
}
$('#mic-btn').onclick=async()=>{
 const btn=$('#mic-btn'),msg=$('#voice-msg');
 if(escuchando){pararEscucha('🎤 Micro apagado. Lo dictado ya está guardado.');return}
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 show('hoy');
 if(!SR){msg.textContent='Este navegador no permite dictar por voz. Prueba con Chrome en el móvil, o escríbelo en el formulario.';return}
 if(!(await pedirPermisoMicro(msg)))return;
 escuchando=true;btn.classList.add('listening');btn.innerHTML='🔴';btn.setAttribute('aria-label','Parar de escuchar');
 msg.textContent='🔴 Escuchando… di «gasto, 20 euros, Mercadona». Se guarda solo, sin tocar nada. Toca el micro rojo para parar.';
 armarSilencio();
 const arrancar=()=>{
  if(!escuchando)return;
  const rec=new SR();recActual=rec;
  rec.lang='es-ES';rec.interimResults=true;rec.continuous=true;rec.maxAlternatives=3;
  rec.onresult=e=>{
   armarSilencio();
   for(let i=e.resultIndex;i<e.results.length;i++){
    let texto=e.results[i][0].transcript.trim();
    if(e.results[i].isFinal&&e.results[i].length>1){
     let mejor=null;
     for(let a=0;a<e.results[i].length;a++){
      const alt=e.results[i][a].transcript.trim();if(!alt)continue;
      const pp=parseVoz(alt);
      const puntos=(pp.cantidad>0?2:0)+(pp.concepto?2:0)+(/ingreso|gasto|bizum|nómina|cero|ahorro/.test(alt.toLowerCase())?1:0);
      if(!mejor||puntos>mejor.puntos)mejor={alt,puntos};
     }
     if(mejor)texto=mejor.alt;
    }
    if(!texto)continue;
    if(e.results[i].isFinal)guardarDesdeVoz(texto);
    else msg.textContent='🎤 '+texto+'…';
   }
  };
  rec.onerror=e=>{
   if(e.error==='not-allowed'||e.error==='service-not-allowed'||e.error==='audio-capture'){pararEscucha(errorVoz(e.error));return}
   if(e.error==='network')msg.textContent=errorVoz('network');
  };
  rec.onend=()=>{if(escuchando)setTimeout(arrancar,350)};
  try{rec.start()}catch(e){setTimeout(arrancar,600)}
 };
 arrancar();
};

/* ---- Gemini ---- */
const geminiKey={get:()=>localStorage.getItem('cuentasclaras_gkey')||'',set:v=>localStorage.setItem('cuentasclaras_gkey',v)};
if(geminiKey.get())$('#gemini-key').value='••••••••••••';
$('#save-gemini-key').onclick=()=>{
 const v=$('#gemini-key').value.trim();
 if(!/^(AIza[\w-]{20,}|AQ\.[\w-]{20,})$/.test(v)){alert('Esa clave no parece correcta.');return}
 geminiKey.set(v);$('#gemini-key').value='••••••••••••';alert('Clave guardada solo en este dispositivo.');
};

$('#analisis-sin-ia').onclick=()=>{renderAnalisis();$('#analisis-contenido').scrollIntoView({behavior:'smooth'})};
$('#analisis-con-ia').onclick=async()=>{
 const box=$('#analisis-ia');box.classList.remove('hidden');
 if(!geminiKey.get()){box.textContent='Primero pega y guarda tu clave de Gemini en la pestaña Gemini.';return}
 box.textContent='Analizando tus gastos…';
 const ini=inicioPeriodo();
 const lista=movimientos.filter(m=>m.fecha>=ini).sort((a,b)=>a.fecha.localeCompare(b.fecha));
 const t=totales(lista);
 const resumen=lista.map(m=>m.fecha+' '+(m.tipo==='gasto'?'-':'+')+m.cantidad+' € '+m.concepto+' ['+categoriaDe(m)+']').join('\n')||'Sin movimientos este mes.';
 const prompt='Eres un asesor claro y directo de cuentas de casa en España. Analiza estos gastos del mes y responde en español, concreto y sin rodeos: 1) dónde gasto más dinero, 2) dónde gasto menos, 3) dónde consideras que no debería gastar tanto y por qué, también por salud si aplica, por ejemplo tabaco o bares, 4) consejos prácticos para gastar menos con cantidades concretas de ahorro al mes y al año. No inventes movimientos que no estén en la lista.\nIngresos: '+t.ing+' €. Gastos: '+t.gas+' €. Balance: '+t.bal+' €. Ahorro en bancos: '+totalAhorro()+' €. Efectivo de bolsillo: '+efectivo+' €.\nMovimientos:\n'+resumen;
 try{
  const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':geminiKey.get()},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{temperature:0.4,maxOutputTokens:4096}})});
  if(!r.ok){let m='';try{const j=await r.json();m=j.error?.message||''}catch(e){}throw new Error(r.status===429?'Has llegado al límite gratuito de Gemini. Espera un poco.':'Error de Gemini ('+r.status+') '+(m||''))}
  const j=await r.json();
  box.textContent=(j.candidates?.[0]?.content?.parts||[]).map(p=>p.text||'').join('').trim()||'Gemini no ha devuelto texto. Inténtalo otra vez.';
 }catch(e){box.textContent=e.message||'No se pudo contactar con Gemini. Comprueba la conexión.'}
};
$$('.preset').forEach(b=>b.onclick=()=>{$('#ai-question').value=b.dataset.q});
$('#ask-ai').onclick=async()=>{
 const box=$('#ai-answer');
 if(!geminiKey.get()){alert('Primero pega y guarda tu clave de Gemini.');return}
 const q=$('#ai-question').value.trim();
 if(!q){alert('Escribe tu pregunta.');return}
 box.classList.remove('hidden');box.textContent='Pensando…';
 const y=mesRef.getFullYear(),prefijo=y+'-'+String(mesRef.getMonth()+1).padStart(2,'0');
 const lista=movimientos.filter(m=>m.fecha.startsWith(prefijo)).sort((a,b)=>a.fecha.localeCompare(b.fecha));
 const t=totales(lista);
 const resumen=lista.map(m=>`${m.fecha} ${m.tipo==='gasto'?'-':'+'}${m.cantidad} € ${m.concepto}${m.metodo?' ('+m.metodo+')':''}`).join('\n')||'Sin movimientos este mes.';
 const prompt=`Eres un ayudante claro y práctico para llevar las cuentas de casa en España. Responde en español, concreto, con los números que te doy. No inventes movimientos que no estén en la lista. Si falta información, dilo.
Mes: ${mesRef.toLocaleDateString('es-ES',{month:'long',year:'numeric'})}
Ingresos del mes: ${t.ing} €. Gastos del mes: ${t.gas} €. Balance: ${t.bal} €.
Movimientos:
${resumen}
Pregunta: ${q}`;
 try{
  const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':geminiKey.get()},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{temperature:0.4,maxOutputTokens:4096}})});
  if(!r.ok){let m='';try{const j=await r.json();m=j.error?.message||''}catch(e){}throw new Error(r.status===429?'Has llegado al límite gratuito de Gemini. Espera un poco.':'Error de Gemini ('+r.status+') '+(m||''))}
  const j=await r.json();
  box.textContent=(j.candidates?.[0]?.content?.parts||[]).map(p=>p.text||'').join('').trim()||'Gemini no ha devuelto texto. Inténtalo otra vez.';
 }catch(e){box.textContent=e.message||'No se pudo contactar con Gemini. Comprueba la conexión.'}
};

/* ---- Copia de seguridad ---- */
$('#export-data').onclick=()=>{
 const data={app:'cuentasclaras',version:1,exported:new Date().toISOString(),movimientos,ahorros};
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 a.download='cuentas-claras-copia.json';a.click();URL.revokeObjectURL(a.href);
};
$('#import-data').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{
  const data=JSON.parse(await f.text());
  if(data.app!=='cuentasclaras'||!Array.isArray(data.movimientos))throw new Error('formato');
  movimientos=data.movimientos;ahorros=Array.isArray(data.ahorros)?data.ahorros:[];store.set('movimientos',movimientos);store.set('ahorros',ahorros);render();alert('Copia importada.');
 }catch(err){alert('Ese archivo no es una copia válida de Cuentas claras.')}
};

/* Botón verde/rojo de actualización */
(async()=>{
 const btn=$('#update-btn');if(!btn)return;
 const setPending=()=>{btn.className='update pending';btn.textContent='● Hay cambios: pulsa para actualizar'};
 const setOk=()=>{btn.className='update ok';btn.textContent='● Actualizado · v53'};
 if(!('serviceWorker' in navigator)){setOk();btn.onclick=()=>location.reload();return}
 let reg;try{reg=await navigator.serviceWorker.register('sw.js')}catch(e){setOk();btn.onclick=()=>location.reload();return}
 const check=()=>{(reg.waiting||reg.installing)?setPending():setOk()};
 reg.addEventListener('updatefound',()=>{const w=reg.installing;if(w)w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)setPending()})});
 check();try{await reg.update();check()}catch(e){}
 btn.onclick=async()=>{btn.textContent='● Buscando cambios…';try{await reg.update()}catch(e){}
  if(reg.waiting){reg.waiting.postMessage({type:'SKIP_WAITING'});setTimeout(()=>location.reload(),350)}
  else if(reg.installing){setPending();setTimeout(()=>location.reload(),900)}
  else{setOk();location.reload()}};
 let refreshing=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!refreshing){refreshing=true;location.reload()}});
})();

render();
