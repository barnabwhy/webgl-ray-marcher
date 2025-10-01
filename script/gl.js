import { hexToRGBA } from "./util.js";

const SDFTypes = Object.freeze({
  UNION: 0,
  INTERSECT: 1,
  DIFFERENCE: 2,
  BOX: 3,
  SPHERE: 4,
  CAPSULE: 5,
  TORUS: 6,
});

class GLContext {
  gl;
  positionBuffer;
  indexBuffer;

  constructor(gl) {
    this.gl = gl; // canvas gl context
    this.clear("#000000");
  }

  clear(hexColor) {
    const gl = this.gl; // I don't like using this.

    const col = hexToRGBA(hexColor);
    gl.clearColor(col.r, col.g, col.b, col.a);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  async loadShaders(...shaders) {
    const gl = this.gl; // I don't like using this.

    const shaderProgram = gl.createProgram();

    for (const [idx, shader] of shaders.entries()) {
        if (typeof shader != 'object' || !Object.hasOwn(shader, 'type') || !Object.hasOwn(shader, 'source')) {
            console.error(`Failed to parse shader object ${idx}`);
            continue;
        }
        let source;
        try {
            source = await ((await fetch(shader.source)).text());
        } catch(e) {
            console.error(`Failed fetching shader source file ${shader.source}`);
            continue;
        }
        const compiled = this.compileShader(shader.type, source);
        if (!compiled)
            continue;

        gl.attachShader(shaderProgram, compiled);
    }

    gl.linkProgram(shaderProgram);

    if (!gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) {
        console.error(
        `Unable to initialize the shader program: ${gl.getProgramInfoLog(
            shaderProgram
        )}`
        );
        return;
    }

    this.programInfo = {
        program: shaderProgram,
        attribLocations: {
            vertexPosition: gl.getAttribLocation(shaderProgram, "a_position"),
        },
        uniformLocations: {
            windowSize: gl.getUniformLocation(shaderProgram, "windowSize"),
            time: gl.getUniformLocation(shaderProgram, "time"),
            epsilon: gl.getUniformLocation(shaderProgram, "epsilon"),
            sdfCount: gl.getUniformLocation(shaderProgram, "sdfCount"),
            camDist: gl.getUniformLocation(shaderProgram, "camDist"),
            camRot: gl.getUniformLocation(shaderProgram, "camRot"),
        },
    }

    gl.useProgram(this.programInfo.program);
  }

  initBuffers() {
    const gl = this.gl; // I don't like using this.

    this.positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
    const positions = [ // verts at each corner
        -1.0, -1.0,
        -1.0, 1.0,
        1.0, -1.0,
        1.0, 1.0,
    ];
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);

    // create the index buffer
    this.indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);

    // Fill the current element array buffer with data
    const indices = [
        0, 1, 2,   // first triangle
        2, 1, 3,   // second triangle
    ];
    gl.bufferData(
        gl.ELEMENT_ARRAY_BUFFER,
        new Uint16Array(indices),
        gl.STATIC_DRAW
    );
  }

  setCamera(dist, xRot, yRot, xRotSoeed, yRotSpeed) {
    const gl = this.gl; // I don't like using this.

    gl.uniform1f(this.programInfo.uniformLocations.camDist, dist);
    gl.uniform4f(this.programInfo.uniformLocations.camRot, xRot, yRot, xRotSoeed, yRotSpeed);
  }

  setEpsilon(epsilon) {
    const gl = this.gl; // I don't like using this.

    gl.uniform1f(this.programInfo.uniformLocations.epsilon, epsilon);
  }

  render() {
    const gl = this.gl; // I don't like using this.

    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    this.clear("#000000");

    gl.enableVertexAttribArray(this.programInfo.attribLocations.vertexPosition);

    // Bind the position buffer.
    gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);

    // Tell the attribute how to get data out of positionBuffer (ARRAY_BUFFER)
    var size = 2;          // 2 components per iteration
    var type = gl.FLOAT;   // the data is 32bit floats
    var normalize = false; // don't normalize the data
    var stride = 0;        // 0 = move forward size * sizeof(type) each iteration to get the next position
    var offset = 0;        // start at the beginning of the buffer
    gl.vertexAttribPointer(
        this.programInfo.attribLocations.vertexPosition, size, type, normalize, stride, offset)

    // bind the buffer containing the indices
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);

    gl.uniform2f(this.programInfo.uniformLocations.windowSize, gl.canvas.width, gl.canvas.height);
    gl.uniform1f(this.programInfo.uniformLocations.time, performance.now() / 1000);

    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  }

  initSDFs(sdfArray, changed, markAllChanged = false) {
    const gl = this.gl; // I don't like using this.

    gl.uniform1i(this.programInfo.uniformLocations.sdfCount, sdfArray.length);

    for (let i = 0; i < sdfArray.length; i++) {
        if (!markAllChanged && !changed[i])
            continue;

        let sdf = sdfArray[i];

        var locType = gl.getUniformLocation(this.programInfo.program, `sdfArray[${i}].type`);
        var locData1 = gl.getUniformLocation(this.programInfo.program, `sdfArray[${i}].data1`);
        var locData2 = gl.getUniformLocation(this.programInfo.program, `sdfArray[${i}].data2`);
        var locColor = gl.getUniformLocation(this.programInfo.program, `sdfArray[${i}].color`);

        gl.uniform1i(locType, sdf.type);

        switch (sdf.type) {
            case SDFTypes.BOX:
                gl.uniform4f(locData1, sdf.origin.x, sdf.origin.y, sdf.origin.z, 0.0);
                gl.uniform4f(locData2, sdf.size.x, sdf.size.y, sdf.size.z, 0.0);
                gl.uniform4f(locColor, sdf.color.r, sdf.color.g, sdf.color.b, sdf.color.a);
                break;
            case SDFTypes.SPHERE:
                gl.uniform4f(locData1, sdf.origin.x, sdf.origin.y, sdf.origin.z, 0.0);
                gl.uniform4f(locData2, sdf.r, 0.0, 0.0, 0.0);
                gl.uniform4f(locColor, sdf.color.r, sdf.color.g, sdf.color.b, sdf.color.a);
                break;
            case SDFTypes.CAPSULE:
                gl.uniform4f(locData1, sdf.a.x, sdf.a.y, sdf.a.z, sdf.r);
                gl.uniform4f(locData2, sdf.b.x, sdf.b.y, sdf.b.z, 0.0);
                gl.uniform4f(locColor, sdf.color.r, sdf.color.g, sdf.color.b, sdf.color.a);
                break;
            case SDFTypes.TORUS:
                gl.uniform4f(locData1, sdf.origin.x, sdf.origin.y, sdf.origin.z, 0.0);
                gl.uniform4f(locData2, sdf.outer, sdf.inner, 0.0, 0.0);
                gl.uniform4f(locColor, sdf.color.r, sdf.color.g, sdf.color.b, sdf.color.a);
                break;
        }
    }
  }

  compileShader(type, source) {
    const gl = this.gl; // I don't like using this.

    const shader = gl.createShader(type);

    // Send the source to the shader object
    gl.shaderSource(shader, source);

    // Compile the shader program
    gl.compileShader(shader);

    // See if it compiled successfully
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error(
        `An error occurred compiling the shaders: ${gl.getShaderInfoLog(
          shader
        )}`
      );
      gl.deleteShader(shader);
      return null;
    }

    return shader;
  }
}

export {
  GLContext,
  SDFTypes
};
