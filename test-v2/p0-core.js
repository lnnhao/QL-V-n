/* Vườn hoa P0 — functions independent of browser. */
(function(root){
'use strict';
const KEY='chauhoa_v2_preview', MAX=10000, EPS=1e-7;
const TASKS={spray:{n:'Xịt thuốc',days:7},soil:{n:'Thêm đất',days:30},leaf:{n:'Xử lý lá',days:14},other:{n:'Khác',days:0}};
const COLORS=['Cam','Vàng','Hai màu'];
const BLOOM={unknown:'Chưa biết',budless:'Chưa nụ',bud:'Có nụ',bloom:'Đang nở',beauty:'Nở đẹp'};
const clone=o=>JSON.parse(JSON.stringify(o));
const ID=()=>globalThis.crypto?.randomUUID?.()||'p-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const fail=m=>{throw Error(m)};
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const int=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const str=(s,max=500)=>typeof s==='string'&&s.length<=max;
const date=s=>str(s,10)&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const q0=()=>Array(9).fill(0), qok=q=>Array.isArray(q)&&q.length===9&&q.every(n=>int(n,0,1e7));
const sum=a=>a.reduce((x,y)=>x+y,0);
const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const validId=s=>str(s,180)&&s.length>0;
const plain=o=>o&&typeof o==='object'&&!Array.isArray(o);
const active=s=>s.p.filter(p=>!p.deleted);
function fresh(){return {schemaVersion:2,tetVersion:1,revision:0,W:8,H:6,t:[
 {n:'Chậu lớn',d:50,c:'#d9480f'},{n:'Chậu vừa',d:35,c:'#e8a900'},{n:'Chậu nhỏ',d:25,c:'#8e3fa8'}
 ],p:[],groups:[],legacy:[],log:[],every:Object.fromEntries(Object.entries(TASKS).map(([k,v])=>[k,v.days])),media:[]};}
function typeOk(t){return plain(t)&&str(t.n,200)&&finite(t.d)&&t.d>=5&&t.d<=10000&&str(t.c,7)&&/^#[0-9a-f]{6}$/i.test(t.c)}
function validate(s){
 if(!plain(s)||s.schemaVersion!==2||!int(s.revision,0,Number.MAX_SAFE_INTEGER)||!finite(s.W)||!finite(s.H)||s.W<=0||s.H<=0||s.W>10000||s.H>10000)fail('Kích thước hoặc phiên bản dữ liệu không hợp lệ.');
 if(s.tetVersion===undefined)s.tetVersion=1;if(s.tetVersion!==1)fail('Phiên bản dữ liệu Tết chưa được hỗ trợ.');
 if(!Array.isArray(s.t)||!s.t.length||s.t.length>300||!s.t.every(typeOk))fail('Loại chậu không hợp lệ.');
 for(const k of ['p','groups','legacy','log','media'])if(!Array.isArray(s[k]))fail('Thiếu dữ liệu '+k);
 if(s.p.length>MAX)fail('Tối đa '+MAX+' chậu kể cả thùng rác.');
 const unique=(a,key,where)=>{const ids=a.map(x=>x?.[key]);if(!ids.every(validId)||new Set(ids).size!==ids.length)fail('ID thiếu hoặc trùng: '+where);return new Set(ids)};
 const gids=unique(s.groups,'u','nhãn lô'), origins=unique(s.legacy,'u','nguồn cũ'),pids=unique(s.p,'id','chậu');
 if(s.groups.some(g=>!str(g.name,200)||typeof g.archived!=='boolean'))fail('Nhãn lô sai.');
 if(s.legacy.some(g=>!str(g.name,200)||!qok(g.q)||!int(g.count,0,MAX)))fail('Bảng thống kê cũ sai.');
 for(const p of s.p){
  if(!plain(p))fail('Chậu không hợp lệ.');
  for(const key of ['name','code','variety']){if(!has(p,key))p[key]='';if(!str(p[key],120))fail('Tên, mã hoặc giống chậu không hợp lệ.');}
  if(!has(p,'bloom'))p.bloom='unknown';if(!has(p,'ready'))p.ready=null;
  if(!str(p.bloom,20)||!has(BLOOM,p.bloom)||!(p.ready===null||typeof p.ready==='boolean'))fail('Trạng thái hoa không hợp lệ.');
 }
 for(const p of s.p)if(!int(p.k,0,s.t.length-1)||!finite(p.x)||!finite(p.y)||Math.abs(p.x)>100000||Math.abs(p.y)>100000||
   !(p.group===null||gids.has(p.group))||!(p.origin===null||origins.has(p.origin))||!(p.q===null||int(p.q,0,8))||
   !(p.claim===null||(int(p.claim,0,8)&&p.origin!==null&&p.claim===p.q))||typeof p.deleted!=='boolean')fail('Chậu có loại, tọa độ, nhãn hoặc phân loại sai.');
 for(const u of origins){const g=s.legacy.find(x=>x.u===u);if(s.p.filter(p=>p.origin===u).length!==g.count)fail('Số chậu nguồn cũ không khớp.');const used=q0();s.p.filter(p=>p.origin===u&&p.claim!==null).forEach(p=>used[p.claim]++);if(used.some((n,i)=>n>g.q[i]))fail('Gán vượt số liệu nguồn cũ.')}
 unique(s.log,'id','nhật ký');unique(s.media,'id','mục lục ảnh');
 const links=e=>e.potIds===null||(Array.isArray(e.potIds)&&new Set(e.potIds).size===e.potIds.length&&e.potIds.every(x=>pids.has(x)));
 for(const e of s.log)if(!has(TASKS,e.t)||!date(e.d)||!str(e.u,180)||!str(e.label,500)||!str(e.m,5000)||!str(e.n,500)||!links(e)||(has(e,'careAction')&&(!['water','fertilize'].includes(e.careAction)||e.t!=='other'||!e.at||!e.potIds?.length))||(has(e,'careAction')&&(!str(e.at,40)||!Number.isFinite(Date.parse(e.at)))))fail('Nhật ký không hợp lệ.');
 for(const e of s.media)if(!str(e.at,40)||!date(e.at.slice(0,10))||!str(e.u,180)||!str(e.label,500)||!str(e.tag,200)||!str(e.note,1000)||!str(e.name,500)||typeof e.video!=='boolean'||!str(e.link,5000)||!str(e.thumb,2e6)||!links(e))fail('Mục lục ảnh không hợp lệ.');
 if(!plain(s.every)||Object.keys(TASKS).some(k=>!int(s.every[k],0,36500)))fail('Chu kỳ nhắc sai.');
 return s;
}
function migrate(o){
 if(!plain(o)||!Array.isArray(o.t)||!Array.isArray(o.p)||o.schemaVersion!==undefined&&o.schemaVersion!==1)fail('Đây không phải sao lưu v1.');
 const s=fresh(), n=v=>typeof v==='number'?v:typeof v==='string'&&v.trim()!==''?Number(v):NaN;
 s.W=n(o.W);s.H=n(o.H);
 s.t=o.t.map(x=>({n:x?.n,d:n(x?.d),c:x?.c}));if(!s.t.every(typeOk))fail('Loại chậu v1 không hợp lệ.');
 const b=o.b===undefined?[]:o.b;if(!Array.isArray(b))fail('Danh sách luống v1 sai.');
 const labels=new Map([['loose','Chậu lẻ'],['*','Cả vườn']]);
 let count=o.p.length;
 if(count>MAX)fail('Quá giới hạn chậu.');
 const oldQ=q=>q===undefined?q0():qok(q)?q.slice():fail('9 ô thống kê sai.');
 for(let i=0;i<b.length;i++){
  const bd=b[i];if(!plain(bd))fail('Luống v1 sai.');
  const k=n(bd.k),r=n(bd.r),c=n(bd.c),g=n(bd.g),x=n(bd.x),y=n(bd.y);
  if(!int(k,0,s.t.length-1)||!int(r,1,MAX)||!int(c,1,MAX)||!finite(g)||g<0||!finite(x)||!finite(y))fail('Thông số luống v1 sai.');
  const u=bd.u===undefined?'legacy-bed-'+i:String(bd.u),name=String(bd.id||'A'+(i+1));if(labels.has(u)||!validId(u))fail('ID nguồn v1 trùng hoặc sai.');
  labels.set(u,'Luống '+name); count+=r*c;if(count>MAX)fail('Quá giới hạn chậu.');
  s.groups.push({u,name,archived:false});s.legacy.push({u,name:'Luống '+name,count:r*c,q:oldQ(bd.q)});
  const d=s.t[k].d/100,st=d+g/100;
  for(let ri=0;ri<r;ri++)for(let ci=0;ci<c;ci++)s.p.push({id:'v1b-'+i+'-'+ri+'-'+ci,k,x:x+d/2+ci*st,y:y+d/2+ri*st,group:u,origin:u,q:null,claim:null,deleted:false});
 }
 s.legacy.push({u:'loose',name:'Chậu lẻ',count:o.p.length,q:oldQ(o.lq)});
 o.p.forEach((p,i)=>{if(!plain(p))fail('Chậu lẻ v1 sai.');s.p.push({id:'v1p-'+i,k:n(p.k),x:n(p.x),y:n(p.y),group:null,origin:'loose',q:null,claim:null,deleted:false})});
 const list=(k)=>o[k]===undefined?[]:Array.isArray(o[k])?o[k]:fail(k+' v1 sai.');
 s.log=list('log').map((e,i)=>{if(!plain(e))fail('Nhật ký v1 sai.');const u=String(e.u??'*');return {...clone(e),id:String(e.id??'v1log-'+i),u,label:labels.get(u)||'Nguồn cũ '+u,potIds:null,m:String(e.m??''),n:String(e.n??'')}});
 s.media=list('media').map((e,i)=>{if(!plain(e))fail('Mục lục ảnh v1 sai.');const u=String(e.u??'*');return {...clone(e),id:String(e.id??'v1media-'+i),u,label:labels.get(u)||'Nguồn cũ '+u,potIds:null,tag:String(e.tag??'Khác'),note:String(e.note??''),name:String(e.name??''),link:String(e.link??''),thumb:String(e.thumb??''),video:Boolean(e.video)}});
 for(const k in TASKS)if(o.every&&has(o.every,k))s.every[k]=n(o.every[k]);
 return validate(s);
}
function decode(raw){let o;try{o=JSON.parse(raw)}catch{fail('JSON không đọc được.')}return o?.schemaVersion===2?validate(o):migrate(o)}
function radius(s,p){return s.t[p.k].d/200}
function boundary(s,p){const r=radius(s,p);return Math.max(0,r-p.x,r-p.y,p.x+r-s.W,p.y+r-s.H)}
function overlap(s,p,q){return Math.max(0,radius(s,p)+radius(s,q)-Math.hypot(p.x-q.x,p.y-q.y))}
function geometryCheck(old,s,changed){
 const ids=new Set(changed),oldP=new Map(active(old).map(p=>[p.id,p])),list=active(s),moving=list.filter(p=>ids.has(p.id));
 for(const p of moving){
  const prev=oldP.get(p.id),oldB=prev?boundary(old,prev):0;
  if(boundary(s,p)>oldB+EPS)return 'Chậu vượt biên vườn.';
  for(const q of list){
   if(q.id===p.id||(ids.has(q.id)&&p.id>q.id))continue;
   const prevQ=oldP.get(q.id), before=prev&&prevQ?overlap(old,prev,prevQ):0;
   if(overlap(s,p,q)>before+EPS)return 'Vị trí bị chồng chậu.';
  }
 }
 return '';
}
function initialViolations(s){let edge=0, pairs=0;const list=active(s);for(let i=0;i<list.length;i++){if(boundary(s,list[i])>EPS)edge++;for(let j=0;j<i;j++)if(overlap(s,list[i],list[j])>EPS)pairs++}return {edge,pairs}}
function inside(x,y,points){
 let v=false;for(let i=0,j=points.length-1;i<points.length;j=i++){
  const [a,b]=points[i],[c,d]=points[j],cross=(x-a)*(d-b)-(y-b)*(c-a);
  if(Math.abs(cross)<EPS&&x>=Math.min(a,c)-EPS&&x<=Math.max(a,c)+EPS&&y>=Math.min(b,d)-EPS&&y<=Math.max(b,d)+EPS)return true;
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)v=!v;
 }return v;
}
function grid(s,opts){
 const {k,rows,cols,gx,gy,x,y,group=null}=opts;
 if(!int(k,0,s.t.length-1)||!int(rows,1,MAX)||!int(cols,1,MAX)||rows*cols+s.p.length>MAX||![gx,gy,x,y].every(finite)||gx<0||gy<0)fail('Thông số tạo chậu không hợp lệ.');
 const rad=s.t[k].d/200,stepX=rad*2+gx/100,stepY=rad*2+gy/100,p=[];
 for(let ri=0;ri<rows;ri++)for(let ci=0;ci<cols;ci++)p.push({id:'preview-'+ri+'-'+ci,k,x:x+rad+ci*stepX,y:y+rad+ri*stepY,group,origin:null,q:null,claim:null,deleted:false});
 return p;
}
function reconcile(s){
 const assigned=q0(), rows=s.legacy.map(g=>({u:g.u,name:g.name,original:g.q.slice(),remaining:g.q.slice(),count:active(s).filter(p=>p.origin===g.u).length,unknown:active(s).filter(p=>p.origin===g.u&&p.q===null).length}));
 for(const p of s.p){if(!p.deleted&&p.q!==null)assigned[p.q]++;if(p.claim!==null){const g=rows.find(g=>g.u===p.origin);g.remaining[p.claim]--}}
 for(const g of rows){g.warning=sum(g.remaining)>g.unknown}
 return {assigned,rows,unknown:active(s).filter(p=>p.q===null).length};
}
const api={KEY,MAX,TASKS,COLORS,BLOOM,clone,ID,fresh,validate,migrate,decode,active,radius,boundary,overlap,geometryCheck,initialViolations,inside,grid,reconcile,sum,q0,date};
root.Vuon=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
