// The three.js add-ons Kitty Chase needs, as one classic script that adds them to window.THREE
// (assets/vendor/three.min.js has none of them). Rebuild after upgrading Three.js:
//   cd kitty-chase/tools/three-addons && npm install three@0.187.0 esbuild && node build.mjs
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {KTX2Loader} from 'three/examples/jsm/loaders/KTX2Loader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

Object.assign(window.THREE, {GLTFLoader, KTX2Loader, MeshoptDecoder, SkeletonUtils});
