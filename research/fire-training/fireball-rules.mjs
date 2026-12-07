export const phases={hold:'按住',release:'松手',arrival:'抵达施法区'};
export const operations={
  charge:{law:'流变',label:'蓄热'},
  area:{law:'界阈',label:'圈定施法区'},
  tether:{law:'缘契',label:'牵往施法区'},
  heat:{law:'流变',label:'放热'}
};
export const arrivedFireball={hold:['charge'],release:['area','tether'],arrival:['heat']};
export const heatLabel=recipe=>recipe.release.includes('heat')?'松手放热':'抵达放热';

export function recipeProblem(recipe){
  if(recipe.hold.join()!=='charge')return '在「按住」放入蓄热。';
  if(recipe.release.filter(id=>id!=='heat').join()!=='area,tether')return '在「松手」依次放入圈定施法区、牵往施法区。';
  if((recipe.release.includes('heat')&&recipe.arrival.length===0)||(!recipe.release.includes('heat')&&recipe.arrival.join()==='heat'))return '';
  return '把「放热」放在「抵达施法区」或「松手」。';
}

// The draft and the packaged spell both dispatch the same operation sequence.
export function executePhase(recipe,phase,apply){
  for(const id of recipe[phase])apply[id]();
}
