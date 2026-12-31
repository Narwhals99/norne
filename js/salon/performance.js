import * as T from 'three';
import {V,pi,sin,cos} from './art.js';
import {mix,clamp,ease} from './set.js';
const shift=(p,q,r)=>new T.Matrix4().makeTranslation(q.x,q.y,q.z).multiply(new T.Matrix4().makeRotationFromQuaternion(r)).multiply(new T.Matrix4().makeTranslation(-p.x,-p.y,-p.z));
function transform(F,from,to,Tm){for(let j=from;j<=to;j++)F.bones[j].matrixWorld.premultiply(Tm)}
function at(F,j){return V().setFromMatrixPosition(F.bones[j].matrixWorld)}
// Two bone target solver for the baked pose. Keep each character's arm lengths
// and the original shape of their fingers, aim elbow down and out.
function arm(F,left,goal,f,roll=0){
 if(!f)return;
 const idx=left?6:30, a=at(F,idx),b=at(F,idx+1),d=at(F,idx+2);
 let target=d.clone().lerp(goal,f);
 const la=b.distanceTo(a),lb=b.distanceTo(d),v=target.clone().sub(a).normalize(),reach=clamp(a.distanceTo(target)/(la+lb-.002))*(la+lb-.002);
 target=a.clone().addScaledVector(v,reach);
 const x=(la*la-lb*lb+reach*reach)/(2*reach),r=Math.sqrt(Math.max(0,la*la-x*x));
 const pole=b.clone().sub(a);pole.addScaledVector(v,-pole.dot(v)).normalize();
 const elbow=a.clone().addScaledVector(v,x).addScaledVector(pole,r);
 const turn=(p,q,l,k)=>new T.Quaternion().setFromUnitVectors(q.clone().sub(p).normalize(),k.clone().sub(l).normalize());
 const R=turn(a,b,a,elbow),S=turn(b,d,elbow,target);
 transform(F,idx,idx,shift(a,a,R));
 transform(F,idx+1,idx+1,shift(b,elbow,S));
 const hand=new T.Quaternion().setFromAxisAngle(V(0,0,1),roll*f).multiply(S);
 transform(F,idx+2,idx+22,shift(d,target,hand))
}
// The house Kenku is baked against the exact skeleton checked in dealer.cjs.
// Other figures use their own proportions and don't depend on these indices.
export function dealPose(F,t,times,show){
 const pulse=(at,r,s,a,b)=>ease(t,at-r,at-s)-ease(t,at+a,at+b);
 const flip=show?pulse(show,.48,.06,.48,.87):0;
 let drawing=0,push=0;
 for(const a of times){
  drawing=Math.max(drawing,pulse(a,.34,.05,.15,.52));
  push=Math.max(push,pulse(a+.115,.105,.02,.005,.152));
 }
 const engage=Math.max(drawing,flip);
 if(!engage)return;
 const rock=at(F,2),lean=new T.Quaternion().setFromAxisAngle(V(1,0,0),engage*.24);
 transform(F,2,54,shift(rock,rock,lean));
 arm(F,false,V(mix(-.294+.096*push,-.212,flip),.944+.039*push,-.995+.074*push),engage,-.27);
 const turn=ease(t,show,show+.62);
 arm(F,true,V(mix(.19,.13+.075*cos(pi*turn),flip),mix(.924,.877+.135*sin(pi*turn),flip),mix(-1.02,-.9,flip)),engage,-.17+sin(pi*turn)*.42);
}
