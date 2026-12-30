// Exact preset raster recoloring. Index 0 means retain the preset's original pixel.
let presetPaint=null,paintOpen=false,paintHistory=[],paintTool='brush',paintCursor=null,paintDrag=null,paintChanged=false,paintPointerId=null;
function paintBase(shape,color){
 return (art[color]||art.Cyan)[shape].map(v=>v&&((isHex(color)&&v===palette.Cyan)?color:v).toUpperCase());
}
function validPaint(shape,p){
 return validPreset(shape)&&p?.kind==='paint'&&Array.isArray(p.colors)&&p.colors.length>=1&&p.colors.length<=15&&p.colors.every(isHex)&&new Set(p.colors.map(x=>x.toUpperCase())).size===p.colors.length&&Array.isArray(p.ink)&&p.ink.length===art.Cyan[shape].filter(Boolean).length&&p.ink.every(i=>Number.isInteger(i)&&i>=0&&i<=p.colors.length)&&p.ink.some(Boolean);
}
function normalizePaint(shape,p){
 if(!validPaint(shape,p))return null;
 const colors=[],ink=p.ink.map(i=>{if(!i)return 0;const hex=p.colors[i-1].toUpperCase();if(!colors.includes(hex))colors.push(hex);return colors.indexOf(hex)+1;});
 return {kind:'paint',colors,ink};
}
function activeParams(){return k===CUSTOM_INDEX?customParams:presetPaint;}
function paintedColors(shape,color,p){
 let index=0;return paintBase(shape,color).map(v=>{if(!v)return null;const i=p?.ink[index++]||0;return i?p.colors[i-1]:v;});
}
function renderPainted(el,shape,color,p){
 const a=paintedColors(shape,color,p),n=Math.sqrt(a.length);el.width=el.height=n;const ctx=el.getContext('2d');
 a.forEach((v,j)=>{if(v){ctx.fillStyle=v;ctx.fillRect(j%n,Math.floor(j/n),1,1);}});
}
function encodePaintedSprite(shape,color,p){
 const out=buildSprite(shape,palette[color]||color),a=paintedColors(shape,color,p),colors=[];
 a.forEach((v,i)=>{if(!v){out[830+i]=255;return;}if(!colors.includes(v))colors.push(v);out[830+i]=colors.indexOf(v);});
 colors.forEach((hex,i)=>out.set(colorBytes(hex),42+3*i));return {bytes:out,size:Math.sqrt(a.length)};
}
function paintBytes(shape,p){
 p=normalizePaint(shape,p);const data=[p.colors.length,...p.colors.flatMap(colorBytes)];
 for(let i=0;i<p.ink.length;i+=2)data.push((p.ink[i]<<4)|(p.ink[i+1]||0));
 return data;
}
function decodePaint(shape,b){
 if(!validPreset(shape))throw Error();
 const count=b[5],n=art.Cyan[shape].filter(Boolean).length,start=6+count*3;
 if(!count||count>15||b.length!==start+Math.ceil(n/2)||(n%2&&(b[b.length-1]&15)))throw Error();
 const colors=Array.from({length:count},(_,i)=>'#'+b.slice(6+i*3,9+i*3).map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase());
 const ink=Array.from({length:n},(_,i)=>i%2?b[start+(i>>1)]&15:b[start+(i>>1)]>>4);
 const p={kind:'paint',colors,ink};
 if(!validPaint(shape,p)||JSON.stringify(normalizePaint(shape,p))!==JSON.stringify(p))throw Error();
 return p;
}
function resetPaintState(p=null){presetPaint=p?normalizePaint(k,p):null;paintOpen=!!presetPaint;paintHistory=[];paintCursor=null;paintDrag=null;paintPointerId=null;}
function paintMessage(message=''){$('paintStatus').textContent=message;}
function drawPaintGrid(){
 if(!paintOpen||!validPreset(k))return;
 const el=$('paintGrid'),a=paintedColors(k,c,presetPaint),n=Math.sqrt(a.length),cell=16,w=n*cell;
 if(el.width!==w)el.width=el.height=w;
 const ctx=el.getContext('2d');
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  ctx.fillStyle=a[y*n+x]||((x+y)%2?'#29323b':'#202730');ctx.fillRect(x*cell,y*cell,cell,cell);
  ctx.strokeStyle='#59636d55';ctx.lineWidth=1;ctx.strokeRect(x*cell+.5,y*cell+.5,cell-1,cell-1);
 }
 if(paintCursor){ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.strokeRect(paintCursor.x*cell+1,paintCursor.y*cell+1,cell-2,cell-2);}
 $('paintUndo').disabled=!paintHistory.length;$('paintReset').disabled=!presetPaint;$('paintInfo').textContent=n+' × '+n+' PX';
}
function syncPaint(){
 const available=validPreset(k);$('paintToggle').disabled=!available;
 $('paintToggle').textContent=paintOpen?'Close paint':'Paint selected';
 $('paintToggle').setAttribute('aria-expanded',String(available&&paintOpen));
 $('paintPanel').hidden=!available||!paintOpen;
 $('paintName').textContent=available?names[k]:'';
 if(available&&paintOpen)drawPaintGrid();
}
function paintCheckpoint(){paintHistory.push(presetPaint?structuredClone(presetPaint):null);if(paintHistory.length>60)paintHistory.shift();}
function paintPixels(points,tool=paintTool){
 const base=paintBase(k,c),n=Math.sqrt(base.length),current=paintedColors(k,c,presetPaint);
 const overrides=presetPaint?presetPaint.ink.map(i=>i?presetPaint.colors[i-1]:null):Array(base.filter(Boolean).length).fill(null);
 const map=[];let index=0;base.forEach((v,i)=>map[i]=v?index++:-1);
 const brush=$('paintColor').value.toUpperCase();
 let targets=points.map(({x,y})=>y*n+x).filter(i=>map[i]>=0);
 if(tool==='fill'&&targets.length){const match=current[targets[0]];targets=current.flatMap((v,i)=>v===match?[i]:[]);}
 let changed=false;for(const i of targets){const value=tool==='restore'?null:brush;if(overrides[map[i]]!==value){overrides[map[i]]=value;changed=true;}}
 if(!changed)return false;
 const colors=[],ink=overrides.map(hex=>{if(!hex)return 0;if(!colors.includes(hex))colors.push(hex);return colors.indexOf(hex)+1;});
 if(colors.length>15){paintMessage('Use up to 15 paint colors. Restore or replace a color to make room.');return false;}
 presetPaint=colors.length?{kind:'paint',colors,ink}:null;paintMessage();render();return true;
}
function paintLine(a,b){
 const points=[],dx=Math.abs(b.x-a.x),dy=-Math.abs(b.y-a.y),sx=a.x<b.x?1:-1,sy=a.y<b.y?1:-1;let x=a.x,y=a.y,err=dx+dy;
 while(true){points.push({x,y});if(x===b.x&&y===b.y)break;const e=2*err;if(e>=dy){err+=dy;x+=sx;}if(e<=dx){err+=dx;y+=sy;}}
 return points;
}
function initPaint(){
 const grid=$('paintGrid');
 $('paintToggle').onclick=()=>{if(!validPreset(k))return;paintOpen=!paintOpen;paintCursor=null;paintMessage();syncPaint();};
 const setTool=tool=>{paintTool=tool;for(const name of ['brush','fill','restore'])$('paint-'+name).setAttribute('aria-pressed',String(tool===name));};
 for(const name of ['brush','fill','restore'])$('paint-'+name).onclick=()=>setTool(name);
 for(const button of $('paintSwatches').querySelectorAll('button'))button.onclick=()=>{$('paintColor').value=button.dataset.color;if(paintTool==='restore')setTool('brush');};
 $('paintColor').oninput=()=>{if(paintTool==='restore')setTool('brush');};
 $('paintUndo').onclick=()=>{if(!paintHistory.length)return;presetPaint=paintHistory.pop();paintMessage();render();};
 $('paintReset').onclick=()=>{if(!presetPaint)return;paintCheckpoint();presetPaint=null;paintMessage();render();};
 const point=e=>{const r=grid.getBoundingClientRect(),n=Math.sqrt(art.Cyan[k].length);return{x:Math.max(0,Math.min(n-1,Math.floor((e.clientX-r.left)*n/r.width))),y:Math.max(0,Math.min(n-1,Math.floor((e.clientY-r.top)*n/r.height)))};};
 grid.onpointerdown=e=>{if(e.button!==0||!validPreset(k))return;e.preventDefault();grid.setPointerCapture(e.pointerId);paintPointerId=e.pointerId;paintCursor=point(e);paintCheckpoint();paintDrag=paintTool==='fill'?null:paintCursor;paintChanged=paintPixels([paintCursor]);drawPaintGrid();};
 grid.onpointermove=e=>{if(!paintDrag)return;const next=point(e);if(next.x===paintDrag.x&&next.y===paintDrag.y)return;const line=paintLine(paintDrag,next);paintDrag=paintCursor=next;paintChanged=paintPixels(line)||paintChanged;drawPaintGrid();};
 grid.onpointerup=grid.onpointercancel=e=>{if(paintPointerId!==e.pointerId)return;paintPointerId=null;if(!paintChanged)paintHistory.pop();paintDrag=null;drawPaintGrid();};
 grid.onkeydown=e=>{
  if(!validPreset(k))return;const n=Math.sqrt(art.Cyan[k].length);paintCursor=paintCursor||{x:n>>1,y:n>>1};
  const dirs={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
  if(dirs[e.key]){e.preventDefault();const [dx,dy]=dirs[e.key];paintCursor={x:Math.max(0,Math.min(n-1,paintCursor.x+dx)),y:Math.max(0,Math.min(n-1,paintCursor.y+dy))};drawPaintGrid();}
  if(e.key===' '||e.key==='Enter'){e.preventDefault();paintCheckpoint();if(!paintPixels([paintCursor])){paintHistory.pop();drawPaintGrid();}}
 };
}
