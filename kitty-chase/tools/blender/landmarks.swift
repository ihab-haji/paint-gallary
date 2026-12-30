// Face landmarks of a reference photo with Apple's on-device Vision framework (nothing leaves this machine).
// usage: swift landmarks.swift photo.png > landmarks.json     pixel coordinates, origin top-left
import Foundation
import Vision
import AppKit

let path = CommandLine.arguments[1]
guard let img = NSImage(contentsOfFile: path), let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { fatalError("cannot read " + path) }
let W = Double(cg.width), H = Double(cg.height)
let req = VNDetectFaceLandmarksRequest()
try VNImageRequestHandler(cgImage: cg, options: [:]).perform([req])
guard let face = (req.results ?? []).max(by: { $0.boundingBox.width < $1.boundingBox.width }), let lm = face.landmarks else { fatalError("no face") }
func pts(_ r: VNFaceLandmarkRegion2D?) -> [[Double]] {
	guard let r = r else { return [] }
	return r.pointsInImage(imageSize: CGSize(width: W, height: H)).map { [Double($0.x), H - Double($0.y)] }
}
// head pose (radians) comes from the rectangles request; the landmarks request leaves it empty
let rect = VNDetectFaceRectanglesRequest()
try VNImageRequestHandler(cgImage: cg, options: [:]).perform([rect])
let pose = (rect.results ?? []).max(by: { $0.boundingBox.width < $1.boundingBox.width })
let bb = face.boundingBox
var out: [String: Any] = [
	"size": [W, H],
	"box": [Double(bb.minX) * W, (1 - Double(bb.maxY)) * H, Double(bb.width) * W, Double(bb.height) * H],
	"roll": pose?.roll?.doubleValue ?? 0, "yaw": pose?.yaw?.doubleValue ?? 0, "pitch": pose?.pitch?.doubleValue ?? 0,
	"faceContour": pts(lm.faceContour), "leftEye": pts(lm.leftEye), "rightEye": pts(lm.rightEye),
	"leftEyebrow": pts(lm.leftEyebrow), "rightEyebrow": pts(lm.rightEyebrow), "nose": pts(lm.nose), "noseCrest": pts(lm.noseCrest),
	"medianLine": pts(lm.medianLine), "outerLips": pts(lm.outerLips), "innerLips": pts(lm.innerLips),
	"leftPupil": pts(lm.leftPupil), "rightPupil": pts(lm.rightPupil)
]
let data = try JSONSerialization.data(withJSONObject: out, options: [.prettyPrinted, .sortedKeys])
print(String(data: data, encoding: .utf8)!)
