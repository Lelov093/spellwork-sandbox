import {createGameMenu,hasTrainingSave,studyLessons} from './game-menu.mjs';
import {readStudyResume,studyHref} from './showcase-progress.mjs';

const modeFromUrl=()=>new URLSearchParams(location.search).get('mode');
const go=(mode,replace=false)=>{
  const url=new URL('./menu.html',location.href);
  if(mode!=='title')url.searchParams.set('mode',mode);
  history[replace?'replaceState':'pushState'](null,'',url);
  menu.show(mode);
};
const resume=readStudyResume(),trainingSave=hasTrainingSave();
const titleItems={recommended:'开始试玩'};
if(resume||trainingSave)titleItems.resume='继续 · '+(resume?studyLessons[resume.course].label:'火魔法专项训练');
Object.assign(titleItems,{study:'选择研习课题',training:'火魔法专项训练',about:'游戏介绍与操作',guide:'玩家指南'});
const menu=createGameMenu(document.getElementById('gameEntrance'),{
  titleItems,
  onMode:mode=>go(mode),
  onBack:()=>go('title'),
  onTitle(choice){
    if(choice==='recommended')location.href=studyHref('freeze',{guide:true});
    else if(choice==='resume')location.href=resume?studyHref(resume.course,resume):'./index.html?entry=training';
    else if(choice==='about')location.href='../showcase/index.html';
    else if(choice==='guide')location.href='../showcase/guide.html';
    else go(choice);
  },
  onStart(mode,choice,book=false,objects=false){
    if(mode==='study'){location.href=studyHref(choice,{book,objects});return;}
    const url=new URL('./index.html',location.href);
    url.searchParams.set('entry','training');
    if(choice!=='continue')url.searchParams.set('rehearsal',choice);
    if(book)url.searchParams.set('book','1');
    location.href=url.href;
  }
});
menu.show(modeFromUrl());
window.addEventListener('popstate',()=>menu.show(modeFromUrl()));
