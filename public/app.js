import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-app.js';
import {getAuth,signInWithEmailAndPassword,onAuthStateChanged,signOut,setPersistence,browserSessionPersistence} from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-auth.js';
import {config} from './config.js';
const $=id=>document.getElementById(id), auth=getAuth(initializeApp(config.firebase));
await setPersistence(auth,browserSessionPersistence);
let users={},revision=0,completed='',dirty=false,plan=null,busy=false,activeMonth='',scope='present',selectedDelete=new Set(),deletePlan=null,deleteEligibleIds=new Set(),deletedNames=new Map(),ownerDiscordId=null;
function showDiff(text){$('diffs').textContent=text;$('diffPanel').open=true;}
function msg(t,error=false){$('message').textContent=t;$('message').className=error?'alert':'';}
function statusView(){const v=$('saveStatus');if(v){v.textContent=dirty?'未保存の変更あり':completed?'保存済み':'未読込';v.dataset.dirty=String(dirty);}}
function invalidate(){plan=null;$('transfer').disabled=true;statusView();updateDeleteUI();}
async function api(path,body){if(!auth.currentUser)throw Error('ログインしてください'); const token=await auth.currentUser.getIdToken();const r=await fetch(config.apiBase+path,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();if(!r.ok)throw Error(data.error||'APIエラー');return data;}
async function run(fn){if(busy)return;busy=true;document.querySelectorAll('button,input,select').forEach(b=>b.disabled=true);try{await fn();}catch(e){msg(e.message,true);}finally{busy=false;document.querySelectorAll('button,input,select').forEach(b=>b.disabled=false);$('transfer').disabled=!plan;updateDeleteUI();}}
function prev(m){const[y,n]=m.split('-').map(Number);return n===1?`${y-1}-12`:`${y}-${String(n-1).padStart(2,'0')}`;}
function streak(u,m){let n=0;while(u.badges?.[m]?.star===0){n++;m=prev(m);}return n;}
function el(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function select(options,value,onchange){const s=el('select');for(const[v,t]of options){const o=el('option',t);o.value=v;s.append(o);}s.value=String(value);s.onchange=()=>{onchange(s.value);dirty=true;invalidate();render();};return s;}
function canDelete(u){return !!u&&u.inServer===false&&deleteEligibleIds.has(u.discordId);}
function visibleDelete(){return [...$('rows').querySelectorAll('[data-delete-id]')];}
function updateDeleteUI(){
  $('deletePanel').hidden=scope!=='absent';
  const choices=visibleDelete();choices.forEach(c=>c.disabled=busy||dirty);
  $('deleteMembers').textContent='選択した記録を削除（'+selectedDelete.size+'名）';
  $('deleteMembers').disabled=busy||dirty||scope!=='absent'||selectedDelete.size===0;
  $('selectAllDelete').disabled=busy||dirty||choices.length===0;
  $('clearDelete').disabled=busy||selectedDelete.size===0;
  $('executeDelete').disabled=busy||!deletePlan||!$('deleteAck').checked;
}
function resetDelete(){selectedDelete.clear();deletePlan=null;}
function managedUsers(){return ownerDiscordId?Object.values(users).filter(u=>u&&u.discordId!==ownerDiscordId):[];}
function render(){
  const month=$('month').value;if(!month)return;const all=managedUsers(),filter=$('filter').value,query=$('search').value.toLowerCase();$('rows').replaceChildren();
  $('ownerNote').textContent=ownerDiscordId?'鯖主は管理対象外（人数・一覧・月次入力から除外）':'鯖主IDを確認できていません。Discord参加状態を取得してください。';$('ownerNote').classList.toggle('alert',!ownerDiscordId);
  const present=all.filter(u=>u.inServer);$('total').textContent=all.length;$('present').textContent=present.length;$('kicks').textContent=present.filter(u=>streak(u,month)>=2).length;$('missing').textContent=present.filter(u=>u.badges?.[month]?.star===undefined).length;
  $('presentCount').textContent=present.length;$('absentCount').textContent=all.length-present.length;$('allCount').textContent=all.length;
  document.querySelectorAll('.scope-buttons [data-scope]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.scope===scope)));
  let shown=0;
  $('periodNote').textContent=`最新完了月：${completed} ／ 対象月：${month}${month!==completed?'（履歴の閲覧・保存のみ。Discord転送は最新完了月を選択）':''}${dirty?' ／ 未保存の変更あり':''}`;
  for(const u of all){if(scope==='present'&&!u.inServer||scope==='absent'&&u.inServer)continue;const star=u.badges?.[month]?.star,n=streak(u,month);if(filter==='missing'&&star!==undefined||filter==='kick'&&!(n>=2&&u.inServer)||/^\d$/.test(filter)&&String(star)!==filter)continue;if(query&&!`${u.iriamName} ${u.discordName} ${u.discordId}`.toLowerCase().includes(query))continue;
    const tr=el('tr');if(n>=2&&u.inServer)tr.className='kick-row';const cells=Array.from({length:9},()=>el('td'));['IRIAM名','Discord名 / ID','参加状態','現在ロール','対象月の星','前月','⭐0連続','退去候補','個別同期'].forEach((label,i)=>cells[i].dataset.label=label);tr.append(...cells);
    const name=el('input');name.value=u.iriamName||'';name.maxLength=100;name.setAttribute('aria-label','IRIAM名');name.oninput=()=>{u.iriamName=name.value;dirty=true;invalidate();};cells[0].append(name);
    if(scope==='absent'&&canDelete(u)){const label=el('label',undefined,'delete-choice'),check=el('input');check.type='checkbox';check.dataset.deleteId=u.discordId;check.checked=selectedDelete.has(u.discordId);check.disabled=dirty||busy;label.append(check,el('span','削除対象'));check.onchange=()=>{if(check.checked)selectedDelete.add(u.discordId);else selectedDelete.delete(u.discordId);updateDeleteUI();};cells[0].append(label);}
    cells[1].append(el('span',u.discordName||'不明'),el('small',u.discordId));if(u.invite?.status==='needs-review')cells[1].append(el('small','招待リンク要確認','alert'));
    cells[2].append(el('span',u.inServer?'在籍':'未参加 / 退出',u.inServer?'tag':''));
    cells[3].textContent=(u.currentRoles||[]).filter(Boolean).map(r=>r.name).join(' / ')||'なし';
    cells[4].append(select([['','未入力'],...Array.from({length:6},(_,i)=>[String(i),i===0?'⭐0（なし）':`⭐${i}`])],star??'',v=>{u.badges=u.badges||{};if(v==='')delete u.badges[month];else u.badges[month]={star:Number(v)};}));
    cells[5].textContent=u.badges?.[prev(month)]?.star===undefined?'未入力':`⭐${u.badges[prev(month)].star}`;cells[6].textContent=`${n}か月`;cells[7].append(el('span',n>=2&&u.inServer?'退去候補':'—',n>=2&&u.inServer?'alert':''));
    const single=el('button','確認');single.onclick=()=>run(()=>preview(u.discordId));cells[8].append(single);$('rows').append(tr);shown++;
  }
  $('shownCount').textContent=shown+'名表示';$('emptyRows').hidden=shown!==0;
  if(!ownerDiscordId){for(const id of ['total','present','kicks','missing','presentCount','absentCount','allCount'])$(id).textContent='—';$('shownCount').textContent='鯖主確認待ち';$('emptyRows').textContent='鯖主を確認してから一覧を表示します。';}else $('emptyRows').textContent='該当するメンバーはいません。';
  const visible=new Set(visibleDelete().map(x=>x.dataset.deleteId));for(const id of selectedDelete)if(!visible.has(id))selectedDelete.delete(id);updateDeleteUI();
}
async function load(){const d=await api('/api/data');users=d.users;ownerDiscordId=d.ownerDiscordId||null;deleteEligibleIds=new Set(d.deleteEligibleIds||[]);revision=d.revision;completed=d.latestCompletedMonth;if(!$('month').value)$('month').value=completed;activeMonth=$('month').value;dirty=false;resetDelete();invalidate();render();await invites();}
async function preview(discordId=null){if(!ownerDiscordId)throw Error('Discord参加状態を取得して鯖主を確認してください');if(dirty)throw Error('Firebaseへ保存してから確認してください');showPlan(await api('/api/preview',{month:$('month').value,...(discordId?{discordId}:{})}));}
function showPlan(p){plan=p;$('planRows').replaceChildren();for(const r of plan.rows){$('planRows').append(el('p',`${readableName(r.discordId,r.discordName)}：${{role:'ロール変更',kick:'キック',none:'変更なし',skip:'対象外',blocked:'実行不可'}[r.action]} ／ ${r.star===null?'未入力':r.star===0?'⭐0（星ロールなし）':`⭐${r.star}`} ／ ${r.reason}`,['kick','blocked'].includes(r.action)?'alert':''));}$('kickAck').checked=false;$('kickAckLabel').hidden=!plan.rows.some(r=>r.action==='kick');$('confirmation').showModal();msg('変更内容を確認してください。確認プランは10分間有効です。');}
$('login').onsubmit=e=>{e.preventDefault();run(async()=>{await signInWithEmailAndPassword(auth,$('email').value,$('password').value);$('password').value='';});};
$('logout').onclick=()=>run(()=>signOut(auth));
onAuthStateChanged(auth,u=>{ $('loginCard').hidden=!!u;$('workspace').hidden=!u;$('logout').hidden=!u;if(u){scope='present';resetDelete();$('filter').value='all';$('search').value='';document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter==='all')));load().then(()=>msg('読み込みました')).catch(e=>msg(e.message,true));}else{users={};ownerDiscordId=null;invalidate();msg('管理者アカウントでログインしてください');}});
$('month').onchange=()=>{if(dirty&&!confirm('未保存の変更を破棄して対象月を変更しますか？')){$('month').value=activeMonth;return;}run(load);};
$('filter').onchange=()=>{resetDelete();render();};$('search').oninput=()=>{resetDelete();render();};
  document.addEventListener('member-scope',e=>{if(['present','absent','all'].includes(e.detail)){scope=e.detail;resetDelete();render();}});
