/* Preview UI — no access to v1 except existence check. */
'use strict';
const V=Vuon,$=id=>document.getElementById(id),K=V.KEY,TASKS=V.TASKS,COLORS=V.COLORS,BLOOM=V.BLOOM,M=.55,PREVIOUS=K+'_before_import';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Number(n.toFixed(2)),today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)},age=d=>(Date.parse(today())-Date.parse(d))/864e5;
const labelQ=q=>q===null?'Chưa phân loại':'Hạng '+(Math.floor(q/3)+1)+' · '+COLORS[q%3];
const clamp=(x,min,max)=>Math.max(min,Math.min(x,max));
const tags=['Sinh trưởng','Bệnh','Thuốc','Bán hàng','Khác'];
let S=V.fresh(),raw=null,locked='',busy=false,history=[],future=[],selected=new Set(),cur=0,filter='all',multi=false,lasso=false,preview=null,stagedImport=null,activeSheet=null,toastTimer=0,z=1,baseW=300,gesture=null,pointers=new Map(),raf=0,snapStep=0;
const pots=()=>V.active(S);
const chosen=()=>pots().filter(p=>selected.has(p.id));
const visible=()=>pots().filter(p=>filter==='all'||(filter==='loose'?p.group===null:p.group===filter));
const groupName=u=>u==='*'?'Cả vườn':u==='loose'?'Chậu lẻ':u==='selected'?'Chậu đang chọn':S.groups.find(g=>g.u===u)?.name||S.legacy.find(g=>g.u===u)?.name||'Nguồn cũ '+u;
const potLabel=p=>p.name||p.code||S.t[p.k].n;
const norm=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'d').toLowerCase().replace(/[,;]/g,' ').replace(/\s+/g,' ').trim();
const potLocation=p=>fmt(p.x)+'; '+fmt(p.y)+' m';
let findLimit=50;
function renderFind(){
 const query=norm($('findQuery').value);
 const rows=pots().filter(p=>[p.name,p.code,p.variety,S.t[p.k].n,p.id,groupName(p.group??'loose'),potLocation(p),BLOOM[p.bloom]].some(value=>norm(value).includes(query)));
 $('findCount').textContent=rows.length+' chậu'+(rows.length>findLimit?' · Hiện '+findLimit+' kết quả đầu':'')+' · Tìm toàn vườn, kể cả đang lọc.';
 const list=$('findResults');list.replaceChildren();
 if(!rows.length)list.textContent='Không tìm thấy chậu. Thử tên, giống, mã hoặc tọa độ khác.';
 for(const p of rows.slice(0,findLimit)){list.append(rowItem('<b>'+esc(potLabel(p))+'</b> · '+esc(p.variety||'Chưa rõ giống')+'<br>'+esc([p.code&&'Mã '+p.code,potLocation(p),groupName(p.group??'loose'),BLOOM[p.bloom]].filter(Boolean).join(' · ')),'Định vị',()=>locatePot(p.id)))}
 $('findMore').hidden=rows.length<=findLimit;
}
function locatePot(id){
 const p=pots().find(p=>p.id===id);if(!p)return;
 if(!visible().some(q=>q.id===id))filter='all';
 closeSheets();preview=null;lasso=false;multi=false;selected=new Set([id]);computeBaseW();
 z=clamp(Math.max(z,36*(S.W+2*M)/(baseW*2*V.radius(S,p))),1,32);refresh();
 requestAnimationFrame(()=>{const b=box.getBoundingClientRect(),c=map.getScreenCTM();if(c){const q=new DOMPoint(p.x,p.y).matrixTransform(c);box.scrollLeft+=q.x-(b.left+b.width/2);box.scrollTop+=q.y-(b.top+b.height/2);queueDraw()}});
 toast('Đã định vị '+potLabel(p));
}
$('findQuery').oninput=()=>{findLimit=50;renderFind()};
$('findMore').onclick=()=>{findLimit+=50;renderFind()};
const groupMembers=u=>u==='*'?pots():u==='selected'?chosen():pots().filter(p=>u==='loose'?p.group===null:p.group===u);
function notice(){
 const el=$('notice');let msg=locked;
 if(!msg&&raw===null){try{if(localStorage.getItem('chauhoa')!==null)msg='Có dữ liệu v1. V2 không tự đọc/chuyển. Xuất file sao lưu từ v1 để nhập thử.'}catch{}}
 if(!msg&&V.reconcile(S).rows.some(g=>g.warning))msg='Số liệu nguồn cũ cần đối soát. Xem Thống kê.';
 el.textContent=msg;el.hidden=!msg;el.onclick=()=>openSheet('sheetBackup','openBackup');
}
function toast(msg){$('toastText').textContent=msg;$('toastBtn').hidden=!history.length;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').hidden=true},4500)}
function read(){
 try{raw=localStorage.getItem(K);S=raw===null?V.fresh():V.validate(JSON.parse(raw));locked=''}
 catch(e){S=V.fresh();locked='Kho thử không đọc được. Không ghi đè; tải bản thô trước khi khôi phục. '+e.message}
}
read();
function reloadState(){
 const before=raw;read();if(raw!==before){selected.clear();history=[];future=[];preview=null;gesture=null;closeSheets();toast('Kho thử vừa thay đổi ở tab khác. Đã tải lại.');refresh()}
}
async function saveState(candidate,{kind='normal',allowLocked=false,checkpoint=false}={}){
 if(busy){toast('Đang lưu, chờ một chút.');return false}if(locked&&!allowLocked){toast(locked);return false}
 busy=true;
 const task=()=>{
  if(localStorage.getItem(K)!==raw)throw Error('Xung đột tab: kho thử đã thay đổi. Tải lại trước khi thao tác.');
  const prev=V.clone(S),next=V.clone(candidate);next.revision=prev.revision+1;V.validate(next);
  const serialized=JSON.stringify(next);
  // Keep exact bytes of the live snapshot, and roll back the checkpoint if replacing live data fails.
  let oldCheckpoint=null,wroteCheckpoint=false;
  try{
   if(checkpoint&&raw!==null){oldCheckpoint=localStorage.getItem(PREVIOUS);localStorage.setItem(PREVIOUS,raw);wroteCheckpoint=true;if(localStorage.getItem(PREVIOUS)!==raw)throw Error('Không xác minh được bản trước khi nhập.');}
   localStorage.setItem(K,serialized);
   if(localStorage.getItem(K)!==serialized)throw Error('Kho vừa bị chỉnh ở tab khác; tải lại.');
  }catch(e){
   if(wroteCheckpoint&&localStorage.getItem(K)===raw&&localStorage.getItem(PREVIOUS)===raw){
    try{if(oldCheckpoint===null)localStorage.removeItem(PREVIOUS);else localStorage.setItem(PREVIOUS,oldCheckpoint)}catch{throw Error('Không thay được kho chính. Bản hiện tại vẫn còn; kiểm tra lại bản dự phòng trước khi thử.')}
   }
   throw e;
  }
  raw=serialized;S=next;locked='';
  if(kind==='undo'){history.pop();future.push(prev)}
  else if(kind==='redo'){future.pop();history.push(prev)}
  else{history.push(prev);future=[]}
  if(history.length>30)history.shift();if(future.length>30)future.shift();
  return true;
 };
 try{const ok=navigator.locks?.request?await navigator.locks.request(K,{mode:'exclusive'},task):task();
  selected=new Set([...selected].filter(id=>pots().some(p=>p.id===id)));
  refresh();return ok;
 }catch(e){toast('Không lưu: '+e.message);$('codeMsg').textContent='Không lưu: '+e.message;return false}
 finally{busy=false;notice()}
}
async function mutate(fn,changed=null){
 const n=V.clone(S);try{fn(n);if(changed){const why=V.geometryCheck(S,n,changed);if(why)throw Error(why)}return await saveState(n)}catch(e){toast(e.message);return false}
}
async function undo(){if(history.length)await saveState(history.at(-1),{kind:'undo'})}
async function redo(){if(future.length)await saveState(future.at(-1),{kind:'redo'})}
function fillOptions(el,list,keep=true){const old=keep?el.value:null;el.innerHTML=list.map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('');if(list.some(x=>String(x[0])===old))el.value=old}
function places(includeSelection=false){const a=[['*','Cả vườn']];if(includeSelection&&chosen().length)a.push(['selected','Đã chọn '+chosen().length+' chậu']);a.push(...S.groups.filter(g=>!g.archived).map(g=>[g.u,g.name]));if(pots().some(p=>p.group===null))a.push(['loose','Chậu lẻ']);return a}
function computeBaseW(){const b=$('box');baseW=Math.min(Math.max(80,b.clientWidth-16),Math.max(80,b.clientHeight-16)*(S.W+2*M)/(S.H+2*M))}
function size(){computeBaseW();const map=$('map'),w=z*baseW;map.style.width=w+'px';map.style.height=(w*(S.H+2*M)/(S.W+2*M))+'px';map.setAttribute('viewBox',[-M,-M,S.W+2*M,S.H+2*M].join(' '))}
const ppm=()=>baseW*z/(S.W+2*M);
function world(x,y){const c=$('map').getScreenCTM();if(!c)return [S.W/2,S.H/2];const a=new DOMPoint(x,y).matrixTransform(c.inverse());return[a.x,a.y]}
function center(){const b=$('box').getBoundingClientRect();return world(b.left+b.width/2,b.top+b.height/2)}
function visibleRect(){const b=$('box').getBoundingClientRect();return [...world(b.left,b.top),...world(b.right,b.bottom)]}
function svgPot(p,{ghost=false,bad=false}={}){
 const r=V.radius(S,p),t=S.t[p.k],pick=selected.has(p.id),data=ghost?'':' data-id="'+esc(p.id)+'"';
 return '<circle'+data+' cx="'+p.x+'" cy="'+p.y+'" r="'+r+'" fill="'+esc(ghost?(bad?'#b3261e':'#14804a'):t.c)+'" fill-opacity="'+(ghost?.42:1)+'" stroke="'+(pick&&!ghost?'#111':'var(--fg)')+'" stroke-width="'+Math.min(r*.5,(pick?3:1)/ppm())+'"'+(pick&&!ghost?' stroke-dasharray="'+(3/ppm())+' '+(2/ppm())+'"':'')+'><title>'+esc((pick?'Đã chọn · ':'')+t.n+' '+labelQ(p.q))+'</title></circle>';
}
function draw(){
 size();const m=$('map'),ratio=ppm(),vis=visibleRect(),stride=Math.max(1,Math.ceil(Math.max(S.W,S.H)/100)),font=Math.min(.45,Math.max(.12,12/ratio));
 let h='<rect x="0" y="0" width="'+S.W+'" height="'+S.H+'" fill="var(--land)" stroke="var(--line-strong)" stroke-width="'+1.5/ratio+'"/>';
 for(let x=0;x<=S.W;x+=stride)h+='<path d="M'+x+' 0V'+S.H+'" stroke="var(--line)" stroke-width="'+.7/ratio+'"/><text x="'+x+'" y="-.1" font-size="'+font+'" fill="var(--muted)" text-anchor="middle">'+x+'</text>';
 for(let y=0;y<=S.H;y+=stride)h+='<path d="M0 '+y+'H'+S.W+'" stroke="var(--line)" stroke-width="'+.7/ratio+'"/><text x="-.1" y="'+(y+font*.2)+'" font-size="'+font+'" fill="var(--muted)" text-anchor="end">'+y+'</text>';
 for(const p of visible()){const r=V.radius(S,p);if(p.x+r<vis[0]||p.y+r<vis[1]||p.x-r>vis[2]||p.y-r>vis[3])continue;h+=svgPot(p)}
 h+='<g id="overlay" pointer-events="none"></g>';m.innerHTML=h;drawOverlay();
}
function queueDraw(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw()})}
function checkGhost(kind,list){
 const n={...S,p:kind==='move'?S.p.map(p=>list.find(q=>q.id===p.id)||p):S.p.concat(list)};
 return V.geometryCheck(S,n,list.map(p=>p.id));
}
function drawOverlay(){
 const el=$('overlay');if(!el)return;let h='';
 const g=gesture, p=preview;
 if(g?.kind==='lasso'&&g.points.length){h+='<polygon points="'+g.points.map(x=>x.join(',')).join(' ')+'" fill="#339955" fill-opacity=".22" stroke="#145d31" stroke-width="'+2/ppm()+'"/>'}
 const list=g?.kind==='drag'&&g.moved?g.ghost:p?.list;
 if(list?.length){const reason=g?.kind==='drag'?g.bad:p?.bad;for(const x of list)h+=svgPot(x,{ghost:true,bad:!!reason})}
 el.innerHTML=h;
}
function updateButtons(){
 const n=chosen().length;
 $('selInfo').hidden=!n;$('selInfo').textContent=n?'Đã chọn '+n+' chậu'+(n===1?' · '+potLabel(chosen()[0])+' · '+potLocation(chosen()[0])+' · '+BLOOM[chosen()[0].bloom]:''):'';
 $('bedBar').hidden=!n||!!preview;
 $('mainActions').hidden=!!preview;
 $('lassoTools').hidden=!lasso||!!preview;
 $('emptyHint').hidden=!!pots().length||!!preview||lasso;
 $('selectedActionsCount').textContent='Đã chọn '+n+' chậu';
 $('multiLabel').textContent=multi?'Chọn nhiều':'Xem / Chọn';
 $('clearSel').disabled=!n;$('undo').disabled=!history.length;$('redo').disabled=!future.length;
 $('multi').setAttribute('aria-pressed',String(multi));$('lasso').setAttribute('aria-pressed',String(lasso));
 $('fit').textContent=z>1.03?fmt(z)+'×':'Vừa';
 $('previewBar').hidden=!preview;$('panPreview').setAttribute('aria-pressed',String(!!preview?.pan));
 $('confirmPreview').disabled=!preview?.list?.length||!!preview?.bad;
 $('rotatePreview').hidden=preview?.kind!=='grid';
 $('previewInfo').textContent=preview?(preview.bad||(preview.pan?'Kéo để cuộn; tắt Cuộn bản đồ để đặt. ':'Chạm vị trí mới / kéo bóng; ')+preview.list.length+' chậu rồi Xác nhận'):'';
}
function renderStrip(){
 const b=$('quickTypes');b.innerHTML='';
 S.t.forEach((t,k)=>{const q=document.createElement('button');q.type='button';q.className='chip'+(cur===k?' on':'');q.setAttribute('aria-pressed',String(cur===k));q.innerHTML='<span class="dot" aria-hidden="true" style="background:'+esc(t.c)+'"></span>'+esc(t.n)+' ('+pots().filter(x=>x.k===k).length+')';q.onclick=()=>{cur=k;if(activeSheet==='sheetBeds'){$('bType').value=String(k);gridInfo()}renderStrip()};b.append(q)});
}
function refresh(){
 cur=Math.min(cur,S.t.length-1);
 const opts=[['all','Tất cả'],['loose','Chậu lẻ'],...S.groups.filter(g=>!g.archived).map(g=>[g.u,g.name])];
 if(!opts.some(x=>x[0]===filter))filter='all';fillOptions($('filter'),opts,false);$('filter').value=filter;
 $('sum').textContent='Tổng '+pots().length+' chậu · '+fmt(S.W)+'×'+fmt(S.H)+' m'+(filter!=='all'?' · Hiện '+visible().length:'');
 $('sumDetail').textContent=$('sum').textContent;$('printSum').textContent=$('sum').textContent;
 renderStrip();updateButtons();draw();updateLateBadge();notice();
 if(activeSheet==='sheetFind')renderFind();if(activeSheet==='sheetStats')renderStats();if(activeSheet==='sheetTrash')renderTrash();if(activeSheet==='sheetLog')renderLog();if(activeSheet==='sheetMedia')renderMedia();
}
function select(id,toggle){if(toggle){if(selected.has(id))selected.delete(id);else selected.add(id)}else if(selected.has(id)&&selected.size===1)selected.clear();else selected=new Set([id]);updateButtons();draw()}
function hit(x,y){const [wx,wy]=world(x,y),items=visible().filter(p=>Math.hypot(p.x-wx,p.y-wy)<=V.radius(S,p)+.000001);
 if(items.length!==1){if(items.length>1)toast('Nhiều chậu cùng điểm. Phóng to hoặc khoanh vùng.');return null}
 if(V.radius(S,items[0])*2*ppm()<9){toast('Chậu quá nhỏ, hãy phóng to hoặc khoanh vùng.');return null}return items[0];
}
function moveGhost(list,dx,dy){if(snapStep){dx=Math.round(dx/snapStep)*snapStep;dy=Math.round(dy/snapStep)*snapStep}return list.map(p=>({...p,x:p.x+dx,y:p.y+dy}))}
function setPreview(x,y){
 if(!preview)return;
 if(preview.kind==='grid'){preview.opts.x=x;preview.opts.y=y;try{preview.list=V.grid(S,preview.opts)}catch(e){preview.list=[];preview.bad=e.message;updateButtons();drawOverlay();return}}
 else{
  const base=preview.base,origin=preview.anchor;preview.list=moveGhost(base,x-origin[0],y-origin[1]);
 }
 const first=$('previewBar').hidden;preview.bad=checkGhost(preview.kind==='move'?'move':'create',preview.list);updateButtons();if(first)draw();else drawOverlay();
}
function cancelPreview(){preview=null;updateButtons();draw()}
function zoomTo(v,x,y){const b=$('box'),p=world(x,y);z=clamp(v,1,32);size();const c=$('map').getScreenCTM();if(c){const q=new DOMPoint(p[0],p[1]).matrixTransform(c);b.scrollLeft+=q.x-x;b.scrollTop+=q.y-y}queueDraw();updateButtons()}
function zoomBy(f){const b=$('box').getBoundingClientRect();zoomTo(z*f,b.left+b.width/2,b.top+b.height/2)}
const box=$('box'),map=$('map');
function distance(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
function beginPinch(){
 const a=[...pointers.values()];gesture={kind:'pinch',dist:Math.max(1,distance(a[0],a[1])),mid:[(a[0].x+a[1].x)/2,(a[0].y+a[1].y)/2],zoom:z};
 drawOverlay();
}
map.addEventListener('pointerdown',e=>{
 if(e.button!==0&&e.pointerType==='mouse')return;
 map.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointers.size===2){beginPinch();return}if(pointers.size!==1)return;
 const pt=world(e.clientX,e.clientY),p=preview||lasso?null:hit(e.clientX,e.clientY);
 const kind=preview?(preview.pan?'pan':'place'):lasso||e.shiftKey&&!p?'lasso':p&&selected.has(p.id)?'drag':'pan';
 gesture={kind,id:e.pointerId,x:e.clientX,y:e.clientY,pt,hit:p,add:e.ctrlKey||e.metaKey||e.shiftKey||multi,moved:false,oldX:box.scrollLeft,oldY:box.scrollTop};
 if(kind==='lasso'){gesture.points=[pt];gesture.rect=e.shiftKey&&!lasso;gesture.mode=e.altKey?'subtract':lasso?$('lassoMode').value:gesture.add?'add':'replace'}
 if(kind==='drag')gesture.base=chosen().map(p=>({...p}));
 e.preventDefault();
});
map.addEventListener('pointermove',e=>{
 if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});const g=gesture;if(!g)return;
 if(g.kind==='pinch'){
  if(pointers.size<2)return;const a=[...pointers.values()],d=distance(a[0],a[1]),cx=(a[0].x+a[1].x)/2,cy=(a[0].y+a[1].y)/2;
  zoomTo(g.zoom*d/g.dist,cx,cy);box.scrollLeft+=g.mid[0]-cx;box.scrollTop+=g.mid[1]-cy;g.mid=[cx,cy];return;
 }
 if(g.id!==e.pointerId)return;
 const dx=e.clientX-g.x,dy=e.clientY-g.y;if(Math.hypot(dx,dy)>4)g.moved=true;
 if(!g.moved)return;
 const pt=world(e.clientX,e.clientY);
 if(g.kind==='pan'){box.scrollLeft=g.oldX-dx;box.scrollTop=g.oldY-dy;queueDraw()}
 if(g.kind==='drag'){g.ghost=moveGhost(g.base,pt[0]-g.pt[0],pt[1]-g.pt[1]);g.bad=checkGhost('move',g.ghost);drawOverlay()}
 if(g.kind==='place')setPreview(pt[0],pt[1]);
 if(g.kind==='lasso'){if(g.rect)g.points=[g.pt,[pt[0],g.pt[1]],pt,[g.pt[0],pt[1]]];else if(g.points.length<2000)g.points.push(pt);drawOverlay()}
});
async function end(e,cancel){
 pointers.delete(e.pointerId);const g=gesture;if(!g)return;
 if(g.kind==='pinch'){if(!pointers.size)gesture=null;return}
 if(g.id!==e.pointerId)return;gesture=null;
 if(cancel){drawOverlay();return}
 if(g.kind==='lasso'){
  if(g.points.length>=3){const ids=visible().filter(p=>V.inside(p.x,p.y,g.points)).map(p=>p.id);
   if(g.mode==='replace')selected=new Set(ids);else for(const id of ids)g.mode==='subtract'?selected.delete(id):selected.add(id);
  }lasso=false;updateButtons();draw();return;
 }
 if(g.kind==='place'){if(!g.moved){const p=world(e.clientX,e.clientY);setPreview(...p)}return}
 if(g.kind==='drag'&&g.moved){
  if(g.bad){toast(g.bad);drawOverlay();return}
  if(g.ghost){const list=g.ghost,ids=list.map(p=>p.id),ok=await mutate(n=>{n.p=n.p.map(p=>list.find(q=>q.id===p.id)||p)},ids);if(ok)toast('Đã di chuyển '+ids.length+' chậu');else drawOverlay()}return
 }
 if(!g.moved&&g.hit)select(g.hit.id,g.add);
}
map.addEventListener('pointerup',e=>end(e,false));
map.addEventListener('pointercancel',e=>end(e,true));
map.addEventListener('lostpointercapture',e=>{if(pointers.has(e.pointerId))end(e,true)});
box.addEventListener('scroll',queueDraw,{passive:true});
box.addEventListener('wheel',e=>{if(e.ctrlKey||e.target.closest('#map')){e.preventDefault();zoomTo(z*(e.deltaY<0?1.15:1/1.15),e.clientX,e.clientY)}},{passive:false});
$('in').onclick=()=>zoomBy(1.4);$('out').onclick=()=>zoomBy(1/1.4);$('fit').onclick=()=>{z=1;box.scrollLeft=0;box.scrollTop=0;updateButtons();draw()};
$('filter').onchange=()=>{filter=$('filter').value;selected.clear();if(activeSheet==='sheetMore')closeSheets();cancelPreview();refresh()};
$('multi').onclick=()=>{multi=!multi;lasso=false;updateButtons();draw()};$('lasso').onclick=()=>{cancelPreview();lasso=!lasso;updateButtons();draw()};$('clearSel').onclick=()=>{selected.clear();lasso=false;updateButtons();draw()};
$('undo').onclick=()=>{closeSheets();undo()};$('redo').onclick=()=>{closeSheets();redo()};$('toastBtn').onclick=undo;
function startGrid(opts){
 closeSheets();lasso=false;const d=S.t[opts.k].d/100,w=opts.cols*d+(opts.cols-1)*opts.gx/100,h=opts.rows*d+(opts.rows-1)*opts.gy/100;
 const [x,y]=center();preview={kind:'grid',opts,list:[],bad:''};setPreview(x-w/2,y-h/2);
}
function gridForm(){return {k:+$('bType').value,rows:+$('bRows').value,cols:+$('bCols').value,gx:+$('bGap').value,gy:+$('bGapY').value,name:$('bName').value.trim()}}
function gridInfo(){
 try{const o=gridForm(),p=V.grid(S,{...o,x:0,y:0});const r=V.radius(S,p[0]);$('bPreview').textContent=p.length+' chậu · '+fmt(p.at(-1).x+r)+'×'+fmt(p.at(-1).y+r)+' m';$('bCreate').disabled=false}
 catch(e){$('bPreview').textContent=e.message;$('bCreate').disabled=true}
}
function groupsList(){
 const el=$('bedList');el.innerHTML='';
 for(const g of S.groups.filter(g=>!g.archived)){const row=document.createElement('div');row.className='row-item';row.innerHTML='<span>'+esc(g.name)+' · '+groupMembers(g.u).length+' chậu</span><button type="button">Chọn lô</button><button type="button">Bỏ nhãn</button>';const [a,b]=row.querySelectorAll('button');a.onclick=()=>{filter='all';selected=new Set(groupMembers(g.u).map(p=>p.id));closeSheets();refresh()};b.onclick=async()=>{if(!confirm('Bỏ nhãn '+g.name+'? Các chậu và lịch sử vẫn được giữ.'))return;await mutate(n=>{n.groups.find(x=>x.u===g.u).archived=true;n.p.forEach(p=>{if(p.group===g.u)p.group=null})});groupsList()};el.append(row)}
}
function openGrid(){fillOptions($('bType'),S.t.map((t,k)=>[k,t.n]),false);$('bType').value=String(cur);gridInfo();groupsList()}
['bType','bRows','bCols','bGap','bGapY','bName'].forEach(id=>$(id).oninput=gridInfo);
$('bCreate').onclick=()=>{try{const o=gridForm();V.grid(S,{...o,x:0,y:0});startGrid(o)}catch(e){toast(e.message)}};
$('add').onclick=()=>startGrid({k:cur,rows:1,cols:1,gx:0,gy:0,name:''});
$('row').onclick=()=>startGrid({k:cur,rows:1,cols:5,gx:10,gy:10,name:''});
function startMove(duplicate=false){
 const base=chosen().map(p=>({...p}));if(!base.length)return;const anchor=[base[0].x,base[0].y];
 if(duplicate)for(let i=0;i<base.length;i++)base[i]={...base[i],id:'preview-dup-'+i,origin:null,claim:null,q:null,name:'',code:'',bloom:'unknown',ready:null};
 preview={kind:duplicate?'duplicate':'move',base,anchor,list:[],bad:''};lasso=false;setPreview(duplicate?anchor[0]+V.radius(S,base[0])*2+.1:anchor[0],anchor[1]);
}
$('moveTo').onclick=()=>startMove(false);$('duplicate').onclick=()=>{closeSheets();startMove(true)};$('cancelPreview').onclick=cancelPreview;$('panPreview').onclick=()=>{if(preview){preview.pan=!preview.pan;updateButtons()}};
$('rotatePreview').onclick=()=>{if(preview?.kind!=='grid')return;const o=preview.opts;[o.rows,o.cols]=[o.cols,o.rows];[o.gx,o.gy]=[o.gy,o.gx];setPreview(o.x,o.y)};
$('confirmPreview').onclick=async()=>{
 const p=preview;if(!p||p.bad||!p.list.length)return;
 const n=V.clone(S),ids=[];
 if(p.kind==='move'){n.p=n.p.map(x=>p.list.find(y=>y.id===x.id)||x);ids.push(...p.list.map(x=>x.id))}
 else{let group=null;if(p.kind==='grid'&&p.opts.name){group=V.ID();n.groups.push({u:group,name:p.opts.name,archived:false})}
 for(const x of p.list){const q={...x,id:V.ID(),group:p.kind==='grid'?group:x.group};ids.push(q.id);n.p.push(q)}}
 const why=V.geometryCheck(S,n,ids);if(why){toast(why);return}
 if(await saveState(n)){preview=null;filter='all';selected=new Set(ids);refresh();toast('Đã '+(p.kind==='move'?'di chuyển':'tạo')+' '+ids.length+' chậu')}
};
async function softDelete(){const ids=[...selected];if(!ids.length||!confirm('Đưa '+ids.length+' chậu vào thùng rác? Có thể khôi phục.'))return;if(await mutate(n=>n.p.forEach(p=>{if(ids.includes(p.id))p.deleted=true}))){selected.clear();if(activeSheet==='sheetSelected')closeSheets();refresh();toast('Đã đưa '+ids.length+' chậu vào thùng rác')}}
$('del').onclick=softDelete;
function renderTrash(){
 const el=$('trashList');el.innerHTML='';
 const list=S.p.filter(p=>p.deleted);if(!list.length){el.textContent='Thùng rác trống.';return}
 for(const p of list){const d=document.createElement('div');d.className='row-item';d.innerHTML='<span>'+esc(S.t[p.k].n)+' · '+fmt(p.x)+'; '+fmt(p.y)+' m</span><button>Khôi phục</button>';
 d.querySelector('button').onclick=async()=>{const ok=await mutate(n=>{n.p.find(q=>q.id===p.id).deleted=false},[p.id]);if(ok)toast('Đã khôi phục chậu')};el.append(d)}
}
function openEdit(){
 const list=chosen(),one=list.length===1?list[0]:null;
 $('snapGrid').value=String(snapStep);$('editCount').textContent='Đã chọn '+list.length+' chậu';
 $('editIdentity').hidden=!one;$('editName').value=one?.name||'';$('editCode').value=one?.code||'';
 $('editVariety').value=one?.variety||'';
 $('varieties').innerHTML=[...new Set(pots().map(p=>p.variety).filter(Boolean))].sort().map(v=>'<option value="'+esc(v)+'"></option>').join('');
 fillOptions($('editBloom'),[['','Giữ nguyên'],...Object.entries(BLOOM)],false);
 $('editBloom').value=one?.bloom||'';$('editReady').value=one?(one.ready===null?'unknown':one.ready?'yes':'no'):'';

 fillOptions($('editType'),[['','Giữ nguyên'],...S.t.map((t,k)=>[k,t.n])],false);
 fillOptions($('editQ'),[['','Giữ nguyên'],['none','Chưa phân loại'],...Array.from({length:9},(_,i)=>[i,labelQ(i)])],false);$('claimOld').checked=false;$('editMsg').textContent='';
}
$('snapGrid').onchange=()=>{snapStep=+$('snapGrid').value};
$('editSave').onclick=async()=>{
 const ids=chosen().map(p=>p.id),q=$('editQ').value,k=$('editType').value,claim=$('claimOld').checked,bloom=$('editBloom').value,ready=$('editReady').value,variety=$('editVariety').value.trim();
 if(claim&&q===''){$('editMsg').textContent='Chọn cả hạng và màu để đối soát.';return}
 if(claim&&q==='none'){$('editMsg').textContent='Không thể đối soát khi chưa phân loại.';return}
 const ok=await mutate(n=>{for(const p of n.p.filter(p=>ids.includes(p.id))){if(ids.length===1){p.name=$('editName').value.trim();p.code=$('editCode').value.trim()}if(variety||ids.length===1)p.variety=variety;if(bloom)p.bloom=bloom;if(ready)p.ready=ready==='unknown'?null:ready==='yes';if(k!=='')p.k=+k;if(q!==''){p.q=q==='none'?null:+q;p.claim=claim&&p.origin!==null?p.q:null}}},k!==''?ids:null);
 if(ok){closeSheets();toast('Đã cập nhật '+ids.length+' chậu')}else $('editMsg').textContent='Không cập nhật; xem thông báo (vị trí hoặc vượt số đối soát).';
};

