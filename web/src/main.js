import '@fontsource-variable/dm-sans';
import '@fontsource-variable/fraunces';
import './style.css';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {escapeXML as esc} from './export3mf.js';
import {createLivePreview} from './live-preview.js';
import {loadProgress,saveProgress,validEntry} from './progress.js';
const icons={
 cat:'<circle cx="4" cy="9" r="2"/><circle cx="9" cy="5" r="2"/><circle cx="15" cy="5" r="2"/><circle cx="20" cy="9" r="2"/><path d="M5 17c0-3 5-7 7-7s7 4 7 7c0 5-5 2-7 2s-7 3-7-2z"/>',
 mouseBoy:'<circle cx="12" cy="13" r="7"/><circle cx="5" cy="5" r="3.5"/><circle cx="19" cy="5" r="3.5"/><path d="M12 20l-3-2v5l3-2 3 2v-5z"/>',
 paw:'<ellipse cx="6" cy="9" rx="2.5" ry="4"/><ellipse cx="11" cy="5" rx="2.5" ry="3.5"/><ellipse cx="17" cy="7" rx="2.5" ry="4"/><path d="M5 18c0-7 12-8 14-1s-7 5-8 4-6 2-6-3z"/>',
 mouse:'<circle cx="12" cy="15" r="7"/><circle cx="5" cy="6" r="4"/><circle cx="19" cy="6" r="4"/><path d="M12 6L8 2v7l4-3 4 3V2z"/>',
 sphere:'<circle cx="12" cy="14" r="8"/><path d="M10 6V3h4v3M7 16l10-5M9 11l6 5"/>',
 photo:'<circle cx="12" cy="14" r="8"/><path d="M10 6V3h4v3M6 16l4-4 3 3 2-2 3 3"/><circle cx="14" cy="10" r="1"/>',
 name:'<path d="M4 19L10 5h4l6 14M7 13h10M3 20h18"/>',
 star:'<path d="M12 2l2.7 6.5L22 9l-5.5 4.8 1.8 7.2-6.3-4-6.3 4 1.8-7.2L2 9l7.3-.5z"/>',
 check:'<path d="M5 12l4 4L20 5"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h10"/>',
 download:'<path d="M12 3v12m-5-5l5 5 5-5M4 16v5h16v-5"/>',
 leaf:'<path d="M20 3C9 1 2 9 5 16s16 5 15-13zM5 20L16 8"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
 layers:'<path d="M12 3L2 8l10 5 10-5-10-5zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 tree:'<path d="M12 2L6 9h3l-5 7h6v5h4v-5h6l-5-7h3z"/>',
};
const icon=(key,extra='')=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${icons[key]||icons.sphere}</svg>`;
icons.photoName=icons.photo;
const labels={sphere:'Esfera con nombre',photo:'Esfera con foto',photoName:'Esfera con foto y nombre',name:'Nombre solo',paw:'Patita de perro',mouse:'Ratoncita con moño',mouseBoy:'Ratoncito',cat:'Patita de gato'};
const framed=()=>mode!=='photo'&&mode!=='name';
const hasBow=()=>mode==='sphere'||mode==='mouse';
const colors=['#b75b4c','#729573','#c49a50','#6b899e','#a78498','#7f947d'];
const $=s=>document.querySelector(s);
const MAX_UNITS=100;
const touchLayout=()=>matchMedia('(pointer: coarse)').matches||innerWidth<=900;
const motion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
let previewReady=false;
let entries=[],result=null,activePlate=0,mode='sphere',editingId=null,editingSnapshot=null,requestId=0,ready=false,busy=true,debounce,sceneCleanup=null,view3D=false,downloadBusy=false,composerDesign=null,downloadedPlates=new Set();
let recoveredProgress={entries:[],draft:null};
try{recoveredProgress=loadProgress(localStorage,sessionStorage);entries=recoveredProgress.entries.map((e,i)=>({...e,color:colors[i%colors.length]}));}catch{}
function saveState(){persistDraft();}
function totalProducts(){return entries.reduce((n,e)=>n+e.quantity,0);}
function defaultDesign(model='sphere'){return {model,name:'',bow:true,left:false,right:false,nameAdjust:{scale:100,x:0,y:0},nameOnlyAdjust:{scale:100},bowAdjust:{scale:100,x:0,y:0},leftAdjust:{scale:100,x:0,y:0},rightAdjust:{scale:100,x:0,y:0}};}
$('#app').innerHTML=`
<header class="topbar"><div class="brand">${icon('sphere','class="brand-mark"')}<div><strong>Taller de Navidad</strong><small>HECHO PARA CREAR EN SERIE</small></div></div><div class="top-actions"><div class="connection"><span class="dot"></span>Todo se procesa en tu dispositivo</div><button id="save-order" title="Guardar una copia editable del pedido">Guardar<span class="desktop-label"> pedido</span></button><button id="load-order">Cargar<span class="desktop-label"> pedido</span></button></div></header>
<main class="main"><section class="intro"><div><div class="eyebrow">${icon('star','width="12" height="12"')} TU TEMPORADA MÁS CREATIVA</div><h1>Más regalos. Menos acomodos.</h1><p>Prepara tu pedido, nosotros organizamos las placas.<br>Esferas y nombres listos para llevar a tu Bambu Lab A1.</p></div><div class="season-stamp" aria-hidden="true">TALLER · NAVIDAD<b>✧</b>EDICIÓN A1</div></section>
<div id="global-error" role="alert"></div>
<div class="workspace"><div class="left-column"><section class="panel"><div class="panel-heading"><h2><span class="step-badge">1</span>Prepara tus piezas</h2><span class="pill">A tu medida</span></div><div class="composer-body"><div class="model-tabs" role="tablist" aria-label="Modelo">${Object.entries(labels).map(([key,label])=>`<button class="model-tab ${key===mode?'active':''}" role="tab" aria-selected="${key===mode}" data-model="${key}">${icon(key)}${label}</button>`).join('')}</div><form id="composer"><div id="model-fields"></div><div class="design-preview-heading"><span>Vista previa del diseño</span><button id="expand-design" type="button">Ampliar ↗</button></div><div id="design-preview" class="design-preview"><span>La vista previa aparecerá al escribir.</span></div><div class="input-pair"><div><label class="field-label" for="scale"><span id="scale-title">Tamaño</span> <span id="scale-label">100 %</span></label><div class="scale-controls"><button type="button" id="scale-minus" aria-label="Reducir tamaño un punto porcentual">−</button><input id="scale" type="range" min="25" max="150" value="100" aria-label="Tamaño proporcional"><button type="button" id="scale-plus" aria-label="Aumentar tamaño un punto porcentual">+</button></div></div><div><label class="field-label" for="quantity">Cantidad</label><div class="qty-control"><button type="button" id="qty-minus" aria-label="Reducir cantidad">−</button><input id="quantity" type="number" min="1" max="100" value="1" inputmode="numeric"><button type="button" id="qty-plus" aria-label="Aumentar cantidad">+</button></div></div></div><div id="scale-note" class="fine"></div><button type="submit" class="primary composer-submit" id="add-item">${icon('plus','width="15" height="15"')}<span>Añadir al pedido</span></button><button id="cancel-edit" type="button" class="text-button no-show" style="width:100%;font-size:11px">Cancelar edición</button></form></div></section>
<section class="panel"><div class="panel-heading order-header"><h2><span class="step-badge">2</span>Tu pedido</h2><button id="clear-order" class="text-button" style="font-size:10px" title="Vaciar el pedido">Vaciar</button></div><div id="order-list" class="order-list"></div><div class="order-footer"><span id="order-count">0 productos</span><span>Guardado en este navegador</span></div><button id="retire-downloaded" class="text-button no-show" style="width:100%;font-size:11px;border-top:1px solid #e3e8da;border-radius:0">Retirar placas descargadas y seguir</button></section></div>
<div class="right-column"><section class="panel plate-panel"><div class="panel-heading plate-title"><div><h2><span class="step-badge">3</span>Todo encuentra su lugar</h2><div class="subline">Bambu Lab A1 · 256 × 256 mm · PLA High Speed</div></div><div class="segmented" role="group" aria-label="Vista"><button id="view-top" class="active" aria-pressed="true">Planta</button><button id="view-3d" aria-pressed="false">3D</button></div></div><nav id="plate-tabs" class="plate-tabs" aria-label="Placas de producción"></nav><div class="canvas-wrap"><div class="plate-overline"><span id="plate-caption">TU PRÓXIMA PLACA EMPIEZA AQUÍ</span><span>256 mm</span></div><div id="viewport" class="plate-viewport"></div><div class="plate-bottomline"><span>← Frente de la impresora</span><span>6 mm de margen · 3 mm entre piezas</span></div><div id="busy-badge" class="canvas-busy"><span class="spin"></span><span id="busy-label">Abriendo el taller…</span></div></div>
<div class="capacity"><div><div class="capacity-head"><span>Ocupación de esta placa</span><strong id="occupancy">—</strong></div><div class="progress"><i id="occupancy-bar" style="width:0%"></i></div><div id="capacity-text" class="capacity-text">Añade los productos que quieras preparar.</div></div><div class="capacity-suggestions"><b id="suggestions-title">Aprovecha el espacio que queda</b><div id="suggestions" class="suggestions"><span class="fine">Las sugerencias aparecerán con tu pedido.</span></div></div></div>
<div id="validation-note" class="success-notice">${icon('check')}<span>Los modelos conservan su tamaño. Si algo no cabe, se crea otra placa.</span></div><div class="download-row"><button id="download-plate" class="primary" disabled>${icon('download')}Descargar placa</button><button id="download-all" class="secondary" disabled>${icon('layers')}Todas las placas</button></div></section>
<div class="production-tips"><div class="tip">${icon('layers')}<span>Una cola, varias placas</span><p>Tu pedido se distribuye sin amontonar ni reducir las piezas.</p></div><div class="tip">${icon('leaf')}<span>Menos material auxiliar</span><p>Un color, sin soportes ni torre de purga. Perfil de 0.20 mm.</p></div><div class="tip">${icon('lock')}<span>Tu taller es privado</span><p>Los nombres y pedidos se quedan en tu navegador.</p></div></div></div></div>
<footer class="footer"><span>Creado para llenar placas, no tu lista de pendientes. ✧</span><div><button id="help">Cómo imprimir</button> · <button id="credits">Modelos y fuente</button></div></footer></main>
<div id="mobile-jump" class="mobile-jump no-show"><span id="mobile-jump-count"></span><button id="jump-plates" class="primary">Ver placas ↓</button></div><dialog id="design-dialog" class="modal design-dialog"><div class="design-dialog-header"><h2>Tu diseño</h2><button type="button" data-close aria-label="Cerrar vista ampliada">Cerrar ×</button></div><div class="preview-zoom-controls" role="group" aria-label="Zoom del diseño"><button type="button" id="preview-zoom-out" aria-label="Alejar diseño">−</button><button type="button" id="preview-zoom-reset" aria-label="Restablecer zoom y posición">100 %</button><button type="button" id="preview-zoom-in" aria-label="Acercar diseño">+</button></div><p class="preview-gesture-hint">Pellizca para acercar o usa + y −. Con zoom, arrastra para mover.</p><div id="design-expanded" class="design-expanded" aria-label="Diseño ampliado; puedes acercar y mover con gestos"></div></dialog><dialog id="help-dialog" class="modal"><h2>Del taller a tu A1</h2><ol><li>Elige modelo, escribe uno o varios nombres y añade las cantidades.</li><li>La web genera las placas necesarias, con márgenes y separación entre piezas. El porcentaje indica el espacio reservado por sus huellas de seguridad.</li><li>Descarga una placa o un ZIP con todas. Cada archivo 3MF corresponde a una placa.</li><li>Abre el 3MF en Bambu Studio. Mantén la escala al 100 %, confirma A1, boquilla 0.4 mm, PLA High Speed y placa PEI texturizada. Pulsa <b>Laminar placa</b>; después podrás imprimir.</li></ol><p>No se genera G-code: las calibraciones y la conexión con la impresora se hacen desde Bambu Studio. El acomodo usa huellas rectangulares seguras; puede quedar espacio en huecos irregulares. El frente y la tapa de cada esfera con foto siempre van en la misma placa.</p><div class="modal-actions"><button class="primary" data-close>Entendido</button></div></dialog>
<dialog id="credits-dialog" class="modal"><h2>Hecho con cuidado</h2><p>Esfera con nombre: AVLR 3D STUDIO. Esfera con foto: Craftastic. Fuente Cream Cake Bold: Ef Studio. Los archivos se incluyen como recursos de este taller; sus licencias no se transfieren al código.</p><p>La fuente suministrada indica uso personal y requiere licencia para vender productos. Antes de publicar los recursos en un repositorio público, confirma los permisos de redistribución de los modelos y la fuente. Consulta los avisos incluidos en <code>public/models</code>.</p><p>El aro interior de la esfera con nombre mide 70 mm. Los nombres solos conservan sus proporciones y buscan un volumen geométrico similar, con máximos de 200 × 100 mm. Los gramos y tiempos reales se consultan tras laminar.</p><div class="modal-actions"><button class="primary" data-close>Cerrar</button></div></dialog>
<dialog id="remove-dialog" class="modal" aria-labelledby="remove-title"><h2 id="remove-title">¿Eliminar este diseño?</h2><p id="remove-message"></p><div class="modal-actions"><button id="remove-no" type="button" autofocus>No, conservar</button><button id="remove-yes" type="button" class="primary">Sí, eliminar</button></div></dialog><dialog id="bulk-dialog" class="modal"><h2>Un nombre por línea</h2><p>Añadiremos la cantidad elegida para cada nombre, con los ajustes actuales.</p><textarea id="bulk-names" placeholder="Mía\nLupita\nGuadalupe" aria-label="Lista de nombres"></textarea><div class="modal-actions"><button data-close>Cancelar</button><button id="bulk-add" class="primary">Añadir nombres</button></div></dialog><input id="order-file" type="file" accept="application/json,.json" hidden><div id="toast" class="toast no-show" role="status"></div>`;

let portraitChoice='', localPortrait='';
const samplePortrait=new URL('models/fotos-ejemplo.jpg',document.baseURI).href;

function photoPreviewFields(){
 return `<div class="photo-preview-fields">
   <label for="portrait-choice">Foto de vista previa</label>
   <select id="portrait-choice">
     <option value="">Sin foto</option><option value="girl">Ejemplo · Sofía</option>
     <option value="dog">Ejemplo · Bruno</option><option value="local">Mi foto</option>
   </select>
   <input id="portrait-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif" aria-label="Elegir una foto de tu dispositivo">
   <p class="fine">La imagen se usa en la vista previa. El 3MF incluye el marco y la tapa para colocar la foto física. El frente se imprime boca abajo.</p>
 </div>`;
}

function bindPhotoPreview(){
 const choice=$('#portrait-choice');
 choice.value=portraitChoice;
 choice.onchange=()=>{portraitChoice=choice.value;schedulePreview();};
 $('#portrait-file').onchange=event=>{
  const file=event.target.files[0];if(!file)return;
  if(!['image/jpeg','image/png','image/webp','image/avif'].includes(file.type))return toast('Elige una foto JPEG, PNG, WebP o AVIF.');
  const url=URL.createObjectURL(file), probe=new Image();
  probe.onload=()=>{
   if(localPortrait)URL.revokeObjectURL(localPortrait);
   localPortrait=url;portraitChoice='local';
   if($('#portrait-choice'))$('#portrait-choice').value='local';
   schedulePreview();
  };
  probe.onerror=()=>{URL.revokeObjectURL(url);toast('No se pudo abrir esta foto.');};
  probe.src=url;
 };
}

function renderFields(design=defaultDesign(mode)){
 composerDesign=structuredClone(design);
 $('#model-fields').innerHTML=mode==='photo'?`<div class="photo-note">${icon('photo')}<p><b>Un recuerdo, dos piezas.</b><br>Incluye el frente con argolla y la tapa trasera. Se acomodan juntos en la misma placa.</p></div>`:`<label class="field-label" for="name">${mode==='name'?'El nombre protagonista':(mode==='paw'||mode==='cat')?'Nombre de la patita':mode==='mouse'?'Nombre de la ratoncita':mode==='mouseBoy'?'Nombre del ratoncito':'Nombre de la esfera'}<button class="text-button" id="bulk-open" type="button" style="font-size:10px;min-height:25px;padding:0">Añadir lista</button></label><input id="name" type="text" maxlength="40" placeholder="Por ejemplo, Lupita" autocomplete="off" autocapitalize="words" enterkeyhint="done" value="${esc(design.name||'')}">${framed()?`${hasBow()?`<div class="check-row"><label><input id="bow" type="checkbox" ${design.bow!==false?'checked':''}>Moño</label>${mode==='sphere'?`<label><input id="left" type="checkbox" ${design.left?'checked':''}>Copo izq.</label><label><input id="right" type="checkbox" ${design.right?'checked':''}>Copo der.</label>`:''}</div>`:''}<details class="advanced"><summary>Ajuste fino de las piezas</summary><label class="field-label" for="adjust-part">Pieza</label><select id="adjust-part"><option value="nameAdjust">Nombre</option>${hasBow()?'<option value="bowAdjust">Moño</option>':''}${mode==='sphere'?'<option value="leftAdjust">Copo izquierdo</option><option value="rightAdjust">Copo derecho</option>':''}</select><div class="advanced-grid"><label for="name-x">Horizontal (mm)</label><div class="fine-stepper"><button type="button" data-fine="name-x" data-delta="-0.1" aria-label="Mover a la izquierda 0.1 milímetros">−</button><input id="name-x" type="number" min="-20" max="20" step="0.1" inputmode="decimal" value="${design.nameAdjust?.x||0}"><button type="button" data-fine="name-x" data-delta="0.1" aria-label="Mover a la derecha 0.1 milímetros">+</button></div><label for="name-y">Vertical (mm)</label><div class="fine-stepper"><button type="button" data-fine="name-y" data-delta="-0.1" aria-label="Mover hacia abajo 0.1 milímetros">−</button><input id="name-y" type="number" min="-20" max="20" step="0.1" inputmode="decimal" value="${design.nameAdjust?.y||0}"><button type="button" data-fine="name-y" data-delta="0.1" aria-label="Mover hacia arriba 0.1 milímetros">+</button></div></div></details>`:`<p class="helper">Argolla centrada para colgar.<br>Tamaño proporcional y consumo equilibrado.<br>Máximo 20 cm de ancho y 10 cm de alto, sin estirar las letras.</p>`}`;
 if(mode==='photoName'){
  $('#model-fields').insertAdjacentHTML('afterbegin',photoPreviewFields());
  bindPhotoPreview();
  $('#name-x').min=-12;$('#name-x').max=12;$('#name-y').min=-6;$('#name-y').max=3;
  $('#name-x').required=true;$('#name-y').required=true;
 }
 const scale=mode==='name'?design.nameOnlyAdjust?.scale:design.nameAdjust?.scale;$('#scale').value=scale||100;$('#scale').max=mode==='name'?100:150;$('#scale').closest('.input-pair').style.gridTemplateColumns=mode==='photo'?'1fr':'minmax(0,1fr) 148px';$('#scale').closest('.input-pair').firstElementChild.classList.toggle('no-show',mode==='photo');$('#scale-title').textContent=framed()?'Tamaño · Nombre':'Tamaño';$('#scale-note').textContent=mode==='photoName'?'Nombre en el borde inferior · abertura de 7 cm para la foto.':(mode==='paw'||mode==='cat')?'Nombre unido a los bordes de la patita. Zona de nombre de 7 cm.':(mode==='mouse'||mode==='mouseBoy')?'Nombre centrado y unido al aro de 7 cm de diámetro interior.':mode==='sphere'?'Aro interior fijo de 70 mm. El nombre se une automáticamente.':mode==='photo'?'Se conserva el tamaño original de la esfera con foto.':'100 % = tamaño equilibrado de este nombre. Puedes reducirlo.';updateScaleLabel();
 $('#adjust-part')?.addEventListener('change',()=>{const a=composerDesign[$('#adjust-part').value]||{};$('#scale').value=a.scale??100;$('#name-x').value=a.x??0;$('#name-y').value=a.y??0;persistDraft();$('#scale-title').textContent='Tamaño · '+$('#adjust-part').selectedOptions[0].textContent;updateScaleLabel();});
 document.querySelectorAll('[data-fine]').forEach(button=>button.onclick=()=>{const field=$('#'+button.dataset.fine);field.value=(Math.max(Number(field.min),Math.min(Number(field.max),Number(field.value)+Number(button.dataset.delta)))).toFixed(1);field.dispatchEvent(new Event('input',{bubbles:true}));});
 $('.advanced')?.addEventListener('toggle',persistDraft);
 $('#bulk-open')?.addEventListener('click',()=>$('#bulk-dialog').showModal());
 $('#name')?.addEventListener('input',()=>{if(editingId)liveEdit();schedulePreview();});for(const id of ['bow','left','right','name-x','name-y'])$('#'+id)?.addEventListener('input',()=>{captureAdjust();if(editingId)liveEdit();schedulePreview();});
 schedulePreview();
}
function updateScaleLabel(){$('#scale-label').textContent=`${$('#scale').value} %`;}
function captureAdjust(){if(!composerDesign)return;if(framed()){const key=$('#adjust-part')?.value||'nameAdjust';composerDesign[key]={scale:Number($('#scale').value),x:Number($('#name-x')?.value||0),y:Number($('#name-y')?.value||0)};}else if(mode==='name')composerDesign.nameOnlyAdjust={scale:Number($('#scale').value)};}
function designFromForm(){captureAdjust();const d=structuredClone(composerDesign||defaultDesign(mode));d.name=$('#name')?.value.trim()||'';if(framed()){d.bow=$('#bow')?.checked??true;d.left=$('#left')?.checked??false;d.right=$('#right')?.checked??false;}else if(mode==='name')d.nameOnlyAdjust={scale:Number($('#scale').value)};return d;}
function setMode(value,design){mode=value;document.querySelectorAll('[data-model]').forEach(b=>{const active=b.dataset.model===mode;b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;});renderFields(design);}
function stopEditing({revert=false}={}){if(revert&&editingSnapshot){const entry=entries.find(e=>e.id===editingId);if(entry){entry.design=structuredClone(editingSnapshot.design);entry.quantity=editingSnapshot.quantity;saveState();schedule();}}editingSnapshot=null;editingId=null;$('#add-item span').textContent='Añadir al pedido';$('#cancel-edit').classList.add('no-show');$('#quantity').value=1;$('#quantity').min=1;renderFields();}
function liveEdit(){const e=entries.find(x=>x.id===editingId);if(!e)return;e.design=designFromForm();saveState();schedule();}
function addEntry(design,quantity=1){if(mode!=='photo'&&!design.name)throw new Error('Escribe el nombre que quieres crear.');if(totalProducts()+quantity>MAX_UNITS)throw new Error('Prepara hasta 100 productos por pedido. Divide el resto en otro pedido.');entries.push({id:crypto.randomUUID(),design,quantity,color:colors[entries.length%colors.length]});}
function submit(){try{const d=designFromForm(),quantity=Number($('#quantity').value);if(editingId&&quantity===0){requestRemoval(editingId);return;}if(!Number.isInteger(quantity)||quantity<1||quantity>100)throw new Error('La cantidad debe ser de 1 a 100.');if(editingId){const entry=entries.find(e=>e.id===editingId);if(totalProducts()-entry.quantity+quantity>MAX_UNITS)throw new Error('Máximo 100 productos por pedido.');entry.design=d;entry.quantity=quantity;stopEditing();}else{addEntry(d,quantity);if($('#name')){$('#name').value='';schedulePreview();if(touchLayout())$('#name').blur();else $('#name').focus();}}saveState();renderOrder();schedule();}catch(error){toast(error.message);}}
function renderOrder(){const total=totalProducts();$('#order-count').textContent=`${total} ${total===1?'producto':'productos'} · ${entries.length} ${entries.length===1?'diseño':'diseños'}`;$('#order-list').innerHTML=entries.length?entries.map(e=>{const error=result?.errors.find(x=>x.id===e.id);const geometry=result?.geometries?.[`${e.id}:0`];const dimensions=geometry?`${(geometry.width/10).toFixed(2)} × ${(geometry.height/10).toFixed(2)} cm`:busy?'Calculando…':'';return `<div class="order-item"><div class="thumb" style="background:${e.color}15;color:${e.color}">${icon(e.design.model)}</div><div style="min-width:0"><button class="item-edit" data-edit="${esc(e.id)}" title="Editar este diseño" aria-label="Editar ${esc(e.design.model==='photo'?'esfera con foto':e.design.name||'diseño')}"><div class="order-name">${esc(e.design.model==='photo'?'Esfera con foto':e.design.name||'Sin nombre')}</div><div class="order-meta">${esc(e.design.model==='photo'?'Frente + tapa':labels[e.design.model])}${dimensions?' · '+dimensions:''}</div><span class="edit-hint">Editar diseño ↗</span></button>${error?`<div class="order-error">${esc(error.message)}</div>`:''}</div><div class="order-controls"><button data-less="${esc(e.id)}" aria-label="Quitar una unidad de ${esc(e.design.name||'esfera con foto')}">−</button><input class="order-quantity" type="number" min="0" max="100" step="1" inputmode="numeric" data-quantity="${esc(e.id)}" aria-label="Cantidad de ${esc(e.design.name||'esfera con foto')}" value="${e.quantity}"><button data-more="${esc(e.id)}" aria-label="Añadir una unidad de ${esc(e.design.name||'esfera con foto')}">+</button></div></div>`;}).join(''):`<div class="empty-list">Tus primeras piezas esperan aquí.<br>Elige un modelo y dale nombre a la Navidad.</div>`;}
const worker=new Worker(new URL('./engine.worker.js',import.meta.url),{type:'module'});
const modelUrls={models:new URL('models/models.json',document.baseURI).href,font:new URL('models/CreamCakeBold.otf',document.baseURI).href};
worker.postMessage({type:'init',urls:modelUrls});
const previewWorker=new Worker(new URL('./engine.worker.js',import.meta.url),{type:'module'});
const livePreview=createLivePreview({
 send:message=>previewWorker.postMessage(message),render:showDesignPreview,
 pending:value=>{const host=$('#design-preview');host.classList.toggle('updating',value);host.setAttribute('aria-busy',String(value));},
 fail:message=>{$('#design-preview').innerHTML=`<span class="preview-error">${esc(message)}</span>`;if($('#design-dialog').open)populateExpandedPreview();},
});
previewWorker.onmessage=({data})=>{if(data.type==='ready'){previewReady=true;schedulePreview();}else if(data.type==='error'&&data.source==='init'){previewWorker.onerror();}else if(data.type==='preview'||data.type==='error')livePreview.receive(data);};
previewWorker.onerror=()=>{previewReady=false;$('#design-preview').classList.remove('updating');$('#design-preview').setAttribute('aria-busy','false');$('#design-preview').innerHTML='<span class="preview-error">No se pudo actualizar la vista previa. Recarga la página.</span>';};
previewWorker.postMessage({type:'init',urls:modelUrls});
worker.onmessage=({data})=>{
 if(data.type==='ready'){ready=true;schedulePreview();if(entries.length)schedule();else{busy=false;updateBusy();renderResult();}}
 else if(data.type==='progress'){if(data.id===requestId)$('#busy-label').textContent=`Preparando diseño ${data.current} de ${data.total}…`;}
 else if(data.type==='order'){if(data.id!==requestId)return;result=data.result;busy=false;activePlate=Math.min(activePlate,Math.max(0,result.plates.length-1));updateBusy();renderOrder();renderResult();}
 else if(data.type==='download'){downloadBusy=false;download(data.binary,data.all?'Pedido_navideno_placas.zip':`Placa_${String(data.index+1).padStart(2,'0')}_A1.3mf`,data.all?'application/zip':'model/3mf');if(data.all)result.plates.forEach((_,i)=>downloadedPlates.add(i));else downloadedPlates.add(data.index);if(!data.all&&data.index<result.plates.length-1)activePlate=data.index+1;$('#retire-downloaded').classList.remove('no-show');renderResult();toast('Archivo preparado. Ábrelo y lamina la placa en Bambu Studio.');}
 else if(data.type==='error'){if(data.source==='init')ready=false;if(data.id&&data.id!==requestId&&data.id!=='download')return;busy=false;downloadBusy=false;updateBusy();showError(data.message);updateButtons();}
};
worker.onerror=()=>{busy=false;ready=false;updateBusy();showError('El motor 3D no pudo iniciarse. Recarga la página; si sigue ocurriendo, usa un navegador actualizado.');};
function schedule(){if(downloadedPlates.size)toast('El pedido cambió: vuelve a descargar las placas que necesites del nuevo acomodo.');downloadedPlates.clear();$('#retire-downloaded').classList.add('no-show');busy=true;updateBusy();renderOrder();clearTimeout(debounce);requestId++;const id=requestId;debounce=setTimeout(()=>{if(!ready)return;worker.postMessage({type:'order',id,entries:structuredClone(entries)});},250);}
function updateBusy(){$('#busy-badge').classList.toggle('no-show',!busy);$('#busy-label').textContent=ready?'Acomodando tu pedido…':'Abriendo el taller…';updateButtons();}
function updateButtons(){$('#mobile-jump').classList.toggle('no-show',!entries.length);$('#mobile-jump-count').textContent=`${totalProducts()} productos · ${busy?'calculando…':(result?.plates.length||0)+' placas'}`;const blocked=!ready||busy||downloadBusy||!result?.plates.length||!!result?.errors.length;$('#download-plate').disabled=blocked;$('#download-all').disabled=blocked;$('#add-item').disabled=!ready;}
function showError(message){$('#global-error').innerHTML=`<div class="error-banner"><span>${esc(message)}</span><button class="icon-button" id="dismiss-error" aria-label="Cerrar aviso">×</button></div>`;$('#dismiss-error').onclick=()=>$('#global-error').innerHTML='';}
function renderResult(){updateButtons();$('#global-error').innerHTML='';if(result?.errors.length)showError('Hay diseños pendientes: corrige los avisos del pedido para descargar placas completas.');const plates=result?.plates||[];$('#plate-tabs').innerHTML=plates.map((p,i)=>`<button class="plate-tab ${i===activePlate?'active':''}" data-plate="${i}" aria-current="${i===activePlate?'page':'false'}">${downloadedPlates.has(i)?'✓ ':''}Placa ${i+1}<small>${p.placements.length} piezas</small></button>`).join('');const plate=plates[activePlate];$('#plate-caption').textContent=plate?`PLACA ${activePlate+1} DE ${plates.length} · ${plate.placements.length} PIEZAS`:'TU PRÓXIMA PLACA EMPIEZA AQUÍ';const pct=plate?Math.round(plate.utilisation*100):0;$('#occupancy').textContent=plate?`${pct} %`:'—';$('#occupancy-bar').style.width=pct+'%';$('#capacity-text').textContent=plate?`${plates.length===1?'Todo el pedido cabe en esta placa.':`Pedido distribuido en ${plates.length} placas.`} Ocupación calculada con huellas de seguridad, no con material sólido.`:'Añade los productos que quieras preparar.';
 const suggestions=(result?.capacities[activePlate]||[]).filter(x=>x.count>0);$('#suggestions-title').textContent=plate?(suggestions.length?'Todavía cabe, por ejemplo…':'Esta placa ya está preparada'):'Aprovecha el espacio que queda';$('#suggestions').innerHTML=suggestions.length?suggestions.slice(0,3).map(x=>{const e=entries.find(e=>e.id===x.entryId);return `<button class="suggestion" data-fill="${esc(e.id)}" data-count="${Math.min(100-totalProducts(),x.count)}" ${totalProducts()>=100?'disabled':''}>+${Math.min(100-totalProducts(),x.count)} ${esc(e.design.model==='photo'?'esfera con foto':e.design.name)}</button>`;}).join(''):`<span class="fine">${plate?'Otra unidad de tus diseños necesitaría una nueva placa.':'Las sugerencias aparecerán con tu pedido.'}</span>`;
 $('#validation-note').innerHTML=`${icon('check')}<span>${result?.errors.length?'Hay diseños pendientes. La descarga se habilitará cuando todos sean válidos.':plate?'Acomodo validado: sin superposiciones, con márgenes y separación. Abre el 3MF y lamina antes de imprimir.':'Los modelos conservan su tamaño. Si algo no cabe, se crea otra placa.'}</span>`;drawPlate();}
function polygonPath(polygons){return (polygons||[]).map(p=>p.length?'M'+p.map(v=>v.map(n=>Number(n).toFixed(2)).join(',')).join('L')+'Z':'').join('');}
let storageWarningShown=false;
function persistDraft(design=designFromForm()){
 if(design instanceof Event)design=designFromForm();
 const draft={design,quantity:$('#quantity').value,part:$('#adjust-part')?.value,expanded:$('.advanced')?.open||false,editingId,editingSnapshot,bulkNames:$('#bulk-names').value};
 let saved=false;try{saved=saveProgress(localStorage,entries,draft);}catch{}
 if(!saved&&!storageWarningShown){storageWarningShown=true;toast('No se pudo guardar automáticamente en este navegador. Usa Guardar para descargar una copia del pedido.');}
}
function schedulePreview(){const design=designFromForm();persistDraft(design);if(!previewReady)return;if(mode!=='photo'&&!design.name){livePreview.schedule(null);$('#design-preview').innerHTML='<span>La vista previa aparecerá al escribir.</span>';if($('#design-dialog').open)populateExpandedPreview();return;}livePreview.schedule(design);}
function showPhotoNamePreview(front){
 const [bedX,cy]=front.photoCenter, cx=-bedX, radius=35;
 const image=portraitChoice==='local' ? localPortrait : portraitChoice ? samplePortrait : '';
 const sample=image===samplePortrait;
 const imageX=cx-radius-(sample&&portraitChoice==='dog'?70:0);
 const picture=image?`<defs><clipPath id="portrait-window"><circle cx="${cx}" cy="${-cy}" r="${radius}"/></clipPath></defs>
  <image href="${esc(image)}" x="${imageX}" y="${-cy-radius}" width="${sample?140:70}" height="70" preserveAspectRatio="xMidYMid slice" clip-path="url(#portrait-window)"/>`:'';
 return `<svg viewBox="${-front.width/2-6} ${-front.height/2-6} ${front.width+12} ${front.height+12}" role="img" aria-label="Vista previa de la esfera con foto y nombre">
  <path transform="scale(1 -1)" d="${polygonPath(front.footprint.map(ring=>ring.map(([x,y])=>[-x,y])))}" fill="${image?'#efeadc':'#8a9e7c'}" stroke="${image?'#aaa38c':'none'}" stroke-width=".25" fill-rule="evenodd"/>${picture}
 </svg><span>${(front.width/10).toFixed(2)} × ${(front.height/10).toFixed(2)} cm · Frente + tapa</span>`;
}

function showDesignPreview(units){
 if(mode==='photoName'){
  $('#design-preview').innerHTML=showPhotoNamePreview(units[0]);
  if($('#design-dialog').open)populateExpandedPreview();
  return;
 }
 const host=$('#design-preview');host.classList.remove('updating');const width=units.reduce((n,u)=>n+u.width+6,0)-6,height=Math.max(...units.map(u=>u.height));let x=-width/2;const paths=units.map(u=>{const result=`<g transform="translate(${x+u.width/2} 0)">${(u.previewParts||[u.footprint]).map(ps=>`<path d="${polygonPath(ps)}" fill="#8a9e7c" fill-rule="evenodd"/>`).join('')}</g>`;x+=u.width+6;return result;}).join('');host.innerHTML=`<svg viewBox="${-width/2-5} ${-height/2-5} ${width+10} ${height+10}" role="img" aria-label="Vista previa del diseño"><g transform="scale(1 -1)">${paths}</g></svg><span>${units.length>1?units.length+' piezas · ':''}${(width/10).toFixed(2)} × ${(height/10).toFixed(2)} cm${mode==='photo'?' · juego completo':''}</span>`;if($('#design-dialog').open)populateExpandedPreview();}
let previewZoom=1,previewPan={x:0,y:0},previewGesture=null;const previewPointers=new Map();
function populateExpandedPreview(){const source=$('#design-preview');$('#design-expanded').innerHTML='<div class="preview-zoom-art">'+source.innerHTML.replaceAll('portrait-window','portrait-window-expanded')+'</div>';applyPreviewZoom();}
function applyPreviewZoom(){const art=$('#design-expanded .preview-zoom-art');if(art)art.style.transform=`translate(${previewPan.x}px,${previewPan.y}px) scale(${previewZoom})`;$('#preview-zoom-reset').textContent=Math.round(previewZoom*100)+' %';$('#preview-zoom-out').disabled=previewZoom<=1;$('#preview-zoom-in').disabled=previewZoom>=5;}
function setPreviewZoom(value){previewZoom=Math.min(5,Math.max(1,value));if(previewZoom===1)previewPan={x:0,y:0};applyPreviewZoom();}
function resetPreviewZoom(){previewZoom=1;previewPan={x:0,y:0};previewPointers.clear();previewGesture=null;applyPreviewZoom();}
function previewPointerDown(event){if(event.button!==0&&event.pointerType==='mouse')return;const host=$('#design-expanded');host.setPointerCapture(event.pointerId);previewPointers.set(event.pointerId,{x:event.clientX,y:event.clientY});startPreviewGesture();}
function startPreviewGesture(){const ps=[...previewPointers.values()];previewGesture={zoom:previewZoom,pan:{...previewPan},points:ps.map(p=>({...p})),distance:ps.length>1?Math.hypot(ps[1].x-ps[0].x,ps[1].y-ps[0].y):0};}
function previewPointerMove(event){if(!previewPointers.has(event.pointerId)||!previewGesture)return;previewPointers.set(event.pointerId,{x:event.clientX,y:event.clientY});const ps=[...previewPointers.values()],g=previewGesture;if(ps.length>1&&g.points.length>1){const distance=Math.hypot(ps[1].x-ps[0].x,ps[1].y-ps[0].y);previewZoom=Math.max(1,Math.min(5,g.zoom*distance/Math.max(1,g.distance)));previewPan={x:g.pan.x+(ps[0].x+ps[1].x-g.points[0].x-g.points[1].x)/2,y:g.pan.y+(ps[0].y+ps[1].y-g.points[0].y-g.points[1].y)/2};}else if(ps.length===1&&previewZoom>1){previewPan={x:g.pan.x+ps[0].x-g.points[0].x,y:g.pan.y+ps[0].y-g.points[0].y};}if(previewZoom===1)previewPan={x:0,y:0};applyPreviewZoom();}
function previewPointerUp(event){previewPointers.delete(event.pointerId);startPreviewGesture();}
function drawPlate(){sceneCleanup?.();sceneCleanup=null;const host=$('#viewport');host.innerHTML='';const plate=result?.plates[activePlate];if(view3D&&plate){draw3D(host,plate);return;}
 const size=256;let paths='';if(plate)for(const p of plate.placements){const u=result.geometries[p.meshKey];const meshPaths=`<path d="${polygonPath(u.footprint)}" fill="${p.color||'#8ca177'}" fill-rule="evenodd"/>`;
 paths+=`<g transform="translate(${p.x+p.width/2} ${p.y+p.height/2}) rotate(${p.rotation})">${meshPaths}</g><rect x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}" fill="none" stroke="${p.color||'#8ca177'}" stroke-opacity=".4" stroke-width=".4" stroke-dasharray="1.4 1.4"/>`;}
 host.innerHTML=`<svg viewBox="-10 -10 276 276" role="img" aria-label="${plate?`Distribución de la placa ${activePlate+1}, ${plate.placements.length} piezas`:'Placa A1 vacía'}"><defs><pattern id="bed-grid" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M16 0H0V16" fill="none" stroke="#d7dece" stroke-width=".45"/></pattern></defs><rect width="256" height="256" rx="4" fill="#f7f8f1" stroke="#b5c4a6" stroke-width="1"/><rect x="0" y="0" width="256" height="256" fill="url(#bed-grid)" rx="4"/><g transform="translate(0 256) scale(1 -1)"><rect x="0" y="0" width="256" height="4" fill="#d6dec9"/><rect x="6" y="6" width="244" height="244" fill="none" stroke="#a6b797" stroke-width=".5" stroke-dasharray="2 2"/>${paths}</g><text x="8" y="-4" fill="#8c9b7b" font-family="monospace" font-size="4.5">BAMBU LAB A1</text><text x="209" y="265" fill="#9da88e" font-family="monospace" font-size="4.5">256 × 256 mm</text></svg>${!plate?`<div class="view-overlay"><div class="canvas-empty">${icon('tree')}Aquí se acomoda la magia.<br>Añade tus primeros productos para empezar.</div></div>`:''}`;
}
function draw3D(host,plate){try{const scene=new THREE.Scene();scene.background=new THREE.Color('#edf0e7');const camera=new THREE.PerspectiveCamera(38,1,1,1500);camera.up.set(0,0,1);camera.position.set(128,-200,430);const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,2));host.appendChild(renderer.domElement);const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(128,128,0);controls.enableDamping=true;controls.enabled=!touchLayout();renderer.domElement.style.touchAction=controls.enabled?'none':'pan-y';controls.minDistance=150;controls.maxDistance=800;scene.add(new THREE.HemisphereLight(0xffffff,0x69806a,2.6));const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(50,-150,300);scene.add(light);const bed=new THREE.Mesh(new THREE.BoxGeometry(256,256,.9),new THREE.MeshStandardMaterial({color:'#cbd6be',roughness:1}));bed.position.set(128,128,-1);scene.add(bed);
 for(const p of plate.placements){const group=new THREE.Group();group.position.set(p.x+p.width/2,p.y+p.height/2,0);group.rotation.z=p.rotation*Math.PI/180;const u=result.geometries[p.meshKey];for(const part of u.parts){const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(part.vertices.flat(),3));geometry.setIndex(part.faces.flat());geometry.computeVertexNormals();const material=new THREE.MeshStandardMaterial({color:p.color||'#8ca177',roughness:.8,metalness:.04});group.add(new THREE.Mesh(geometry,material));}scene.add(group);}
 const resize=()=>{const w=host.clientWidth,h=host.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();};const interaction=document.createElement('div');interaction.className='scene-touch-controls';interaction.innerHTML='<button type="button" class="scene-toggle"></button><button type="button" class="scene-reset" aria-label="Restablecer vista 3D">Centrar</button>';host.appendChild(interaction);
 const toggle=interaction.querySelector('.scene-toggle');const updateInteraction=()=>{toggle.textContent=controls.enabled?'Terminar giro':'Girar / acercar';toggle.setAttribute('aria-pressed',String(controls.enabled));renderer.domElement.style.touchAction=controls.enabled?'none':'pan-y';};toggle.onclick=()=>{controls.enabled=!controls.enabled;updateInteraction();};interaction.querySelector('.scene-reset').onclick=()=>{camera.position.set(128,-200,430);controls.target.set(128,128,0);controls.update();};updateInteraction();
 const ro=new ResizeObserver(resize);ro.observe(host);resize();let raf;const animate=()=>{raf=requestAnimationFrame(animate);controls.update();renderer.render(scene,camera);};animate();sceneCleanup=()=>{cancelAnimationFrame(raf);ro.disconnect();controls.dispose();scene.traverse(o=>{o.geometry?.dispose();if(o.material)Array.isArray(o.material)?o.material.forEach(m=>m.dispose()):o.material.dispose();});renderer.dispose();renderer.forceContextLoss();};}catch{view3D=false;$('#view-3d').classList.remove('active');$('#view-top').classList.add('active');drawPlate();toast('La vista 3D no está disponible en este dispositivo. La vista en planta sigue funcionando.');}}
