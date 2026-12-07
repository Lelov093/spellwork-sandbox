const palettes={basic:['#76323a','#d55c39','#ffc16a'],fan:['#6c354c','#d56560','#ffd08e'],bolt:['#513a67','#dd7d42','#ffe195'],wall:['#573546','#f07952','#ffd28f'],
  split:['#4b305d','#b05a64','#ffd786'],focus:['#713442','#eb8648','#fff0ab'],fireball:['#65343a','#df7442','#ffe195'],
  freeze:['#304466','#5285a2','#c2f2ff'],compose:['#333b54','#637aa2','#f8e1a3'],flip:['#42405d','#a27662','#ffe4a3'],
  timber:['#37424c','#885e4d','#fee0a3'],
  frostTrail:['#26385e','#4a82ae','#c2f2ff'],frostSpot:['#29385b','#50789f','#c2f2ff']};
const operations={
  boundary:{colors:['#294552','#53858c','#c2f4ea'],path:'M20 30V21H30 M42 21H52V30 M52 42V51H42 M30 51H20V42 M25 46L47 25'},
  threshold:{colors:['#294552','#53858c','#c2f4ea'],path:'M20 21H45V51H20Z M32 36H55 M49 30L55 36L49 42'},
  tether:{colors:['#453651','#8a6281','#ffe2a5'],path:'M21 48Q25 32 39 36T51 23 M51 23L43 26 M51 23L54 31 M24 48a3 3 0 1 0 -6 0a3 3 0 1 0 6 0'},
  bind:{colors:['#453651','#8a6281','#ffe2a5'],path:'M21 29L36 20L51 29V45L36 53L21 45Z M22 35Q36 48 51 33 M36 36V53'},
  join:{colors:['#453651','#8a6281','#ffe2a5'],path:'M34 26L29 21Q24 17 19 23Q14 28 19 34L28 43Q33 47 38 41 M38 46L43 51Q48 55 53 49Q58 44 53 38L44 29Q39 25 34 31 M30 30L42 42'},
  unlink:{colors:['#4f393e','#996664','#ffe0a3'],path:'M31 24L27 20Q22 16 18 21Q14 26 19 31L24 36 M41 48L45 52Q50 56 54 51Q58 46 53 41L48 36 M44 20L37 32H31L27 48'},
  lash:{colors:['#453651','#8a6281','#ffe2a5'],path:'M17 30H55 M17 42H55 M24 23H33V49H24Z M40 23H49V49H40Z'}
};
export function drawSeal(canvas,id){
  const ctx=canvas.getContext('2d');canvas.width=canvas.height=144;ctx.scale(2,2);
  const operation=operations[id];
  const [dark,mid,light]=operation?.colors??palettes[id],tau=2*Math.PI;
  const circle=(r)=>{ctx.beginPath();ctx.arc(36,36,r,0,tau);};
  const bg=ctx.createRadialGradient(29,24,2,36,34,34);bg.addColorStop(0,mid);bg.addColorStop(.65,dark);bg.addColorStop(1,'#211a32');
  circle(34);ctx.fillStyle=bg;ctx.fill();
  for(let i=0;i<24;i++){const a=i*tau/24;ctx.beginPath();ctx.moveTo(36+31*Math.cos(a),36+31*Math.sin(a));ctx.lineTo(36+(i%3?30:27)*Math.cos(a),36+(i%3?30:27)*Math.sin(a));ctx.strokeStyle='#dfc18790';ctx.lineWidth=.8;ctx.stroke();}
  for(const r of [33,29]){circle(r);ctx.lineWidth=r===33?1.7:.5;ctx.strokeStyle='#f8d294';ctx.stroke();}
  const paint=ctx.createLinearGradient(20,57,45,15);paint.addColorStop(0,'#ee7642');paint.addColorStop(.4,light);paint.addColorStop(1,'#ffefc1');
  ctx.fillStyle=paint;ctx.shadowColor=light;ctx.shadowBlur=3;
  function glyph(d){ctx.fill(new Path2D(d));}
  if(operation){
    ctx.strokeStyle=light;ctx.lineWidth=3.5;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke(new Path2D(operation.path));
  }else if(id==='frostTrail'){
    ctx.beginPath();ctx.moveTo(18,54);ctx.bezierCurveTo(18,44,54,45,51,33);
    ctx.bezierCurveTo(49,26,26,30,27,23);ctx.quadraticCurveTo(28,19,45,18);
    ctx.strokeStyle=light;ctx.lineWidth=4.6;ctx.lineCap='round';ctx.stroke();
  }else if(id==='frostSpot'){
    ctx.fillStyle='#8ad0f1';ctx.strokeStyle=light;ctx.lineWidth=1.9;ctx.beginPath();ctx.ellipse(36,37,19,9,0,0,tau);ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.moveTo(23,34);ctx.lineTo(36,40);ctx.lineTo(45,34);ctx.moveTo(36,40);ctx.lineTo(36,45);ctx.stroke();
  }else if(id==='flip'){
    glyph('M15 46 L24 46 L48 25 L55 32 L33 48 L57 48 L57 53 L15 53Z');
    ctx.shadowBlur=0;ctx.fillStyle=dark;ctx.beginPath();ctx.arc(25,47,2.5,0,tau);ctx.fill();
  }else if(id==='timber'){
    glyph('M14 31 L36 31 L30 47 L14 47 Z M41 31 L58 31 L58 47 L35 47 Z');
    ctx.strokeStyle='#9ee6de';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(43,21);ctx.lineTo(30,56);ctx.stroke();
  }else if(id==='compose'){
    ctx.strokeStyle=light;ctx.lineWidth=1.4;ctx.beginPath();ctx.ellipse(36,39,19,10,-.28,0,tau);ctx.stroke();
    glyph('M36 17 Q38 30 48 33 Q38 36 36 49 Q34 36 24 33 Q34 30 36 17Z');
  }else if(id==='freeze'){
    ctx.save();ctx.translate(36,36);ctx.strokeStyle=light;ctx.lineWidth=2.1;ctx.lineCap='round';
    for(let i=0;i<6;i++){
      ctx.rotate(tau/6);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-19);
      ctx.moveTo(-5,-14);ctx.lineTo(0,-9);ctx.lineTo(5,-14);ctx.stroke();
    }
    ctx.restore();
  }else if(id==='basic'||id==='fireball'){
    glyph('M34 54 C22 52 20 42 26 34 C25 40 29 40 29 37 C27 27 37 25 36 15 C47 23 36 32 42 36 Q46 34 45 28 C56 40 46 54 37 54 C44 48 42 43 37 39 Q37 46 33 47 Q30 49 34 54Z');
  }else if(id==='fan'){
    glyph('M35 55 Q33 42 16 35 Q24 37 15 24 Q34 31 35 49 Q37 36 29 26 Q34 27 35 14 Q48 32 39 48 Q48 35 54 35 Q50 35 56 25 Q62 42 41 49 L36 55Z');
    ctx.strokeStyle=light;ctx.beginPath();ctx.arc(36,30,21,.22,2.72);ctx.stroke();
  }else if(id==='wall'){
    glyph('M16 52 Q11 44 17 37 Q21 33 20 26 Q30 36 23 42 Q32 43 33 32 Q30 23 37 16 Q38 27 43 32 Q48 38 44 44 Q52 41 53 30 Q62 38 55 52Z');
    glyph('M13 55 L59 55 L55 59 L17 59Z');
  }else if(id==='split'){
    glyph('M37 53 Q39 43 32 34 Q27 21 36 17 Q47 24 40 37Z M31 53 Q22 46 18 37 Q13 31 19 26 Q28 28 26 39Z M41 52 Q45 41 46 35 Q48 24 56 26 Q60 36 49 42Z');
  }else if(id==='focus'){
    glyph('M18 53 C23 40 34 37 41 28 C44 24 45 20 51 16 Q53 25 45 35 Q37 42 18 53Z M16 47 Q18 33 33 30 Q26 36 16 47Z M28 54 Q44 43 53 41 Q48 51 28 54Z');
  }else{
    glyph('M17 50 Q24 46 28 34 Q28 26 39 23 Q42 21 42 17 Q46 21 44 24 Q54 21 57 16 Q54 33 46 40 Q44 49 34 49 Q24 54 16 55 Q23 51 24 48Z');
    ctx.shadowBlur=0;circle(0);ctx.fillStyle=dark;ctx.beginPath();ctx.arc(37,37,8,0,tau);ctx.fill();ctx.fillStyle=light;ctx.beginPath();ctx.arc(37,37,5.6,0,tau);ctx.fill();
  }
  ctx.shadowBlur=0;
}
