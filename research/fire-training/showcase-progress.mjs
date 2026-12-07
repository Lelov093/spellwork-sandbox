const resumeKey='magic-sandbox-recent-study-v1';
const savedCourses=new Set(['compose','flip','timber']);

export function readStudyResume(){
  try{
    const record=JSON.parse(localStorage.getItem(resumeKey));
    if(savedCourses.has(record?.course))return {course:record.course,guide:record.guide===true};
  }catch{}
  return null;
}

export function rememberStudy(course,guide=false){
  if(!savedCourses.has(course))return;
  try{localStorage.setItem(resumeKey,JSON.stringify({course,guide}));}catch{}
}

export function studyHref(course,{book=false,guide=false,objects=false}={}){
  const query=new URLSearchParams({study:course});
  if(book)query.set('book','1');
  if(guide)query.set('guide','1');
  if(objects)query.set('objects','1');
  return './index.html?'+query.toString();
}
