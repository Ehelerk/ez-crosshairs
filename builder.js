// Original static, pixel-based TFC crosshair designer. Presets still use their original sprites.
const CUSTOM_INDEX=14;
const STYLE_DEFS=[['cross','Cross'],['diagonal','Diagonal X'],['ring','Ring'],['dot','Dot'],['chevron','Chevron'],['doublechevron','Double chevron'],['diamond','Diamond'],['square','Square'],['brackets','Brackets'],['corners','Corner brackets'],['hexagon','Hexagon'],['horizontal','Horizontal'],['vertical','Vertical'],['trident','Trident'],['satellites','Satellites'],['segmented_ring','Segmented ring']];
const CUSTOM_DEFAULT=Object.freeze({style:'cross',length:4,thickness:2,gap:2,dot:false,dotSize:2,top:true,outline:1,verticalLength:4,linkedLengths:true,left:true,right:true,bottom:true,rotation:0,angle:90,segmentGap:28,outlineColor:'#000000',dotColor:null,multicolor:false,topColor:null,rightColor:null,bottomColor:null,leftColor:null});
const CUSTOM_LIMITS={length:[1,12],thickness:[1,6],gap:[0,8],dotSize:[1,6],outline:[0,2],verticalLength:[1,12],rotation:[0,359],angle:[30,150],segmentGap:[0,35]};
const COLOR_REGIONS=['top','right','bottom','left'];
const LEGACY_KEYS=['length','thickness','gap','dotSize','outline'];
const RESIZE_STYLES=new Set(['cross','diamond','square','brackets','corners']);
const ARM_STYLES=new Set(['cross','diagonal','horizontal','vertical']);
const PRESET_STYLES=['cross','dot','diagonal','chevron','vertical','diagonal','cross','horizontal','brackets','segmented_ring','hexagon','satellites','ring','trident'];
let customParams={...CUSTOM_DEFAULT}, editorMode='presets';
let customDraft=null,myDesigns=[];
const DESIGN_LIBRARY_KEY='ez.crosshairs.my-designs.1',DESIGN_PREVIEW_KEY='ez.crosshairs.preview.1',CUSTOM_DRAFT_KEY='ez.crosshairs.custom-draft.1';
const readStorage=key=>{try{return localStorage.getItem(key)}catch{return null}};
function writeStorage(key,value){try{localStorage.setItem(key,value);return true}catch{return false}}
const $=id=>document.getElementById(id);
const cloneAssignment=v=>[v[0],v[1],...(v[0]===CUSTOM_INDEX&&validParams(v[2])?[normalizeParams(v[2])]:validPaint(v[0],v[2])?[normalizePaint(v[0],v[2])]:[])];
function normalizeGeometry(p){
 p=p||{};const v={...CUSTOM_DEFAULT};for(const key of Object.keys(v))if(p[key]!==undefined)v[key]=p[key];
 if(p.verticalLength===undefined||v.linkedLengths)v.verticalLength=v.length;
 // Earlier diagonal presets never used the top-arm flag; preserve their appearance.
 if(p.right===undefined&&v.style==='diagonal')v.top=true;
 v.outlineColor=v.outlineColor.toUpperCase();v.dotColor=v.dotColor===null?null:v.dotColor.toUpperCase();
 if(v.multicolor){for(const key of COLOR_REGIONS)v[key+'Color']=(v[key+'Color']||'#00FFFF').toUpperCase();}
 else for(const key of COLOR_REGIONS)v[key+'Color']=null;
 if((v.style==='cross'||v.style==='diagonal')&&!v.top&&!v.right&&!v.bottom&&!v.left)v.dot=true;
 if(v.style==='horizontal'&&!v.left&&!v.right)v.dot=true;
 if(v.style==='vertical'&&!v.top&&!v.bottom)v.dot=true;
 return v;
}
function normalizeParams(p){
 const v=normalizeGeometry(p);if(p?.paint&&validCustomPaint(p.paint,v))v.paint=normalizeCustomPaint(p.paint,v);return v;
}
function updateGeometry(change){
 const before=customParams,after=normalizeGeometry({...before,...change});const overlay=remapCustomPaint(before,after);
 customParams=overlay?{...after,paint:overlay}:after;
 paintHistory=[];paintCursor=null;paintDrag=null;render();
}
function validParams(p){
 if(!p||!STYLE_DEFS.some(([id])=>id===p.style)||typeof p.dot!=='boolean'||typeof p.top!=='boolean')return false;
 const check=(key,v)=>Number.isInteger(v)&&v>=CUSTOM_LIMITS[key][0]&&v<=CUSTOM_LIMITS[key][1];
 if(!LEGACY_KEYS.every(key=>check(key,p[key])))return false;
 for(const key of ['verticalLength','rotation','angle','segmentGap'])if(p[key]!==undefined&&!check(key,p[key]))return false;
 for(const key of ['linkedLengths','left','right','bottom'])if(p[key]!==undefined&&typeof p[key]!=='boolean')return false;
 if(p.outlineColor!==undefined&&(typeof p.outlineColor!=='string'||!/^#[0-9a-f]{6}$/i.test(p.outlineColor)))return false;
 if(p.dotColor!==undefined&&p.dotColor!==null&&(typeof p.dotColor!=='string'||!/^#[0-9a-f]{6}$/i.test(p.dotColor)))return false;
 if(p.multicolor!==undefined&&typeof p.multicolor!=='boolean')return false;
 for(const key of COLOR_REGIONS){const value=p[key+'Color'];if(p.multicolor&&(typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value)))return false;if(!p.multicolor&&value!==undefined&&value!==null)return false;}
 if(p.paint!==undefined&&p.paint!==null&&!validCustomPaint(p.paint,normalizeGeometry(p)))return false;
 return true;
}
function customDescription(p){p=normalizeParams(p);return p.style==='cross'&&!p.top&&p.left&&p.right&&p.bottom?'T cross':STYLE_DEFS.find(([id])=>id===p.style)?.[1]||'Cross';}
function assignmentLabel(shape,p){return shape===CUSTOM_INDEX?'Custom '+customDescription(p)+(p?.paint?' (painted)':''):names[shape]+(p?.kind==='paint'?' (painted)':'');}
function currentAssignment(){return k===CUSTOM_INDEX?[k,c,normalizeParams(customParams)]:presetPaint?[k,c,normalizePaint(k,presetPaint)]:[k,c];}
function sameAssignment(a,b){if(!a||!b||a[0]!==b[0]||a[1]!==b[1])return false;if(a[0]!==CUSTOM_INDEX)return JSON.stringify(normalizePaint(a[0],a[2]))===JSON.stringify(normalizePaint(b[0],b[2]));const x=normalizeParams(a[2]),y=normalizeParams(b[2]);return Object.keys(CUSTOM_DEFAULT).every(key=>x[key]===y[key])&&JSON.stringify(x.paint||null)===JSON.stringify(y.paint||null);}
// Region numbering follows the unrotated geometry, so colors rotate with the shape.
const QUADRANT_STYLES=new Set(['diagonal','ring','segmented_ring','corners','doublechevron']);
function colorRegion(style,u,w){
 if(QUADRANT_STYLES.has(style))return w<0?(u<0?0:1):(u<0?3:2);
 if(style==='chevron'||style==='horizontal')return u<0?3:1;
 if(style==='vertical')return w<0?0:2;
 return Math.abs(u)>Math.abs(w)?(u<0?3:1):(w<0?0:2);
}
const pixelCache=new Map();
function customPixels(params){
 const p=normalizeGeometry(params),key=JSON.stringify(p);
 if(pixelCache.has(key))return pixelCache.get(key);
 // A larger working raster guarantees a transparent margin even for rotated corner designs.
 const n=96,mid=n/2,t=p.thickness,g=p.gap,l=p.length,v=p.verticalLength,ink=new Uint8Array(n*n);
 const inBand=(coord,width)=>coord>=-Math.floor(width/2)&&coord<Math.ceil(width/2);
 const arm=(coord,len,negative,positive)=>(positive&&coord>=g&&coord<g+len)||(negative&&coord<-g&&coord>=-g-len);
 const rad=p.rotation*Math.PI/180,cs=Math.cos(rad),sn=Math.sin(rad);
 const segments=[];
 const segment=(ax,ay,bx,by)=>segments.push([ax,ay,bx,by]);
 const polygon=vertices=>vertices.forEach(([x,y],i)=>segment(x,y,...vertices[(i+1)%vertices.length]));
 const chevronHalf=p.angle*Math.PI/360,armWidth=l*Math.sin(chevronHalf),armHeight=l*Math.cos(chevronHalf);
 if(p.style==='chevron'){
  const tip=-g-armHeight/2;segment(-armWidth,tip+armHeight,0,tip);segment(0,tip,armWidth,tip+armHeight);
 }else if(p.style==='doublechevron'){
  const sep=(armHeight+g+t)/2;for(const shift of [-sep,sep]){const tip=shift+armHeight/2;segment(tip-armHeight,-armWidth,tip,0);segment(tip,0,tip-armHeight,armWidth);}
 }else if(p.style==='diamond')polygon([[0,-v],[l,0],[0,v],[-l,0]]);
 else if(p.style==='square')polygon([[-l,-v],[l,-v],[l,v],[-l,v]]);
 else if(p.style==='hexagon')polygon(Array.from({length:6},(_,i)=>[l*Math.cos(i*Math.PI/3),l*Math.sin(i*Math.PI/3)]));
 else if(p.style==='brackets'){
  for(const sign of [-1,1]){const x=sign*(g+l);segment(x,-v,x,v);segment(x,-v,x-sign*l,-v);segment(x,v,x-sign*l,v);}
 }else if(p.style==='corners'){
  for(const sx of [-1,1])for(const sy of [-1,1]){const x=sx*(g+l),y=sy*(g+v);segment(x,y,x-sx*l,y);segment(x,y,x,y-sy*v);}
 }else if(p.style==='trident'){
  const space=g+Math.max(1,t);segment(-space,-l,-space,0);segment(space,-l,space,0);segment(-space,0,space,0);segment(0,-l,0,l);
 }
 const nearSegment=(x,y,[ax,ay,bx,by])=>{const dx=bx-ax,dy=by-ay,frac=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)));return (x-ax-frac*dx)**2+(y-ay-frac*dy)**2<=t*t/4;};
 for(let y=-mid;y<mid;y++)for(let x=-mid;x<mid;x++){
  // Rotate the design around the exact center of the even sprite raster.
  const u=p.rotation?(x+.5)*cs+(y+.5)*sn:x+.5,w=p.rotation?-(x+.5)*sn+(y+.5)*cs:y+.5;
  const sx=Math.floor(u+1e-9),sy=Math.floor(w+1e-9),dx=Math.abs(sx+.5),dy=Math.abs(sy+.5);
  let on=false;
  if(p.style==='cross'||p.style==='horizontal'||p.style==='vertical'){
   if(p.style!=='vertical')on=inBand(sy,t)&&arm(sx,l,p.left,p.right);
   if(p.style!=='horizontal')on=on||(inBand(sx,t)&&arm(sy,p.style==='cross'?v:l,p.top,p.bottom));
  }else if(p.style==='diagonal'){
   const enabled=sy<0?(sx<0?p.top:p.right):(sx<0?p.left:p.bottom);
   on=enabled&&(inBand(sx-sy,t)||inBand(sx+sy+1,t))&&Math.min(dx,dy)>=g&&Math.max(dx,dy)<g+l;
  }else if(p.style==='ring'||p.style==='segmented_ring'){
   const dist=Math.hypot(u,w),theta=(Math.atan2(w,u)*180/Math.PI+360)%90;
   on=dist>=Math.max(0,l-t/2)&&dist<l+t/2&&(p.style==='ring'||p.segmentGap===0||Math.min(theta,90-theta)>=p.segmentGap/2);
  }else if(p.style==='satellites'){
   on=(inBand(sy,t)&&(inBand(sx-l,t)||inBand(sx+l,t)))||(inBand(sx,t)&&(inBand(sy-l,t)||inBand(sy+l,t)));
  }else if(segments.length)on=segments.some(s=>nearSegment(u,w,s));
  const dot=(p.dot||p.style==='dot')&&inBand(x,p.dotSize)&&inBand(y,p.dotSize);
  if(dot||on)ink[(y+mid)*n+x+mid]=dot?(p.dotColor!==null?2:1):(p.multicolor?3+colorRegion(p.style,u,w):1);
 }
 // Prevent invisible output at extreme combinations of thin/segmented styles.
 if(!ink.some(Boolean))ink[mid*n+mid]=p.dotColor!==null?2:1;
 const indices=new Uint8Array(n*n).fill(255),o=p.outline;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(ink[y*n+x]){
  for(let yy=Math.max(0,y-o);yy<=Math.min(n-1,y+o);yy++)for(let xx=Math.max(0,x-o);xx<=Math.min(n-1,x+o);xx++)indices[yy*n+xx]=0;
 }
 for(let i=0;i<ink.length;i++)if(ink[i])indices[i]=ink[i];
 let size=n;
 for(const candidate of [16,24,32,48,64,80,96]){
  const start=(n-candidate)/2,end=n-start;
  let fits=true;
  for(let y=0;y<n&&fits;y++)for(let x=0;x<n;x++)if(indices[y*n+x]!==255&&(x<=start||x>=end-1||y<=start||y>=end-1)){fits=false;break;}
  if(fits){size=candidate;break;}
 }
 const pixels=new Uint8Array(size*size),offset=(n-size)/2;
 for(let y=0;y<size;y++)pixels.set(indices.subarray((y+offset)*n+offset,(y+offset)*n+offset+size),y*size);
 const result={size,pixels};pixelCache.set(key,result);if(pixelCache.size>100)pixelCache.delete(pixelCache.keys().next().value);return result;
}
const colorBytes=hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16));
function customPalette(color,p){const main=palette[color]||color;return [colorBytes(p.outlineColor),colorBytes(main),colorBytes(p.dotColor||main),...(p.multicolor?COLOR_REGIONS.map(a=>colorBytes(p[a+'Color'])):[])];}
function paintCustom(el,color,p){
 p=normalizeParams(p);const {size,pixels}=customPixels(p);el.width=el.height=size;
 const ctx=el.getContext('2d'),image=ctx.createImageData(size,size),colors=customPalette(color,p);
 let j=0;for(let i=0;i<pixels.length;i++)if(pixels[i]!==255){
  const override=p.paint?.ink[j++];image.data.set([...(override?colorBytes(p.paint.colors[override-1]):colors[pixels[i]]),255],i*4);
 }
 ctx.putImageData(image,0,0);
}
function encodeCustomSprite(color,p){
 p=normalizeParams(p);const {size,pixels}=customPixels(p),bytes=new Uint8Array(830+pixels.length),view=new DataView(bytes.buffer);
 // Match the existing GoldSrc SPR v2, VP parallel, alphatest, 256-color single-frame format.
 bytes.set([73,68,83,80],0);view.setInt32(4,2,true);view.setInt32(8,2,true);view.setInt32(12,3,true);
 view.setFloat32(16,size/Math.sqrt(2),true);view.setInt32(20,size,true);view.setInt32(24,size,true);view.setInt32(28,1,true);view.setFloat32(32,0,true);view.setInt32(36,1,true);view.setUint16(40,256,true);
 const [outlineRgb,mainRgb,dotRgb,...regionRgb]=customPalette(color,p);
 // GoldSrc palette starts after the 42-byte header. Index 0 is the main color,
 // index 1 the outline, index 2 the optional independent dot; 255 is transparent.
 bytes.set([...mainRgb,...outlineRgb,...dotRgb,...regionRgb.flat()],42);
 bytes.set([77,77,77],807);view.setInt32(810,0,true);view.setInt32(814,-size/2,true);view.setInt32(818,size/2,true);view.setInt32(822,size,true);view.setInt32(826,size,true);
 let j=0;
 if(p.paint)p.paint.colors.forEach((hex,i)=>bytes.set(colorBytes(hex),42+3*(7+i)));
 bytes.set(pixels.map(index=>{if(index===255)return 255;const override=p.paint?.ink[j++];return override?6+override:index===0?1:index===1?0:index;}),830);
 return {bytes,size};
}
function legacyCompatible(p){return !p.multicolor&&STYLE_DEFS.slice(0,4).some(([id])=>id===p.style)&&p.linkedLengths&&p.left&&p.right&&p.bottom&&(p.style!=='diagonal'||p.top)&&p.rotation===0&&p.outlineColor==='#000000'&&p.dotColor===null&&p.angle===CUSTOM_DEFAULT.angle&&p.segmentGap===CUSTOM_DEFAULT.segmentGap;}
function encodeShare(assignment){
 const [shape,color,params]=assignment,presetColor=Object.keys(palette).indexOf(color),rgb=colorBytes(palette[color]||color);
 const data=[shape,presetColor<0?255:presetColor,...rgb];let version='TFC1-';
 if(shape===CUSTOM_INDEX){
  const p=normalizeParams(params),style=STYLE_DEFS.findIndex(([id])=>id===p.style);
  if(!p.paint&&legacyCompatible(p))data.push(style,p.length,p.thickness,p.gap,p.dotSize,(p.dot?1:0)|(p.top?2:0)|(p.outline<<2));
  else{
   version=p.paint?'TFC5-':p.multicolor?'TFC3-':'TFC2-';const flags=(p.paint&&p.multicolor?128:0)|(p.dot?1:0)|(p.top?2:0)|(p.right?4:0)|(p.bottom?8:0)|(p.left?16:0)|(p.linkedLengths?32:0)|(p.dotColor!==null?64:0);
   data.push(style,p.length,p.thickness,p.gap,p.dotSize,flags,p.outline,p.verticalLength,p.rotation&255,p.rotation>>8,p.angle,p.segmentGap,...colorBytes(p.outlineColor),...colorBytes(p.dotColor||'#000000'));
   if(p.multicolor||p.paint)for(const region of COLOR_REGIONS)data.push(...colorBytes(p[region+'Color']||'#000000'));
   if(p.paint){const n=p.paint.ink.length;data.push(n&255,n>>8,...overlayBytes(p.paint));}
  }
 }else if(validPaint(shape,params)){version='TFC4-';data.push(...paintBytes(shape,params));}
 return version+btoa(String.fromCharCode(...data)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function decodeShare(code){
 const value=code.trim();if(!/^TFC[12345]-[A-Za-z0-9_-]{1,2195}$/.test(value))throw Error('Enter a valid EZ Crosshairs TFC share code.');
 let a;try{
  const raw=atob(value.slice(5).replace(/-/g,'+').replace(/_/g,'/'));
  // Accept early EZ builder JSON codes as well as the compact share format.
  if(raw[0]==='['&&value.startsWith('TFC1-'))a=JSON.parse(raw);
  else{
   const b=Array.from(raw,s=>s.charCodeAt(0)),[shape,ci,r,g,blue]=b;
   const painted=value.startsWith('TFC4-'),customPainted=value.startsWith('TFC5-'),multicolor=value.startsWith('TFC3-')||(customPainted&&!!(b[10]&128)),extended=customPainted||multicolor||value.startsWith('TFC2-');
   if(customPainted?(shape!==CUSTOM_INDEX||b.length<42||(!multicolor&&b.slice(23,35).some(Boolean))):!painted&&(extended?(shape!==CUSTOM_INDEX||b.length!==(multicolor?35:23)):b.length!==(shape===CUSTOM_INDEX?11:5)))throw Error();
   const toHex=bytes=>'#'+bytes.map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
   const hex=toHex([r,g,blue]),color=ci===255?hex:Object.keys(palette)[ci];
   if(!color||(ci!==255&&palette[color].toUpperCase()!==hex))throw Error();
   a=[shape,color];
   if(painted)a.push(decodePaint(shape,b));
   else if(shape===CUSTOM_INDEX){
    const [style,length,thickness,gap,dotSize,flags]=b.slice(5);
    if(extended){
     const [outline,verticalLength,rotLo,rotHi,angle,segmentGap]=b.slice(11,17);if((!customPainted&&flags>127)||style>=STYLE_DEFS.length||(!(flags&64)&&b.slice(20,23).some(Boolean))||((flags&32)&&verticalLength!==length))throw Error();
     a.push({style:STYLE_DEFS[style][0],length,thickness,gap,dotSize,dot:!!(flags&1),top:!!(flags&2),right:!!(flags&4),bottom:!!(flags&8),left:!!(flags&16),linkedLengths:!!(flags&32),outline,verticalLength,rotation:rotLo+256*rotHi,angle,segmentGap,outlineColor:toHex(b.slice(17,20)),dotColor:flags&64?toHex(b.slice(20,23)):null,...(multicolor?{multicolor:true,...Object.fromEntries(COLOR_REGIONS.map((region,i)=>[region+'Color',toHex(b.slice(23+i*3,26+i*3))]))}:{})});
     if(customPainted){const n=b[35]+256*b[36];if(n>3072||n!==customInkCount(a[2]))throw Error();a[2].paint=decodeOverlay(b,37,n);}
    }else{if(flags>11||style>3)throw Error();a.push({style:STYLE_DEFS[style][0],length,thickness,gap,dotSize,dot:!!(flags&1),top:!!(flags&2),outline:flags>>2});}
   }
  }
 }catch{throw Error('Invalid TFC share code.');}
 if(!Array.isArray(a)||!Number.isInteger(a[0])||(a[0]!==CUSTOM_INDEX&&!validPreset(a[0]))||!(Object.hasOwn(palette,a[1])||isHex(a[1])))throw Error('Unsupported crosshair or color.');
 if(a[0]===CUSTOM_INDEX){if(a.length!==3||!validParams(a[2]))throw Error('Invalid custom crosshair settings.');}
 else if(a.length!==2&&(a.length!==3||!validPaint(a[0],a[2])))throw Error('Invalid preset code.');
 return cloneAssignment(a);
}
function setShareStatus(message,error=false){$('shareStatus').textContent=message;$('shareStatus').classList.toggle('error',error);}
// A share code or library card loads a design preview, never changes a weapon assignment.
function applyAssignment(a,mode=null){
 [k,c]=a;resetPaintState(a[2]);customParams=k===CUSTOM_INDEX?normalizeParams(a[2]):{...CUSTOM_DEFAULT};editorMode=mode||(k===CUSTOM_INDEX?'builder':'presets');render();
}
function saveLibrary(){
 return writeStorage(DESIGN_LIBRARY_KEY,JSON.stringify(myDesigns));
}
function libraryLabel(a){return assignmentLabel(a[0],a[2]);}
function rememberAssignedDesign(a){
 if(a[0]!==CUSTOM_INDEX&&a[2]?.kind!=='paint')return;
 const code=encodeShare(a);
 if(!myDesigns.some(d=>d.code===code)){myDesigns.unshift({code});saveLibrary();}
}
function saveCurrentDesign(){
 const a=currentAssignment(),code=encodeShare(a);
 if(myDesigns.some(d=>d.code===code))return;
 myDesigns.unshift({code});
 const saved=saveLibrary();render();
 $('libraryStatus').textContent=saved?'Design saved.':'Saved for this session only (browser storage unavailable).';
 $('assignmentStatus').textContent=saved?'Saved to My Crosshairs.':'Saved for this session only.';
}
function renderLibrary(code=encodeShare(currentAssignment())){
 const grid=$('libraryGrid');grid.replaceChildren();
 if(!myDesigns.length){
  const p=document.createElement('p');p.className='library-empty';p.textContent='Create a design or load a share code, then choose Save to My Crosshairs.';grid.append(p);return;
 }
 for(const design of myDesigns){
  let a;try{a=decodeShare(design.code)}catch{continue}
  const card=document.createElement('article');card.className='library-card';
  const choice=document.createElement('button');choice.className='library-choice';choice.setAttribute('aria-pressed',String(design.code===code));choice.setAttribute('aria-label','Select '+libraryLabel(a)+' '+(palette[a[1]]||a[1]).toUpperCase());
  const canvas=document.createElement('canvas'),name=document.createElement('strong'),color=document.createElement('small');
  paint(canvas,...a);name.textContent=libraryLabel(a);color.textContent=(palette[a[1]]||a[1]).toUpperCase();choice.append(canvas,name,color);
  choice.onclick=()=>{applyAssignment(a,'library');$('libraryStatus').textContent='Design selected. Apply it to any weapon.';};
  const remove=document.createElement('button');remove.className='library-remove';remove.textContent='Remove';remove.setAttribute('aria-label','Remove '+libraryLabel(a)+' '+color.textContent+' from My Crosshairs');
  remove.onclick=()=>{myDesigns=myDesigns.filter(d=>d.code!==design.code);const saved=saveLibrary();render();$('libraryStatus').textContent=saved?'Removed from My Crosshairs. Weapon assignments are unchanged.':'Removed for this session only.';};
  card.append(choice,remove);grid.append(card);
 }
}
function syncDesignWorkspace(a){
 const code=encodeShare(a),saved=myDesigns.some(d=>d.code===code);
 $('saveDesign').disabled=saved;$('saveDesign').textContent=saved?'Saved to My Crosshairs':'Save to My Crosshairs';
 writeStorage(DESIGN_PREVIEW_KEY,JSON.stringify({code,active,mode:editorMode==='community'?(k===CUSTOM_INDEX?'builder':'presets'):editorMode}));
 if(k===CUSTOM_INDEX){customDraft=cloneAssignment(a);writeStorage(CUSTOM_DRAFT_KEY,encodeShare(customDraft));}
 if(editorMode==='library')renderLibrary(code);
}
function initDesignWorkspace(){
 const stored=readStorage(DESIGN_LIBRARY_KEY);
 try{
  const data=JSON.parse(stored||'[]'),unique=new Set();
  if(Array.isArray(data))for(const d of data){try{const code=encodeShare(decodeShare(d.code));if(!unique.has(code)){unique.add(code);myDesigns.push({code});}}catch{}}
 }catch{}
 // One-time recovery of pre-library custom and painted weapon assignments.
 if(stored===null){
  for(const a of Object.values(loadout))if(a[0]===CUSTOM_INDEX||a[2]?.kind==='paint'){
   const code=encodeShare(a);if(!myDesigns.some(d=>d.code===code))myDesigns.push({code});
  }
  saveLibrary();
 }
 try{const code=readStorage(CUSTOM_DRAFT_KEY);if(code){const a=decodeShare(code);if(a[0]===CUSTOM_INDEX)customDraft=a;}}catch{}
 $('saveDesign').onclick=saveCurrentDesign;$('applySelected').onclick=assignSelected;$('viewAssigned').onclick=viewAssigned;
 $('libraryTab').onclick=()=>{editorMode='library';render();};
 $('libraryEdit').onclick=()=>{if(k===CUSTOM_INDEX)openBuilder();else{editorMode='presets';render();}};
 try{const saved=JSON.parse(readStorage(DESIGN_PREVIEW_KEY)||'null');if(saved&&typeof saved.code==='string'){
   const a=decodeShare(saved.code);if(Object.hasOwn(weapons,saved.active))active=saved.active;
   const mode=saved.mode==='library'?'library':a[0]===CUSTOM_INDEX?'builder':'presets';applyAssignment(a,mode);return;
 }}catch{}
 viewAssigned();
}
function setEditorMode(mode){
 editorMode=mode;
 $('presetsTab').setAttribute('aria-selected',String(mode==='presets'));
 $('builderTab').setAttribute('aria-selected',String(mode==='builder'));
 $('presetPanel').hidden=mode!=='presets';$('builderPanel').hidden=mode!=='builder';
 $('libraryTab').setAttribute('aria-selected',String(mode==='library'));$('libraryPanel').hidden=mode!=='library';
 if($('communityTab')){$('communityTab').setAttribute('aria-selected',String(mode==='community'));$('communityPanel').hidden=mode!=='community';$('sharePanel').hidden=mode==='community';}
}
function openBuilder(){
 if(k!==CUSTOM_INDEX){
  if(customDraft){[k,c]=customDraft;customParams=normalizeParams(customDraft[2]);}
  else{customParams={...CUSTOM_DEFAULT,style:PRESET_STYLES[k]||'cross'};k=CUSTOM_INDEX;}
  resetPaintState(customParams);
 }
 editorMode='builder';render();
}
function syncBuilder(){
 if(k===CUSTOM_INDEX)customParams=normalizeParams(customParams);
 setEditorMode(editorMode);$('shareCode').value=encodeShare(currentAssignment());
 $('designName').textContent=assignmentLabel(k,activeParams());syncPaint();
 if(editorMode==='community'&&typeof updateSubmitPreview==='function')updateSubmitPreview();
 if(k!==CUSTOM_INDEX)return;
 $('builderStyle').value=customParams.style;
 for(const key of Object.keys(CUSTOM_LIMITS)){
  const v=customParams[key];$('range-'+key).value=v;$('number-'+key).value=v;
 }
 const style=customParams.style,dotOnly=style==='dot',ring=style==='ring'||style==='segmented_ring',hasDot=dotOnly||customParams.dot;
 const isChevron=style==='chevron'||style==='doublechevron',resizable=RESIZE_STYLES.has(style),arms=ARM_STYLES.has(style);
 $('check-dot').checked=hasDot;$('check-dot').disabled=dotOnly;
 $('check-linkedLengths').checked=customParams.linkedLengths;$('linkLengths').hidden=!resizable;
 $('armsGroup').hidden=!arms;
 const armLabels=style==='diagonal'?{top:'Upper-left',right:'Upper-right',bottom:'Lower-right',left:'Lower-left'}:{top:'Top arm',right:'Right arm',bottom:'Bottom arm',left:'Left arm'};
 for(const a of ['top','right','bottom','left']){
  $('check-'+a).checked=customParams[a];$('armLabel-'+a).textContent=armLabels[a];
  $('armControl-'+a).hidden=(!arms)||(style==='horizontal'&&['top','bottom'].includes(a))||(style==='vertical'&&['left','right'].includes(a));
 }
 $('check-dotMatch').checked=customParams.dotColor===null;$('dotColor').value=customParams.dotColor||(palette[c]||c);$('dotColor').disabled=!hasDot||customParams.dotColor===null;
 $('dotColorControl').hidden=!hasDot;$('outlineColor').value=customParams.outlineColor;$('outlineColor').disabled=customParams.outline===0;
 for(const key of Object.keys(CUSTOM_LIMITS)){
  const hidden=(dotOnly&&['length','thickness','gap','rotation'].includes(key))||
    (key==='gap'&&['ring','segmented_ring','diamond','square','hexagon','satellites'].includes(style))||
    (key==='dotSize'&&!hasDot)||(key==='verticalLength'&&(!resizable||customParams.linkedLengths))||
    (key==='angle'&&!isChevron)||(key==='segmentGap'&&style!=='segmented_ring');
  $('range-'+key).disabled=hidden;$('number-'+key).disabled=hidden;$('field-'+key).hidden=hidden;
 }
 $('lengthLabel').textContent=ring||style==='hexagon'?'Radius':style==='satellites'?'Distance from center':resizable&&!customParams.linkedLengths?'Horizontal length':isChevron?'Arm length':style==='diamond'||style==='square'?'Half size':'Length';
 $('gapLabel').textContent=isChevron?(style==='doublechevron'?'Chevron separation':'Center offset'):style==='trident'?'Prong spacing':'Center gap';
 $('thicknessLabel').textContent=style==='satellites'?'Satellite dot size':'Thickness';
}
const RANDOM_PALETTES=[
 ['#00FFFF','#FF00FF'],['#00FF00','#FFFFFF'],['#FFFF00','#00FFFF'],['#FF9933','#FFFFFF'],
 ['#FF5B8D','#62EFFF'],['#8BFF6A','#FFDF59'],['#C9A5FF','#64FFB2'],['#FFFFFF','#00CFFF']
];
const randomChoice=values=>values[Math.floor(Math.random()*values.length)];
const randomInt=(min,max)=>min+Math.floor(Math.random()*(max-min+1));
function randomizeBuilder(){
 const multi=Math.random()<.35;
 // Compact gameplay-friendly designs, not unrestricted extremes.
 const style=randomChoice(STYLE_DEFS.map(([id])=>id).filter(id=>!multi||id!=='dot'));
 const [primary,secondary]=randomChoice(RANDOM_PALETTES);
 const p={...CUSTOM_DEFAULT,style,length:randomInt(3,7),thickness:randomInt(1,2),gap:randomInt(1,4),dot:Math.random()<.5,dotSize:2,outline:Math.random()<.85?1:0,multicolor:multi};
 // Even widths straddle the exact center of an even GoldSrc sprite.
 if(p.dot||style==='dot')p.thickness=2;
 if(style==='cross'&&Math.random()<.2)p.top=false;
 if(style==='chevron'||style==='doublechevron')p.angle=randomChoice([60,75,90,105,120]);
 if(style==='segmented_ring')p.segmentGap=randomChoice([12,18,24,30]);
 if(multi){
  const colors=randomChoice([[primary,secondary,primary,secondary],[primary,primary,secondary,secondary],[secondary,primary,primary,secondary]]);
  COLOR_REGIONS.forEach((region,i)=>p[region+'Color']=colors[i]);
 }
 c=Object.keys(palette).find(name=>palette[name].toUpperCase()===primary)||primary;
 k=CUSTOM_INDEX;editorMode='builder';customParams=normalizeParams(p);resetPaintState();render();
}
// The original dot-bearing sprites were authored on an odd-width center inside an even raster.
// Keep their hand-picked presets and TFC1 codes intact, but skip them when randomizing.
const OFFSET_DOT_PRESETS=new Set([1,5,8,11,12,13,18,19,22,24,28,31,34,35,36,40,41,44]);
function randomizePreset(){
 const previous=k,shape=randomChoice(presetIds.filter(id=>id!==previous&&!OFFSET_DOT_PRESETS.has(id))),primary=randomChoice(RANDOM_PALETTES)[0];
 c=Object.keys(palette).find(name=>palette[name].toUpperCase()===primary)||primary;k=shape;resetPaintState();editorMode='presets';render();
}
function initBuilder(){
 $('presetsTab').onclick=()=>{setEditorMode('presets');syncPaint();};$('builderTab').onclick=openBuilder;
 $('builderStyle').replaceChildren(...STYLE_DEFS.map(([value,name])=>new Option(name,value)));
 $('builderStyle').onchange=e=>{updateGeometry({style:e.target.value});};
 for(const [key,[min,max]] of Object.entries(CUSTOM_LIMITS)){
  const update=e=>{if(e.target.value==='')return;updateGeometry({[key]:Math.max(min,Math.min(max,Math.round(Number(e.target.value))))});};
  $('range-'+key).oninput=update;$('number-'+key).onchange=update;
 }
 for(const key of ['dot','top','right','bottom','left','linkedLengths'])$('check-'+key).onchange=e=>{updateGeometry({[key]:e.target.checked});};
 $('check-dotMatch').onchange=e=>{customParams={...customParams,dotColor:e.target.checked?null:(palette[c]||c).toUpperCase()};render();};
 $('outlineColor').oninput=e=>{customParams={...customParams,outlineColor:e.target.value.toUpperCase()};render();};
 $('dotColor').oninput=e=>{customParams={...customParams,dotColor:e.target.value.toUpperCase()};render();};
 $('randomizeBuilder').onclick=randomizeBuilder;$('randomizePreset').onclick=randomizePreset;
 $('resetBuilder').onclick=()=>{customParams={...CUSTOM_DEFAULT};resetPaintState();render();};
 $('applyCode').onclick=()=>{try{applyAssignment(decodeShare($('shareCode').value));setShareStatus('Design loaded. Save it or apply it to a weapon.');}catch(e){setShareStatus(e.message,true);}};
 $('shareCode').onkeydown=e=>{if(e.key==='Enter')$('applyCode').click();};
 $('copyCode').onclick=async()=>{
  const code=encodeShare(currentAssignment());$('shareCode').value=code;
  try{await navigator.clipboard.writeText(code);setShareStatus('TFC share code copied.');}
  catch{$('shareCode').select();let ok=false;try{ok=document.execCommand('copy')}catch{}setShareStatus(ok?'TFC share code copied.':'Code selected. Press Ctrl+C to copy.');}
 };
 // Centered gameplay preview remains the default. Free aim is an optional visibility test.
 let mode='center';
 function position(x=50,y=50){$('aim').style.left=x+'%';$('aim').style.top=y+'%';}
 function follow(e){const rect=$('stage').getBoundingClientRect();position(Math.max(0,Math.min(100,(e.clientX-rect.left)*100/rect.width)),Math.max(0,Math.min(100,(e.clientY-rect.top)*100/rect.height)));}
 $('freeAim').onclick=()=>{mode=mode==='center'?'follow':'center';position();$('stage').classList.toggle('free',mode!=='center');$('freeAim').textContent=mode==='center'?'Free aim':'Center aim';$('freeAim').setAttribute('aria-pressed',String(mode!=='center'));$('aimHint').textContent=mode==='center'?'':'Move pointer · click to lock';};
 $('stage').onpointermove=e=>{if(mode==='follow')follow(e);};
 $('stage').onclick=e=>{if(mode==='center')return;if(mode==='follow'){follow(e);mode='locked';$('aimHint').textContent='Locked · click to move';}else{mode='follow';follow(e);$('aimHint').textContent='Move pointer · click to lock';}};
 $('saveSelected').onclick=()=>downloadPack([active],{[active]:currentAssignment()});
}
