// Public project connection only. Administrative credentials never belong in this file.
const COMMUNITY_URL='https://lqibgeuswiulakqxzosi.supabase.co';
const COMMUNITY_KEY='sb_publishable_whpmIaKsnn8n2j_uHzhOwQ_J_DU6SLh';
const COMMUNITY_SESSION='ez.crosshairs.community.session.1';
const COMMUNITY_PAGE=24;

let galleryOffset=0,galleryRequest=0,galleryTimer,communitySessionPromise=null;
let communityRows=[];
const communityVotes=new Set();

function readCommunitySession(){
 try{const s=JSON.parse(localStorage.getItem(COMMUNITY_SESSION));return s&&typeof s.access_token==='string'&&typeof s.refresh_token==='string'&&Number.isFinite(s.expires_at)?s:null;}catch{return null;}
}
function saveCommunitySession(s){
 const session={access_token:s.access_token,refresh_token:s.refresh_token,expires_at:s.expires_at||Math.floor(Date.now()/1000)+(s.expires_in||3600)};
 if(typeof session.access_token!=='string'||typeof session.refresh_token!=='string')throw Error('The community session could not be created.');
 try{localStorage.setItem(COMMUNITY_SESSION,JSON.stringify(session));}catch{}
 return session;
}
let transientSession=null;
function currentGuestSession(){return transientSession||readCommunitySession();}
function unexpired(s){return s&&s.expires_at>Math.floor(Date.now()/1000)+60;}
function forgetGuestSession(){transientSession=null;try{localStorage.removeItem(COMMUNITY_SESSION)}catch{}}

