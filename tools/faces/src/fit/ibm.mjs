import {NodeIO} from '@gltf-transform/core';import {EXTMeshoptCompression,KHRMeshQuantization} from '@gltf-transform/extensions';import {MeshoptDecoder,MeshoptEncoder} from 'meshoptimizer';import fs from 'fs';
await MeshoptDecoder.ready;const io=new NodeIO().registerExtensions([EXTMeshoptCompression,KHRMeshQuantization]).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
import * as THREE from '/home/user/norne/vendor/three.module.min.js';
const o={};for(const t of ['male','female']){const d=await io.read(`/home/user/norne/maker/assets/${t}.meshopt.glb`);o[t]={};for(const n of d.getRoot().listNodes())if(['neck_01','Head','clavicle_l','clavicle_r','spine_03'].includes(n.getName()))o[t][n.getName()]=new THREE.Matrix4().fromArray(n.getWorldMatrix()).invert().elements.slice()}
fs.writeFileSync('/home/user/work/cache/ibm.json',JSON.stringify(o));console.log(o.male.Head)
