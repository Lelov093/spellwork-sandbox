import {T,V} from '../lab.mjs';
import {RoundedBoxGeometry} from '../node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from '../node_modules/three/examples/jsm/utils/BufferGeometryUtils.js';

// Draw static joinery as one mesh per finish. Wheels keep their own rotating assemblies.
export function batch(group){
  const sets=new Map();
  for(const m of [...group.children]){
    if(!m.isMesh)continue;
    m.updateMatrix();
    const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
    g.applyMatrix4(m.matrix);
    if(m.material.userData.masonry){
      const {position:p,normal:n,uv}=g.attributes;
      for(let i=0;i<p.count;i++){
        const u=Math.abs(n.getX(i))>.72?p.getZ(i):p.getX(i);
        const v=Math.abs(n.getY(i))>.72?p.getZ(i):p.getY(i);
        uv.setXY(i,u*2.1,v*2.1);
      }
    }
    if(!sets.has(m.material))sets.set(m.material,[]);
    sets.get(m.material).push(g);group.remove(m);
  }
  for(const [mat,geos] of sets){
    const merged=mergeGeometries(geos),m=new T.Mesh(merged,mat);m.castShadow=m.receiveShadow=true;group.add(m);
    geos.forEach(g=>g.dispose());
  }
}
export function fitProps(chest,wagon,scene){
  const loader=new T.TextureLoader();
  function tex(name){const t=loader.load(new URL('./'+name+'.png',import.meta.url).href);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t;}
  const grain=tex('timber'),quarry=tex('quarried'),slab=tex('bench-stone'),metal=tex('metal-finish');
  const mat=(color,options={})=>new T.MeshStandardMaterial({color,...options});
  const wood=[0xffeed3,0xedd6b6,0xffe6c5].map(c=>mat(c,{map:grain,bumpMap:grain,bumpScale:.009,roughness:.64}));
  const brass=mat(0xffcd87,{map:metal,metalness:.54,roughness:.51,roughnessMap:metal,bumpMap:metal,bumpScale:.003});
  const bright=mat(0xf1c87f,{metalness:.48,roughness:.29});
  const iron=mat(0x776e6e,{map:metal,metalness:.54,roughness:.54,bumpMap:metal,bumpScale:.004});
  const rim=mat(0x938589,{metalness:.64,roughness:.34});
  const dark=mat(0x302a30),snow=mat(0xfff8ed,{map:quarry,bumpMap:quarry,bumpScale:.006,roughness:.82});
  const granite=mat(0xfff0e4,{map:slab,bumpMap:slab,bumpScale:.04,roughness:.81});
  const sunstone=mat(0xe3d4d4,{map:quarry,bumpMap:quarry,bumpScale:.05,roughness:.86});
  granite.userData.masonry=sunstone.userData.masonry=true;
  const sph=new T.SphereGeometry(1,12,8),rounded=new Map();
  function mesh(group,g,material,x,y,z){
    const m=new T.Mesh(g,material);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;group.add(m);return m;
  }
  function plank(group,material,x,y,z,w,h,d,r=.014){
    const key=[w,h,d,r].join('/');
    if(!rounded.has(key))rounded.set(key,new RoundedBoxGeometry(w,h,d,2,Math.min(r,w*.25,h*.25,d*.25)));
    return mesh(group,rounded.get(key),material,x,y,z);
  }
  function stud(group,material,x,y,z,r=.018){const m=mesh(group,sph,material,x,y,z);m.scale.set(r,r,r*.68);return m;}
  function plate(points,depth,bevel=.004){
    const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));shape.closePath();
    return new T.ExtrudeGeometry(shape,{depth,bevelEnabled:!!bevel,bevelSegments:2,steps:1,bevelSize:bevel,bevelThickness:bevel,curveSegments:16});
  }
  // Stepped plinth, quarried top with chipped corners, a narrow carved bevel.
  const bench=new T.Group();scene.add(bench);bench.position.set(-2.4,0,13.8);
  for(const side of [-1,1]){
    const x=side*.87;
    plank(bench,sunstone,x,.08,0,.51,.16,1,.033);
    plank(bench,granite,x,.32,0,.39,.40,.88,.035);
    plank(bench,sunstone,x,.54,0,.55,.13,1.02,.026);
  }
  plank(bench,granite,0,.62,0,2.57,.14,1.36,.048);
  const top=plate([[-1.26,-.66],[-1.02,-.70],[.54,-.687],[1.21,-.71],[1.30,-.63],[1.31,.48],[1.23,.64],[.25,.67],[-1.17,.70],[-1.32,.56],[-1.33,-.47]],.144,.012);
  const table=mesh(bench,top,granite,0,.607,0);table.rotation.x=-Math.PI/2;
  batch(bench);

  // Slat box with a coopered roof, full curved hoop ends, inset lock and eight-point device.
  for(let row=0;row<4;row++)plank(chest,wood[row%3],0,.076+row*.125,0,1.27,.124,.78,.009);
  const barrelR=.39,cy=.51;
  for(let i=0;i<13;i++){
    const a=(i+.5)*Math.PI/13;
    plank(chest,wood[(i+1)%3],0,cy+barrelR*Math.sin(a),barrelR*Math.cos(a),1.277,.097,.043,.006).rotation.x=-a;
  }
  for(const sign of [-1,1]){
    const x=sign*.639;
    for(let i=0;i<7;i++){
      const z=(i-3)*.109,h=Math.sqrt(Math.max(.01,barrelR**2-z**2));
      plank(chest,wood[i%3],x,cy+h*.5,z,.028,h,.106,.004);
    }
    const strip=[];
    for(let i=0;i<=32;i++){const a=i*Math.PI/32;strip.push([Math.cos(a)*.42,Math.sin(a)*.42]);}
    for(let i=32;i>=0;i--){const a=i*Math.PI/32;strip.push([Math.cos(a)*.375,Math.sin(a)*.375]);}
    const hoop=mesh(chest,plate(strip,.09),brass,x*.86-.045,cy,0);hoop.rotation.y=Math.PI/2;
    for(const front of [-1,1]){
      plank(chest,brass,sign*.54,.27,front*.402,.094,.52,.039);
      for(const y of [.08,.32,.50])stud(chest,bright,sign*.54,y,front*.43,.022);
    }
    for(let i=1;i<8;i++){const a=i*Math.PI/8;stud(chest,bright,x*.86,.51+.423*Math.sin(a),.423*Math.cos(a),.022);}
    plank(chest,brass,0,sign<0?.071:.49,0,1.31,.062,.82);
  }
  mesh(chest,plate([[-.083,.095],[.083,.095],[.083,-.054],[0,-.112],[-.083,-.054]],.032),brass,0,.405,.414);
  stud(chest,dark,0,.405,.449,.019);plank(chest,dark,0,.389,.451,.012,.037,.009,.002);
  for(const x of [-.3,.3])for(const y of [.067,.49])stud(chest,bright,x,y,.414,.015);
  const star=[];for(let i=0;i<16;i++){const a=i*Math.PI/8,r=i%2?.030:i%4?.080:.107;star.push([r*Math.sin(a),r*Math.cos(a)]);}
  const emblem=mesh(chest,plate(star,.014,.005),bright,0,.724,.365);emblem.rotation.x=-.49;
  // Raised facets keep the compass rose legible across changes in viewing angle.
  const facets=[];for(let i=0;i<16;i++)facets.push(0,0,.043,...star[i],.015,...star[(i+1)%16],.015);
  const relief=new T.BufferGeometry();relief.setAttribute('position',new T.Float32BufferAttribute(facets,3));
  relief.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(2*facets.length/3),2));relief.computeVertexNormals();
  const crest=mesh(chest,relief,brass,0,.724,.365);crest.rotation.copy(emblem.rotation);
  for(const side of [-1,1]){
    plank(chest,iron,side*.659,.285,0,.031,.123,.23);
    const ring=mesh(chest,new T.TorusGeometry(.079,.013,8,22),brass,side*.686,.25,0);ring.rotation.y=Math.PI/2;
  }
  plank(chest,bright,0,.516,.439,.22,.032,.021);
  batch(chest);

  // Splayed ore bin, proud iron corner plates, rivets, axles and open spoked wheels.
  plank(wagon,iron,0,.075,0,1.88,.115,1.13);
  for(const side of [-1,1]){
    for(let row=0;row<4;row++){
      const y=.205+row*.152,spread=row*.035;
      plank(wagon,wood[row%3],0,y,side*(.455+spread),1.78+spread*2,.149,.085,.009).rotation.x=side*.20;
      plank(wagon,wood[(row+1)%3],side*(.855+spread),y,0,.085,.149,.91+spread*2,.009).rotation.z=-side*.20;
    }
    for(const x of [-.79,-.48,.66,.88]){
      const material=Math.abs(x)>.7?iron:brass;
      plank(wagon,material,x,.42,side*.551,.074,.62,.041).rotation.x=side*.20;
      for(const y of [.19,.39,.66])stud(wagon,material===iron?rim:bright,x,y,side*(.53+(y-.2)*.225),.022);
    }
    plank(wagon,iron,0,.735,side*.575,2.04,.062,.10);
    plank(wagon,iron,side*.977,.735,0,.105,.062,1.15);
    plank(wagon,iron,0,.132,side*.489,1.84,.083,.09);
    for(let i=0;i<8;i++){
      const crust=mesh(wagon,sph,sunstone,-.89+i*.174,.77+Math.sin(i*5)*.005,side*.573);
      crust.scale.set(.083+.075*Math.sin(i+1)**2,.012+.012*(i%3),.035+.011*Math.sin(i));
    }
  }
  const wheels=[];
  for(const x of [-.61,.61]){
    const axle=mesh(wagon,new T.CylinderGeometry(.068,.068,1.33,16),iron,x,0,0);axle.rotation.x=Math.PI/2;
    for(const s of [-1,1]){
      const wheel=new T.Group();wheel.position.set(x,0,s*.55);wagon.add(wheel);wheels.push(wheel);
      for(const [radius,width,z,m] of [[.213,.034,0,iron],[.215,.015,s*.044,rim],[.222,.020,-s*.037,iron]]){
        mesh(wheel,new T.TorusGeometry(radius,width,8,32),m,0,0,z);
      }
      for(let i=0;i<4;i++)plank(wheel,iron,0,0,0,.399,.031,.048).rotation.z=i*Math.PI/4;
      const hub=mesh(wheel,new T.CylinderGeometry(.073,.079,.15,16),brass,0,0,0);hub.rotation.x=Math.PI/2;
      stud(wheel,bright,0,0,s*.085,.038);batch(wheel);
    }
  }
  // Angular chipped blocks with a dusting on upward faces.
  for(let i=0;i<11;i++){
    const g=new T.DodecahedronGeometry(1,0),p=g.attributes.position,n=g.attributes.normal,c=[];
    for(let j=0;j<p.count;j++){
      let x=p.getX(j),y=p.getY(j),z=p.getZ(j);const k=1+.13*Math.sin(x*9+z*8+y*5+i);
      p.setXYZ(j,x*k,Math.min(.83,y*k),z*k);
      const shade=.69+.23*Math.max(0,n.getY(j))+.06*Math.sin(i*12+x);
      c.push(shade*.99,shade,Math.min(1,shade*1.08));
    }
    g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.computeVertexNormals();
    if(!snow.vertexColors)snow.vertexColors=true;
    const rock=mesh(wagon,g,snow,(i%4-1.5)*.4+(i>7?.15:0),.65+(i>=8?.29:0),i<4?-.23:i<8?.23:0);
    rock.scale.set(.28+.06*(i%3),.20+.07*(i%2),.29);rock.rotation.set(.22*i,.91*i,.13*i);
  }
  batch(wagon);
  return wheels;
}
