// The Three.js the party games use, bundled into one classic script (window.THREE) so the app keeps
// working when index.html is double-clicked (file:// cannot load ES modules) and offline.
// Rebuild: see tools/three-build/README.md
export * from 'three';
export {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
export {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
export {mergeGeometries, mergeVertices} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
