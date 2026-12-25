'use strict';
(() => {
const $=id=>document.getElementById(id), privateMode=new URLSearchParams(location.search).get('private')==='1';
const KEY='unified-study-review-v1', SESSION='unified-study-session-v1', DAY=86400000;
let cards=[], records={}, selected=new Set(), queue=[], pos=0, flipped=false, studying=false, editId=null, last=null, cloud=null, ready=false, generation=0;
const read=(k,f={})=>{try{return JSON.parse(localStorage.getItem(k)||'null')??f}catch{return f}};
let localOK=true;
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{localOK=false;return false}};
const text=(id,v)=>{$(id).textContent=v};
const isObj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const validReview=x=>isObj(x)&&['known','missed',''].includes(x.rating)&&typeof x.star==='boolean'&&Number.isFinite(x.updated)&&Number.isFinite(x.due)&&Number.isFinite(x.streak);
const blank=()=>({rating:'',star:false,updated:0,due:0,streak:0,count:0});
const rec=c=>records[c.id]||blank();
function extract(html,name){const re=new RegExp('\\bconst\\s+'+name+'\\s*=\\s*\\[');const m=re.exec(html);if(!m)throw Error('問題データが見つかりません: '+name);const start=m.index+m[0].length-1;let depth=0,quoted=false,esc=false;for(let i=start;i<html.length;i++){const ch=html[i];if(quoted){if(esc)esc=false;else if(ch==='\\')esc=true;else if(ch==='"')quoted=false;continue}if(ch==='"'){quoted=true;continue}if(ch==='[')depth++;else if(ch===']'&&--depth===0)return JSON.parse(html.slice(start,i+1));}throw Error('問題データの形式が不正です')}
function make(id,deck,subject,topic,q,a,extra={}){if(typeof q!=='string'||typeof a!=='string'||!q.trim()||!a.trim())throw Error('空の問題があります');return {id,deck,subject,topic:topic||deck,q,a,tags:[],...extra}}
function fromDecks(html,subject){return extract(html,'decks').flatMap(d=>d.cards.map((c,i)=>make(d.id+'_'+i,d.name,subject,(d.sections||[]).find(s=>i>=s[0]&&i<s[1])?.[2]||d.name,c[0],c[1],{legacy:{key:'study-cards-2026-'+d.id,index:i,good:'good',bad:'bad'}})))}
const sourceSpecs=[
['index.html',h=>fromDecks(h,'司法書士・民法')],
['mental-nursing-103.html',h=>extract(h,'cards').map(c=>make('nursing_'+c.id,c.deck==='a'?'精神科病棟・危機と防衛機制':'デイケア・検査・閉鎖病棟・入院形態','精神看護学',c.deck==='a'?'危機・防衛機制':'デイケア・入院形態',c.q,c.a+'\n\n解説：'+c.e,{legacy:{key:'mental-nursing-flashcards-v1',index:c.id,good:'known',bad:'miss'}}))],
['mental-nursing-25-33.html',h=>extract(h,'cards').map(c=>make('nursing25_33_'+c.id,'医療観察法・スティグマ・セルフヘルプ','精神看護学',c.topic,c.q,c.a+'\n\n解説：'+c.e,{legacy:{key:'mental-nursing-25-33-v1',index:c.id,good:'known',bad:'miss'}}))],
['mental-nursing-34-51.html',h=>extract(h,'cards').map(c=>make('nursing34_51_'+c.id,'統合失調症①・症状・看護・服薬','精神看護学',c.topic,c.q,c.a+'\n\n解説：'+c.e,{legacy:{key:'mental-nursing-34-51-v1',index:c.id,good:'known',bad:'miss'}}))],
['mental-nursing-dissociation.html',h=>fromDecks(h,'精神看護学・実践')],
['mental-nursing-ks1-pharma.html',h=>fromDecks(h,'精神看護学・実践')],
['manga-113-132.html',h=>extract(h,'qs').map((c,i)=>make('manga_'+i,'箱書き・構成・ファーストシーン','漫画制作','p.'+c[0],c[1],c[2]+'\n\n解説：'+c[3]+'\n制作チェック：'+c[4],{legacy:{key:'manga113-132-v1',index:i,good:'ok',bad:'miss'}}))],
['divorce-2026.html',h=>extract(h,'CARDS').map(c=>make('divorce_'+c.id,'離婚手続き・共同親権・養育費','生活と法律',c.category,c.front,c.back+'\n\n解説：'+c.explain,{source:c.source,sourceName:c.sourceName,legacy:{key:'jp_divorce_flashcards_20261125_v1',index:c.id,good:'known',bad:'missed',nested:'grades'}}))]
];
function mergeLegacy(){for(const c of cards){if(!c.legacy)continue;const l=c.legacy,store=read(l.key),v=(l.nested?store[l.nested]:store)?.[l.index],rating=v===l.good?'known':v===l.bad?'missed':'';const old=records[c.id];if(rating&&!old){records[c.id]={...blank(),rating,updated:0,due:0}}}}
function writeLegacy(c,r){if(!c?.legacy||!r.rating)return;const l=c.legacy,store=read(l.key),target=l.nested?(isObj(store[l.nested])?store[l.nested]:(store[l.nested]={})):store;target[l.index]=r.rating==='known'?l.good:l.bad;save(l.key,store)}
function keep(){if(!privateMode)save(KEY,records)}
function setOptions(id,values){const e=$(id),old=e.value;e.replaceChildren(new Option('すべて',''));for(const v of values)e.add(new Option(v,v));e.value=values.includes(old)?old:''}
function filters(){return {subject:$('subject').value,topic:$('topic').value,search:$('search').value,mode:$('mode').value,sort:$('sort').value,decks:[...selected]}}
function subset(){const f=filters(),words=f.search.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean);return cards.filter(c=>{if(!selected.has(c.deck)||(f.subject&&f.subject!==c.subject)||(f.topic&&f.topic!==c.topic))return false;const hay=[c.q,c.a,c.deck,c.subject,c.topic,...c.tags].join(' ').normalize('NFKC').toLowerCase();if(!words.every(w=>hay.includes(w)))return false;const r=rec(c);return f.mode==='all'||f.mode==='missed'&&r.rating==='missed'||f.mode==='new'&&!r.rating||f.mode==='known'&&r.rating==='known'||f.mode==='star'&&r.star||f.mode==='due'&&!!r.rating&&r.due<=Date.now()})}
function renderTopics(){const s=$('subject').value;setOptions('topic',[...new Set(cards.filter(c=>!s||c.subject===s).map(c=>c.topic))].sort((a,b)=>a.localeCompare(b,'ja')))}
function renderHome(){const good=cards.filter(c=>rec(c).rating==='known').length,bad=cards.filter(c=>rec(c).rating==='missed').length;text('total',cards.length);text('known',good);text('missed',bad);text('unrated',cards.length-good-bad);const n=subset().length;text('match','該当：'+n+'問');$('start').disabled=!ready||!n;$('resume').disabled=!ready||!last?.ids?.some(id=>cards.some(c=>c.id===id));if(!localOK&&!privateMode)text('notice','端末内保存が利用できません。バックアップを保存してください。')}
function listDecks(reset=false){const names=[...new Set(cards.map(c=>c.deck))];if(reset)selected=new Set(names);else selected=new Set([...selected].filter(x=>names.includes(x)));setOptions('subject',[...new Set(cards.map(c=>c.subject))]);renderTopics();$('decks').replaceChildren();for(const n of names){const label=document.createElement('label'),ck=document.createElement('input');ck.type='checkbox';ck.checked=selected.has(n);ck.onchange=()=>{if(ck.checked)selected.add(n);else selected.delete(n);renderHome()};label.append(ck,document.createTextNode(n+'（'+cards.filter(c=>c.deck===n).length+'問）'));$('decks').append(label)}renderHome()}
const current=()=>queue[pos];
function persistSession(){if(!studying||!current())return;last={ids:queue.map(c=>c.id),pos,updated:Date.now()};if(!privateMode)save(SESSION,last)}
function cloudError(e){text('cloudStatus','クラウドへの保存・取得に失敗：'+(e?.message||e)+'。同期完了とはみなさないでください。')}
async function cloudSession(){if(!cloud?.uid||!last)return;try{await cloud.fs.setDoc(cloud.fs.doc(cloud.db,'users',cloud.uid,'settings',privateMode?'privateSession':'publicSession'),last)}catch(e){cloudError(e)}}
function renderCard(){const c=current();if(!c){goHome();return}const r=rec(c);text('which',c.deck+' ／ '+c.topic);text('pos',(pos+1)+' / '+queue.length);$('progress').max=queue.length;$('progress').value=pos+1;text('side',flipped?'裏面・答えと解説':'表面・問題');text('face',flipped?c.a:c.q);$('card').scrollTop=0;text('star',(r.star?'★':'☆')+' お気に入り');text('status',(r.rating==='known'?'覚えた':r.rating==='missed'?'要復習':'未学習')+(r.rating?' ｜ 次回：'+new Date(r.due).toLocaleDateString('ja-JP'):'')+(localOK?'':' ｜ 履歴保存に注意'));$('sourceLink').hidden=true;if(flipped&&typeof c.source==='string'&&/^https:\/\//.test(c.source)){$('sourceLink').href=c.source;text('sourceLink',c.sourceName||'出典');$('sourceLink').hidden=false}persistSession()}
function begin(resume=false){if(!ready)return;if(resume){const byId=new Map(cards.map(c=>[c.id,c]));queue=(last?.ids||[]).map(id=>byId.get(id)).filter(Boolean);pos=Math.max(0,Math.min(last?.pos||0,queue.length-1))}else{queue=subset();const sort=$('sort').value;if(sort==='shuffle'){for(let i=queue.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[queue[i],queue[j]]=[queue[j],queue[i]]}}if(sort==='due')queue.sort((a,b)=>rec(a).due-rec(b).due);pos=0}if(!queue.length)return;studying=true;flipped=false;$('home').hidden=true;$('study').hidden=false;document.body.classList.add('studying');$('edit').hidden=!privateMode;renderCard();scheduleSession();window.scrollTo(0,0)}
function goHome(){persistSession();void cloudSession();studying=false;document.body.classList.remove('studying');$('study').hidden=true;$('home').hidden=false;renderHome();window.scrollTo(0,0)}
function flip(){if(current()){flipped=!flipped;renderCard()}}
function step(d){if(!queue.length)return;pos=(pos+d+queue.length)%queue.length;flipped=false;renderCard();scheduleSession()}
let sessionTimer;function scheduleSession(){clearTimeout(sessionTimer);sessionTimer=setTimeout(()=>void cloudSession(),900)}
async function pushReview(c,r){if(!cloud?.uid)return true;try{await cloud.fs.setDoc(cloud.fs.doc(cloud.db,'users',cloud.uid,'reviews',c.id),{...r,scope:privateMode?'private':'public'});text('cloudStatus','クラウド同期済み');return true}catch(e){cloudError(e);return false}}
function grade(rating){const c=current();if(!c)return;const old=rec(c),streak=rating==='known'?(old.streak||0)+1:0;const interval=rating==='known'?[1,3,7,14,30,60,120][Math.min(streak-1,6)]:0;const r={...old,rating,streak,count:(old.count||0)+1,updated:Date.now(),due:Date.now()+interval*DAY};records[c.id]=r;keep();if(!privateMode)writeLegacy(c,r);void pushReview(c,r);step(1)}
function toggleStar(){const c=current();if(!c)return;const r={...rec(c),star:!rec(c).star,updated:Date.now()};records[c.id]=r;keep();void pushReview(c,r);renderCard()}
function download(obj,name){const u=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function publicRecord(r){return {rating:r.rating,star:r.star,updated:r.updated,due:r.due,streak:r.streak,count:Number.isFinite(r.count)?r.count:0}}
async function restore(e){const f=e.target.files[0];if(!f)return;try{const v=JSON.parse(await f.text());if(v.format!=='unified-study-review-v1'||v.scope!==(privateMode?'private':'public')||!isObj(v.records))throw Error('形式または公開区分が違います');let n=0;for(const c of cards){const r=v.records[c.id];if(validReview(r)&&r.updated>=(records[c.id]?.updated||0)){records[c.id]=publicRecord(r);if(!privateMode)writeLegacy(c,records[c.id]);if(!await pushReview(c,records[c.id]))throw Error('クラウド同期に失敗しました');n++}}keep();if(v.last&&Array.isArray(v.last.ids)&&Number.isInteger(v.last.pos)&&Number.isFinite(v.last.updated)&&v.last.updated>(last?.updated||0)){last={ids:v.last.ids.filter(id=>cards.some(c=>c.id===id)),pos:v.last.pos,updated:v.last.updated};if(!privateMode)save(SESSION,last);await cloudSession()}renderHome();alert(n+'件の履歴を復元しました')}catch(e){alert('復元できません：'+e.message)}finally{$('importFile').value=''}}
function requireCloud(){if(!cloud?.uid||!ready||!privateMode)throw Error('本人認証とデータベースの接続が必要です')}
function cleanCard(c){if(!isObj(c))throw Error('問題形式が不正');const out={id:typeof c.id==='string'&&/^p_[A-Za-z0-9_-]{1,120}$/.test(c.id)?c.id:'p_'+crypto.randomUUID(),deck:String(c.deck||'個人学習').trim(),subject:String(c.subject||'人物研究').trim(),topic:String(c.topic||'未分類').trim(),q:String(c.q||'').trim(),a:String(c.a||'').trim(),tags:Array.isArray(c.tags)?c.tags.map(x=>String(x).trim()).filter(Boolean).slice(0,30):[]};if(!out.q||!out.a||out.q.length>10000||out.a.length>30000||[out.deck,out.subject,out.topic,...out.tags].some(x=>x.length>300))throw Error('問題・答えが空か長すぎます');return out}
async function storePrivate(c){requireCloud();await cloud.fs.setDoc(cloud.fs.doc(cloud.db,'users',cloud.uid,'cards',c.id),c);const i=cards.findIndex(x=>x.id===c.id);if(i<0)cards.push(c);else cards[i]=c;selected.add(c.deck)}
function clearEditor(){editId=null;for(const id of ['pdeck','psubject','ptopic','ptags','pq','pa'])$(id).value='';text('pSave','新規保存');$('pDelete').disabled=true}
function edit(){const c=current();if(!privateMode||!c)return;goHome();editId=c.id;for(const [id,value] of [['pdeck',c.deck],['psubject',c.subject],['ptopic',c.topic],['ptags',c.tags.join(',')],['pq',c.q],['pa',c.a]])$(id).value=value;text('pSave','変更を保存');$('pDelete').disabled=false;$('privateTools').scrollIntoView({block:'start'})}
async function privateSave(){try{await storePrivate(cleanCard({id:editId,deck:$('pdeck').value,subject:$('psubject').value,topic:$('ptopic').value,tags:$('ptags').value.split(/[,、]/),q:$('pq').value,a:$('pa').value}));clearEditor();listDecks();alert('保存しました')}catch(e){alert('保存できません：'+e.message)}}
async function privateDelete(){try{requireCloud();if(!editId||!confirm('編集中の問題を削除しますか？'))return;const id=editId;await cloud.fs.deleteDoc(cloud.fs.doc(cloud.db,'users',cloud.uid,'cards',id));await cloud.fs.deleteDoc(cloud.fs.doc(cloud.db,'users',cloud.uid,'reviews',id));cards=cards.filter(c=>c.id!==id);delete records[id];if(last?.ids){last.ids=last.ids.filter(x=>x!==id);last.pos=Math.min(last.pos,Math.max(0,last.ids.length-1));last.updated=Date.now();await cloudSession()}clearEditor();listDecks()}catch(e){alert('削除できません：'+e.message)}}
async function privateImport(e){
 const file=e.target.files[0];if(!file)return;
 let added=0,restored=0;
 try{
  requireCloud();
  const source=JSON.parse(await file.text());
  const bundle=isObj(source)&&source.format==='private-study-bundle-v2';
  const incoming=Array.isArray(source)?source:source?.cards;
  if(!Array.isArray(incoming)||!incoming.length)throw Error('問題配列がありません');
  const clean=incoming.map(cleanCard);
  if(new Set(clean.map(c=>c.id)).size!==clean.length)throw Error('ファイル内で問題IDが重複しています');
  if(bundle&&(!isObj(source.reviews)||Object.keys(source.reviews).some(id=>!clean.some(c=>c.id===id))))throw Error('バックアップ内の履歴形式が不正です');
  const desc=bundle?'問題集と学習履歴を復元します。保存日時が新しい履歴を優先します。':'問題を取り込みます。';
  if(!confirm(clean.length+'問の'+desc+'\n登録が許可された資料だけを扱っていることをご確認ください。'))return;
  for(const c of clean){await storePrivate(c);added++}
  if(bundle) {
   for(const c of clean){
    const rv=source.reviews[c.id];
    if(!validReview(rv)||rv.updated<=(records[c.id]?.updated||0))continue;
    const cleanReview=publicRecord(rv);
    const ok=await pushReview(c,cleanReview);
    if(!ok)throw Error('学習履歴のクラウド復元に失敗しました');
    records[c.id]=cleanReview;restored++;
   }
   if(source.last&&Array.isArray(source.last.ids)&&Number.isInteger(source.last.pos)&&Number.isFinite(source.last.updated)&&source.last.updated>(last?.updated||0)){
    last={ids:source.last.ids.filter(id=>cards.some(c=>c.id===id)),pos:source.last.pos,updated:source.last.updated};
    last.pos=Math.max(0,Math.min(last.pos,Math.max(0,last.ids.length-1)));
    await cloudSession();
   }
  }
  listDecks();
  alert(added+'問を登録しました。'+(bundle?'学習履歴 '+restored+'件を復元しました。':''));
 }catch(err){listDecks();alert('処理を完了できませんでした。登録済み '+added+'問／履歴復元 '+restored+'件。原因：'+err.message)}
 finally{$('pFile').value=''}
}
function exportPrivateBundle(){
 try {
  requireCloud();
  const ownReviews={};
  for(const c of cards){const r=records[c.id];if(validReview(r))ownReviews[c.id]=publicRecord(r)}
  const date=new Date().toISOString().slice(0,10);
  download({
   format:'private-study-bundle-v2',
   exportedAt:new Date().toISOString(),
   cards:cards.map(c=>({id:c.id,deck:c.deck,subject:c.subject,topic:c.topic,q:c.q,a:c.a,tags:c.tags})),
   reviews:ownReviews,
   last:last&&Array.isArray(last.ids)?last:null
  },'private-study-backup-'+date+'.json');
 }catch(e){alert('バックアップできません：'+e.message)}
}
async function loadPublic(){records=read(KEY);if(!isObj(records))records={};records=Object.fromEntries(Object.entries(records).filter(([,v])=>validReview(v)));last=read(SESSION,null);const results=await Promise.allSettled(sourceSpecs.map(async ([file,parse])=>{const r=await fetch('./'+file,{cache:'no-cache'});if(!r.ok)throw Error(file+' '+r.status);return parse(await r.text())}));cards=results.flatMap(x=>x.status==='fulfilled'?x.value:[]);if(new Set(cards.map(c=>c.id)).size!==cards.length)throw Error('問題IDが重複');mergeLegacy();keep();ready=true;listDecks(true);const failures=results.flatMap((r,i)=>r.status==='rejected'?[sourceSpecs[i][0]+': '+r.reason]:[]);text('notice',failures.length?'一部の教材が読み込めません：\n'+failures.join('\n'):'既存の問題集 '+cards.length+'問を読み込みました。従来の学習履歴も引き継ぎます。')}
async function startCloud(){const config=window.STUDY_FIREBASE_CONFIG;if(!config){if(privateMode)text('notice','Firebaseは未接続です。ログイン・アクセス制限の設定が完了するまで個人資料を登録できません。');return}try{const base='https://www.gstatic.com/firebasejs/10.14.1/';const [app,auth,fs]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);const instance=app.initializeApp(config),a=auth.getAuth(instance),db=fs.getFirestore(instance);cloud={auth,a,fs,db,uid:null};$('login').disabled=false;text('login','Googleでログイン');$('login').onclick=async()=>{try{await auth.signInWithPopup(a,new auth.GoogleAuthProvider())}catch(e){cloudError(e)}};$('logout').onclick=()=>auth.signOut(a);auth.onAuthStateChanged(a,async u=>{const g=++generation;cloud.uid=null;$('logout').hidden=!u;$('login').hidden=!!u;if(privateMode){ready=false;cards=[];records={};last=null;queue=[];clearEditor();if(studying)goHome();text('face','');text('which','');text('status','');$('sourceLink').hidden=true;$('privateTools').hidden=true;$('backupTools').hidden=true;listDecks(true)}if(!u){text('cloudStatus','未ログイン。'+(privateMode?'非公開データは読み込まれません。':'履歴は端末内のみ。'));return}if(window.STUDY_FIREBASE_SETUP_ONLY!==false){text('cloudStatus','Googleログイン成功。本人限定ルールの設定待ちです。\nユーザーUID：'+u.uid+'\n現在クラウドへの読み書きは行いません。');if(privateMode)text('notice','セキュリティ設定が完了するまで非公開資料は登録できません。');return}try{if(g!==generation)return;text('cloudStatus','本人専用のアクセス制限とデータベース接続を確認中…');const probe=fs.doc(db,'users',u.uid,'settings','connectionTest_'+crypto.randomUUID());let created=false;try{await fs.setDoc(probe,{test:true});created=true;const check=await fs.getDocFromServer(probe);if(!check.exists()||check.data().test!==true)throw Error('接続テストの読み戻しに失敗しました');let blocked=false;try{await fs.getDocFromServer(fs.doc(db,'users','access-control-test-other-'+crypto.randomUUID(),'settings','connectionTest'))}catch(e){if(e.code==='permission-denied')blocked=true;else throw e}if(!blocked)throw Error('別ユーザーの領域へのアクセスが拒否されませんでした。Firestoreルールを確認してください');const endpoint='https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(config.projectId)+'/databases/(default)/documents/'+probe.path.split('/').map(encodeURIComponent).join('/');const unauth=await fetch(endpoint,{cache:'no-store',credentials:'omit'});const err=await unauth.json();if(![401,403].includes(unauth.status)||!['PERMISSION_DENIED','UNAUTHENTICATED'].includes(err.error?.status))throw Error('未認証アクセスの拒否を確認できませんでした。Firestoreルールを確認してください')}finally{if(created)await fs.deleteDoc(probe)}if(g!==generation)return;const scope=privateMode?'private':'public';const [rv,sv,cv]=await Promise.all([fs.getDocs(fs.query(fs.collection(db,'users',u.uid,'reviews'),fs.where('scope','==',scope))),fs.getDoc(fs.doc(db,'users',u.uid,'settings',scope+'Session')),privateMode?fs.getDocs(fs.collection(db,'users',u.uid,'cards')):Promise.resolve(null)]);if(g!==generation)return;cloud.uid=u.uid;if(privateMode){cards=cv.docs.map(d=>cleanCard({...d.data(),id:d.id}));records={}}for(const d of rv.docs){const x=d.data();if(validReview(x)&&x.updated>=(records[d.id]?.updated||0))records[d.id]=publicRecord(x)}if(sv.exists()&&Array.isArray(sv.data().ids)&&Number.isInteger(sv.data().pos)&&sv.data().updated>(last?.updated||0))last=sv.data();if(!privateMode){const remote=new Map(rv.docs.map(d=>[d.id,d.data().updated]));for(const c of cards){const r=records[c.id];if(!r)continue;writeLegacy(c,r);if(!remote.has(c.id)||r.updated>remote.get(c.id)){if(!await pushReview(c,r))throw Error('履歴の初回同期に失敗しました')}}keep();if(last)save(SESSION,last)}else{$('privateTools').hidden=false;$('backupTools').hidden=false;ready=true;text('notice','本人専用ライブラリ：'+cards.length+'問');listDecks(true)}renderHome();text('cloudStatus','ログイン済み・クラウド接続確認済み（本人の読み書き成功／別ユーザー領域・未認証アクセス拒否）')}catch(e){cloud.uid=null;cloudError(e)}})}catch(e){cloudError(e)}}
$('subject').onchange=()=>{renderTopics();renderHome()};for(const id of ['topic','mode','sort'])$(id).onchange=renderHome;$('search').oninput=renderHome;$('all').onclick=()=>{selected=new Set(cards.map(c=>c.deck));listDecks()};$('none').onclick=()=>{selected.clear();listDecks()};$('start').onclick=()=>begin();$('resume').onclick=()=>begin(true);$('homeBtn').onclick=goHome;$('card').onclick=$('flip').onclick=flip;$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);$('bad').onclick=()=>grade('missed');$('good').onclick=()=>grade('known');$('star').onclick=toggleStar;$('again').onclick=()=>{pos=0;flipped=false;renderCard();scheduleSession()};$('theme').onclick=()=>{document.body.classList.toggle('dark');save('unified-study-dark',document.body.classList.contains('dark'))};document.body.classList.toggle('dark',!!read('unified-study-dark',false));$('export').onclick=()=>{if(privateMode&&!ready)return;download({format:'unified-study-review-v1',scope:privateMode?'private':'public',records,last},'study-review.json')};$('import').onclick=()=>$('importFile').click();$('importFile').onchange=restore;$('edit').onclick=edit;$('pSave').onclick=privateSave;$('pCancel').onclick=clearEditor;$('pDelete').onclick=privateDelete;$('pImport').onclick=()=>$('pFile').click();$('pFile').onchange=privateImport;$('pExport').onclick=()=>{exportPrivateBundle()};
document.addEventListener('keydown',e=>{if(!studying||e.ctrlKey||e.altKey||e.metaKey||e.isComposing||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;if(!e.isComposing&&!e.ctrlKey&&!e.altKey&&!e.metaKey){if(e.key==='Convert'||e.code==='Convert'||e.keyCode===28){e.preventDefault();if(!e.repeat)step(1);return}if(e.key==='NonConvert'||e.code==='NonConvert'||e.keyCode===29){e.preventDefault();if(!e.repeat)step(-1);return}}const fns={'Enter':flip,' ':flip,'ArrowLeft':()=>step(-1),'ArrowRight':()=>step(1),'1':()=>grade('missed'),'2':()=>grade('known'),'f':toggleStar,'F':toggleStar};const fn=fns[e.key];if(fn){e.preventDefault();if(!e.repeat)fn()}});
if(privateMode){text('title','個人学習ライブラリ');text('other','一般学習ライブラリへ');$('other').href='./review.html';$('backupTools').hidden=true;text('notice','本人認証が必要です。');$('login').disabled=true;void startCloud()}else{loadPublic().then(startCloud).catch(e=>text('notice','読み込みエラー：'+e.message))}
})();