async function communityFetch(path,body,token){
 const headers={'apikey':COMMUNITY_KEY,'Content-Type':'application/json','Accept':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 const response=await fetch(COMMUNITY_URL+path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'});
 let result;try{result=await response.json()}catch{result=null;}
 if(!response.ok){
  const reason=result?.message||result?.msg||result?.error_description||result?.error||'Community service unavailable.';
  const error=new Error(typeof reason==='string'?reason:'Community service unavailable.');error.status=response.status;error.code=result?.code||result?.error_code;throw error;
 }
 return result;
}
async function guestSession(){
 const old=currentGuestSession();if(unexpired(old))return old;
 if(communitySessionPromise)return communitySessionPromise;
 communitySessionPromise=(async()=>{
  if(old){try{transientSession=saveCommunitySession(await communityFetch('/auth/v1/token?grant_type=refresh_token',{refresh_token:old.refresh_token}));return transientSession;}catch(e){if(e.status!==400&&e.status!==401&&e.status!==403)throw e;forgetGuestSession();}}
  // A guest identity is created only when the player submits or votes. No email or password UI.
  transientSession=saveCommunitySession(await communityFetch('/auth/v1/signup',{data:{}}));return transientSession;
 })();
 try{return await communitySessionPromise;}finally{communitySessionPromise=null;}
}
async function communityRPC(name,body,requiresGuest=false){
 const session=requiresGuest?await guestSession():currentGuestSession();
 const token=unexpired(session)?session.access_token:null;
 try{return await communityFetch('/rest/v1/rpc/'+name,body,token);}
 catch(e){
  // A stale token must not stop a visitor from viewing the public gallery.
  if(!requiresGuest&&token&&e.status===401)return communityFetch('/rest/v1/rpc/'+name,body,null);
  throw e;
 }
}
function communityError(e){
 if(e.code==='anonymous_provider_disabled'||/anonymous.*(disabled|not enabled)/i.test(e.message))return 'Anonymous submissions are not enabled yet. The site owner needs to enable anonymous sign-ins in Supabase.';
 if(e.code==='PGRST202'||e.code==='PGRST203'||/function.*(schema cache|not find|does not exist)/i.test(e.message))return 'Community database setup is not complete yet.';
 if(e.code==='captcha_failed'||/captcha/i.test(e.message))return 'The community needs CAPTCHA configuration before submissions can continue.';
 if(e instanceof TypeError)return 'Could not connect to the community gallery. Check your internet connection and try again.';
 if(e.status===429)return 'Too many requests. Please try again later.';
 return e.message||'Community service unavailable.';
}
function communityStatus(id,message,error=false){const el=$(id);el.textContent=message;el.classList.toggle('error',error);}

function updateSubmitPreview(){
 $('submitWeapon').textContent=weapons[active].label;
 $('submitDesign').textContent=assignmentLabel(k,activeParams())+' · '+(palette[c]||c).toUpperCase();
 paint($('submitCanvas'),k,c,activeParams());
}
function openCommunity(){
 setEditorMode('community');updateSubmitPreview();loadGallery();
}
function startGallerySearch(){clearTimeout(galleryTimer);galleryTimer=setTimeout(()=>loadGallery(),250);}
async function loadGallery(append=false){
 const request=++galleryRequest,offset=append?galleryOffset:0;
 $('galleryLoadMore').hidden=true;$('galleryRefresh').disabled=true;
 if(!append){communityRows=[];$('communityGrid').replaceChildren();}
 communityStatus('galleryStatus',append?'Loading more designs…':'Loading community designs…');
 try{
  const result=await communityRPC('ez_list_crosshairs',{p_query:$('gallerySearch').value.trim(),p_weapon:$('galleryWeapon').value,p_sort:$('gallerySort').value,p_offset:offset,p_limit:COMMUNITY_PAGE+1});
  if(request!==galleryRequest)return;
  if(!Array.isArray(result))throw Error('Invalid gallery response.');
  const rows=result.slice(0,COMMUNITY_PAGE);
  for(const entry of rows){
   if(!entry||!Object.hasOwn(weapons,entry.weapon)||typeof entry.nickname!=='string'||typeof entry.id!=='string')continue;
   try{const assignment=decodeShare(entry.share_code);communityRows.push(entry);$('communityGrid').append(createGalleryCard(entry,assignment));}catch{}
  }
  galleryOffset=offset+rows.length;
  $('galleryLoadMore').hidden=result.length<=COMMUNITY_PAGE;
  communityStatus('galleryStatus',communityRows.length?communityRows.length+' '+(communityRows.length===1?'design':'designs')+' shown':'No approved designs yet. Create a crosshair and submit the first one!');
 }catch(e){if(request===galleryRequest)communityStatus('galleryStatus',communityError(e),true);}
 finally{if(request===galleryRequest)$('galleryRefresh').disabled=false;}
}

function makeElement(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
function createGalleryCard(entry,assignment){
 const [shape,color,p]=assignment;
 const card=makeElement('article','gallery-card');
 const artBox=makeElement('div','gallery-art'),canvas=makeElement('canvas');paint(canvas,shape,color,p);
 artBox.append(canvas);card.append(artBox);
 const info=makeElement('div','gallery-info');
 const nickname=makeElement('strong','gallery-name',entry.nickname),desc=makeElement('span','gallery-weapon',weapons[entry.weapon].label);
 const date=new Date(entry.created_at),label=makeElement('span','gallery-date',Number.isNaN(date.getTime())?'':date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}));
 const nameLine=makeElement('div','gallery-name-line');nameLine.append(nickname,label);
 info.append(nameLine,desc,makeElement('div','gallery-shape',assignmentLabel(shape,p)+' · '+(palette[color]||color).toUpperCase()));
 const actions=makeElement('div','gallery-actions'),use=makeElement('button','','Use design'),copy=makeElement('button','','Copy code'),download=makeElement('button','','Download'),vote=makeElement('button','gallery-vote');
 use.onclick=()=>{selectWeapon(entry.weapon);applyAssignment(assignment);window.scrollTo({top:0,behavior:'smooth'});};
 copy.onclick=async()=>{
  try{await navigator.clipboard.writeText(entry.share_code);copy.textContent='Copied';setTimeout(()=>copy.textContent='Copy code',1800);}
  catch{const input=makeElement('input','gallery-copy-fallback');input.value=entry.share_code;input.setAttribute('aria-label','Share code');card.append(input);input.select();copy.textContent='Ctrl+C';input.onblur=()=>{input.remove();copy.textContent='Copy code'};}
 };
 download.onclick=()=>downloadPack([entry.weapon],{[entry.weapon]:assignment});
 let count=Math.max(0,Number(entry.votes)||0),voted=entry.voted===true;
 const showVote=()=>{vote.textContent='▲ '+count;vote.setAttribute('aria-pressed',String(voted));vote.title=voted?'Remove your upvote':'Upvote this design';};showVote();
 vote.onclick=async()=>{
  if(communityVotes.has(entry.id))return;communityVotes.add(entry.id);vote.disabled=true;
  try{const result=await communityRPC('ez_vote_crosshair',{p_id:entry.id,p_vote:!voted},true);const row=Array.isArray(result)?result[0]:result;if(!row||typeof row.voted!=='boolean')throw Error('Invalid voting response.');count=Math.max(0,Number(row.votes)||0);voted=row.voted;showVote();}
  catch(e){communityStatus('galleryStatus',communityError(e),true);}
  finally{vote.disabled=false;communityVotes.delete(entry.id);}
 };
 actions.append(use,copy,download,vote);info.append(actions);card.append(info);return card;
}
function initCommunity(){
 $('communityTab').onclick=openCommunity;
 for(const id of ids){const option=makeElement('option','',weapons[id].label);option.value=id;$('galleryWeapon').append(option);}
 $('gallerySearch').oninput=startGallerySearch;
 $('galleryWeapon').onchange=()=>loadGallery();$('gallerySort').onchange=()=>loadGallery();
 $('galleryRefresh').onclick=()=>loadGallery();$('galleryLoadMore').onclick=()=>loadGallery(true);
 $('submitToggle').onclick=()=>{const open=$('submitPanel').hidden;$('submitPanel').hidden=!open;$('submitToggle').setAttribute('aria-expanded',String(open));if(open){updateSubmitPreview();$('nickname').focus();}};
 try{$('nickname').value=localStorage.getItem('ez.crosshairs.nickname')||'';}catch{}
 $('communitySubmitForm').onsubmit=async e=>{
  e.preventDefault();const nickname=$('nickname').value.trim();
  if(!nickname||nickname.length>32){communityStatus('submitStatus','Enter a player name between 1 and 32 characters.',true);return;}
  const weapon=active,code=encodeShare(currentAssignment());$('submitDesignButton').disabled=true;communityStatus('submitStatus','Submitting…');
  try{
   const result=await communityRPC('ez_submit_crosshair',{p_nickname:nickname,p_weapon:weapon,p_code:code},true);
   if(typeof result!=='string')throw Error('Unexpected submission response.');
   try{localStorage.setItem('ez.crosshairs.nickname',nickname)}catch{}
   communityStatus('submitStatus','Published! Your crosshair is now in the community gallery.');
   await loadGallery();
  }catch(err){communityStatus('submitStatus',communityError(err),true);}
  finally{$('submitDesignButton').disabled=false;}
 };
}
