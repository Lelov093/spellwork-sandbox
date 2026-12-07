import {studyLessons} from './game-menu.mjs';
import {drawSeal} from './seals.mjs';

export function createStudyBook(books,initial){
  const list=document.getElementById('studySpellList'),buttons=new Map();
  const freeOperations=document.getElementById('freeOperations'),rows=document.getElementById('composeRules');
  function showScrollHint(area,hint){
    hint.hidden=!(area.clientHeight&&area.scrollHeight-area.scrollTop>area.clientHeight+2);
  }
  const edges=[
    [freeOperations,document.getElementById('operationsScroll')],
    [rows,document.getElementById('timingScroll')]
  ];
  const size=new ResizeObserver(updateScrollHints);
  function updateScrollHints(){for(const [area,hint] of edges)showScrollHint(area,hint);}
  for(const [area,hint] of edges){
    size.observe(area);
    area.addEventListener('scroll',()=>showScrollHint(area,hint),{passive:true});
  }
  let selected=initial;
  const title=document.createElement('h3');title.textContent='研习术式';list.append(title);list.hidden=false;
  for(const [key,spell] of Object.entries(studyLessons)){
    if(!Object.hasOwn(books,key))continue;
    const button=document.createElement('button'),seal=document.createElement('canvas'),label=document.createElement('span');
    button.type='button';button.className='study-spell';button.dataset.studySpell=key;
    seal.setAttribute('aria-hidden','true');drawSeal(seal,key);
    label.textContent=spell.spell??spell.label;button.append(seal,label);list.append(button);buttons.set(key,button);
    button.onclick=()=>{selected=key;refresh();};
  }
  function refresh(){
    title.textContent=Object.values(books).every(book=>book.sealed)?'已学术式':'研习术式';
    for(const [key,button] of buttons)button.setAttribute('aria-pressed',String(selected===key));
    const free=selected==='compose'||selected==='flip'||selected==='timber';
    document.getElementById('constructionPage').classList.toggle('free-construction',free);
    document.getElementById('operationsTitle').textContent=free?'母律与显象':'已学操作';
    document.getElementById('fireballOperations').hidden=document.getElementById('presetRecipe').hidden=free;
    document.getElementById('freeOperations').hidden=document.getElementById('freeRecipe').hidden=!free;
    books[selected].refresh();
    requestAnimationFrame(updateScrollHints);
  }
  return {refresh,select(key){selected=key;}};
}