function types(){
 $('W').value=S.W;$('H').value=S.H;const el=$('types');el.innerHTML='';
 S.t.forEach((t,k)=>{
  const d=document.createElement('div');d.className='type-item';d.innerHTML='<div class="type-top"><input type="color" aria-label="Màu loại chậu"><input type="text" aria-label="Tên loại chậu"></div><div class="type-bot"><button type="button">Chọn</button><label class="type-size">Đường kính <input type="number" min="5" max="10000" aria-label="Đường kính chậu"> cm</label><span class="hint">'+pots().filter(p=>p.k===k).length+' chậu</span></div>';
  const [c,n,diam]=d.querySelectorAll('input');c.value=t.c;n.value=t.n;diam.value=t.d;d.querySelector('button').onclick=()=>{cur=k;closeSheets();refresh()};
  c.onchange=async()=>{await mutate(n=>n.t[k].c=c.value);types()};
  n.onchange=async()=>{await mutate(s=>s.t[k].n=n.value.trim()||t.n);types()};
  diam.onchange=async()=>{await mutate(s=>s.t[k].d=+diam.value,pots().filter(p=>p.k===k).map(p=>p.id));types()};
  el.append(d);
 });
}
$('addType').onclick=async()=>{if(await mutate(n=>n.t.push({n:'Loại chậu mới',d:30,c:'#1971c2'})))types()};
for(const k of ['W','H'])$(k).onchange=async()=>{await mutate(n=>n[k]=+$(k).value,pots().map(p=>p.id));types()};
function renderStats(){
 const result=V.reconcile(S),q=result.assigned;
 const by=new Map();for(const p of pots()){const key=p.variety||'Chưa rõ giống';if(!by.has(key))by.set(key,{n:0,yes:0,no:0,unknown:0,bloom:Object.fromEntries(Object.keys(BLOOM).map(k=>[k,0]))});const a=by.get(key);a.n++;a[p.ready===true?'yes':p.ready===false?'no':'unknown']++;a.bloom[p.bloom]++}
 const stats=$('tetStats');stats.replaceChildren();
 const total=pots().length,ready=pots().filter(p=>p.ready===true).length;
 const summary=document.createElement('p');summary.textContent=total+' chậu · '+ready+' sẵn sàng';stats.append(summary);
 for(const [name,a] of [...by].sort((a,b)=>a[0].localeCompare(b[0],'vi'))){const d=document.createElement('div');d.className='row-item';d.innerHTML='<span><b>'+esc(name)+'</b> · '+a.n+' chậu<br>'+a.yes+' sẵn sàng · '+a.no+' chưa sẵn sàng · '+a.unknown+' chưa biết<br>'+Object.entries(BLOOM).map(([k,v])=>esc(v)+': '+a.bloom[k]).join(' · ')+'</span>';stats.append(d)}

 const table=(q)=>'<table class="q"><tr><th>Hạng</th>'+COLORS.map(c=>'<th>'+c+'</th>').join('')+'</tr>'+[0,1,2].map(r=>'<tr><th>'+(r+1)+'</th>'+[0,1,2].map(c=>'<td>'+q[r*3+c]+'</td>').join('')+'</tr>').join('')+'</table>';
 $('qTotal').innerHTML='<p>Đã gán trên từng chậu đang có</p>'+table(q);
 $('qNote').textContent='Tổng '+pots().length+' · Đã gán '+V.sum(q)+' · Chưa gán '+result.unknown+'. Không cộng bảng nguồn cũ vào số đã gán.';
 fillOptions($('qBed'),result.rows.map(g=>[g.u,g.name]));
 const g=result.rows.find(g=>g.u===$('qBed').value);
 $('qEdit').innerHTML=g?'<p>9 ô gốc (không sửa)</p>'+table(g.original)+'<p>Chưa đối soát từng chậu</p>'+table(g.remaining):'Không có số liệu cũ.';
 $('qBedNote').textContent=g?'Nguồn cũ còn '+g.count+' chậu đang có; chưa đối soát '+V.sum(g.remaining)+' ô tổng.'+(g.warning?' ⚠ Cần đối soát số cũ và chậu hiện có.':''):'';
}
$('qBed').onchange=renderStats;
const taskName=e=>e.t==='other'&&e.n?e.n:TASKS[e.t]?.n||e.t;
function rowItem(html,label,fn){const d=document.createElement('div');d.className='row-item';d.innerHTML='<span>'+html+'</span><button type="button">'+esc(label)+'</button>';d.querySelector('button').onclick=fn;return d}
function lateItems(){
 const out=[];
 for(const [t,task] of Object.entries(TASKS)){
  const every=S.every[t];if(!every)continue;
  for(const [u,name] of places().filter(x=>x[0]!=='*')){
   const ids=groupMembers(u).map(p=>p.id);if(!ids.length)continue;
   // New entries count only for explicit target IDs, old entries show group context not per-pot evidence.
   let oldDate='';const lastBy=new Map();
   for(const e of S.log.filter(e=>e.t===t&&!e.careAction)){
    if(e.potIds===null&&(e.u===u||e.u==='*')&&e.d>oldDate)oldDate=e.d;
    if(e.potIds!==null)for(const id of e.potIds)if(!lastBy.has(id)||lastBy.get(id)<e.d)lastBy.set(id,e.d);
   }
   const due=ids.filter(id=>!lastBy.has(id)||age(lastBy.get(id))>=every);
   if(due.length)out.push({u,name,t,task:task.n,due,oldDate,unknown:due.filter(id=>!lastBy.has(id)).length});
  }
 }return out;
}
function updateLateBadge(){const n=lateItems().length;$('openLog').textContent='Nhật ký'+(n?' ('+n+')':'')}
async function addLog(t,u,d,m,n='',ids=null,label=null){
 const targets=ids??groupMembers(u).map(p=>p.id);
 if(!targets.length){$('lMsg').textContent='Chưa có chậu cho thao tác này.';return false}
 const ok=await mutate(s=>s.log.push({id:V.ID(),t,u,d,m,n,label:label??groupName(u),potIds:targets.slice()}));
 $('lMsg').textContent=ok?'Đã ghi cho '+targets.length+' chậu.':'Không lưu được nhật ký.';return ok;
}
async function quickCare(name,careAction){
 const targets=chosen().map(p=>p.id);if(!targets.length||busy)return;
 const now=new Date();const ok=await mutate(s=>s.log.push({id:V.ID(),t:'other',u:'selected',d:today(),at:now.toISOString(),careAction,m:'',n:name,label:'Chậu đang chọn',potIds:targets}));
 if(ok){closeSheets();toast('Đã ghi '+name.toLowerCase()+' cho '+targets.length+' chậu.')}
}
$('careWater').onclick=()=>quickCare('Tưới nước','water');
$('careFertilize').onclick=()=>quickCare('Bón phân','fertilize');
function renderLog(){
 fillOptions($('lBed'),places(true));const f=$('lFilter').value,items=lateItems().filter(x=>!f||x.t===f);$('lateTitle').textContent='Cần kiểm tra ('+items.length+')';const late=$('lateList');late.innerHTML='';
 if(!items.length)late.textContent='Không có việc cần kiểm tra.';
 for(const x of items)late.append(rowItem('<b>'+esc(x.name)+'</b> · '+esc(x.task)+'<br>'+x.due.length+' chậu tới hạn hoặc chưa có ghi riêng'+(x.oldDate?'<br>Ngày ghi theo nguồn cũ: '+esc(x.oldDate)+' (không suy diễn từng chậu)':''),'Xong',()=>addLog(x.t,x.u,today(),'','',x.due,x.name)));
 const list=$('logList');list.innerHTML='';
 if(!S.log.length)list.textContent='Chưa ghi gì.';
 for(const e of [...S.log].sort((a,b)=>b.d.localeCompare(a.d)||String(b.at||'').localeCompare(String(a.at||''))).slice(0,100)){const d=document.createElement('div');d.className='row-item';d.innerHTML='<span><b>'+esc(e.careAction&&e.at?new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short'}).format(new Date(e.at)):e.d)+'</b> · '+esc(taskName(e))+' · '+esc(e.label)+'<br>'+(e.potIds===null?'Theo nguồn cũ; chưa gán từng chậu':e.potIds.length+' chậu (ID lúc ghi)')+(e.m?'<br>'+esc(e.m):'')+'</span>';const del=document.createElement('button');del.textContent='Xóa mục';del.onclick=async()=>{if(confirm('Xóa riêng mục nhật ký này? Có thể hoàn tác trong phiên.'))await mutate(n=>n.log=n.log.filter(x=>x.id!==e.id))};d.append(del);list.append(d)}
}
function openLogForm(){
 fillOptions($('lTask'),Object.entries(TASKS).map(([k,v])=>[k,v.n]),false);fillOptions($('lFilter'),[['','Tất cả'],...Object.entries(TASKS).map(([k,v])=>[k,v.n])]);$('lDate').value=today();$('lDate').max=today();$('lMsg').textContent='';$('lNameBox').hidden=$('lTask').value!=='other';
 const box=$('everyBox');box.innerHTML='';
 for(const [k,v] of Object.entries(TASKS).filter(([k])=>k!=='other')){const l=document.createElement('label');l.className='form-field';l.innerHTML=esc(v.n)+'<input type="number" min="0" max="36500" aria-label="'+esc(v.n)+'">';const i=l.querySelector('input');i.value=S.every[k];i.onchange=async()=>{await mutate(n=>n.every[k]=+i.value);i.value=S.every[k]};box.append(l)}
 renderLog();
}
$('lFilter').onchange=renderLog;$('lTask').onchange=()=>{$('lNameBox').hidden=$('lTask').value!=='other'};
$('lAdd').onclick=async()=>{const t=$('lTask').value,n=t==='other'?$('lName').value.trim():'',d=$('lDate').value;if(!V.date(d)||d>today()||t==='other'&&!n){$('lMsg').textContent='Kiểm tra ngày và tên công việc.';return}if(await addLog(t,$('lBed').value,d,$('lNote').value.trim(),n)){$('lNote').value='';$('lName').value=''}};
const safeLink=v=>/^https?:\/\/[^\s]+$/i.test(String(v))?String(v):'';
const safeThumb=v=>/^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=\r\n]+$/i.test(String(v))?String(v):'';
function makeThumb(file){
 return new Promise(res=>{
  const video=file.type.startsWith('video'),url=URL.createObjectURL(file),el=document.createElement(video?'video':'img');let done=false;const finish=v=>{if(done)return;done=true;URL.revokeObjectURL(url);res(v)};
  const paint=()=>{try{const w=el.videoWidth||el.naturalWidth,h=el.videoHeight||el.naturalHeight,k=Math.min(1,240/Math.max(w,h)),c=document.createElement('canvas');c.width=w*k;c.height=h*k;c.getContext('2d').drawImage(el,0,0,c.width,c.height);finish(w?c.toDataURL('image/jpeg',.7):'')}catch{finish('')}};
  el.onerror=()=>finish('');if(video){el.muted=true;el.playsInline=true;el.preload='metadata';el.onloadeddata=paint}else el.onload=paint;setTimeout(()=>finish(''),5000);el.src=url;
 });
}
function renderMedia(){
 const f=$('fBed').value,t=$('fTag').value,days=+$('fDays').value;
 const list=S.media.filter(m=>(!f||m.u===f)&&(!t||m.tag===t)&&(!days||age(m.at.slice(0,10))<days)).sort((a,b)=>b.at.localeCompare(a.at));
 $('mTitle').textContent='Đã lưu '+list.length+' mục (không gồm bản gốc)';
 const el=$('mList');el.innerHTML='';if(!list.length)el.textContent='Chưa có mục nào.';
 for(const m of list){const d=document.createElement('div');d.className='m-item';const thumb=safeThumb(m.thumb),link=safeLink(m.link);
 d.innerHTML=(thumb?'<img src="'+esc(thumb)+'" width="96" height="96" loading="lazy" alt="Ảnh thu nhỏ">':'<span class="noimg">Không có ảnh thu nhỏ</span>')+'<div class="m-info"><b>'+esc(m.at)+'</b><br>'+esc(m.label)+' · '+esc(m.tag)+' · '+(m.potIds===null?'Theo nguồn cũ':m.potIds.length+' chậu')+'<br>'+esc(m.name)+' · '+esc(m.note)+(link?'<br><a href="'+esc(link)+'" target="_blank" rel="noopener noreferrer">Mở link</a>':'')+'</div>';
 const panel=d.querySelector('.m-info');for(const [label,fn] of [['Sửa link',async()=>{const v=prompt('Link HTTP/HTTPS',m.link);if(v===null)return;if(v.trim()&&!safeLink(v.trim())){toast('Link không hợp lệ.');return}await mutate(n=>n.media.find(x=>x.id===m.id).link=v.trim())}],['Sửa ngày',async()=>{const v=prompt('Ngày YYYY-MM-DD',m.at.slice(0,10));if(v===null)return;if(!V.date(v)){toast('Ngày không hợp lệ.');return}await mutate(n=>n.media.find(x=>x.id===m.id).at=v+m.at.slice(10))}],['Xóa mục',async()=>{if(confirm('Xóa mục lục này? Ảnh gốc ngoài app không đổi.'))await mutate(n=>n.media=n.media.filter(x=>x.id!==m.id))}]]){const b=document.createElement('button');b.textContent=label;b.onclick=fn;panel.append(b)}el.append(d)}
}
function openMediaForm(){
 const pl=places(true);fillOptions($('mBed'),pl);
 const all=[['','Tất cả'],...pl.filter(p=>p[0]!=='selected')];for(const m of S.media)if(!all.some(x=>x[0]===m.u))all.push([m.u,m.label]);
 fillOptions($('fBed'),all);fillOptions($('mTag'),tags.map(t=>[t,t]),false);fillOptions($('fTag'),[['','Tất cả'],...new Set([...tags,...S.media.map(m=>m.tag)])].map(x=>Array.isArray(x)?x:[x,x]));
 $('mMsg').textContent='Chỉ lưu mục lục/thumbnail; giữ ảnh/video gốc bên ngoài.';renderMedia();
}
$('mFile').onchange=async e=>{
 const files=[...e.target.files];e.target.value='';if(!files.length)return;
 const u=$('mBed').value,ids=groupMembers(u).map(p=>p.id),link=$('mLink').value.trim();if(link&&!safeLink(link)){$('mMsg').textContent='Link không hợp lệ.';return}
 const additions=[];for(const file of files){
  const d=new Date(file.lastModified||Date.now());if(!Number.isFinite(d.getTime()))continue;
  additions.push({id:V.ID(),u,label:groupName(u),potIds:ids.slice(),tag:$('mTag').value,note:$('mNote').value.trim(),link:files.length===1?link:'',at:d.toISOString().slice(0,16),video:file.type.startsWith('video'),name:file.name,thumb:await makeThumb(file)});
 }
 if(await mutate(n=>n.media.push(...additions))){$('mMsg').textContent='Đã lưu '+additions.length+' mục (không gồm bản gốc).';$('mNote').value='';$('mLink').value=''}else $('mMsg').textContent='Không lưu được. Dữ liệu cũ giữ nguyên.';
};
['fBed','fTag','fDays'].forEach(id=>$(id).onchange=renderMedia);
let sheetReturnFocus=null;
function closeSheets(restore=true){
 const hadSheet=!!activeSheet;
 document.querySelectorAll('.sheet').forEach(el=>el.hidden=true);
 $('backdrop').hidden=true;
 document.querySelectorAll('button[aria-expanded]').forEach(b=>b.setAttribute('aria-expanded','false'));
 document.querySelector('.app').inert=false;
 activeSheet=null;
 if(restore!==false&&hadSheet){
  const target=sheetReturnFocus;
  sheetReturnFocus=null;
  (target&&target.getClientRects().length&&!target.disabled?target:$('moreMenu')).focus({preventScroll:true});
 }
}
function openSheet(id,button){
 if(!activeSheet)sheetReturnFocus=button&&$(button)?.getClientRects().length?$(button):document.activeElement;
 closeSheets(false);activeSheet=id;$(id).hidden=false;$('backdrop').hidden=false;document.querySelector('.app').inert=true;
 if(button&&$(button).hasAttribute('aria-expanded'))$(button).setAttribute('aria-expanded','true');
 if(id==='sheetFind'){findLimit=50;$('findQuery').value='';renderFind()}if(id==='sheetBeds')openGrid();if(id==='sheetSettings')types();if(id==='sheetLog')openLogForm();if(id==='sheetStats')renderStats();if(id==='sheetMedia')openMediaForm();if(id==='sheetTrash')renderTrash();if(id==='sheetEdit')openEdit();
 if(id==='sheetBackup'){cancelImport();$('codeMsg').textContent='';$('expInfo').textContent='Kho bản thử: '+K;updatePrevious()}
 $(id).querySelector('button[data-close]')?.focus();
}
for(const [button,id] of [['openFind','sheetFind'],['moreMenu','sheetMore'],['moreSelected','sheetSelected'],['openBeds','sheetBeds'],['openSettings','sheetSettings'],['openLog','sheetLog'],['openStats','sheetStats'],['openMedia','sheetMedia'],['openBackup','sheetBackup'],['trash','sheetTrash'],['classify','sheetEdit']])$(button).onclick=()=>openSheet(id,button);
$('careSel').onclick=()=>{openSheet('sheetLog','openLog');$('lBed').value='selected'};
$('lPhoto').onclick=()=>{const u=$('lBed').value;openSheet('sheetMedia','openMedia');$('mBed').value=u};
$('backdrop').onclick=closeSheets;document.querySelectorAll('[data-close]').forEach(x=>x.onclick=closeSheets);
function backupText(){return locked&&raw!==null?raw:JSON.stringify(S)}
$('save').onclick=()=>{$('code').value=backupText();$('codeMsg').textContent='Mã sao lưu đã sẵn sàng.'};
$('copy').onclick=async()=>{const text=backupText();$('code').value=text;try{await navigator.clipboard.writeText(text);$('codeMsg').textContent='Đã sao chép.'}catch{$('code').focus();$('code').select();$('codeMsg').textContent='Hãy sao chép thủ công.'}};
function downloadBackup(text,name){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.href=url;a.download=name+'-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('codeMsg').textContent='Đã yêu cầu tải file. Kiểm tra tải xuống. Không có ảnh/video gốc.'}
$('expFile').onclick=()=>downloadBackup(backupText(),'vuon-hoa-v2-preview');
function previousRaw(){try{return localStorage.getItem(PREVIOUS)}catch{return null}}
function counts(s){return V.active(s).length+' chậu, '+s.p.filter(x=>x.deleted).length+' trong thùng rác, '+s.log.length+' nhật ký, '+s.media.length+' mục ảnh'}
function updatePrevious(){
 const prior=previousRaw();$('restoreDay').hidden=prior===null;$('expPrevious').hidden=prior===null;
 if(prior===null){$('previousInfo').textContent='Chưa có bản giữ lại trước lần nhập.';return}
 try{$('previousInfo').textContent='Bản trước lần nhập: '+counts(V.decode(prior))+'.'}catch{$('previousInfo').textContent='Bản trước không đọc được; vẫn có thể tải bản thô.';$('restoreDay').hidden=true}
}
$('restoreDay').onclick=()=>{const prior=previousRaw();if(prior!==null){$('code').value=prior;stageImport(prior)}};
$('expPrevious').onclick=()=>{const prior=previousRaw();if(prior!==null)downloadBackup(prior,'vuon-hoa-v2-truoc-khi-nhap')};

function cancelImport(){stagedImport=null;$('importPreview').textContent='';$('confirmImport').hidden=true;$('cancelImport').hidden=true}
function stageImport(text){
 cancelImport();
 try{
  const original=JSON.parse(text),n=V.decode(text);stagedImport=n;
  const v1=original.schemaVersion!==2,stats=V.initialViolations(n);
  $('importPreview').textContent=(v1?'V1 → V2: ':'V2: ')+counts(n)+'. Hiện tại: '+(locked?'kho không đọc được':counts(S))+'. '+(stats.edge||stats.pairs?'Giữ nguyên '+stats.edge+' chậu ngoài biên, '+stats.pairs+' cặp chồng cũ. ':'')+(v1&&!Array.isArray(original.media)?'⚠ File v1 KHÔNG có mục lục ảnh; hãy dùng file sao lưu đầy đủ nếu có. ':'')+'Không ghi kho V1. Khi xác nhận, giữ nguyên bản hiện tại trong kho dự phòng rồi thay thế; nếu không giữ được, việc nhập dừng. Tải file sao lưu thêm để tránh mất dữ liệu trình duyệt.';
  $('confirmImport').hidden=false;$('cancelImport').hidden=false;
 }catch(e){$('codeMsg').textContent='Không nhập: '+e.message}
}
$('load').onclick=()=>stageImport($('code').value);$('impFile').onchange=async e=>{const f=e.target.files[0];if(f){try{stageImport(await f.text())}catch(err){$('codeMsg').textContent='Không đọc được file.'}}e.target.value=''};
$('cancelImport').onclick=cancelImport;
$('confirmImport').onclick=async()=>{if(!stagedImport)return;const n=stagedImport;if(!confirm('Thay thế kho thử V2? Bản hiện tại sẽ được giữ trước khi thay thế. Kho V1 không thay đổi.'))return;
 // Allow only explicit restore of a corrupt V2. The raw content can be exported first.
 if(await saveState(n,{allowLocked:true,checkpoint:true})){selected.clear();filter='all';preview=null;cancelImport();refresh();updatePrevious();$('codeMsg').textContent='Đã khôi phục vào kho thử V2; bản hiện tại trước nhập được giữ nếu có. Không bao gồm ảnh/video gốc.'}
};
window.addEventListener('storage',e=>{if(e.key===K||e.key===null)reloadState()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)reloadState()});window.addEventListener('focus',reloadState);
document.addEventListener('keydown',e=>{
 if(activeSheet&&e.key==='Tab'){
  const focusable=[...$(activeSheet).querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')].filter(x=>x.getClientRects().length);
  if(focusable.length){const first=focusable[0],last=focusable.at(-1);if(e.shiftKey&&(document.activeElement===first||!$(activeSheet).contains(document.activeElement))){e.preventDefault();last.focus()}else if(!e.shiftKey&&(document.activeElement===last||!$(activeSheet).contains(document.activeElement))){e.preventDefault();first.focus()}}
  return
 }
 if(e.key==='Escape'){if(activeSheet)closeSheets();else if(preview)cancelPreview();else{lasso=false;selected.clear();refresh()}return}
 if(activeSheet||['INPUT','SELECT','TEXTAREA','BUTTON'].includes(e.target?.tagName))return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo()}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();redo()}
 if(e.key==='Delete'&&selected.size){e.preventDefault();softDelete()}
});
if(window.ResizeObserver)new ResizeObserver(queueDraw).observe(box);else window.addEventListener('resize',queueDraw);
refresh();
if('serviceWorker' in navigator&&['https:','http:'].includes(location.protocol)){
 const hadController=!!navigator.serviceWorker.controller;
 navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(reg=>reg.update()).catch(()=>{});
 if(hadController)navigator.serviceWorker.addEventListener('controllerchange',()=>toast('Có giao diện mới. Mở lại sau khi lưu xong.'),{once:true});
}

$('demoEmpty').onclick=()=>$('demo').onclick();
$('demo').onclick=()=>{
 const fixture={W:8,H:6,t:[{n:'Chậu nhỏ (mẫu)',d:25,c:'#8e3fa8'},{n:'Chậu lớn (mẫu)',d:50,c:'#d9480f'}],p:[{k:1,x:6,y:4},{k:1,x:7,y:4}],b:[{id:'Lô A mẫu',u:'demo-a',k:0,r:2,c:4,x:.7,y:1,g:15,q:[2,0,1,0,0,0,0,0,0]},{id:'Lô B mẫu',u:'demo-b',k:0,r:2,c:3,x:3,y:1,g:15,q:[0,2,0,0,0,0,0,0,0]}],lq:[0,0,0,0,0,0,0,0,0],log:[],media:[],every:{spray:7,soil:30,leaf:14,other:0}};
 openSheet('sheetBackup','openBackup');$('code').value=JSON.stringify(fixture);stageImport($('code').value);
 $('importPreview').textContent='DỮ LIỆU MẪU GIẢ · '+$('importPreview').textContent;
};
