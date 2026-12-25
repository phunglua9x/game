/* Phòng chơi dùng chung cho các game gia đình.
   Tivi là màn hình chung và giữ toàn bộ luật chơi; điện thoại quét mã vào phòng, chỉ gửi lệnh.
   Nối bằng PeerJS (WebRTC), giống Biệt đội săn thú. Thêm ?thu=1 để thử trên một máy (các tab nói chuyện qua BroadcastChannel). */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const CDN='https://cdn.jsdelivr.net/npm/';
/* 8 màu đầu khớp thứ tự xe trong tấm hình xe-dua, xe-dung: đỏ, xanh dương, vàng, xanh lá, cam, trắng, đen, xanh ngọc */
const COLORS=['#ff5a5a','#4a9bff','#ffd21f','#46d36a','#ff9a2e','#f4f4f4','#8a8a9e','#2fd9c8','#c38bff','#ff7bd5','#b5e04a','#ffb38a','#7a8cff','#ff4fa0','#9ef0ff','#e0c070','#a0ffb0','#ff8a8a','#c0a0ff','#80d0ff'];
const CNAMES=['Đỏ','Xanh dương','Vàng','Xanh lá','Cam','Trắng','Đen','Xanh ngọc','Tím','Hồng','Xanh chuối','Cam nhạt','Xanh tím','Hồng đậm','Xanh nhạt','Vàng đất','Xanh bạc hà','Đỏ nhạt','Tím nhạt','Xanh trời'];
/* thứ tự khớp tấm hình con-vat (4x3) */
const AVS=['🦊','🐼','🐻','🐸','🐷','🐶','🐵','🐱','🐰','🐮','🐭','🐔'];
if(window.CanvasRenderingContext2D&&!CanvasRenderingContext2D.prototype.roundRect)CanvasRenderingContext2D.prototype.roundRect=function(x,y,w,h,r){r=Math.min(+r||0,Math.abs(w)/2,Math.abs(h)/2);this.moveTo(x+r,y);this.arcTo(x+w,y,x+w,y+h,r);this.arcTo(x+w,y+h,x,y+h,r);this.arcTo(x,y+h,x,y,r);this.arcTo(x,y,x+w,y,r);this.closePath();return this};
const TEST=/[?&]thu=1/.test(location.search);
let SOLO=false; /* chơi thử trên một điện thoại: tivi và tay cầm chung một màn hình */
const LOCAL=()=>TEST||SOLO;
const now=()=>performance.now();
/* ---------- Ảnh vẽ thêm (Gemini): tấm nhiều hình chia lưới, nền hồng #FF00FF được tách ra. Chưa có ảnh thì trả null để game dùng hình cũ ---------- */
const HINH=(document.currentScript&&document.currentScript.src||'').replace(/chung\/phong\.js.*$/,'hinh/');
const sheets={};
function keyOut(c){const g=c.getContext('2d');const d=g.getImageData(0,0,c.width,c.height),a=d.data;
  for(let i=0;i<a.length;i+=4){const r=a[i],gg=a[i+1],b=a[i+2];
    /* càng gần màu hồng tím thì càng trong suốt; viền lẫn hồng được bớt hồng */
    const m=Math.min(r,b)-gg;if(m>90&&r>150&&b>150)a[i+3]=0;else if(m>40&&r>120&&b>120){const k=(m-40)/50;a[i+3]=Math.round(a[i+3]*(1-k));const avg=gg;a[i]=Math.round(r-(r-avg)*k*.8);a[i+2]=Math.round(b-(b-avg)*k*.8)}}
  g.putImageData(d,0,0);return c}
