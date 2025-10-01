import { GLContext, SDFTypes } from "./gl.js";
import { hexToRGBA } from "./util.js";

function sphereHolderSDFs(time) {
    return {
        changed: [false, false, true, false, true],
        sdfArray: [
            { type: SDFTypes.BOX, origin: { x: 0, y: 0, z: 0 }, size: { x: 1, y: 1, z: 1 }, color: hexToRGBA("#00FFFF") },
            { type: SDFTypes.DIFFERENCE },
            { type: SDFTypes.SPHERE, origin: { x: 0, y: 0, z: 0 }, r: Math.sin(time) * 0.1 + 1.4, color: hexToRGBA("#000000") },
            { type: SDFTypes.UNION },
            { type: SDFTypes.SPHERE, origin: { x: 0, y: Math.sin(time * 1.5) * 0.25, z: 0 }, r: 0.5, color: hexToRGBA("#FF0000") },
        ],
        epsilon: 0.001,
    };
}

function planetSDFs(time) {
    let moonRot = 4.0 - time * 0.1;

    let moonX = Math.sin(moonRot) * 2;
    let moonY = Math.cos(moonRot) * 2 * 0.125;
    let moonZ = Math.cos(moonRot) * 2 * 0.75;

    let moon2X = Math.sin(-moonRot * 1.3) * 2.5 * 0.75;
    let moon2Y = Math.cos(Math.PI / 2 - moonRot * 1.3) * 2 * -0.125;
    let moon2Z = Math.cos(-moonRot * 1.3) * 2.5;

    return {
        changed: [false, true, true],
        sdfArray: [
            { type: SDFTypes.SPHERE, origin: { x: 0, y: 0, z: 0 }, r: 1, color: hexToRGBA("#dbcd70") },
            { type: SDFTypes.SPHERE, origin: { x: moonX, y: moonY, z: moonZ }, r: 0.05, color: hexToRGBA("#D08000") },
            { type: SDFTypes.SPHERE, origin: { x: moon2X, y: moon2Y, z: moon2Z }, r: 0.05, color: hexToRGBA("#00AE59") },
        ],
        epsilon: 0.001,
    };
}

const SDF_GENERATORS = [sphereHolderSDFs, planetSDFs];

let sdfGenerator = SDF_GENERATORS[Math.floor(Math.random() * SDF_GENERATORS.length)];

async function initGL() {
    console.log("Initialising WebGL...");

    const canvas = document.querySelector("#glTarget");
    resizeCanvas(canvas);

    const gl = canvas.getContext("webgl");

    if (gl === null) {
        console.error("Failed to initialise WebGL.");
        return;
    }

    const glCtx = new GLContext(gl);

    await glCtx.loadShaders(
        { type: gl.VERTEX_SHADER, source: "/shaders/main_vert.glsl" },
        { type: gl.FRAGMENT_SHADER, source: "/shaders/main_frag.glsl" },
    );

    glCtx.initBuffers();
    let sdfResult = sdfGenerator(performance.now() / 1000);
    glCtx.initSDFs(sdfResult.sdfArray, sdfResult.changed, true);
    glCtx.setEpsilon(sdfResult.epsilon);

    glCtx.setCamera(5, 20, 0, 0, -15);

    function renderFrame() {
        let sdfResult = sdfGenerator(performance.now() / 1000);
        glCtx.initSDFs(sdfResult.sdfArray, sdfResult.changed);
        glCtx.setEpsilon(sdfResult.epsilon);

        glCtx.render();
        requestAnimationFrame(renderFrame);
    }
    requestAnimationFrame(renderFrame);
}

function resizeCanvas(canvas) {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}

window.addEventListener("load", () => {
    requestAnimationFrame(initGL);
});

window.addEventListener("resize", () => {
    const canvas = document.querySelector("#glTarget");
    resizeCanvas(canvas);
});