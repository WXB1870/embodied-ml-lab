'use strict';
const SITE_BASE_PATH=window.EML_BASE_PATH||'';
const sitePath=value=>SITE_BASE_PATH&&!(value===SITE_BASE_PATH||value.startsWith(SITE_BASE_PATH+'/'))?SITE_BASE_PATH+value:value;
const localPath=value=>SITE_BASE_PATH&&(value===SITE_BASE_PATH||value.startsWith(SITE_BASE_PATH+'/'))?(value.slice(SITE_BASE_PATH.length)||'/'):value;
let MODULES=[],curriculum={};
let lessons=[],byId={},topics=[],topicById={},searchIndex=[];
let currentLesson=null,currentTab='theory',practiceFilter='all';
let sectionObserver=null,renderedRoute='';
const STORAGE_KEY='embodied-ml-lab-v1';
const emptyState=()=>({version:1,drafts:{},notes:{},passed:{},viewed:{},lastLesson:null,lastRead:null});
let state;
try{state=Object.assign(emptyState(),JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}'));}catch{state=emptyState();}
for(const key of ['drafts','notes','passed','viewed'])if(!state[key]||typeof state[key]!=='object'||Array.isArray(state[key]))state[key]={};
let savingWarning=false;
function save(){state.updatedAt=new Date().toISOString();try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}catch{if(!savingWarning){toast('当前浏览器无法保存草稿，可下载代码或导出备份。');savingWarning=true;}}}
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
function inline(value){
 const parts=[];
 const restore=text=>text.replace(/\u0000(\d+)\u0000/g,(_,i)=>parts[Number(i)]);
 let text=EMLMath.tokens(value).map((token,index,tokens)=>{
  if(token.type==='text')return token.value;
  const join=token.type==='math'&&!token.display&&tokens[index+1]?.type==='text'&&/^[，。；：、？！）]/.test(tokens[index+1].value)?'&#8288;':'';
  parts.push((token.type==='code'?'<code>'+esc(token.value)+'</code>':mathMarkup(token.value,token.display))+join);
  return '\u0000'+(parts.length-1)+'\u0000';
 }).join('');
 text=text.replace(/\[([^\]]+)\]\(([^\s)]+)\)/g,(original,label,href)=>{
  if(!/^(https:\/\/|#\/|\/(?!\/))/.test(href))return original;
  const internal=href.startsWith('#/')||href.startsWith('/');
  parts.push('<a href="'+esc(internal?routeHref(href):href)+'"'+(internal?'':' target="_blank" rel="noopener"')+'>'+restore(esc(label))+'</a>');
  return '\u0000'+(parts.length-1)+'\u0000';
 });
 return restore(esc(text).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>'));
}
const pad=v=>String(v).padStart(2,'0');
const cleanTitle=t=>String(t).replace(/^\d+[.、．]\s*/,'');
const moduleFor=l=>MODULES.find(m=>m.id===l.module)||(l.module==='legacy'?{name:'历史课程归档'}:MODULES[0]);
const LEGACY_LESSON_IDS={
 embeddings:'rope',normalization:'norm-ffn','tokenizer-autoregressive':'masking-autoregressive','kv-cache-inference':'kv-cache',
 'latent-variable-models':'vae','action-chunk':'action-chunking',finetuning:'lora',
 'contrastive-pretraining':'multimodal','conditioning-fusion':'dit-adaln',
 'robot-agent-loop':'agent-architecture','robot-skill-runtime':'skill-orchestration','robot-vla-skill':'skill-orchestration','robot-world-model':'skill-orchestration','robot-perception-tools':'skill-orchestration','robot-agent-memory':'planning-memory','robot-code-policy-evolution':'planning-memory','robot-agent-evaluation':'agent-evaluation'
};
for(const [oldId,newId] of Object.entries(LEGACY_LESSON_IDS)){
 for(const bucket of ['drafts','notes','passed','viewed']){
  for(const key of Object.keys(state[bucket])){
   if(key===oldId||key.startsWith(oldId+':')){
    const target=newId+key.slice(oldId.length);
    if(!(target in state[bucket]))state[bucket][target]=state[bucket][key];
    delete state[bucket][key];
   }
  }
 }
 if(state.lastLesson===oldId)state.lastLesson=newId;
}
const lessonHref=(id,tab='theory',mode)=>sitePath('/learn/'+id+'/')+'?tab='+tab+(mode?'&mode='+mode:'');
const topicHref=(id,tab='guide',extra='')=>lessonHref(Object.keys(CORE_LESSON_TOPIC).find(k=>CORE_LESSON_TOPIC[k]===id)||id,({guide:'theory',labs:'exercise'}[tab]||tab))+extra;
const topicExerciseId=(t,l)=>'topic-'+t.id+'-'+l.id;
const normalize=t=>String(t).toLowerCase().replace(/[\s_-]+/g,'');
function parseRoute(){
 const legacy=location.hash.startsWith('#/'),raw=legacy?location.hash.slice(1):localPath(location.pathname)+location.search;
 const split=raw.indexOf('?'),params=new URLSearchParams(split<0?'':raw.slice(split+1));
 let path=(split<0?raw:raw.slice(0,split)).replace(/\/$/,'')||'/';
 const match=path.match(/^\/learn\/([a-z0-9-]+)\/(code|exercise)$/);
 if(match){path='/learn/'+match[1];if(!params.has('tab'))params.set('tab',match[2]);}
 return {path,params};
}
function movedSection(id,params){
 const section=params.get('section')||params.get('anchor')?.replace(/^section-/,'');
 return curriculum.movedSections?.[id]?.[section];
}
function routeHref(raw){
 const url=new URL(raw.startsWith('#/')?raw.slice(1):raw,location.origin);
 if(url.origin!==location.origin)return raw;
 if(/^\/(assets|downloads)\//.test(localPath(url.pathname)))return sitePath(localPath(url.pathname))+url.search+url.hash;
 const parts=localPath(url.pathname).split('/').filter(Boolean),params=url.searchParams;
 if(parts[0]==='topics'&&parts[1]){
  const topic=topicById[parts[1]],id=Object.keys(CORE_LESSON_TOPIC).find(k=>CORE_LESSON_TOPIC[k]===parts[1]);
  if(id){
   const oldTab=params.get('tab')||'guide',tab=({guide:'theory',labs:'exercise',questions:'exercise',reference:'theory'}[oldTab]||oldTab);
   params.set('tab',tab);if(oldTab==='questions')params.set('anchor','discussion');
   if(oldTab==='labs'&&!params.has('lab')&&topic)params.set('lab',topic.labs[0].id);
   const extra=new URLSearchParams([...params].filter(([k])=>k!=='tab')).toString();
   return lessonHref(id,tab)+(extra?'&'+extra:'');
  }
 }
 if(parts[0]==='learn'&&parts[1]){
  parts[1]=LEGACY_LESSON_IDS[parts[1]]||parts[1];
  let tab=params.get('tab')||(['code','exercise'].includes(parts[2])?parts[2]:'theory');
  const movedTarget=movedSection(parts[1],params);
  if(movedTarget&&tab==='theory'){
   parts[1]=movedTarget[0];
   params.delete('anchor');
   params.set('section',movedTarget[1]);
  }
  if(raw.startsWith('#/learn/')){
   const map=byId[parts[1]]?.legacyAnchorMap||{};
   const old=params.has('pitfall')?'pitfall-'+params.get('pitfall'):params.get('anchor');
   if(map[old]){params.set('anchor',map[old]);params.delete('pitfall');}
  }
  const moved=params.has('pitfall')?'pitfall-'+params.get('pitfall'):params.get('anchor');
  if(moved&&/^(discussion|mistakes|question-\d+|pitfall-\d+)$/.test(moved)){
   tab='exercise';params.set('anchor',moved);params.delete('pitfall');params.delete('lab');
  }
  const extra=new URLSearchParams([...params].filter(([k])=>k!=='tab')).toString();
  return lessonHref(parts[1],tab)+(extra?'&'+extra:'');
 }
 return sitePath(localPath(url.pathname).replace(/\/?$/,'/'))+url.search+url.hash;
}
function normalizeInternalLinks(html){
 return html.replace(/href="#\/([^"]*)"/g,(_,rest)=>'href="'+esc(routeHref('#/'+rest.replace(/&amp;/g,'&')))+'"').replace(/href="(downloads\/[^"]*)"/g,'href="/$1"').replace(/\b(href|src)="(\/(?!\/)[^"]*)"/g,(_,attr,value)=>attr+'="'+sitePath(value)+'"');
}
function navigate(href,replace=false){
 const url=routeHref(href);
 if(activeJob)terminateRun();
 if(replace)history.replaceState(null,'',url);else if(location.pathname+location.search+location.hash!==url)history.pushState(null,'',url);
 render();window.scrollTo({top:0,behavior:'instant'});scrollToSection();
}
function toast(message){const t=$('#toast');t.textContent=message;t.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove('show'),2600);}
function mathMarkup(source,display=false){
 return EMLMath.render(source,display,katex);
}
function syntax(line){
 const rx=/(#.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:def|class|return|import|from|as|for|in|if|elif|else|while|with|assert|raise|try|except|finally|pass|True|False|None|and|or|not|lambda|yield|del|is|break|continue)\b|\b\d+(?:\.\d*)?(?:e[+-]?\d+)?\b|\b[A-Za-z_]\w*(?=\())/g;
 let out='',last=0;
 for(const m of line.matchAll(rx)){out+=esc(line.slice(last,m.index));const token=m[0];const cls=token.startsWith('#')?'comment':/^['"]/.test(token)?'string':/^\d/.test(token)?'number':/^(def|class|return|import|from|as|for|in|if|elif|else|while|with|assert|raise|try|except|finally|pass|True|False|None|and|or|not|lambda|yield|del|is|break|continue)$/.test(token)?'keyword':'function';out+=`<span class="tok-${cls}">${esc(token)}</span>`;last=m.index+token.length;}
 return out+esc(line.slice(last));
}
function codeBlock(source,title='Python',actions='',id=''){
 const controls=actions||'<button data-action="copy-block">复制</button>';
 return `<div class="code-frame" ${id?`id="${esc(id)}"`:''}><div class="code-toolbar"><span>${esc(title)}</span><div>${controls}</div></div><pre class="code-block" tabindex="0">${String(source||'').split('\n').map((line,i)=>`<span class="code-line" data-n="${i+1}">${syntax(line)}</span>`).join('')}</pre></div>`;
}
function markReading(kind,item,tab){
 const {params}=parseRoute(),mode=tab==='exercise'?(params.get('mode')==='torch'?'torch':'python'):undefined;
 let href=kind==='topic'?topicHref(item.id,tab):lessonHref(item.id,tab,mode);
 if(params.has('lab'))href+='&lab='+encodeURIComponent(params.get('lab'));
 state.lastRead={href,title:item.title};
 if(kind==='lesson'){state.lastLesson=item.id;state.viewed[item.id]=true;}
 save();
}
function lastReading(){
 if(state.lastRead){
  const match=state.lastRead.href.match(/(?:#)?\/(learn|topics)\/([a-z0-9-]+)/);
  if(match){const item=match[1]==='learn'?byId[LEGACY_LESSON_IDS[match[2]]||match[2]]:topicById[match[2]];if(item)return {href:routeHref(state.lastRead.href),title:item.title};}
 }
 const l=byId[LEGACY_LESSON_IDS[state.lastLesson]||state.lastLesson];return l&&l.sections?{href:lessonHref(l.id),title:l.title}:null;
}
function registerTopicExercises(){topics.forEach((t,ti)=>t.labs.forEach((l,li)=>{const task={...l};byId[topicExerciseId(t,l)]={id:topicExerciseId(t,l),number:'T'+(ti+1)+(li+1),title:l.title,exercise:task,pytorchTask:task,topicId:t.id};}));}
function canonicalRoute(){
 if(location.hash.startsWith('#/'))history.replaceState(null,'',routeHref(location.hash));
 let {path,params}=parseRoute(),href=null,pendingQuery=null;
 if(path.startsWith('/topics/'))href=routeHref(location.pathname+location.search);
 if(path.startsWith('/learn/')&&(LEGACY_LESSON_IDS[path.split('/')[2]]||movedSection(path.split('/')[2],params)))href=routeHref(location.pathname+location.search);
 if(path==='/learn'||path==='/topics'||path==='/p0')href='#/'+(params.get('module')?'?chapter='+encodeURIComponent(params.get('module')):'');
 if(path==='/reference'){pendingQuery=params.get('q');href='#/';}
 if(path==='/map')href=byId[params.get('node')]?lessonHref(params.get('node')):'#/';
 if(path==='/progress')href='#/guide?section=drafts';
 if(path==='/visuals'){
  const lessonsByDemo={"gradient":"autograd","mlp":"mlp","cnn":"cnn-receptive-field","softmax":"probability","attention":"attention","tokens":"masking-autoregressive","loss":"losses","accumulation":"gradient-accumulation","geometry":"vision-preprocessing","conditioning":"dit-adaln","flow":"flow-matching","flow-ode":"flow-matching","latency":"execution-latency","bellman":"returns-bellman"};
  const demo=params.get('demo');
  href=Object.hasOwn(lessonsByDemo,demo)?lessonHref(lessonsByDemo[demo]):'#/';
 }
 if(path.startsWith('/learn/')&&params.get('tab')==='quiz')href=lessonHref(path.split('/')[2])+'&anchor=discussion';
 if(path.startsWith('/learn/')&&(params.has('pitfall')||/^(discussion|mistakes|question-\d+|pitfall-\d+)$/.test(params.get('anchor')||'')))href=routeHref(location.pathname+location.search);
 if(path.startsWith('/topics/')&&['reference','questions'].includes(params.get('tab')))href=topicHref(path.split('/')[2],'guide',params.get('tab')==='questions'?'&anchor=discussion':'');
 if(href)history.replaceState(null,'',routeHref(href));
 return pendingQuery;
}
async function mountCourseLab(root){
 if(!document.querySelector('[data-course-lab-style]')){
  const sheet=document.createElement('link');sheet.rel='stylesheet';sheet.href=sitePath('/labs/labs.css?v=lesson');
  sheet.setAttribute('data-course-lab-style','');document.head.append(sheet);
 }
 try{
  const module=await import(sitePath('/labs/'+root.dataset.courseLab+'.mjs?v=lesson'));
  if(root.isConnected){module.mount(root);root.dataset.mounted='true';}
 }catch(error){
  if(root.isConnected){const message=document.createElement('p');message.textContent='实验加载失败，请刷新页面重试。';root.append(message);}
  console.error(error);
 }
}
function render(){
 if(!lessons.length)return;
 if(sectionObserver)sectionObserver.disconnect();
 const pendingQuery=canonicalRoute(),{path,params}=parseRoute();currentLesson=null;currentTab='theory';let html,active='catalog',title='';
 const indexable=['/','/practice','/guide'].includes(path)||(/^\/learn\/[a-z0-9-]+$/.test(path)&&byId[path.split('/')[2]]?.sections);
 if(/^\/learn\/[a-z0-9-]+$/.test(path)){const l=byId[path.split('/')[2]];if(l?.sections){const tab=['theory','code','exercise'].includes(params.get('tab'))?params.get('tab'):'theory';html=renderLesson(l,tab,params.get('mode')==='torch'?'torch':'python',params);title=l.title;}else html=notFound();}
 else if(path.startsWith('/topics/')){const t=topicById[path.split('/')[2]];if(t){html=renderTopic(t,params);title=t.title;}else html=notFound();}
 else if(path==='/practice'){html=renderPractice();active='practice';title='手撕题库';}
 else if(path==='/guide'){html=renderGuide();active='guide';title='下载与说明';}
 else if(path==='/'){html=renderCatalog();title='具身智能与大模型算法研发';}else html=notFound();
 renderedRoute=location.pathname+location.search;
 const previousLabs=new Map($$('[data-course-lab]').map(node=>[node.dataset.courseLab,node]));
 $('#main').innerHTML=normalizeInternalLinks(html);
 for(const lab of $$('[data-course-lab]')){
  const previousLab=previousLabs.get(lab.dataset.courseLab);
  if(previousLab?.dataset.mounted){
   lab.replaceWith(previousLab);
  }else{
   if(previousLab)lab.replaceChildren(...previousLab.childNodes);
   mountCourseLab(lab);
  }
 }
 const canonical=$('link[rel=canonical]');if(canonical)canonical.href=location.origin+location.pathname;
 const description=$('meta[name=description]');if(description&&currentLesson)description.content=currentLesson.subtitle||currentLesson.title;
 let robots=$('meta[name=robots]');
 if(indexable){if(robots)robots.remove();}
 else{if(!robots){robots=document.createElement('meta');robots.name='robots';document.head.appendChild(robots);}robots.content='noindex';}
 $$('[data-nav]').forEach(el=>{const chosen=el.dataset.nav===active;el.classList.toggle('active',chosen);if(chosen)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});
 document.title=(title?title+' · ':'')+'Embodied ML';
 bindEditor();bindPracticeFilters();trackSections();
 if(pendingQuery)requestAnimationFrame(()=>openSearch(pendingQuery));
}
function notFound(){return '<div class="page narrow"><h1>没有找到这篇内容</h1><a class="button primary" href="#/">返回课程目录</a></div>';}
function scrollToSection(){
 const {path,params}=parseRoute();let id=params.get('anchor');
 if(!id&&location.hash&&!location.hash.startsWith('#/'))id=location.hash.slice(1);
 if(params.get('section')){const item=byId[path.split('/')[2]],section=item?.legacySectionMap?.[params.get('section')]??params.get('section');id=path.startsWith('/learn/')?'section-'+section:params.get('section');}
 if(id?.startsWith('topic-section-'))id='section-'+id.slice(14);
 const lesson=byId[path.split('/')[2]];if(id?.startsWith('section-')&&lesson?.legacySectionMap?.[id.slice(8)])id='section-'+lesson.legacySectionMap[id.slice(8)];
 if(params.has('pitfall'))id='pitfall-'+params.get('pitfall');
 if(params.get('chapter'))id='chapter-'+(curriculum.moduleAliases?.[params.get('chapter')]||params.get('chapter'));
 if(id)requestAnimationFrame(()=>{const el=document.getElementById(id);if(el){for(let box=el.closest('details');box;box=box.parentElement?.closest('details'))box.open=true;el.scrollIntoView({block:'start',behavior:'instant'});}});
}
function trackSections(){
 const targets=$$('[data-reading-section]');if(!targets.length||!window.IntersectionObserver)return;
 sectionObserver=new IntersectionObserver(entries=>{for(const e of entries){if(!e.isIntersecting)continue;$$('.reader-sidebar [data-section], .mobile-toc [data-section]').forEach(a=>{const active=a.dataset.section===e.target.id;a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');});}},{rootMargin:'-110px 0px -65% 0px',threshold:0});
 targets.forEach(x=>sectionObserver.observe(x));
}
function bindPracticeFilters(){
 const filter=$('#practice-module');if(filter)filter.addEventListener('change',()=>{
  practiceFilter=filter.value;render();$('#practice-module').focus({preventScroll:true});
 });
}
function bindEditor(){
 const editor=$('#code-editor');if(!editor||!currentLesson)return;const id=currentLesson.id,mode=$('.editor-shell').dataset.mode;
 let tabMovesFocus=false;
 const scratch=$('#try-code');if(scratch)scratch.addEventListener('input',()=>{state.drafts[id+':scratch']=scratch.value;save();});
 editor.addEventListener('input',()=>{state.drafts[id+':'+mode]=editor.value;save();$('.editor-lines').textContent=editor.value.split('\n').map((_,i)=>i+1).join('\n');});
 editor.addEventListener('scroll',()=>{$('.editor-lines').scrollTop=editor.scrollTop;});
 editor.addEventListener('keydown',e=>{
  if(e.isComposing)return;
  if(e.key==='Escape'){tabMovesFocus=true;return;}
  if(e.key==='Tab'&&tabMovesFocus){tabMovesFocus=false;return;}
  tabMovesFocus=false;
  const start=editor.selectionStart,end=editor.selectionEnd;
  const replace=(text,from,to,selectionStart,selectionEnd)=>{
   editor.setRangeText(text,from,to,'end');
   editor.setSelectionRange(selectionStart,selectionEnd);
   editor.dispatchEvent(new Event('input'));
  };
  if(e.key==='Tab'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
   e.preventDefault();
   if(start===end&&!e.shiftKey){replace('    ',start,end,start+4,start+4);return;}
   const from=editor.value.lastIndexOf('\n',start-1)+1;
   const to=start!==end&&editor.value[end-1]==='\n'?end-1:end;
   const lines=editor.value.slice(from,to).split('\n');
   const shifts=lines.map(line=>e.shiftKey?-(line.match(/^( {1,4}|\t)/)?.[0].length||0):4);
   const text=lines.map((line,i)=>e.shiftKey?line.slice(-shifts[i]):'    '+line).join('\n');
   replace(text,from,to,Math.max(from,start+shifts[0]),end+shifts.reduce((a,b)=>a+b,0));
  }else if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){
   e.preventDefault();if(mode==='python')runCode(!e.shiftKey);else downloadExercise();
  }else if(e.key==='Enter'&&!e.shiftKey&&!e.altKey){
   e.preventDefault();
   const line=editor.value.slice(editor.value.lastIndexOf('\n',start-1)+1,start);
   const indent=(line.match(/^[ \t]*/)?.[0]||'')+(/:\s*(?:#.*)?$/.test(line)?'    ':'');
   const text='\n'+indent;replace(text,start,end,start+text.length,start+text.length);
  }
 });
}

let pythonWorker=null,activeJob=null,jobCounter=0,runTimer=null;
// Inline trials and exercises use one lazy runtime, but separate editors and output.
function setRunUI(job,busy){
 const scope=job.cell||document;
 $$('[data-action="run-tests"],[data-action="run-code"],[data-action="run-trial"]').forEach(b=>b.disabled=busy);
 const stop=scope.querySelector('[data-action="stop-code"]');
 if(stop)stop.hidden=!busy;
 if(job.cell){
  job.cell.querySelector('.trial-input').readOnly=busy;
  job.cell.querySelector('[data-action="reset-trial"]').disabled=busy;
 }
}
function jobStatus(job,text,cls=''){
 const el=job.cell?.querySelector('.trial-status')||$('#run-status');
 if(!el)return;
 el.textContent=text;
 if(!job.cell)el.className=cls;
}
function jobOutput(job,text,cls='',append=false){
 const el=job.cell?.querySelector('.trial-output')||$('#code-output');
 if(!el)return;
 if(job.cell){
  el.hidden=!text&&!append;
  el.classList.toggle('error',cls==='error');
 }else el.className='output-console '+cls;
 el.textContent=append?el.textContent+text+'\n':text;
 if(append)el.scrollTop=el.scrollHeight;
}
function finishJob(job){
 clearTimeout(runTimer);
 setRunUI(job,false);
 activeJob=null;
}
function terminateRun(message='运行已停止。可以修改代码后重新运行。'){
 pythonWorker?.terminate();
 pythonWorker=null;
 if(!activeJob)return;
 jobStatus(activeJob,'已停止');
 jobOutput(activeJob,message);
 finishJob(activeJob);
}
function onPythonMessage({data:msg}){
 const job=activeJob;
 if(!job||job.id!==msg.id)return;
 if(msg.type==='loading')jobStatus(job,'首次加载约 14 MB');
 else if(msg.type==='ready'){
  clearTimeout(runTimer);
  runTimer=setTimeout(()=>terminateRun('运行超过 8 秒，已停止。请检查循环。'),8000);
  jobOutput(job,'');
  jobStatus(job,'运行中');
 }else if(msg.type==='stdout'||msg.type==='stderr'){
  jobOutput(job,msg.text,msg.type==='stderr'?'error':'',true);
 }else if(msg.type==='done'){
  if(job.cell){
   if(job.cell.querySelector('.trial-output').hidden)jobOutput(job,'没有输出。可用 print() 显示结果。');
  }else{
   if(msg.passed){state.passed[job.lesson]=true;save();}
   jobOutput(job,msg.passed?'✓ 所有提供的断言测试通过。':'✓ 代码与自定义试运行执行结束。此次未运行题目测试。',msg.passed?'pass':'',true);
  }
  jobStatus(job,msg.passed?'测试通过':'运行结束',msg.passed?'good':'');
  finishJob(job);
 }else if(msg.type==='error'){
  jobOutput(job,msg.text,'error',true);
  jobStatus(job,'运行错误','bad');
  finishJob(job);
 }
}
function startPython({code,tests='',scratch='',cell=null}){
 if(activeJob){toast('代码正在运行，可先点击停止。');return;}
 const job=activeJob={id:++jobCounter,lesson:currentLesson.id,cell};
 setRunUI(job,true);
 jobOutput(job,'');
 jobStatus(job,'加载 Python');
 try{
  if(!pythonWorker){
   pythonWorker=new Worker(new URL(sitePath('/python-worker.js'),window.location.origin));
   pythonWorker.onmessage=onPythonMessage;
   pythonWorker.onerror=e=>terminateRun('Python 加载失败，请重试。'+(e.message||''));
  }
  runTimer=setTimeout(()=>terminateRun('加载 Python 超时。请检查网络后重试。'),60000);
  pythonWorker.postMessage({id:job.id,code,tests,scratch});
 }catch(error){terminateRun('无法启动 Python。'+error.message);}
}
function runCode(withTests){
 if(!currentLesson||!$('#code-editor')||$('.editor-shell').dataset.mode!=='python')return;
 startPython({code:$('#code-editor').value,tests:withTests?currentLesson.exercise.tests:'',scratch:withTests?'':($('#try-code')?.value||'')});
}
function runTrial(cell){
 if(!cell||!currentLesson||currentTab!=='theory')return;
 startPython({cell,code:cell.querySelector('.trial-input').value});
}
// These edits survive in-page navigation only. Never mix them with saved exercise drafts.
document.addEventListener('input',event=>{
 if(!event.target.matches?.('.trial-input'))return;
 const cell=event.target.closest('[data-trial]');
 trialEdits.set(cell.dataset.trial,event.target.value);
 jobStatus({cell},'');
 jobOutput({cell},'');
});
document.addEventListener('keydown',event=>{
 if(event.target.matches?.('.trial-input')&&!event.isComposing&&(event.ctrlKey||event.metaKey)&&event.key==='Enter'){
  event.preventDefault();
  runTrial(event.target.closest('[data-trial]'));
 }
});
function download(content,name,type='text/plain;charset=utf-8'){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);}
async function copy(text,button){
 try{await navigator.clipboard.writeText(text);}
 catch{
  const fallback=document.createElement('textarea');
  fallback.value=text;fallback.style.cssText='position:fixed;top:0;opacity:0;pointer-events:none';
  document.body.append(fallback);
  try{
   fallback.select();
   if(!document.execCommand('copy'))throw new Error('Clipboard unavailable');
  }catch{toast('无法复制代码，请手动选中复制。');return;}
  finally{fallback.remove();button.focus({preventScroll:true});}
 }
 if(!button.dataset.copyLabel)button.dataset.copyLabel=button.textContent;
 button.textContent='已复制';
 clearTimeout(button.copyTimer);
 button.copyTimer=setTimeout(()=>{button.textContent=button.dataset.copyLabel;},1600);
 toast('代码已复制');
}
function downloadExercise(){if(!currentLesson)return;const l=currentLesson,mode=$('.editor-shell')?.dataset.mode||'python',task=mode==='torch'?l.pytorchTask:l.exercise;const code=$('#code-editor')?.value??task.starter;download('# '+l.title+'\n# '+(mode==='torch'?'运行环境：Python + PyTorch（CPU 即可）':'运行环境：Python 3 标准库')+'\n# '+task.prompt.replace(/\n/g,'\n# ')+'\n# 完成 TODO，然后运行此文件。\n\n'+code+'\n\n# ===== 断言测试 =====\n'+task.tests+'\nprint("所有提供的测试通过。")\n',`${pad(l.number)}_${l.id}_${mode==='torch'?'torch':'practice'}.py`);}


function openSearch(query=''){const dialog=$('#search-dialog');$('#search-input').value=query;renderSearch(query);if(!dialog.open)dialog.showModal();$('#search-input').focus();}
function closeSearch(){if($('#search-dialog').open)$('#search-dialog').close();}

document.addEventListener('click',async event=>{
 if(event.target.closest('[data-search-result]'))closeSearch();
 const tocLink=event.target.closest('.reader-sidebar a[data-section],.mobile-toc a[data-section]');
 if(tocLink){const mobile=tocLink.closest('.mobile-toc');if(mobile)mobile.open=false;if(tocLink.getAttribute('href')===location.hash){event.preventDefault();scrollToSection();}}
 const link=event.target.closest('a[href]');
 if(link&&lessons.length&&!event.defaultPrevented&&event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey&&!link.hasAttribute('download')&&!link.target){
  const url=new URL(link.href,location.origin);
  if(url.origin===location.origin&&(/^\/(learn|topics|practice|guide)(\/|$)/.test(localPath(url.pathname))||localPath(url.pathname)==='/')&&(!url.hash||url.hash.startsWith('#/'))){
   event.preventDefault();navigate(url.hash.startsWith('#/')?url.hash:url.pathname+url.search);
   if(event.detail===0){
    const focus=link.closest('.reader-tabs')?$('.reader-tabs a[aria-current="page"]'):$('#main');
    focus?.focus({preventScroll:true});
   }
   return;
  }
 }
 const target=event.target.closest('[data-action]');if(!target)return;
 const action=target.dataset.action,l=currentLesson;
 if(action==='search')openSearch();
 else if(action==='close-search')closeSearch();
 else if(action==='theme')toggleTheme();
 else if(action==='runtime'&&l)navigate(lessonHref(l.id,'exercise',target.dataset.mode));
 else if(action==='copy-demo'||action==='download-demo'){
  const owner=target.dataset.lesson?byId[target.dataset.lesson]:l;
  const d=target.dataset.topic?topicById[target.dataset.topic]?.implementations.find(x=>x.id===target.dataset.demo):target.dataset.demo?owner?.extraImplementations?.find(x=>x.id===target.dataset.demo)||owner?.advancedImplementations?.find(x=>x.id===target.dataset.demo):owner?.code;
  const filename=target.dataset.topic?target.dataset.topic+'_'+d?.id+'.py':target.dataset.demo?(owner?.theoryTopic||owner?.id)+'_'+d?.id+'.py':owner?pad(owner.number)+'_'+owner.id+'_demo.py':'demo.py';
  if(d){if(action==='copy-demo')await copy(d.source,target);else download(d.source+'\n',filename);}
 }
 else if(action==='annotate'){
  const frame=document.getElementById(target.dataset.frame);if(!frame)return;
  const nums=target.dataset.range.match(/\d+/g)?.map(Number)||[],from=nums[0]||1,to=nums[1]||from;
  frame.querySelectorAll('.code-line').forEach(line=>line.classList.toggle('highlight-line',Number(line.dataset.n)>=from&&Number(line.dataset.n)<=to));
  target.closest('.source-explanations').querySelectorAll('button').forEach(b=>b.classList.toggle('active',b===target));
  const pre=frame.querySelector('pre'),line=frame.querySelector('[data-n="'+from+'"]');if(line)pre.scrollTop=line.offsetTop-pre.clientHeight/4;frame.scrollIntoView({block:'start'});
 }
 else if(action==='download-exercise')downloadExercise();
 else if(action==='copy-exercise')await copy($('#code-editor').value,target);
 else if(action==='copy-block'){
  const lines=target.closest('.code-frame').querySelectorAll('.code-line');
  await copy(Array.from(lines,line=>line.textContent).join('\n'),target);
 }
 else if(action==='reset-code'&&l){const mode=$('.editor-shell').dataset.mode,task=mode==='torch'?l.pytorchTask:l.exercise;const editor=$('#code-editor');editor.value=task.starter;editor.dispatchEvent(new Event('input'));toast('已恢复题目代码');}
 else if(action==='fill-solution'&&l){const mode=$('.editor-shell').dataset.mode,task=mode==='torch'?l.pytorchTask:l.exercise;const editor=$('#code-editor');editor.value=task.solution;editor.dispatchEvent(new Event('input'));editor.scrollIntoView({block:'center'});toast('已填入参考实现');}
 else if(action==='run-trial')runTrial(target.closest('[data-trial]'));
 else if(action==='copy-trial')await copy(target.closest('[data-trial]').querySelector('.trial-input').value,target);
 else if(action==='reset-trial'&&l){
  const cell=target.closest('[data-trial]'),editor=cell.querySelector('.trial-input');
  const section=[...l.sections,...(l.advancedSections||[])].find(s=>l.id+':'+s.id===cell.dataset.trial);
  if(!section)return;
  trialEdits.delete(cell.dataset.trial);
  editor.value=section.code;
  editor.rows=trialRows(section.code);
  editor.style.removeProperty('height');
  editor.scrollTop=editor.scrollLeft=0;
  jobStatus({cell},'');jobOutput({cell},'');
  editor.focus({preventScroll:true});
 }
 else if(action==='run-tests')runCode(true);
 else if(action==='run-code')runCode(false);
 else if(action==='stop-code')terminateRun();
 else if(action==='export-drafts')download(JSON.stringify({app:'embodied-ml-lab',exportedAt:new Date().toISOString(),state},null,2),'embodied-ml-drafts.json','application/json');
 else if(action==='import-drafts')$('#import-drafts').click();
});
document.addEventListener('keydown',event=>{
 const editing=['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName);
 if(!event.isComposing&&(((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k')||(event.key==='/'&&!editing))){event.preventDefault();openSearch();}
 if(!$('#search-dialog').open||event.isComposing)return;
 const input=$('#search-input'),results=$$('[data-search-result]');
 const index=results.indexOf(event.target);
 if(!results.length||(index<0&&event.target!==input))return;
 if(event.key==='Enter'&&event.target===input){
  event.preventDefault();results[0].click();
 }else if(event.key==='ArrowDown'||event.key==='ArrowUp'){
  const next=event.key==='ArrowDown'?results[(index+1)%results.length]:(index===0?input:results[index<0?results.length-1:index-1]);
  event.preventDefault();next.focus();
 }
});
$('#search-input').addEventListener('input',e=>renderSearch(e.target.value));
$('#search-dialog').addEventListener('click',e=>{if(e.target===$('#search-dialog'))closeSearch();});
$('#import-drafts').addEventListener('change',async e=>{
 const file=e.target.files[0];if(!file)return;
 try{
  if(file.size>5000000)throw new Error('备份文件过大');
  const parsed=JSON.parse(await file.text());if(parsed.app!=='embodied-ml-lab'||parsed.state?.version!==1)throw new Error('不是有效的本站备份');
  for(const key of ['drafts','notes']){const values=parsed.state[key];if(!values||typeof values!=='object'||Array.isArray(values))continue;for(const [id,value] of Object.entries(values)){if(Object.hasOwn(byId,id.split(':')[0])&&typeof value==='string'&&value.length<100000)state[key][id]=value;}}
  save();toast('已导入草稿与笔记');
 }catch(error){toast('导入失败：'+error.message);}e.target.value='';
});
window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#/'))navigate(location.hash,true);});
window.addEventListener('popstate',()=>{
 if(location.pathname+location.search===renderedRoute&&!location.hash.startsWith('#/'))return;
 if(activeJob)terminateRun();
 render();window.scrollTo({top:0,behavior:'instant'});scrollToSection();
});
$('.skip-link').addEventListener('click',e=>{e.preventDefault();$('#main').focus();$('#main').scrollIntoView();});
async function init(){
 try{
  const [courseResponse,catalogResponse,topicResponse]=await Promise.all(
   ['lessons','curriculum','topics'].map(name=>fetch(sitePath('/data/'+name+'.json'),{cache:'no-cache'}))
  );
  if(!courseResponse.ok||!catalogResponse.ok||!topicResponse.ok)throw new Error('课程文件暂时不可用');
  [lessons,curriculum,topics]=await Promise.all([courseResponse.json(),catalogResponse.json(),topicResponse.json()]);
  MODULES=curriculum.modules;
  byId=Object.fromEntries(lessons.map(l=>[l.id,l]));
  topicById=Object.fromEntries(topics.map(t=>[t.id,t]));
  registerTopicExercises();buildSearchIndex();render();scrollToSection();
  if($('#search-dialog').open)renderSearch($('#search-input').value);
 }catch(error){if(document.querySelector('[data-prerendered]')){console.error(error);return;}$('#main').innerHTML=`<div class="page narrow"><h1>课程暂时无法加载</h1><p>${esc(error.message)}</p><button class="button primary" onclick="location.reload()">重新加载</button></div>`;}
}
init();

const systemTheme=matchMedia('(prefers-color-scheme: dark)');
let manualTheme=false;
try{manualTheme=['light','dark'].includes(localStorage.getItem('embodied-ml-theme'));}catch{}
const themeButton=$('[data-action="theme"]');
function applyTheme(theme){
 document.documentElement.dataset.theme=theme;
 $('meta[name="theme-color"]').content=theme==='dark'?'#0B0F17':'#F8F9FB';
 const label=theme==='dark'?'切换至亮色模式':'切换至暗色模式';
 themeButton.setAttribute('aria-label',label);
 themeButton.title=label;
}
function toggleTheme(){
 const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
 manualTheme=true;
 try{localStorage.setItem('embodied-ml-theme',theme);}catch{}
 applyTheme(theme);
}
applyTheme(document.documentElement.dataset.theme);
systemTheme.addEventListener('change',event=>{
 if(!manualTheme)applyTheme(event.matches?'dark':'light');
});
