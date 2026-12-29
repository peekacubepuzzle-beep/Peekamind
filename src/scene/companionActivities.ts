import * as THREE from 'three';
import type { CompanionCue } from '../core/companionAdventure';
import type { CompanionId, PuzzleModeId } from '../core/types';
import { triggerExpression, type CompanionRig } from './characters';

export interface CompanionActivity {
  rig: CompanionRig;
  cue: (cue: CompanionCue, reducedMotion: boolean, focus?:THREE.Vector3) => void;
  update: (dt: number, reducedMotion: boolean) => void;
}

/** One neutral toy per world, built from the same clay/rounded primitives as
 * the existing dioramas. None is a puzzle target or encodes puzzle data. */
function makeToy(mode: PuzzleModeId) {
  const prop = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: '#eab63b', roughness: .55 });
  const purple = new THREE.MeshStandardMaterial({ color:'#8064ce', roughness:.58 });
  const cream = new THREE.MeshStandardMaterial({ color:'#f7e1b5', roughness:.72 });
  const mint = new THREE.MeshStandardMaterial({ color:'#38b99a', roughness:.58 });
  const coral = new THREE.MeshStandardMaterial({ color:'#eb7865', roughness:.64 });
  const materials = [gold,purple,cream,mint,coral];
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x=0,y=0,z=0) => {
    const mesh = new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z); prop.add(mesh); return mesh;
  };
  const cube = (w:number,h:number,d:number,mat:THREE.Material,x=0,y=0,z=0) => add(new THREE.BoxGeometry(w,h,d),mat,x,y,z);
  switch(mode) {
    case 'number_tower':
      cube(.23,.18,.22,purple,0,-.08); cube(.17,.17,.17,cream,0,.095); break;
    case 'balance_master':
      cube(.40,.045,.08,purple); add(new THREE.SphereGeometry(.075,8,6),gold,-.15,.075); add(new THREE.SphereGeometry(.075,8,6),gold,.15,.075); break;
    case 'puzzle_train':
      add(new THREE.CylinderGeometry(.018,.018,.48,6),cream,0,.14);
      cube(.22,.15,.025,coral,.11,.29); break;
    case 'logic_village':
      cube(.28,.19,.05,cream); cube(.22,.025,.02,purple,0,.045,.034); break;
    case 'happy_market':
      add(new THREE.CylinderGeometry(.16,.12,.17,8),gold,0,-.025);
      add(new THREE.TorusGeometry(.13,.022,5,12,Math.PI),purple,0,.065); break;
    case 'cube_factory': {
      add(new THREE.CylinderGeometry(.145,.145,.07,8),gold).rotation.x=Math.PI/2;
      for(let i=0;i<4;i++){const tooth=cube(.07,.22,.07,purple); tooth.rotation.z=i*Math.PI/4;}
      break;
    }
    case 'word_garden':
      add(new THREE.CylinderGeometry(.11,.14,.17,9),mint);
      add(new THREE.CylinderGeometry(.028,.038,.16,7),mint,.14,.06).rotation.z=-Math.PI/3;
      add(new THREE.TorusGeometry(.075,.018,5,10),cream,-.11,.04); break;
    case 'little_detective':
      add(new THREE.TorusGeometry(.12,.026,6,14),gold,0,.07);
      add(new THREE.CylinderGeometry(.025,.025,.19,7),purple,0,-.13); break;
    case 'smart_delivery':
      cube(.24,.23,.22,cream);
      cube(.055,.242,.228,gold); break;
    case 'shape_mystery':
      add(new THREE.OctahedronGeometry(.15,0),purple); break;
  }
  // Release unused materials immediately; used resources follow scene disposal.
  const used = new Set(prop.children.map(c=>(c as THREE.Mesh).material));
  materials.forEach(m=>{if(!used.has(m))m.dispose();});
  prop.position.set(.56,.02,.28);
  prop.visible=false;
  return prop;
}

/** A guide may also be one of the puzzle's villagers. In that case the
 * puzzle owns all movement, so only safe gestures/props are animated. */
