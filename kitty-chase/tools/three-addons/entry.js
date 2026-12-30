// GLTFLoader and SkeletonUtils for Kitty Chase's GLB characters, as one classic script that adds them to window.THREE
// (assets/vendor/three.min.js has neither). Rebuild after upgrading Three.js:
//   cd kitty-chase/tools/three-addons && npm install three@0.187.0 esbuild && node build.mjs
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

window.THREE.GLTFLoader = GLTFLoader;
window.THREE.SkeletonUtils = SkeletonUtils;