$('reload').onclick=()=>{if(!dirty||confirm('未保存の変更を破棄しますか？'))run(load);};
$('save').onclick=()=>run(async()=>{if(!ownerDiscordId)throw Error('Discord参加状態を取得して鯖主を確認してください');const month=$('month').value;const rows=managedUsers().map(u=>({discordId:u.discordId,iriamName:u.iriamName||'',rewardStatus:u.rewardStatus||'未対応',star:u.badges?.[month]?.star??null}));await api('/api/badges',{month,revision,rows});await load();msg('Firebaseへ保存しました');});
$('collect').onclick=()=>{if(dirty){msg('先に保存してください',true);return;}run(async()=>{const d=await api('/api/members',{});showDiff(readableDiffs(d.diffs));await load();msg('Discord参加状態を取得しました');});};
$('selectAllDelete').onclick=()=>{if(dirty||busy)return;visibleDelete().forEach(c=>{c.checked=true;selectedDelete.add(c.dataset.deleteId);});updateDeleteUI();};
$('clearDelete').onclick=()=>{resetDelete();visibleDelete().forEach(c=>c.checked=false);updateDeleteUI();};
$('deleteMembers').onclick=()=>{
  if(dirty||busy||scope!=='absent'||!selectedDelete.size)return;
  deletePlan={discordIds:[...selectedDelete],revision};
  $('deleteNames').replaceChildren(...deletePlan.discordIds.map(id=>el('p',readableName(id))));
  $('deleteAck').checked=false;$('deleteConfirmation').showModal();updateDeleteUI();
};
$('deleteAck').onchange=updateDeleteUI;
$('cancelDelete').onclick=()=>$('deleteConfirmation').close();
$('deleteConfirmation').addEventListener('close',()=>{deletePlan=null;updateDeleteUI();});
$('executeDelete').onclick=()=>run(async()=>{
  if(!deletePlan||!$('deleteAck').checked||dirty)throw Error('削除内容を確認してください');
  let result;try{result=await api('/api/members/delete',{...deletePlan,confirmDelete:true});}catch(e){$('deleteConfirmation').close();throw e;}
  $('deleteConfirmation').close();resetDelete();await load();msg(result.deleted+'名の退出者の記録を削除しました');
});
$('preview').onclick=()=>run(()=>preview());$('resync').onclick=()=>run(()=>preview());
$('transfer').onclick=()=>{if(plan)$('confirmation').showModal();};
$('cancelPlan').onclick=()=>$('confirmation').close();
$('execute').onclick=()=>run(async()=>{
  if(!plan)throw Error('変更確認をやり直してください');
  const kickAck=$('kickAck').checked;
  if(plan.rows.some(r=>r.action==='kick')&&!kickAck)throw Error('キック対象者の確認チェックが必要です');
  const current=plan;invalidate();$('confirmation').close();let result;
  try {
    do {
      msg(`Discordへ転送中：${result?.next??current.next??0} / ${current.rows.length}人。画面を閉じずにお待ちください。`);
      result=await api('/api/sync',{planId:current.id,kickAck});
      showDiff(readableResults(result.results));
    } while(!result.done);
  } catch(e) {
    msg(`${e.message} ／ 途中までの結果は保存されています。「履歴を更新」で状況を確認してください。`,true);
    return;
  }
  await load();showDiff(readableResults(result.results));
  const errors=result.results.filter(r=>['failed','needs-reconciliation'].includes(r.status));
  msg(errors.length?'処理を停止しました。要確認の結果があります。参加状態を取得し、履歴を確認してください。':'Discordへの転送が完了しました',!!errors.length);
});
async function invites(){
  const data=await api('/api/invites');$('invites').replaceChildren();
  for(let star=1;star<=5;star++){
    const record=data[star]||{},row=el('div',undefined,'invite-row'),label=el('label',`⭐${star}用`),input=el('input');
    input.type='url';input.id=`invite-${star}`;input.placeholder='https://discord.gg/…';input.value=record.url||'';label.append(input);row.append(label);
    const copy=el('button','コピー');copy.onclick=()=>run(async()=>{if(!input.value)throw Error('URLを入力してください');await navigator.clipboard.writeText(input.value);msg(`⭐${star}の招待URLをコピーしました`);});row.append(copy);$('invites').append(row);
  }
}
$('setupInvites').onclick=()=>run(async()=>{await api('/api/invites',{links:Array.from({length:5},(_,i)=>$(`invite-${i+1}`).value)});msg('招待リンクを登録しました。Discord側の付与ロール設定を確認してください。');});
$('history').onclick=()=>run(async()=>{
  const d=await api('/api/history');$('historyRows').replaceChildren();deletedNames.clear();for(const h of d.entries||[]){if(h.type==='member-delete')for(const u of items(h.members))if(!deletedNames.has(u.discordId))deletedNames.set(u.discordId,u);}
  for(const p of d.pendingPlans||[]){
    const row=el('div',undefined,'card');row.append(el('p',`${p.month}の転送：${p.next} / ${p.total}人処理済み`));
    if(p.status==='needs-reconciliation')row.append(el('p','結果の確認が必要です。参加状態を取得し、変更確認をやり直してください。','alert'));
    else if(p.expiresAt>Date.now()){
      const b=el('button','中断した転送の内容を確認');b.onclick=()=>run(async()=>{if(dirty)throw Error('未保存の変更を保存してください');showPlan(await api('/api/plan',{planId:p.id}));});row.append(b);
    }else row.append(el('p','確認期限が切れています。新しい変更確認を作成してください。'));
    $('historyRows').append(row);
  }
  for(const h of d.entries)$('historyRows').append(el('pre',readableHistory(h)));
});
function items(v){return Array.isArray(v)?v.filter(Boolean):Object.values(v||{}).filter(Boolean);}
function readableName(id,fallback){const u=users[id]||deletedNames.get(id);return `${u?.iriamName||u?.discordName||fallback||'名前不明'}（ID：${id||'不明'}）`;}
function readableRoles(v){
  const names=new Map();for(const u of items(users))for(const r of items(u.currentRoles))names.set(r.id,r.name);
  return items(v).map(r=>typeof r==='object'?r.name||r.id:names.get(r)||`ロールID：${r}`).join('、')||'なし';
}
function readableDiffs(diffs){return items(diffs).map(d=>{
  const lines=[readableName(d.discordId)];
  if(!d.before&&!d.after)lines.push('Discord参加者を管理名簿に新規登録しました。');
  else{
    const b=d.before||{},a=d.after||{};
    if(b.inServer!==a.inServer)lines.push(`参加状態：${b.inServer?'在籍':'未参加・退出'} → ${a.inServer?'在籍':'未参加・退出'}`);
    const old=items(b.roleIds),now=items(a.roleIds),added=now.filter(id=>!old.includes(id)),removed=old.filter(id=>!now.includes(id));
    if(added.length)lines.push(`追加されたロール：${readableRoles(added)}`);
    if(removed.length)lines.push(`外れたロール：${readableRoles(removed)}`);
    if(lines.length===1)lines.push('参加情報を更新しました。');
  }return lines.join('\n');
}).join('\n\n')||'参加状態・ロールに差分はありません。';}
function readableResults(results){return items(results).map(r=>{
  const lines=[readableName(r.discordId,r.discordName)];
  const texts={success:r.action==='kick'?'成功：2か月以上連続⭐0のためキックしました。':r.star===0&&r.targetRoleId===null?'成功：⭐1〜⭐5の星ロールをすべて外しました。他のロールは維持しています。':`成功：星ロールを⭐${r.star}へ変更しました。`,none:r.star===0&&r.targetRoleId===null?'変更なし：星ロールは既にありません。':'変更なし：既に指定の星ロールです。',skip:`対象外：${r.reason||'変更対象ではありません'}`,blocked:`実行不可：${r.reason||'権限を確認してください'}`,failed:'失敗：Discordへの変更を完了できませんでした。','needs-reconciliation':'要確認：Discordの変更結果が未確定です。参加状態を取得し、確認してください。'};
  lines.push(texts[r.status]||'処理状況を確認してください。');if(r.error)lines.push(`エラー詳細：${r.error}`);return lines.join('\n');
}).join('\n\n')||'Discordへの変更対象はいませんでした。';}
function readableHistory(h){
  const titles={'member-delete':'退出者の記録削除',collect:'Discord参加状態の取得',save:'Firebaseへの保存',sync:'Discordへの転送結果',role:'星ロールの変更',kick:'キック',join:'サーバーへの参加',leave:'サーバーからの退出','join-error':'参加時処理の失敗','invite-setup':'星別招待リンクの登録'};
  const lines=[new Date(h.at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}),titles[h.type]||'操作記録'];
  if(h.discordId)lines.push(readableName(h.discordId));
  switch(h.type){
    case 'member-delete':lines.push((h.count||0)+'名の名簿・星数履歴を削除しました。',...items(h.members).map(u=>(u.iriamName||u.discordName||'名前不明')+'（ID：'+u.discordId+'）'));break;
    case 'collect':lines.push(readableDiffs(h.diffs));break;
    case 'save':lines.push(`${h.month}の名前・星数などを保存しました（${h.count}人）。Discordのロールは変更されません。`);break;
    case 'sync':lines.push(`対象月：${h.month}`,readableResults(h.results));break;
    case 'role':lines.push(h.star===0&&h.zeroRoleMode==='none'?`${h.month}の⭐0記録に基づき、⭐1〜⭐5の星ロールをすべて外しました。他のロールは維持しています。`:`${h.month}の星数に基づき、星ロールを⭐${h.star}へ変更しました。`);break;
    case 'kick':lines.push('2か月以上連続⭐0のためキックしました。BANではありません。');break;
    case 'join':lines.push('サーバーに参加しました。',h.invite?.status==='matched'?`使用招待：⭐${h.invite.initialStar}用`:'招待リンクを特定できませんでした。');break;
    case 'leave':lines.push('サーバーから退出しました。自主退出かキックかはこの通知のみでは判別できません。');break;
    case 'join-error':lines.push('参加時の処理に失敗しました。',h.error||'');break;
    case 'invite-setup':lines.push('⭐1〜⭐5の招待リンクを登録しました。');break;
    default:lines.push('過去版の記録です。');
  }return lines.join('\n');
}