export function createCompanionActivity(rig: CompanionRig, id: CompanionId, mode: PuzzleModeId, participant: boolean, scenery:THREE.Group): CompanionActivity {
  const prop = makeToy(mode);
  rig.bodyGroup.add(prop);
  const home=rig.targetPos.clone(), homeYaw=rig.root.rotation.y;
  // A separate unlabeled little potted plant next to the garden guide:
  // it is not one of the puzzle flowers. The watering activity affects
  // only this decorative plant, never an answer option.
  let plant:THREE.Group|undefined, sprout:THREE.Mesh|undefined, drop:THREE.Mesh|undefined;
  const dropStart=new THREE.Vector3(), dropEnd=new THREE.Vector3();
  if(mode==='word_garden'){
    plant=new THREE.Group(); plant.position.set(home.x-.16,0,home.z-.55);
    const pot=new THREE.Mesh(new THREE.CylinderGeometry(.13,.10,.15,8),new THREE.MeshStandardMaterial({color:'#bb8b62',roughness:.8}));
    pot.position.y=.075;plant.add(pot);
    sprout=new THREE.Mesh(new THREE.SphereGeometry(.11,8,6),new THREE.MeshStandardMaterial({color:'#63b996',roughness:.8}));
    sprout.position.y=.23;sprout.scale.set(.9,1.35,.8);plant.add(sprout);
    scenery.add(plant);
    drop=new THREE.Mesh(new THREE.SphereGeometry(.032,7,5),new THREE.MeshBasicMaterial({color:'#78d6eb'}));
    drop.visible=false;scenery.add(drop);
    dropEnd.copy(plant.position);dropEnd.y=.26;
  }
  let time=0, duration=0, focusYaw=homeYaw;
  let event: CompanionCue['event']='welcome';
  let active=false, motionReduced=false;
  const reset = () => {
    prop.visible=false; prop.rotation.set(0,0,0);
    if(drop)drop.visible=false;
    if(sprout)sprout.scale.set(.9,1.35,.8);
    rig.leftArm.rotation.z=-.6; rig.rightArm.rotation.z=.6;
    rig.leftArm.rotation.x=0; rig.rightArm.rotation.x=0;
    rig.root.rotation.z=0;
    if(!participant){rig.targetPos.copy(home);rig.root.rotation.y=homeYaw;}
    active=false;
  };
  return {
    rig,
    cue(cue,reduced,focus) {
      if(cue.id!==id || cue.mode!==mode)return;
      event=cue.event; time=0; duration=event==='memory'?3.6:event==='win'?3:event==='world'?2.3:event==='touch'?2.1:1.8;
      motionReduced=reduced; active=true;
      focusYaw=homeYaw;
      if(focus && !participant) {
        const angle=Math.atan2(focus.x-rig.root.position.x,focus.z-rig.root.position.z);
        focusYaw=homeYaw+THREE.MathUtils.clamp(Math.atan2(Math.sin(angle-homeYaw),Math.cos(angle-homeYaw)),-.8,.8);
      }
      const positive=event==='win'||event==='memory'||event==='recovered'||event==='touch';
      triggerExpression(rig,positive?'happy':event==='miss'||event==='empty'?'gentle_miss':'curious',duration);
      prop.visible=event==='world'||event==='welcome'||event==='return'||event==='memory'||event==='win';
      prop.rotation.set(0,0,0);
      if(!participant) {
        rig.targetPos.copy(home);
        // Short excursion along the scenery margin; never into the answer
        // area, never towards a correct option. The user controls all puzzle props.
        if(!reduced && (event==='world'||event==='welcome'||event==='return')){
          rig.targetPos.x+=.10;rig.targetPos.z-=.36;
        }
      }
    },
    update(dt,reduced) {
      if(!active)return;
      time+=dt;
      if(time>=duration){reset();return;}
      const still=reduced||motionReduced;
      if(still&&!participant)rig.targetPos.copy(home);
      const phase=still?0:time;
      const wave=Math.sin(phase*5);
      const happy=event==='touch'||event==='win'||event==='memory'||event==='recovered';
      const gentle=event==='miss'||event==='empty'||event==='thinking';
      // Signature motions are visibly different even in the same world.
      if(gentle){
        rig.leftArm.rotation.z=-.74;rig.rightArm.rotation.z=.74;
        if(!still)rig.bodyGroup.rotation.x+=Math.sin(time*2.7)*.035;
      } else switch(id){
        case 'piko':
          rig.rightArm.rotation.z=.95+wave*.37;
          rig.leftArm.rotation.z=-.64;
          if(!still)rig.bodyGroup.rotation.z+=Math.sin(phase*3)*.07;break;
        case 'momo':
          rig.leftArm.rotation.z=-1.05-wave*.42;rig.rightArm.rotation.z=1.05-wave*.42;
          if(!still)rig.bodyGroup.rotation.z+=wave*.12;break;
        case 'bibi':
          rig.leftArm.rotation.z=-.95-wave*.45;rig.rightArm.rotation.z=.95+wave*.45;
          if(!still&&happy)rig.bodyGroup.position.y+=Math.abs(Math.sin(phase*8))*.10;break;
        case 'lumi':
          rig.leftArm.rotation.z=-.78;rig.rightArm.rotation.z=.80;
          if(!still)rig.bodyGroup.rotation.x+=Math.sin(phase*3)*.11;break;
        case 'nilo':
          rig.leftArm.rotation.z=-.75;rig.rightArm.rotation.z=1.30+wave*.25;
          if(!still)rig.bodyGroup.rotation.z+=Math.sin(phase*3)*.045;break;
      }
      if(prop.visible){
        rig.rightArm.rotation.z=1.0+wave*.16;
        // The carried toy reacts to the actual world's public interaction
        // or success, without touching or modifying its puzzle pieces.
        if(event==='memory'&&time>duration*.52){
          // A special second beat after a newly earned scrapbook moment.
          prop.visible=false;
          rig.rightArm.rotation.z=1.5+wave*.3;
          if(id==='momo'||id==='bibi')rig.leftArm.rotation.z=-1.4-wave*.3;
        }
        if(mode==='cube_factory'||mode==='shape_mystery')prop.rotation.y=still?0:phase*3;
        else if(mode==='word_garden')prop.rotation.z=still?-.27:-.25+Math.sin(phase*3)*.40;
        else if(mode==='puzzle_train')prop.rotation.z=wave*.45;
        else if(mode==='little_detective')prop.rotation.y=wave*.40;
        else if(mode==='balance_master')prop.rotation.z=wave*.22;
        else prop.rotation.z=wave*.13;
      }
      if(drop&&sprout){
        const watering=prop.visible&&event==='world'&&!still;
        drop.visible=watering;
        if(watering){
          prop.getWorldPosition(dropStart);dropStart.y+=.08;
          const progress=(time*2.7)%1;
          drop.position.lerpVectors(dropStart,dropEnd,progress);
          sprout.scale.set(.9,1.35+Math.sin(time*5)*.11,.8);
        }
      }
      if(!participant && !still){
        const desired=event==='world'?focusYaw:homeYaw+(happy?-.25:0);
        rig.root.rotation.y=THREE.MathUtils.damp(rig.root.rotation.y,desired,7,dt);
      }
    },
  };
}