function download(data,name,type){const blob=new Blob([data],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
let toastTimer;function toast(message,undo=null){clearTimeout(toastTimer);const host=$('#toast');host.innerHTML='<span>'+esc(message)+'</span>';if(undo){const button=document.createElement('button');button.type='button';button.textContent='Deshacer';button.onclick=()=>{host.classList.add('no-show');undo();};host.appendChild(button);}host.classList.remove('no-show');toastTimer=setTimeout(()=>host.classList.add('no-show'),undo?10000:5000);}
function requestDownload(all=false){if(busy||downloadBusy||!result?.plates.length)return;downloadBusy=true;updateButtons();worker.postMessage({type:'export',id:'download',all,index:activePlate});}

// Keep inputs stable while results arrive; the composer is never rebuilt during
// typing. Only editing an existing item triggers recalculation as it changes.
document.querySelectorAll('[data-model]').forEach(b=>b.addEventListener('click',()=>{if(editingId)stopEditing();setMode(b.dataset.model);}));
$('#composer').addEventListener('submit',e=>{e.preventDefault();submit();});$('#composer').addEventListener('keydown',event=>{if(event.key==='Enter'&&touchLayout()&&event.target.matches('input')){event.preventDefault();event.target.blur();}});$('#cancel-edit').onclick=()=>stopEditing({revert:true});
$('#scale').oninput=()=>{updateScaleLabel();captureAdjust();if(editingId)liveEdit();schedulePreview();};
$('#qty-minus').onclick=()=>{if(editingId&&Number($('#quantity').value)<=1){requestRemoval(editingId);return;}$('#quantity').value=Math.max(1,Number($('#quantity').value)-1);schedulePreview();};$('#qty-plus').onclick=()=>{$('#quantity').value=Math.min(100,Number($('#quantity').value)+1);schedulePreview();};
for(const [id,delta] of [['scale-minus',-1],['scale-plus',1]])$('#'+id).onclick=()=>{const field=$('#scale');field.value=Math.max(Number(field.min),Math.min(Number(field.max),Number(field.value)+delta));field.dispatchEvent(new Event('input',{bubbles:true}));};
$('#quantity').addEventListener('input',()=>{if(editingId&&$('#quantity').value!==''&&Number($('#quantity').value)===0){requestRemoval(editingId);return;}schedulePreview();});
const modelTabs=[...document.querySelectorAll('[data-model]')];for(const [index,button] of modelTabs.entries())button.addEventListener('keydown',event=>{let next;if(event.key==='ArrowRight')next=(index+1)%modelTabs.length;if(event.key==='ArrowLeft')next=(index+modelTabs.length-1)%modelTabs.length;if(event.key==='Home')next=0;if(event.key==='End')next=modelTabs.length-1;if(next!==undefined){event.preventDefault();modelTabs[next].click();modelTabs[next].focus();}});
let removalId=null;
function requestRemoval(id){
 const item=entries.find(e=>e.id===id);if(!item||removalId)return;
 removalId=id;
 if(editingId===id){$('#quantity').value=item.quantity;persistDraft();}
 const title=item.design.model==='photo'?'la esfera con foto':`«${item.design.name}»`;
 $('#remove-message').textContent=`¿Estás seguro de que deseas eliminar ${title} del pedido? Los demás diseños se conservarán.`;
 $('#remove-dialog').showModal();
}
function cancelRemoval(){removalId=null;$('#remove-dialog').close();renderOrder();}
$('#remove-no').onclick=cancelRemoval;
$('#remove-dialog').addEventListener('cancel',event=>{event.preventDefault();cancelRemoval();});
$('#remove-yes').onclick=()=>{
 const id=removalId,item=entries.find(e=>e.id===id);removalId=null;$('#remove-dialog').close();if(!item)return;
 const removed={entry:structuredClone(item),index:entries.indexOf(item)};
 entries=entries.filter(e=>e.id!==id);if(editingId===id)stopEditing();saveState();renderOrder();schedule();
 toast('Diseño eliminado del pedido.',()=>{
  if(totalProducts()+removed.entry.quantity>MAX_UNITS)return toast('No queda espacio en el pedido para recuperar este diseño.');
  if(!entries.some(e=>e.id===id))entries.splice(removed.index,0,removed.entry);
  saveState();renderOrder();schedule();
 });
};
function setOrderQuantity(id,quantity){
 const item=entries.find(e=>e.id===id);if(!item)return;
 if(!Number.isInteger(quantity)||quantity<0||quantity>100){renderOrder();return toast('La cantidad debe ser de 0 a 100.');}
 if(quantity===0){requestRemoval(id);return;}
 if(totalProducts()-item.quantity+quantity>MAX_UNITS){renderOrder();return toast('Máximo 100 productos por pedido.');}
 item.quantity=quantity;if(editingId===id)$('#quantity').value=quantity;saveState();renderOrder();schedule();
}
$('#order-list').addEventListener('input',event=>{if(event.target.matches('[data-quantity]')&&event.target.value!==''&&Number(event.target.value)===0)requestRemoval(event.target.dataset.quantity);});
$('#order-list').addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.matches('[data-quantity]')){event.preventDefault();if(event.target.value!=='')setOrderQuantity(event.target.dataset.quantity,Number(event.target.value));}});
$('#order-list').addEventListener('change',event=>{if(event.target.matches('[data-quantity]')){if(event.target.value===''){renderOrder();return;}setOrderQuantity(event.target.dataset.quantity,Number(event.target.value));}});
$('#order-list').onclick=e=>{const b=e.target.closest('button');if(!b)return;const id=b.dataset.more||b.dataset.less||b.dataset.edit;const item=entries.find(x=>x.id===id);if(!item)return;if(b.dataset.edit){if(editingId===id)return;if(editingId)stopEditing();editingId=id;editingSnapshot=structuredClone(item);setMode(item.design.model,item.design);$('#quantity').value=item.quantity;$('#quantity').min=0;$('#add-item span').textContent='Guardar cambios';$('#cancel-edit').classList.remove('no-show');persistDraft();$('#composer').scrollIntoView({behavior:motion(),block:'start'});if(!touchLayout())$('#name')?.focus();return;}if(b.dataset.more){setOrderQuantity(id,item.quantity+1);}else setOrderQuantity(id,item.quantity-1);};
$('#plate-tabs').onclick=e=>{const b=e.target.closest('[data-plate]');if(b){activePlate=Number(b.dataset.plate);renderResult();}};
$('#suggestions').onclick=e=>{const b=e.target.closest('[data-fill]');if(!b)return;const entry=entries.find(x=>x.id===b.dataset.fill);if(entry){entry.quantity+=Number(b.dataset.count);saveState();schedule();}};
$('#view-top').onclick=()=>{view3D=false;$('#view-top').classList.add('active');$('#view-3d').classList.remove('active');$('#view-top').setAttribute('aria-pressed','true');$('#view-3d').setAttribute('aria-pressed','false');drawPlate();};$('#view-3d').onclick=()=>{view3D=true;$('#view-3d').classList.add('active');$('#view-top').classList.remove('active');$('#view-3d').setAttribute('aria-pressed','true');$('#view-top').setAttribute('aria-pressed','false');drawPlate();};
$('#download-plate').onclick=()=>requestDownload(false);$('#download-all').onclick=()=>requestDownload(true);
$('#retire-downloaded').onclick=()=>{if(!result||!downloadedPlates.size)return;const groups=new Map();for(const i of downloadedPlates)for(const p of result.plates[i].placements){const key=p.groupId;if(!groups.has(key))groups.set(key,p.entryId);}for(const entryId of groups.values()){const entry=entries.find(e=>e.id===entryId);if(entry)entry.quantity--;}entries=entries.filter(e=>e.quantity>0);downloadedPlates.clear();$('#retire-downloaded').classList.add('no-show');stopEditing();saveState();renderOrder();schedule();toast('Placas descargadas retiradas. Seguimos con lo pendiente.');};
$('#clear-order').onclick=()=>{if(!entries.length)return;if(!confirm('¿Vaciar este pedido? Puedes guardar una copia antes.'))return;entries=[];stopEditing();saveState();schedule();};
$('#bulk-add').onclick=()=>{const names=$('#bulk-names').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);const q=Number($('#quantity').value);try{if(!names.length)throw new Error('Escribe al menos un nombre.');if(!Number.isInteger(q)||q<1||totalProducts()+names.length*q>100)throw new Error('El pedido admite hasta 100 productos.');const d=designFromForm();for(const name of names){if(name.length>40)throw new Error('Cada nombre admite hasta 40 caracteres.');}for(const name of names)addEntry({...structuredClone(d),name},q);saveState();renderOrder();schedule();$('#bulk-dialog').close();$('#bulk-names').value='';persistDraft();}catch(error){toast(error.message);}};
$('#save-order').onclick=()=>download(JSON.stringify({version:1,entries},null,2),'Pedido_navideno.json','application/json');$('#load-order').onclick=()=>$('#order-file').click();$('#order-file').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>2_000_000)throw new Error('El archivo de pedido es demasiado grande.');const value=JSON.parse(await file.text());if(value.version!==1||!Array.isArray(value.entries)||!value.entries.every(validEntry)||value.entries.reduce((n,x)=>n+x.quantity,0)>100||new Set(value.entries.map(x=>x.id)).size!==value.entries.length)throw new Error('Este archivo no es un pedido válido del taller.');entries=value.entries.map((e,i)=>({...e,color:colors[i%colors.length]}));stopEditing();saveState();renderOrder();schedule();toast('Pedido cargado.');}catch(error){toast(error.message);}e.target.value='';};
$('#jump-plates').onclick=()=>$('.plate-panel').scrollIntoView({behavior:motion(),block:'start'});
$('#expand-design').onclick=()=>{resetPreviewZoom();populateExpandedPreview();$('#design-dialog').showModal();};
$('#preview-zoom-in').onclick=()=>setPreviewZoom(previewZoom*1.25);$('#preview-zoom-out').onclick=()=>setPreviewZoom(previewZoom/1.25);$('#preview-zoom-reset').onclick=resetPreviewZoom;
const previewSurface=$('#design-expanded');previewSurface.addEventListener('pointerdown',previewPointerDown);previewSurface.addEventListener('pointermove',previewPointerMove);previewSurface.addEventListener('pointerup',previewPointerUp);previewSurface.addEventListener('pointercancel',previewPointerUp);
previewSurface.addEventListener('wheel',event=>{if(event.ctrlKey||event.metaKey){event.preventDefault();setPreviewZoom(previewZoom*(event.deltaY<0?1.1:1/1.1));}},{passive:false});
$('#design-dialog').addEventListener('close',()=>{previewPointers.clear();previewGesture=null;});
$('#help').onclick=()=>$('#help-dialog').showModal();$('#credits').onclick=()=>$('#credits-dialog').showModal();document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
function updateKeyboardState(){const active=document.activeElement;const textEntry=active?.matches('input:not([type=range]):not([type=checkbox]),textarea,select');const keyboard=touchLayout()&&textEntry&&window.visualViewport&&(innerHeight-visualViewport.height>140);document.body.classList.toggle('keyboard-open',!!keyboard);}
window.visualViewport?.addEventListener('resize',updateKeyboardState);document.addEventListener('focusin',updateKeyboardState);document.addEventListener('focusout',()=>setTimeout(updateKeyboardState,100));
for(const id of ['order-count','capacity-text']){$('#'+id).setAttribute('aria-live','polite');$('#'+id).setAttribute('aria-atomic','true');}
const recoveredDraft=recoveredProgress.draft;
if(recoveredDraft){
 editingId=recoveredDraft.editingId||null;editingSnapshot=recoveredDraft.editingSnapshot||null;
 setMode(recoveredDraft.design.model,recoveredDraft.design);
 $('#quantity').value=Math.max(1,Math.min(100,Math.trunc(Number(recoveredDraft.quantity)||1)));
 if(recoveredDraft.part&&$('#adjust-part')&&[...$('#adjust-part').options].some(o=>o.value===recoveredDraft.part)){$('#adjust-part').value=recoveredDraft.part;$('#adjust-part').dispatchEvent(new Event('change'));}
 if($('.advanced'))$('.advanced').open=!!recoveredDraft.expanded;
 $('#bulk-names').value=typeof recoveredDraft.bulkNames==='string'?recoveredDraft.bulkNames:'';
 if(editingId){$('#quantity').min=0;$('#add-item span').textContent='Guardar cambios';$('#cancel-edit').classList.remove('no-show');}
 persistDraft();
}else renderFields();
$('#bulk-names').addEventListener('input',()=>persistDraft());
renderOrder();drawPlate();updateButtons();
