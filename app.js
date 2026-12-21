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
let editandoAhorro=null;
let tipo='gasto', editando=null;
const hoy=new Date();
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const HOY=iso(hoy);
let semanaRef=new Date(hoy), mesRef=new Date(hoy.getFullYear(),hoy.getMonth(),1);

$('#fecha-hoy').textContent=hoy.toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
$('#f-fecha').value=HOY;

function show(view){
 ['gastos','hoy','semana','mes','ahorro','gemini'].forEach(v=>$('#view-'+v).classList.toggle('hidden',v!==view));
 $$('.tabs button').forEach(b=>b.classList.toggle('on',b.dataset.view===view));
 window.scrollTo({top:0,behavior:'smooth'});
 render();
}
$$('.tabs button').forEach(b=>b.onclick=()=>show(b.dataset.view));

function totales(lista){
 const ing=lista.filter(m=>m.tipo==='ingreso').reduce((a,m)=>a+m.cantidad,0);
 const gas=lista.filter(m=>m.tipo==='gasto').reduce((a,m)=>a+m.cantidad,0);
 return{ing,gas,bal:ing-gas};
}
function htmlTotales(t){
 return `<div class="total"><small>Ingresos</small><b class="pos">+${eur(t.ing)}</b></div>
 <div class="total"><small>Gastos</small><b class="neg">−${eur(t.gas)}</b></div>
 <div class="total"><small>Balance</small><b class="${t.bal>=0?'pos':'neg'}">${t.bal>=0?'+':'−'}${eur(Math.abs(t.bal))}</b></div>`;
}
function htmlMov(m){
 return `<div class="mov"><div><div class="concepto">${esc(m.concepto)}</div>
 <div class="detalle">${m.metodo?esc(m.metodo)+' · ':''}${m.tipo==='gasto'?'Gasto':'Ingreso'}</div></div>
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
function balanceMesActual(){
 const prefijo=hoy.getFullYear()+'-'+String(hoy.getMonth()+1).padStart(2,'0');
 return totales(movimientos.filter(m=>m.fecha.startsWith(prefijo)));
}
function renderBalanceMes(){
 const t=balanceMesActual(), ah=totalAhorro();
 $('#balance-mes').innerHTML=`<small>Balance de ${hoy.toLocaleDateString('es-ES',{month:'long'})} · lo que te queda</small>
 <div class="grande ${t.bal>=0?'pos':'neg'}">${t.bal>=0?'+':'−'}${eur(Math.abs(t.bal))}</div>
 <div class="detalle">Ingresos +${eur(t.ing)} · Gastos −${eur(t.gas)}</div>
 <div class="detalle">Ahorro en bancos: <strong>${eur(ah)}</strong> · Total general: <strong>${eur(t.bal+ah)}</strong></div>`;
}
function renderAhorro(){
 const t=balanceMesActual(), ah=totalAhorro();
 $('#balance-ahorro').innerHTML=`<small>Ahorro total en bancos</small>
 <div class="grande pos">${eur(ah)}</div>
 <div class="detalle">Balance del mes: ${t.bal>=0?'+':'−'}${eur(Math.abs(t.bal))} · Total general (mes + ahorro): <strong>${eur(t.bal+ah)}</strong></div>`;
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
function limpiarAhorroForm(){
 editandoAhorro=null;$('#a-banco').value='';$('#a-cantidad').value='';
 $('#ahorro-form-titulo').textContent='Añadir banco o cuenta';
 $('#ahorro-guardar').textContent='Guardar';
 $('#ahorro-cancelar').classList.add('hidden');
}
$('#ahorro-cancelar').onclick=limpiarAhorroForm;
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
$('#ahorro-mic').onclick=()=>{
 const btn=$('#ahorro-mic'),msg=$('#ahorro-voice-msg');
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR){msg.textContent='Este navegador no permite dictar por voz. Prueba con Chrome en el móvil, o escríbelo.';return}
 const rec=new SR();rec.lang='es-ES';rec.interimResults=false;rec.maxAlternatives=1;
 btn.textContent='🎤 Escuchando… di el banco y la cantidad';
 rec.onresult=e=>{
  const texto=e.results[0][0].transcript;
  const p=parseVozAhorro(texto);
  if(p.banco)$('#a-banco').value=p.banco;
  if(p.cantidad!=null)$('#a-cantidad').value=p.cantidad;
  msg.textContent='🎤 «'+texto+'» → revísalo y toca Guardar.';
 };
 rec.onerror=e=>{msg.textContent=e.error==='not-allowed'?'Sin permiso de micrófono: actívalo para esta aplicación si quieres dictar.':'No se ha podido escuchar. Inténtalo otra vez.'};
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
 if(periodoGastos==='mes')return[f=>f.startsWith(y+'-'+String(mo+1).padStart(2,'0')),'este mes'];
 if(periodoGastos==='mespasado'){const d=new Date(y,mo-1,1);const p=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');return[f=>f.startsWith(p),'el mes pasado']}
 if(periodoGastos==='semana'){const ini=lunesDe(HOY);const fin=sumaDias(ini,6);return[f=>f>=ini&&f<=fin,'esta semana']}
 return[()=>true,'en total'];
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
  $('#categoria-detalle').innerHTML=ms.map(m=>`<div class="mov"><div><div class="concepto">${esc(m.concepto)}</div><div class="detalle">${fechaLarga(m.fecha)}${m.metodo?' · '+esc(m.metodo):''}</div></div><span class="cantidad gasto">−${eur(m.cantidad)}</span></div>`).join('');
  $('#categoria-detalle-card').scrollIntoView({behavior:'smooth'});
 });
}
document.querySelectorAll('.periodo').forEach(b=>b.onclick=()=>{
 periodoGastos=b.dataset.periodo;
 document.querySelectorAll('.periodo').forEach(x=>x.classList.toggle('on-gasto',x===b));
 $('#categoria-detalle-card').classList.add('hidden');
 renderGastos();
});
function render(){
 movimientos=store.get('movimientos',[]);
 ahorros=store.get('ahorros',[]);
 renderBalanceMes();
 renderDia(HOY,$('#lista-hoy'),$('#totales-hoy'));
 renderSemana();renderMes();renderAhorro();renderGastos();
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
  movimientos.push({id:uid(),ts:Date.now(),...datos});
 }
 store.set('movimientos',movimientos);
 $('#voice-msg').textContent='✅ Guardado: '+(datos.tipo==='gasto'?'−':'+')+eur(datos.cantidad)+' · '+concepto;
 limpiarForm();render();
};

/* ---- Voz: dictar gasto o ingreso ---- */
const NUM_WORDS={cero:0,un:1,uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,dieciséis:16,dieciseis:16,diecisiete:17,dieciocho:18,diecinueve:19,veinte:20,veintiuno:21,veintidós:22,veintidos:22,veintitrés:23,veintitres:23,veinticuatro:24,veinticinco:25,veintiséis:26,veintiseis:26,veintisiete:27,veintiocho:28,veintinueve:29,treinta:30,cuarenta:40,cincuenta:50,sesenta:60,setenta:70,ochenta:80,noventa:90,cien:100,ciento:100,doscientos:200,trescientos:300,cuatrocientos:400,quinientos:500,mil:1000};
function parseVoz(texto){
 const t=' '+texto.toLowerCase().normalize('NFC').replace(/(\d),(\d)/g,'$1PUNTO$2').replace(/[.,;]/g,' ').replace(/PUNTO/g,'.')+' ';
 const out={tipo:'gasto',metodo:'',cantidad:null,concepto:''};
 if(/\b(ingreso|ingresado|cobrado|cobro|me han pagado|nómina|nomina|sueldo|pensión|pension)\b/.test(t)&&!/\bgasto\b/.test(t))out.tipo='ingreso';
 if(/\bbizum\b/.test(t))out.metodo='Bizum';
 else if(/\btransferencia\b/.test(t))out.metodo='Transferencia';
 else if(/\btarjeta\b/.test(t))out.metodo='Tarjeta';
 else if(/\befectivo\b/.test(t))out.metodo='Efectivo';
 else if(/\bdomiciliado\b/.test(t))out.metodo='Domiciliado';
 const numRe=/(\d+(?:\.\d+)?(?:\s*(?:con|y)\s*\d+)?|[a-záéíóúñ]+(?:\s+(?:y\s+)?[a-záéíóúñ]+)*)\s*(?:euros?|€)/;
 const m=t.match(numRe);
 let resto=t;
 if(m){
  const parte=m[1].trim();
  const digitos=parte.match(/\d+(?:\.\d+)?/g);
  if(digitos){
   out.cantidad=digitos[0].includes('.')?parseFloat(digitos[0]):parseFloat(digitos[0]+(digitos[1]?'.'+digitos[1].padEnd(2,'0').slice(0,2):''));
  }else{
   const palabras=parte.split(/\s+y\s+|\s+/).filter(Boolean);
   let total=0,ok=false;
   for(const p of palabras)if(p in NUM_WORDS){total+=NUM_WORDS[p];ok=true}
   if(ok)out.cantidad=total;
  }
  resto=t.replace(m[0],' ');
 }
 resto=resto
  .replace(/\b(gasto|gastado|ingreso|ingresado|he pagado|pagado|he cobrado|cobrado|apunta|apúntame|añade|mete|pon|bizum|transferencia|tarjeta|efectivo|domiciliado|euros?|de|en|por|con|un|una)\b/g,' ')
  .replace(/\s+/g,' ').trim();
 out.concepto=resto?resto.charAt(0).toUpperCase()+resto.slice(1):'';
 return out;
}
$('#mic-btn').onclick=()=>{
 const btn=$('#mic-btn'),msg=$('#voice-msg');
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR){show('hoy');msg.textContent='Este navegador no permite dictar por voz. Prueba con Chrome en el móvil, o escríbelo en el formulario.';return}
 const rec=new SR();rec.lang='es-ES';rec.interimResults=false;rec.maxAlternatives=1;
 btn.classList.add('listening');btn.innerHTML='🎤';
 rec.onresult=e=>{
  const texto=e.results[0][0].transcript;
  const p=parseVoz(texto);
  show('hoy');setTipo(p.tipo);
  if(p.concepto)$('#f-concepto').value=p.concepto;
  if(p.cantidad!=null)$('#f-cantidad').value=p.cantidad;
  if(p.metodo)$('#f-metodo').value=p.metodo;
  $('#f-fecha').value=HOY;
  msg.textContent='🎤 «'+texto+'» → revísalo y toca Guardar.';
  $('#form-card').scrollIntoView({behavior:'smooth'});
 };
 rec.onerror=e=>{show('hoy');msg.textContent=e.error==='not-allowed'?'Sin permiso de micrófono: actívalo para esta aplicación si quieres dictar.':'No se ha podido escuchar. Inténtalo otra vez.'};
 rec.onend=()=>{btn.classList.remove('listening');btn.innerHTML='🎤'};
 try{rec.start()}catch(e){msg.textContent='No se ha podido abrir el micrófono.'}
};

/* ---- Gemini ---- */
const geminiKey={get:()=>localStorage.getItem('cuentasclaras_gkey')||'',set:v=>localStorage.setItem('cuentasclaras_gkey',v)};
if(geminiKey.get())$('#gemini-key').value='••••••••••••';
$('#save-gemini-key').onclick=()=>{
 const v=$('#gemini-key').value.trim();
 if(!/^(AIza[\w-]{20,}|AQ\.[\w-]{20,})$/.test(v)){alert('Esa clave no parece correcta.');return}
 geminiKey.set(v);$('#gemini-key').value='••••••••••••';alert('Clave guardada solo en este dispositivo.');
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
 const setOk=()=>{btn.className='update ok';btn.textContent='● Actualizado'};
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
