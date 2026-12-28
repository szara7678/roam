import messages from './translations.json' with { type: 'json' };

const languages = { en:'English', ko:'한국어', ja:'日本語' };
const key = 'roam.language';
const valid = code => Object.hasOwn(languages,code);
const normalize = text => text.trim().replace(/\s+/g,' ');
const phrases = new Map(Object.entries(messages).map(([k,v])=>[normalize(k),v]));
// Longest first so complete phrases take precedence over labels in counters.
const alternatives = [...phrases.keys()].sort((a,b)=>b.length-a.length)
  .map(k=>k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
const fragments = new RegExp(alternatives.join('|'),'g');
export function translate(raw,lang) {
  if(lang==='ko'||!/[가-힣]/.test(raw)) return raw;
  const word=normalize(raw), index=lang==='ja'?1:0;
  const exact=phrases.get(word)?.[index];
  if(exact!==undefined)return raw.replace(/\S[\s\S]*\S|\S/,()=>exact);
  const result=word.replace(fragments,k=>phrases.get(k)[index]);
  return raw.replace(/\S[\s\S]*\S|\S/,()=>lang==='en'?result.replace(/\s+\./g,'.').replace(/ +/g,' '):result.replace(/ +(?=を|です|まで|件で)/g,''));
}
export function matchLocation(query,...names) {
  const clean=s=>s.toLowerCase().replace(/[\s.\-’']/g,'');
  return names.some(name=>[name,...(messages[name]||[])].some(s=>clean(s).includes(clean(query))));
}
export function mountLanguage(doc,win) {
  const requested=new URLSearchParams(win.location.search).get('lang');
  let saved;
  try {saved=win.localStorage.getItem(key)} catch {}
  let lang=valid(requested)?requested:valid(saved)?saved:'en';
  const selector=doc.createElement('select');
  selector.id='roam-language';
  selector.translate=false;
  for(const [code,name] of Object.entries(languages)){
    const opt=doc.createElement('option');opt.value=code;opt.textContent=name;opt.lang=code;
    selector.append(opt);
  }
  const host=doc.querySelector('#sim-tools') || doc.querySelector('header nav, header .buttons') || doc.querySelector('header');
  host.append(selector);
  const compact=win.matchMedia('(max-width:1150px)');
  function resize(){
    selector.classList.toggle('compact',compact.matches);
    for(const option of selector.options)
      option.textContent=compact.matches?option.value.toUpperCase():languages[option.value];
  }
  resize();
  compact.addEventListener('change',resize);
  const attrs=['title','aria-label','placeholder','aria-valuetext'];
  const originals=new WeakMap();
  function render(node,attr=null){
    const value=attr?node.getAttribute(attr):node.data;
    if(value==null) return;
    let fields=originals.get(node);
    const prev=fields?.get(attr);
    if(!prev&&!/[가-힣]/.test(value)) return;
    const source=prev?.shown===value?prev.source:value;
    const shown=translate(source,lang);
    if(!fields){fields=new Map();originals.set(node,fields)}
    fields.set(attr,{source,shown});
    if(value!==shown){
      if(attr) node.setAttribute(attr,shown);
      else node.data=shown;
    }
  }
  function link(a){
    const href=a.getAttribute('href');
    if(!/^\.\/(index|demo|results|replay12|lab|splat|neural)\.html(?:[?#]|$)/.test(href))return;
    const url=new URL(href,doc.baseURI);
    if(url.searchParams.get('lang')===lang)return;
    url.searchParams.set('lang',lang);
    a.setAttribute('href','./'+url.pathname.split('/').pop()+url.search+url.hash);
  }
  function visit(n){
    if(n.nodeType===3){render(n);return}
    if(n.nodeType!==1||n===selector||/^(SCRIPT|STYLE|NOSCRIPT|CODE|PRE)$/.test(n.tagName))return;
    if(n.tagName==='A')link(n);
    for(const a of attrs)if(n.hasAttribute(a))render(n,a);
    for(const c of n.childNodes)visit(c);
  }
  function apply(change){
    selector.value=lang;
    selector.ariaLabel=selector.title={en:'Language',ko:'언어',ja:'言語'}[lang];
    doc.documentElement.lang=lang;
    if(change||valid(requested))try{win.localStorage.setItem(key,lang)}catch{}
    if(change)try{
      const url=new URL(win.location.href);url.searchParams.set('lang',lang);
      win.history.replaceState(win.history.state,'',url);
    }catch{}
    visit(doc.documentElement);
    win.dispatchEvent(new win.Event('roam-language'));
  }
  selector.onchange=()=>{if(valid(selector.value)){lang=selector.value;apply(true);selector.blur()}};
  selector.onkeydown=e=>e.stopPropagation();
  selector.onkeyup=e=>e.stopPropagation();
  apply(false);
  // Only touch new presentation nodes. Robot state, data attributes, option
  // values, training samples and user files stay independent of the language.
  new win.MutationObserver(records=>{
    for(const r of records){
      if(!r.target.isConnected||r.target===selector)continue;
      if(/^(SCRIPT|STYLE|NOSCRIPT|CODE|PRE)$/.test(r.target.tagName||r.target.parentNode?.tagName))continue;
      if(r.type==='childList'){for(const n of r.addedNodes) if(n.isConnected)visit(n)}
      else if(r.type==='characterData')render(r.target);
      else if(r.attributeName==='href')link(r.target);
      else render(r.target,r.attributeName);
    }
  }).observe(doc.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:[...attrs,'href']});
}
