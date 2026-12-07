export const slot='jianxing-fire-training-v1';
export const highHeat={duration:6,recharge:8,multiplier:1.85,reach:26};
export const trainingTasks=[
  {id:'chest',title:'取出木匣',label:'石台木匣',reward:3,done:s=>s.chest},
  {id:'cart',title:'释放运料车',label:'运料轨道',reward:4,done:s=>s.cart},
  {id:'beacon',title:'重燃山口引航灯',label:'山口引航灯',reward:5,done:s=>s.beacon},
  {id:'lift',title:'让双炉升降台重新升起',label:'双炉升降台',reward:5,done:s=>s.lift?.phase==='docked'},
  {id:'arch',title:'穿过冰封拱门',label:'冰封拱门',reward:6,done:s=>s.arch}
];
export const upgradeCategories=[
  {id:'spell',title:'魔法技能'},
  {id:'casting',title:'施法改良'},
  {id:'mana',title:'魔力修习'}
];
export const upgrades=[
  {id:'capacity',category:'mana',title:'魔力上限',cost:1,note:'40 → 56　·　满魔力多维持 2 秒'},
  {id:'recovery',category:'mana',title:'魔力恢复',cost:1,note:'松手后，每秒恢复 5 → 8 点'},
  {id:'strength',category:'casting',title:'火焰强度',cost:1,note:'持续火焰的融冰速度提高 25%'},
  {id:'fan',category:'spell',title:'扇形火焰',cost:2,note:'横向铺火，同时加热相邻冰脚',equip:true},
  {id:'efficient',category:'mana',title:'高效施法',cost:2,note:'持续施法每秒消耗 8 → 6.4 点',stage:2},
  {id:'bolt',category:'spell',title:'蓄力火弹',cost:3,note:'按住蓄力，松手向远处发射',stage:2,equip:true},
  {id:'quickCharge',category:'casting',title:'快速蓄力',cost:2,note:'蓄力火弹满蓄时间 1.2 → 0.8 秒',stage:3,requires:'bolt'},
  {id:'longFlame',category:'casting',title:'延伸火束',cost:2,note:'基础和聚束 4.5 → 6 米，扇形 4 → 5.5 米',stage:3},
  {id:'wall',category:'spell',title:'火墙',cost:3,note:'在指定地面持续加热 4 秒，每次消耗 12 魔力',stage:3,equip:true},
  {id:'wallDuration',category:'casting',title:'火墙延时',cost:2,note:'火墙持续 4 → 7 秒',stage:4,requires:'wall'},
  {id:'split',category:'spell',title:'分裂火弹',cost:3,note:'一次射出三枚小火弹，距离越远，落点越分散',stage:4,requires:'bolt',equip:true},
  {id:'focus',category:'spell',title:'聚束火焰',cost:3,note:'同样的魔力，集中融出更窄、更深的洞',stage:4,equip:true},
  {id:'highHeat',category:'spell',title:'高热施法',cost:4,note:'Q 开启 '+highHeat.duration+' 秒。火焰可扫过整片冰坡，持续施法最远 '+highHeat.reach+' 米',stage:5},
  {id:'capacityII',category:'mana',title:'魔力上限 II',cost:2,note:'56 → 72　·　基础火焰满魔力可维持 9 秒',stage:5,requires:'capacity'}
];
export function newTraining(){
  return {chest:false,cart:false,beacon:false,arch:false,graduated:false,trackedTask:'auto',bought:[],tool:'basic',melt:{},cartX:-2.8,pulley:false,fuels:{},ignitionOrder:[],
    lift:{phase:'waiting',progress:0,heat:[0,0],pins:[false,false]}};
}
export function points(s){
  const earned=trainingTasks.reduce((sum,task)=>sum+(task.done(s)?task.reward:0),0);
  return earned-upgrades.reduce((sum,u)=>sum+(s.bought.includes(u.id)?u.cost:0),0);
}
export function availableUpgrades(s){
  const stage=s.arch?5:s.lift?.phase==='docked'?4:s.beacon?3:s.cart?2:1;
  return upgrades.filter(u=>(u.stage??1)<=stage);
}
export function canPurchase(s,u){
  return !s.bought.includes(u.id)&&(!u.requires||s.bought.includes(u.requires))&&points(s)>=u.cost;
}
export function purchase(s,id){
  const u=availableUpgrades(s).find(u=>u.id===id);
  if(!u||!canPurchase(s,u))return false;
  s.bought.push(id);if(u.equip)s.tool=id;return true;
}
