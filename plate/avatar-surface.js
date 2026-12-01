import { createPixelSurfaceMaterial } from './pixel-surface.js';

// Rasterize the existing posed avatar into its own pixel grid. The world
// camera, surrounding geometry, and game simulation retain their resolutions.
// The caller owns the source group and its mesh resources.
export function createAvatarSurface(THREE, renderer, sourceGroup, {
    pixels = 64,
    lights = [],
    bodyHeight = 1.83,
    frameHeight = bodyHeight * 1.34
} = {}) {
    const target = new THREE.WebGLRenderTarget(pixels, pixels, {
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        magFilter: THREE.LinearFilter,
        minFilter: THREE.LinearMipmapLinearFilter,
        generateMipmaps: true,
        depthBuffer: true,
        stencilBuffer: false
    });
    target.texture.encoding = renderer.outputEncoding;
    const material = createPixelSurfaceMaterial(THREE, target.texture, {
        width: pixels, height: pixels, renderTarget: true,
        alphaCutoff: 1 / 255, depthWrite: true, doubleSided: true
    });
    const geometry = new THREE.PlaneGeometry(frameHeight, frameHeight);
    const object = new THREE.Mesh(geometry, material);
    object.name = 'World avatar pixel surface';

    // Share geometry and materials with the original. Only the hierarchy and
    // transforms are private, so capturing never reparents a gameplay object.
    const studio = new THREE.Scene();
    const cast = sourceGroup.clone(true);
    const sourceNodes = [];
    const castNodes = [];
    sourceGroup.traverse(node => sourceNodes.push(node));
    cast.traverse(node => {
        node.matrixAutoUpdate = false;
        castNodes.push(node);
    });
    cast.matrix.identity();
    cast.visible = true;
    studio.add(cast);
    for (const light of lights) studio.add(light.clone());
    const originalVisibility = sourceGroup.visible;
    sourceGroup.visible = false;

    const half = frameHeight / 2;
    const studioCamera = new THREE.OrthographicCamera(-half, half, half, -half, .01, frameHeight * 6);
    const localCenter = new THREE.Vector3(0, bodyHeight / 2, 0);
    const foot = new THREE.Vector3(), worldSize = new THREE.Vector3();
    const offset = new THREE.Vector3(), eye = new THREE.Vector3(), up = new THREE.Vector3();
    const normal = new THREE.Vector3(), unit = new THREE.Vector3(0, 0, 1);
    const modelRotation = new THREE.Quaternion(), cameraRotation = new THREE.Quaternion();
    const viewRotation = new THREE.Quaternion(), lastView = new THREE.Quaternion();
    const basis = new THREE.Matrix4(), clearColor = new THREE.Color();
    // A dot product between unit quaternions uses half the rotation angle.
    const sameAngle = Math.cos(THREE.MathUtils.degToRad(1.5));
    let hasFrame = false, lastPose;

    function capture() {
        for (let i = 1; i < sourceNodes.length; i++) {
            const source = sourceNodes[i], copy = castNodes[i];
            if (source.matrixAutoUpdate) source.updateMatrix();
            copy.matrix.copy(source.matrix);
            copy.matrixWorldNeedsUpdate = true;
            copy.visible = source.visible;
            if (source.isMesh) {
                copy.geometry = source.geometry;
                copy.material = source.material;
            }
        }
        // Capture an unlit, transparent cutout. The authored triangle mesh
        // supplies its own colors. Blending into transparent black yields the
        // premultiplied RGBA expected by the pixel-surface sampler.
        studioCamera.quaternion.copy(viewRotation);
        studioCamera.position.copy(unit).applyQuaternion(viewRotation)
            .multiplyScalar(frameHeight * 2).add(localCenter);
        const previousTarget = renderer.getRenderTarget();
        const previousFace = renderer.getActiveCubeFace?.() ?? 0;
        const previousMip = renderer.getActiveMipmapLevel?.() ?? 0;
        const previousAlpha = renderer.getClearAlpha(), previousAutoClear = renderer.autoClear;
        const previousXr = renderer.xr.enabled;
        renderer.getClearColor(clearColor);
        try {
            renderer.xr.enabled = false;
            renderer.autoClear = false;
            renderer.setRenderTarget(target);
            renderer.setClearColor(0, 0);
            renderer.clear(true, true, false);
            renderer.render(studio, studioCamera);
        } finally {
            renderer.setRenderTarget(previousTarget, previousFace, previousMip);
            renderer.setClearColor(clearColor, previousAlpha);
            renderer.autoClear = previousAutoClear;
            renderer.xr.enabled = previousXr;
        }
    }

    function update(camera, poseKey) {
        sourceGroup.updateWorldMatrix(true, false);
        sourceGroup.matrixWorld.decompose(foot, modelRotation, worldSize);
        camera.getWorldQuaternion(cameraRotation);
        camera.getWorldPosition(eye);
        normal.subVectors(eye, foot);
        if (normal.lengthSq() < 1e-12 || camera.isOrthographicCamera) {
            normal.copy(unit).applyQuaternion(cameraRotation);
        } else normal.normalize();
        up.set(0, 1, 0).applyQuaternion(cameraRotation);
        basis.lookAt(normal, studio.position, up);
        object.quaternion.setFromRotationMatrix(basis);

        // The quad lies in a plane through the physical foot, even when the
        // camera pitches. Its image center is the projected local body center.
        offset.copy(localCenter).applyMatrix4(sourceGroup.matrixWorld).sub(foot);
        object.position.copy(foot).add(offset).addScaledVector(normal, -offset.dot(normal));
        object.scale.setScalar(Math.abs(worldSize.y));
        viewRotation.copy(modelRotation).invert().multiply(object.quaternion);
        if (!hasFrame || poseKey === undefined || poseKey !== lastPose ||
            Math.abs(viewRotation.dot(lastView)) < sameAngle) {
            capture();
            hasFrame = true;
            lastPose = poseKey;
            lastView.copy(viewRotation);
        }
    }

    function dispose() {
        if (object.parent) object.parent.remove(object);
        target.dispose();
        material.dispose();
        geometry.dispose();
        sourceGroup.visible = originalVisibility;
    }
    return { object, update, dispose };
}