function trim(c){const g=c.getContext('2d'),d=g.getImageData(0,0,c.width,c.height).data;let x0=c.width,y0=c.height,x1=-1,y1=-1;
  for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(d[(y*c.width+x)*4+3]>16){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  if(x1<0)return c;const o=document.createElement('canvas');o.width=x1-x0+1;o.height=y1-y0+1;o.getContext('2d').drawImage(c,-x0,-y0);return o}
/* Cắt tấm nhiều hình: tách nền cả tấm, dò từng mảng hình liền nhau, gán mảng vào ô theo tâm (lưới hơi lệch vẫn đúng), cắt khung bao của từng ô */
function cutSheet(im,cols,rows,max){
  const W0=Math.min(im.width,2048),k0=W0/im.width,H0=Math.round(im.height*k0);
  const full=document.createElement('canvas');full.width=W0;full.height=H0;full.getContext('2d').drawImage(im,0,0,W0,H0);keyOut(full);
  const sw=Math.min(256,W0),sk=sw/W0,sh=Math.max(1,Math.round(H0*sk));const sm=document.createElement('canvas');sm.width=sw;sm.height=sh;sm.getContext('2d').drawImage(full,0,0,sw,sh);
  const A=sm.getContext('2d').getImageData(0,0,sw,sh).data,lab=new Int32Array(sw*sh).fill(-1),boxes=[];
  for(let i=0;i<sw*sh;i++){if(lab[i]>=0||A[i*4+3]<40)continue;const id=boxes.length,bx={x0:1e9,y0:1e9,x1:-1,y1:-1,n:0,sx:0,sy:0};boxes.push(bx);const st=[i];lab[i]=id;
    while(st.length){const j=st.pop(),x=j%sw,y=(j/sw)|0;bx.n++;bx.sx+=x;bx.sy+=y;if(x<bx.x0)bx.x0=x;if(x>bx.x1)bx.x1=x;if(y<bx.y0)bx.y0=y;if(y>bx.y1)bx.y1=y;
      for(const [dx,dy] of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=sw||Y>=sh)continue;const q=Y*sw+X;if(lab[q]<0&&A[q*4+3]>=40){lab[q]=id;st.push(q)}}}}
  const cells=Array.from({length:cols*rows},()=>null),cw=sw/cols,ch=sh/rows,minN=sw*sh/(cols*rows)*.004;
  for(const b of boxes){if(b.n<minN)continue;const cx=b.sx/b.n,cy=b.sy/b.n,ci=Math.min(cols-1,Math.floor(cx/cw))+Math.min(rows-1,Math.floor(cy/ch))*cols;
    const c=cells[ci];if(!c)cells[ci]={x0:b.x0,y0:b.y0,x1:b.x1,y1:b.y1};else{c.x0=Math.min(c.x0,b.x0);c.y0=Math.min(c.y0,b.y0);c.x1=Math.max(c.x1,b.x1);c.y1=Math.max(c.y1,b.y1)}}
  return cells.map((c,i)=>{if(!c){const q=i%cols,r=(i/cols)|0;c={x0:q*cw,y0:r*ch,x1:(q+1)*cw-1,y1:(r+1)*ch-1}}
    const x=Math.max(0,Math.floor((c.x0-1)/sk)),y=Math.max(0,Math.floor((c.y0-1)/sk)),w=Math.min(W0-x,Math.ceil((c.x1-c.x0+3)/sk)),h=Math.min(H0-y,Math.ceil((c.y1-c.y0+3)/sk));
    const sc=Math.min(1,max/Math.max(w,h)),o=document.createElement('canvas');o.width=Math.max(1,Math.round(w*sc));o.height=Math.max(1,Math.round(h*sc));
    o.getContext('2d').drawImage(full,x,y,w,h,0,0,o.width,o.height);return trim(o)})}
function sheet(name,cols,rows,opt){opt=opt||{};const k=name+cols+'x'+rows;if(sheets[k])return sheets[k];
  return sheets[k]=new Promise(ok=>{const im=new Image();im.onload=()=>{try{
      if(opt.key===false){ok([im]);return}
      ok(cutSheet(im,cols,rows,opt.max||256))}catch(e){console.warn(e);ok(null)}};im.onerror=()=>ok(null);im.src=HINH+name+'.png?v='+(opt.v||'1')});}
/* hình đại diện: dùng tấm con-vat nếu có, không thì vẽ emoji */
let AVART=null;sheet('con-vat',4,3,{max:160}).then(a=>AVART=a);
function avatar(g,av,x,y,s){const i=AVS.indexOf(av);const im=AVART&&i>=0&&AVART[i];
  if(im){const k=s/Math.max(im.width,im.height);g.drawImage(im,x-im.width*k/2,y-im.height*k/2,im.width*k,im.height*k)}
  else{const ta=g.textAlign,tb=g.textBaseline;g.font=`${Math.round(s*.85)}px sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(av,x,y+s*.04);g.textAlign=ta;g.textBaseline=tb}}
if(TEST)addEventListener('error',e=>{const d=document.createElement('pre');d.style.cssText='position:fixed;left:0;bottom:0;z-index:99;background:#900;color:#fff;font:12px monospace;white-space:pre-wrap;margin:0;max-height:40%;overflow:auto';d.textContent='LỖI: '+e.message+' @'+(e.filename||'').split('/').pop()+':'+e.lineno+':'+e.colno;(document.body||document.documentElement).append(d)});
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const load=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(Error('load'));document.head.append(s)});
const needPeer=()=>window.Peer?Promise.resolve():load(CDN+'peerjs@1.5.5/dist/peerjs.min.js').catch(()=>load('https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js'));
const store={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const el=(tag,props,...kids)=>{const e=document.createElement(tag);if(props)for(const k in props){if(k==='style')e.style.cssText=props[k];else if(k in e)e[k]=props[k];else e.setAttribute(k,props[k])}for(const k of kids)if(k!=null)e.append(k);return e};
const sendRaw=(c,m)=>{try{if(c&&c.open)c.send(m)}catch(e){}};

/* ---------- Âm thanh nhỏ, tự tổng hợp, không cần tải file ---------- */
let AC=null;
function wake(){try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume()}catch(e){}}
const SFX={tick:[[660,.06]],go:[[880,.12],[1320,.18]],good:[[660,.08],[990,.14]],bad:[[220,.18,'sawtooth']],pop:[[520,.05]],coin:[[988,.06],[1319,.1]],win:[[523,.12],[659,.12],[784,.12],[1047,.3]],boom:[[90,.3,'sawtooth']],buzz:[[160,.25,'square']]};
function sfx(n,vol){if(!AC)return;const seq=SFX[n];if(!seq)return;let t=AC.currentTime;for(const [f,d,type] of seq){const o=AC.createOscillator(),g=AC.createGain();o.type=type||'triangle';o.frequency.value=f;g.gain.setValueAtTime((vol||.18),t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g).connect(AC.destination);o.start(t);o.stop(t+d+.02);t+=d*.85}}
let viVoice=null;function pickVoice(){try{const vs=speechSynthesis.getVoices();viVoice=vs.find(v=>/^vi/i.test(v.lang))||null}catch(e){}}
try{pickVoice();speechSynthesis.onvoiceschanged=pickVoice}catch(e){}
function say(t){try{if(!window.speechSynthesis)return false;speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='vi-VN';if(viVoice)u.voice=viVoice;u.rate=1;speechSynthesis.speak(u);return true}catch(e){return false}}
const canSay=()=>!!viVoice;

/* ---------- Đường nối: PeerJS thật, hoặc BroadcastChannel khi thử trên một máy ---------- */
function mini(){const h={};return{on(k,f){(h[k]=h[k]||[]).push(f)},emit(k,...a){for(const f of h[k]||[])try{f(...a)}catch(e){console.error(e)}}}}
function localHost(name,onConn,onReady){
  const bc=new BroadcastChannel('phong-'+name),conns={};
  bc.onmessage=e=>{const d=e.data;if(!d||d.to!=='tv')return;let c=conns[d.from];
    if(d.k==='open'){if(c){c.open=false;c.emit('close')}c=conns[d.from]=Object.assign(mini(),{open:true,send(m){bc.postMessage({to:d.from,k:'data',m})}});onConn(c);bc.postMessage({to:d.from,k:'opened'});return}
    if(!c)return;if(d.k==='data')c.emit('data',d.m);if(d.k==='close'){c.open=false;c.emit('close');delete conns[d.from]}};
  setTimeout(onReady,50);return{destroy(){bc.close()}};
}
function localDial(name,cb){
  const bc=new BroadcastChannel('phong-'+name),me='p'+Math.random().toString(36).slice(2);
  const c=Object.assign(mini(),{open:false,send(m){if(c.open)bc.postMessage({to:'tv',from:me,k:'data',m})},close(){bc.postMessage({to:'tv',from:me,k:'close'});c.open=false;bc.close()}});
  bc.onmessage=e=>{const d=e.data;if(!d||d.to!==me)return;if(d.k==='opened'){c.open=true;c.emit('open')}if(d.k==='data')c.emit('data',d.m)};
  bc.postMessage({to:'tv',from:me,k:'open'});addEventListener('pagehide',()=>c.close());
  let tries=0;const iv=setInterval(()=>{if(c.open||++tries>20)return clearInterval(iv);bc.postMessage({to:'tv',from:me,k:'open'})},500);
  cb(c);return{destroy(){c.close()}};
}

/* ---------- Khung trang: menu, phòng chờ tivi, tay cầm ---------- */
function shell(cfg){
  document.title=cfg.title;
  const back=cfg.back||'../';
  document.body.append(
    el('canvas',{id:'cv',width:cfg.w||1280,height:cfg.h||720,'aria-label':'Màn hình game'}),
    el('main',{id:'menu',className:'full'},
      el('h1',{innerHTML:cfg.titleHtml||cfg.title}),
      el('p',{textContent:cfg.blurb||''}),
      el('div',{className:'btns'},el('button',{id:'mTv',className:'go',textContent:'Mở trên tivi'}),el('button',{id:'mPad',textContent:'Dùng làm tay cầm'}),el('button',{id:'mSolo',textContent:'Chơi thử trên điện thoại này'})),
      el('p',{id:'mNote',textContent:'Tivi là màn hình chung, mỗi người cầm một điện thoại. '+(cfg.max?('Tối đa '+cfg.max+' người.'):'')}),
      el('a',{href:back,textContent:'← Các game khác'})),
    el('section',{id:'lobby',className:'full veil',hidden:true},
      el('div',{id:'join'},el('div',{id:'qr',textContent:'Đang tạo phòng…'}),el('div',{id:'code',textContent:'····'}),el('small',{id:'joinHint',textContent:'Mở camera điện thoại, quét mã để vào chơi'})),
      el('div',{},el('h2',{id:'lobbyT',textContent:cfg.title}),el('div',{id:'results',hidden:true}),el('div',{id:'seats'}),el('div',{id:'tvOpts'}),el('div',{id:'lobbyNote'}),el('button',{id:'tvStart',className:'go',textContent:'Bắt đầu'})),
      el('a',{id:'lobbyBack',href:back,textContent:'← Các game khác'})),
    el('div',{id:'padTop',hidden:true},el('span',{className:'av',id:'pAv'}),el('span',{className:'nm',id:'pNm'}),el('small',{id:'pNet'})),
    el('form',{id:'pJoin',className:'padv',hidden:true},el('h2',{textContent:cfg.title}),el('div',{textContent:'Nhập mã 4 số trên tivi'}),el('input',{id:'codeIn',inputMode:'numeric',maxLength:4,autocomplete:'off',pattern:'[0-9]*'}),el('button',{className:'go',textContent:'Vào chơi'}),el('div',{id:'pMsg'}),el('a',{href:back,textContent:'← Các game khác',style:'color:var(--dim);margin-top:20px'})),
    el('section',{id:'pLobby',className:'padv',hidden:true},
      el('div',{id:'pRes',hidden:true}),
      el('h3',{textContent:'Chọn con vật của bạn'}),el('div',{id:'avs'}),
      el('h3',{textContent:'Tên của bạn'}),el('input',{id:'nameIn',maxLength:12,autocomplete:'off',placeholder:'Ví dụ: Bin'}),
      el('div',{id:'pLead',hidden:true},el('h3',{textContent:'Bạn là đội trưởng',style:'margin:6px 0'}),el('div',{id:'padOpts'})),
      el('div',{id:'pWait'}),el('button',{id:'padStart',className:'go',hidden:true,textContent:'Bắt đầu'})),
    el('section',{id:'pWaitV',className:'padv',hidden:true,textContent:'Ván đang chơi. Chờ ván sau nhé!'}),
    el('section',{id:'pGame',className:'padv',hidden:true}));
  const cv=$('cv');return cv;
}
function optRow(def,cur,onPick){
  const row=el('div',{className:'optrow'},el('b',{textContent:def.n}));
  for(const [v,name] of def.v){const b=el('button',{type:'button',textContent:name});b.setAttribute('aria-pressed',String(cur===v));b.onclick=()=>onPick(def.k,v);row.append(b)}
  return row;
}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a}

/* ---------- Tivi ---------- */
function tv(cfg){
  const max=cfg.max||8,min=SOLO?(cfg.soloMin||cfg.min||1):(cfg.min||1),key='gd-'+cfg.id;
  const R={players:Array(max).fill(null),phase:'menu',code:null,opts:{},last:null,
    live:()=>R.players.filter(p=>p&&!p.lost),all:()=>R.players.filter(Boolean),
    send(p,d){if(p&&!p.lost)sendRaw(p.conn,{t:'g',d})},
    each(d){for(const p of R.live())sendRaw(p.conn,{t:'g',d})},
    leader:()=>R.live().sort((a,b)=>a.seq-b.seq)[0]||null,
    toLobby,startGame,refresh,sfx,say,canSay};
  const saved=store.get(key+'-opts',{});
  for(const d of cfg.opts||[])R.opts[d.k]=d.v.some(x=>x[0]===saved[d.k])?saved[d.k]:d.d;
  let seq=0;
  function setOpt(k,v){const d=(cfg.opts||[]).find(d=>d.k===k);if(!d||!d.v.some(x=>x[0]===v)||R.phase!=='lobby')return;R.opts[k]=v;store.set(key+'-opts',R.opts);sfx('pop');refresh()}
  function refresh(){
    if(R.phase==='lobby'){
      const S=$('seats');S.innerHTML='';const per=max>8?5:4;S.style.gridTemplateColumns=`repeat(${per},minmax(0,1fr))`;S.classList.toggle('many',max>8);const shown=Math.max(per,Math.min(max,Math.ceil((R.all().length+1)/per)*per));
      for(let i=0;i<shown;i++){const p=R.players[i];const d=el('div');d.style.setProperty('--c',COLORS[i]);
        if(p){d.append(el('b',{textContent:p.av}),p.name+(p===R.leader()?' ⭐':''));if(p.lost)d.className='lost'}else{d.className='off';d.append(el('b',{textContent:'＋'}),'Trống')}S.append(d)}
      const O=$('tvOpts');const ok=JSON.stringify(R.opts);if(O.dataset.k!==ok){O.dataset.k=ok;O.innerHTML='';for(const d of cfg.opts||[])O.append(optRow(d,R.opts[d.k],setOpt))}
      const n=R.live().length;$('tvStart').disabled=n<min;
      $('lobbyNote').textContent=n<min?(min>1?`Cần ít nhất ${min} người để chơi.`:'Quét mã trên điện thoại để vào phòng.'):'Đội trưởng (có ⭐) bấm Bắt đầu trên điện thoại, hoặc bấm nút dưới đây.';
    }
    tell();
  }
  function tell(){const L=R.leader();for(const p of R.live()){
    sendRaw(p.conn,{t:'lob',last:R.last,phase:R.phase,lead:p===L,opts:R.opts,defs:cfg.opts||[],slot:p.slot,color:COLORS[p.slot],n:R.live().length,min,wait:!!p.wait})}}
  function startGame(){if(R.phase!=='lobby'||R.live().length<min)return;
    for(const p of R.all())p.wait=false;
    R.phase='game';$('lobby').hidden=true;sfx('go');
    for(const p of R.live())sendRaw(p.conn,{t:'view',v:'game'});
    cfg.onStart&&cfg.onStart(R.live(),R.opts);tell()}
  function toLobby(results){
    R.phase='lobby';$('lobby').hidden=false;R.last=results||null;
    for(let i=0;i<max;i++){const p=R.players[i];if(p&&p.lost)R.players[i]=null}
    const box=$('results');box.hidden=!results;
    if(results){box.innerHTML='';box.append(el('b',{textContent:results.title||'Kết quả ván vừa rồi'}));const ol=el('ol');for(const r of results.rows||[])ol.append(el('li',{textContent:r}));box.append(ol)}
    for(const p of R.live())sendRaw(p.conn,{t:'view',v:'lobby'});
    refresh();setTimeout(()=>$('tvStart').focus(),50);
  }
  function hear(c,m){
    if(!m||typeof m!=='object')return;let p=R.all().find(p=>p.conn===c);
    if(m.t==='hi'){
      const id=String(m.id||'').slice(0,40);
      if(!p){p=R.all().find(p=>p.id===id);
        if(p){if(p.conn&&p.conn!==c)try{p.conn.close&&p.conn.close()}catch(e){}Object.assign(p,{conn:c,lost:false})}
        else{const s=R.players.indexOf(null);if(s<0)return sendRaw(c,{t:'full'});
          p=R.players[s]={slot:s,id,conn:c,lost:false,seq:++seq,color:COLORS[s],cname:CNAMES[s],name:'',av:AVS[s%AVS.length],score:0,wait:false};
          if(R.phase==='game')p.wait=!(cfg.onJoin&&cfg.onJoin(p));sfx('pop')}}
      prof(p,m);p.seen=now();
      sendRaw(c,{t:'ok',slot:p.slot,color:p.color});sendRaw(c,{t:'view',v:R.phase==='game'?(p.wait?'wait':'game'):'lobby'});
      if(R.phase==='game'&&!p.wait&&cfg.onBack)cfg.onBack(p);
      return refresh();
    }
    if(!p)return sendRaw(c,{t:'who'});
    p.seen=now();if(p.lost){p.lost=false;if(R.phase==='game'&&cfg.onBack)cfg.onBack(p);refresh()}
    if(m.t==='ping')return sendRaw(c,{t:'pong',a:m.a,b:now()});
    if(m.t==='prof'){prof(p,m);return refresh()}
    if(m.t==='start'&&p===R.leader())return startGame();
    if(m.t==='opt'&&p===R.leader())return setOpt(m.k,m.v);
    if(m.t==='g'&&R.phase==='game'&&!p.wait&&cfg.onMsg)cfg.onMsg(p,m.d||{});
  }
  function prof(p,m){if(typeof m.name==='string'){const n=m.name.replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,12);p.name=n||('Bạn '+(p.slot+1))}else if(!p.name)p.name='Bạn '+(p.slot+1);
    if(AVS.includes(m.av))p.av=m.av}
  function gone(c){const p=R.all().find(p=>p.conn===c);if(!p||p.lost)return;
    if(R.phase==='lobby'){R.players[p.slot]=null}else{p.lost=true;cfg.onLeave&&cfg.onLeave(p)}refresh()}
  setInterval(()=>{const t=now();for(const p of R.live())if(t-p.seen>10000)gone(p.conn);if(R.phase==='lobby')tell()},1000);
  $('tvStart').onclick=startGame;

  function open(tries){
    const code=TEST?'1234':SOLO?String(SOLO):String(1000+Math.random()*9000|0);const name='gd-'+cfg.id+'-'+code;
    const onConn=c=>{c.on('data',m=>hear(c,m));c.on('close',()=>gone(c))};
    if(LOCAL()){localHost(name,onConn,()=>{R.code=code;showCode()});return}
    const peer=new Peer(name);let opened=false;
    peer.on('open',()=>{opened=true;R.code=code;showCode()});
    peer.on('error',()=>{if(opened)return;peer.destroy();if(tries)setTimeout(open,800,tries-1);else $('qr').textContent='Chưa tạo được phòng. Kiểm tra mạng rồi mở lại trang.'});
    peer.on('disconnected',()=>{if(opened)setTimeout(()=>{if(!peer.destroyed&&peer.disconnected)peer.reconnect()},2000)});
    peer.on('connection',onConn);
  }
  let qrReady=false;
  function showCode(){if(!R.code)return;$('code').textContent=R.code;
    const url=location.origin+location.pathname+(TEST?'?thu=1':'')+'#'+R.code;
    $('joinHint').textContent=/^http/.test(location.protocol)?'Mở camera điện thoại, quét mã để vào chơi':'Cần đưa trang này lên web thì điện thoại mới vào được';
    if(window.qrcode){const q=qrcode(0,'M');q.addData(url);q.make();$('qr').innerHTML=q.createSvgTag({cellSize:4,margin:6,scalable:true})}else if(qrReady)$('qr').textContent='Mở trang game trên điện thoại, bấm "Dùng làm tay cầm" rồi nhập mã';}
  R.begin=async()=>{
    wake();$('menu').hidden=true;R.phase='lobby';$('lobby').hidden=false;refresh();
    if(!SOLO)try{document.documentElement.requestFullscreen().catch(()=>{})}catch(e){}
    if(!LOCAL())try{await needPeer()}catch(e){$('qr').textContent='Không tải được phần kết nối. Kiểm tra mạng rồi mở lại trang.';return}
    load(CDN+'qrcode-generator@1.4.4/qrcode.js').catch(()=>{}).then(()=>{qrReady=true;showCode()});open(3);
    setTimeout(()=>$('tvStart').focus(),100);
  };
  return R;
}

/* ---------- Điện thoại ---------- */
function pad(cfg){
  const key='gd-me';
  let myId=store.get('gd-id',null);if(!myId){myId=Math.random().toString(36).slice(2)+Date.now().toString(36);store.set('gd-id',myId)}
  const tp=TEST&&(location.search.match(/[?&]p=(\d+)/)||[])[1];
  const me=tp?{name:'Thử '+tp,av:AVS[tp%AVS.length]}:store.get(key,{name:'',av:AVS[Math.random()*8|0]});if(tp)myId='thu'+tp;
  const P={conn:null,slot:-1,color:'#fff',view:'join',seen:0,re:0,lead:false,off:[],el:$('pGame'),
    send(d){sendRaw(P.conn,{t:'g',d})},tvNow:()=>now()+(P.off.length?best().o:0),rtt:()=>P.off.length?best().r:0,me,sfx};
  const best=()=>P.off.reduce((a,b)=>b.r<a.r?b:a);
  function show(v){P.view=v;$('pJoin').hidden=v!=='join';$('pLobby').hidden=v!=='lobby';$('pGame').hidden=v!=='game';$('pWaitV').hidden=v!=='wait';$('padTop').hidden=v==='join';
    if(v!=='join')lockOn();cfg.onView&&cfg.onView(v)}
  function top(){$('pAv').textContent=me.av;$('pNm').textContent=(me.name||('Bạn '+(P.slot+1)));document.body.style.setProperty('--c',P.color);$('padTop').style.setProperty('--c',P.color)}
  const A=$('avs');for(const a of AVS){const b=el('button',{type:'button',textContent:a});b.onclick=()=>{me.av=a;save()};A.append(b)}
  $('nameIn').value=me.name;$('nameIn').oninput=()=>{me.name=$('nameIn').value.slice(0,12);save(true)};
  let saveT=0;function save(slow){if(!tp)store.set(key,me);for(const b of A.children)b.setAttribute('aria-pressed',String(b.textContent===me.av));top();clearTimeout(saveT);saveT=setTimeout(()=>sendRaw(P.conn,{t:'prof',name:me.name,av:me.av}),slow?400:0)}
  save();
  $('padStart').onclick=()=>{wake();sendRaw(P.conn,{t:'start'})};
  function hear(m){if(!m)return;P.seen=now();
    if(m.t==='full'){$('pMsg').textContent='Phòng đã đủ người rồi. Chờ lượt sau nhé.';return}
    if(m.t==='who')return sendRaw(P.conn,{t:'hi',id:myId,name:me.name,av:me.av});
    if(m.t==='ok'){P.slot=m.slot;P.color=m.color;top();return}
    if(m.t==='pong'){const t=now(),r=t-m.a;P.off.push({r,o:m.b-(m.a+t)/2});if(P.off.length>12)P.off.shift();$('pNet').textContent=Math.round(best().r)+' ms';return}
    if(m.t==='view'){show(m.v);return}
    if(m.t==='lob'){P.lead=m.lead;P.color=m.color||P.color;top();
      $('pLead').hidden=$('padStart').hidden=!m.lead||m.phase!=='lobby';const O=$('padOpts');const ok=JSON.stringify([m.lead,m.opts,(m.defs||[]).map(d=>d.k)]);
      if(O.dataset.k!==ok){O.dataset.k=ok;O.innerHTML='';if(m.lead)for(const d of m.defs||[])O.append(optRow(d,m.opts[d.k],(k,v)=>sendRaw(P.conn,{t:'opt',k,v})))}
      $('padStart').disabled=m.n<m.min;
      $('pWait').textContent=m.lead?(m.n<m.min?`Cần ít nhất ${m.min} người.`:''):'Vào rồi! Chờ đội trưởng bấm Bắt đầu. Nhìn lên tivi nhé.';
      const rs=$('pRes');rs.hidden=!m.last;if(m.last){rs.innerHTML='';rs.append(el('b',{textContent:m.last.title||'Kết quả'}));const ol=el('ol');for(const r of m.last.rows||[])ol.append(el('li',{textContent:r}));rs.append(ol)}
      cfg.onLobby&&cfg.onLobby(m);return}
    if(m.t==='g')cfg.onMsg&&cfg.onMsg(m.d||{});
  }
  function join(code){$('pMsg').textContent='Đang nối với tivi…';P.code=code;wake();
    if(LOCAL())return dial();needPeer().then(dial,()=>$('pMsg').textContent='Không tải được phần kết nối. Kiểm tra mạng.')}
  function dial(){
    clearTimeout(P.retry);if(P.peer)try{P.peer.destroy()}catch(e){}
    const name='gd-'+cfg.id+'-'+P.code;
    const hook=c=>{P.conn=c;c.on('open',()=>{P.seen=now();sendRaw(c,{t:'hi',id:myId,name:me.name,av:me.av});ping()});c.on('data',hear);c.on('close',()=>{if(P.conn===c)lost(0,'đóng')})};
    if(LOCAL()){P.peer=localDial(name,hook);return}
    const peer=P.peer=new Peer();
    peer.on('open',()=>hook(peer.connect(name,{reliable:true,serialization:'json'})));
    peer.on('disconnected',()=>{if(P.peer===peer&&!peer.destroyed)setTimeout(()=>{if(P.peer===peer&&!peer.destroyed&&peer.disconnected)try{peer.reconnect()}catch(e){}},1500)});
    peer.on('error',e=>{if(P.peer!==peer)return;if(P.conn&&P.conn.open&&P.slot>=0)return;const no=e.type==='peer-unavailable';
      $('pMsg').textContent=no?'Không thấy phòng này. Xem lại mã trên tivi nhé.':'Chưa nối được, đang thử lại…';lost(no&&P.slot<0,e.type)});
  }
  function lost(stop){P.re++;P.conn=null;if(P.slot>=0)$('pNet').textContent='Mất nối, đang nối lại…';clearTimeout(P.retry);if(!stop)P.retry=setTimeout(dial,2000)}
  function ping(){sendRaw(P.conn,{t:'ping',a:now()})}
  setInterval(()=>{if(P.slot<0&&!P.conn)return;ping();if(P.conn&&P.conn.open&&now()-P.seen>9000)lost(0)},1200);
  let lock=null;async function lockOn(){try{if(!lock||lock.released)lock=await navigator.wakeLock.request('screen')}catch(e){}}
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&P.code){lockOn();if(!P.conn||!P.conn.open||now()-P.seen>5000)dial()}});
  document.addEventListener('touchmove',e=>{if(P.view==='game'&&!e.target.closest('.scroll'))e.preventDefault()},{passive:false});
  $('pJoin').onsubmit=e=>{e.preventDefault();const c=$('codeIn').value.trim();if(/^\d{4}$/.test(c))join(c);else $('pMsg').textContent='Mã gồm 4 số trên tivi'};
  P.begin=code=>{document.body.classList.add('pad');$('menu').hidden=true;show('join');if(code){$('codeIn').value=code;join(code)}else setTimeout(()=>$('codeIn').focus(),50)};
  return P;
}

/* ---------- Nút điều khiển dùng chung trên điện thoại ---------- */
const ui={
  /* Nút giữ: gọi cb(true) khi bấm xuống, cb(false) khi thả */
  hold(btn,cb){btn.classList.add('hold');let id=null;
    btn.addEventListener('pointerdown',e=>{e.preventDefault();if(id!=null)return;id=e.pointerId;try{btn.setPointerCapture(id)}catch(_){}btn.classList.add('on');cb(true)});
    const up=e=>{if(e.pointerId!==id)return;id=null;btn.classList.remove('on');cb(false)};
    btn.addEventListener('pointerup',up);btn.addEventListener('pointercancel',up);btn.addEventListener('lostpointercapture',up);
    btn.addEventListener('contextmenu',e=>e.preventDefault())},
  /* Cần lái tròn: cb(x,y) trong khoảng -1..1 */
  stick(box,cb){box.classList.add('stick');box.setAttribute('role','application');box.setAttribute('aria-label','Cần lái');const knob=el('i');box.append(knob);let id=null;
    const at=e=>{const r=box.getBoundingClientRect(),R=r.width/2;let x=(e.clientX-r.left-R)/(R*.7),y=(e.clientY-r.top-R)/(R*.7);const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}
      knob.style.transform=`translate(${x*R*.7}px,${y*R*.7}px)`;cb(x,y)};
    box.addEventListener('pointerdown',e=>{e.preventDefault();if(id!=null)return;id=e.pointerId;try{box.setPointerCapture(id)}catch(_){}at(e)});
    box.addEventListener('pointermove',e=>{if(e.pointerId===id)at(e)});
    const up=e=>{if(e.pointerId!==id)return;id=null;knob.style.transform='';cb(0,0)};
    box.addEventListener('pointerup',up);box.addEventListener('pointercancel',up)},
  /* Thanh trượt ngang: cb(x) trong khoảng 0..1, theo vị trí ngón tay (không cộng dồn, nên trễ mạng không làm lệch) */
  slide(box,cb){let id=null;box.style.touchAction='none';box.setAttribute('role','application');box.setAttribute('aria-label','Vùng kéo');
    const at=e=>{const r=box.getBoundingClientRect();cb(clamp((e.clientX-r.left)/r.width,0,1))};
    box.addEventListener('pointerdown',e=>{e.preventDefault();id=e.pointerId;try{box.setPointerCapture(id)}catch(_){}at(e)});
    box.addEventListener('pointermove',e=>{if(e.pointerId===id)at(e)});
    const up=e=>{if(e.pointerId===id)id=null};box.addEventListener('pointerup',up);box.addEventListener('pointercancel',up)},
  /* Nghiêng máy: cb(v) trong khoảng -1..1. Trên iPhone phải bấm cho phép. Trả về Promise<boolean> */
  /* Nghiêng máy như vô lăng: đo hướng trọng lực trên mặt màn hình, lấy tư thế lúc bật làm thẳng.
     Chạy cả khi máy khóa xoay dọc mà người chơi cầm ngang. cb(v) trong khoảng -1..1. ui.tiltFlip() đảo chiều, ui.tiltZero() lấy lại thẳng */
  async tilt(cb,range){range=range||32;
    try{if(window.DeviceMotionEvent&&typeof DeviceMotionEvent.requestPermission==='function'){const r=await DeviceMotionEvent.requestPermission();if(r!=='granted')return false}}catch(e){return false}
    if(!window.DeviceMotionEvent)return false;
    let zero=null,sign=store.get('gd-tilt-sign',1),last=null,got=false;
    const f=e=>{const g=e.accelerationIncludingGravity;if(!g||g.x==null)return;if(Math.hypot(g.x,g.y)<3)return;got=true;
      const ph=Math.atan2(g.x,g.y);if(zero==null)zero=ph;let d=zero-ph;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;
      last=d;cb(clamp(sign*d*180/Math.PI/range,-1,1))};
    addEventListener('devicemotion',f);
    ui.untilt=()=>removeEventListener('devicemotion',f);ui.tiltZero=()=>{zero=null};ui.tiltFlip=()=>{sign=-sign;store.set('gd-tilt-sign',sign)};
    await new Promise(r=>setTimeout(r,700));if(!got){removeEventListener('devicemotion',f);return false}return true},
  /* Bàn phím (khi dùng máy tính làm tay cầm): mũi tên hoặc WASD, cb(x,y); phím cách hoặc Enter gọi act() */
  keys(cb,act){const k={};const v=()=>[(k.ArrowRight||k.d?1:0)-(k.ArrowLeft||k.a?1:0),(k.ArrowDown||k.s?1:0)-(k.ArrowUp||k.w?1:0)];
    addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return;const n=e.key.length===1?e.key.toLowerCase():e.key;
      if(/^Arrow|^[wasd]$/.test(n)){e.preventDefault();if(!k[n]){k[n]=1;cb(...v())}}else if((n===' '||n==='Enter')&&act&&!e.repeat){e.preventDefault();act()}});
    addEventListener('keyup',e=>{const n=e.key.length===1?e.key.toLowerCase():e.key;if(k[n]){k[n]=0;cb(...v())}})},
  buzz(ms){try{navigator.vibrate&&navigator.vibrate(ms||30)}catch(e){}}
};

/* ---------- Khởi động: menu chọn tivi hay tay cầm; mã trong địa chỉ thì vào thẳng tay cầm ---------- */
function start(cfg){
  const cv=shell(cfg);const g={cv,ctx:cv.getContext('2d'),W:cv.width,H:cv.height};
  const h=location.hash.slice(1);if(h)try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}
  let room=null,P=null;
  const goTv=()=>{room=tv(cfg.tv);g.room=room;cfg.tv.ready&&cfg.tv.ready(room,g);room.begin()};
  const goPad=code=>{P=pad(cfg.pad);g.pad=P;cfg.pad.ready&&cfg.pad.ready(P,g);P.begin(code)};
  $('mTv').onclick=goTv;$('mPad').onclick=()=>goPad('');
  const goSolo=()=>{SOLO=1000+Math.random()*9000|0;document.body.classList.add('solo');goTv();setTimeout(()=>goPad(String(SOLO)),120)};
  $('mSolo').onclick=goSolo;if(/[?&]mot=1/.test(location.search))setTimeout(goSolo,0);
  addEventListener('keydown',e=>{if(e.key==='Enter'&&document.activeElement===document.body&&!$('menu').hidden)goTv()});
  setTimeout(()=>{if(!$('menu').hidden)$('mTv').focus()},100);
  /* chờ script của game chạy xong (biến của game đã sẵn sàng) rồi mới vào thẳng tay cầm */
  if(/^\d{4}$/.test(h))setTimeout(()=>goPad(h),0);
  else if(TEST&&/[?&]tv=1/.test(location.search))setTimeout(goTv,0);
  return g;
}
/* Vòng lặp vẽ với bước luật cố định 60 lần/giây */
function loop(step,draw){let last=now(),acc=0;const STEP=1/60;
  (function f(){const t=now();acc+=Math.min(.25,(t-last)/1000);last=t;while(acc>=STEP){step(STEP);acc-=STEP}draw(acc/STEP);requestAnimationFrame(f)})()}

window.Phong={get SOLO(){return SOLO},sheet,avatar,CNAMES,start,loop,ui,sfx,say,canSay,wake,store,el,clamp,shuffle,COLORS,AVS,TEST,now};
})();
