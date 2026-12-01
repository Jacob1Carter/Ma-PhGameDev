// Define vertex shader
const vertexShader = 
`#version 300 es
precision mediump float;

in vec3 aPosition;
in vec3 aColour;
in vec2 aTexCoords;
in vec3 aNormal;

out vec3 vColour;
out vec2 vTexCoords;
out vec3 vNormal;
out vec3 vPosition;

uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProjection;

void main() {
    gl_Position = uProjection * uView * uModel * vec4(aPosition, 1.0);

    // Output vertex colour
    vColour = aColour;

    // Output texture coordinates
    vTexCoords = aTexCoords;

    // Output world space normal vectors
    vNormal = normalize(mat3(transpose(inverse(uModel))) * aNormal);

    // Output world space vertex position
    vPosition = vec3(uModel * vec4(aPosition, 1.0));
}`;

// Define fragment shader
const fragmentShader = 
`#version 300 es
precision mediump float;

in vec3 vColour;
in vec2 vTexCoords;
in vec3 vNormal;
in vec3 vPosition;

out vec4 fragColour;

uniform sampler2D uTexture;
uniform float uKa;
uniform vec3 uLightPosition;
uniform vec3 uLightColour;

uniform float uKd;

void main() {
    // Object color
    vec4 objectColour = texture(uTexture, vTexCoords);

    // Ambient light
    vec3 ambient = uKa * objectColour.rgb;

    // Diffuse light
    vec3 N = normalize(vNormal);
    vec3 L = normalize(uLightPosition - vPosition);
    float diff = max(dot(N, L), 0.0);
    vec3 diffuse = uKd * diff * uLightColour * objectColour.rgb;

    // Fragment colour
    fragColour = vec4(diffuse, objectColour.a);
}`;


//Setup WebGL
const canvas = document.getElementById("canvasId");
const gl = initWebGL(canvas);

// Create WebGL program 
const program = createProgram(gl, vertexShader, fragmentShader);

// Set the shader program
gl.useProgram(program);

// Load the GLB model
let modelPrimitives = [];
loadGLB(gl, program, "assets/Bush03.glb").then(primitives => {
  modelPrimitives = primitives;
});

// Define cube vertices
const vertices = new Float32Array([
  // x y   z     R  G  B     u  v     nx  ny  nz                  + ------ +
  // front                                                       /|       /|
  -1, -1,  1,    0, 0, 0,    0, 0,    0,  0,  1,  //   y        / |      / |
   1, -1,  1,    0, 0, 0,    1, 0,    0,  0,  1,  //   |       + ------ +  |
   1,  1,  1,    0, 0, 0,    1, 1,    0,  0,  1,  //   +-- x   |  + ----|- +
  -1, -1,  1,    0, 0, 0,    0, 0,    0,  0,  1,  //  /        | /      | /
   1,  1,  1,    0, 0, 0,    1, 1,    0,  0,  1,  // z         |/       |/
  -1,  1,  1,    0, 0, 0,    0, 1,    0,  0,  1,  //           + ------ +
  // right
   1, -1,  1,    0, 0, 0,    0, 0,    1,  0,  0,
   1, -1, -1,    0, 0, 0,    1, 0,    1,  0,  0,
   1,  1, -1,    0, 0, 0,    1, 1,    1,  0,  0,
   1, -1,  1,    0, 0, 0,    0, 0,    1,  0,  0,
   1,  1, -1,    0, 0, 0,    1, 1,    1,  0,  0,
   1,  1,  1,    0, 0, 0,    0, 1,    1,  0,  0,
  // back
   1, -1, -1,    0, 0, 0,    0, 0,    0,  0, -1,
  -1, -1, -1,    0, 0, 0,    1, 0,    0,  0, -1,
  -1,  1, -1,    0, 0, 0,    1, 1,    0,  0, -1,
   1, -1, -1,    0, 0, 0,    0, 0,    0,  0, -1,
  -1,  1, -1,    0, 0, 0,    1, 1,    0,  0, -1,
   1,  1, -1,    0, 0, 0,    0, 1,    0,  0, -1,
  // left
  -1, -1, -1,    0, 0, 0,    0, 0,   -1,  0,  0,
  -1, -1,  1,    0, 0, 0,    1, 0,   -1,  0,  0,
  -1,  1,  1,    0, 0, 0,    1, 1,   -1,  0,  0,
  -1, -1, -1,    0, 0, 0,    0, 0,   -1,  0,  0,
  -1,  1,  1,    0, 0, 0,    1, 1,   -1,  0,  0,
  -1,  1, -1,    0, 0, 0,    0, 1,   -1,  0,  0,
  // bottom
  -1, -1, -1,    0, 0, 0,    0, 0,    0, -1,  0,
   1, -1, -1,    0, 0, 0,    1, 0,    0, -1,  0,
   1, -1,  1,    0, 0, 0,    1, 1,    0, -1,  0,
  -1, -1, -1,    0, 0, 0,    0, 0,    0, -1,  0,
   1, -1,  1,    0, 0, 0,    1, 1,    0, -1,  0,
  -1, -1,  1,    0, 0, 0,    0, 1,    0, -1,  0,
  // top
  -1,  1,  1,    0, 0, 0,    0, 0,    0,  1,  0,
   1,  1,  1,    0, 0, 0,    1, 0,    0,  1,  0,
   1,  1, -1,    0, 0, 0,    1, 1,    0,  1,  0,
  -1,  1,  1,    0, 0, 0,    0, 0,    0,  1,  0,
   1,  1, -1,    0, 0, 0,    1, 1,    0,  1,  0,
  -1,  1, -1,    0, 0, 0,    0, 1,    0,  1,  0,
]);

// Define cube indices
const indices = new Uint16Array([
    0,  1,  2,  3,  4,  5,  // front
    6,  7,  8,  9, 10, 11,  // right
    12, 13, 14, 15, 16, 17,  // back
    18, 19, 20, 21, 22, 23,  // left
    24, 25, 26, 27, 28, 29,  // bottom
    30, 31, 32, 33, 34, 35   // top
]);

// Define cube positions (5x5 grid of cubes)
const cubes = [];
for (let i = 0; i < 5; i++) {
  for (let j = 0; j < 5; j++) {
      cubes.push({
        position  : [3 * i, 0, -3 * j],
        kd        : 0.7,
      });
  }
}
const numCubes = cubes.length;

// Create Mesh
const cubeMesh = createMesh(gl, program, vertices, indices);

// Load texture
const texture = loadTexture(gl, "assets/crate.png");

// --- CORE LOOP FUNCTIONS ---
let lastTimestamp = 0;
function processInput(dt) 
{
    const {dx, dy} = input.consumeMouseDelta();
    camera.rotate(dx, dy);

    let forward = 0;
    let right = 0;

    if (input.isDown("w")) forward -= 1;
    if (input.isDown("a")) right -= 1;
    if (input.isDown("s")) forward += 1;
    if (input.isDown("d")) right += 1;

    camera.move(forward, right, dt);
    camera.update()
}

function update(timestamp)
{
    
}

// camera
const camera = new Camera();
camera.eye = [6, 2, 5];

// inputs
const input = new Input(canvas);
const light = new Light();
light.position = [6, 2, 0];

// Render function
function render(timestamp) {

    // Manual init call, no timing yet
    if (timestamp == null) {
        requestAnimationFrame(render);
        return;
    }

    // Clear frame buffers
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Set the shader program
    gl.useProgram(program);

    // Calculate the view matrix
    const view = camera.getViewMatrix();

    //Calculate projecton matrix
    //const projection = camera.getOrthographicMatrix(-2, 2, -2, 2, 0, 100); // ? Same as the tutorial, but is broken
    //const projection = camera.getOrthographicMatrix(-2, 2, -2, 2, -0.6, 100); // ? Changing the near fixes it, but not sure why it wasn't working already
    const projection = camera.getPerspectiveMatrix();
    
    gl.uniformMatrix4fv(gl.getUniformLocation(program, "uView"), false, view.m);
    gl.uniformMatrix4fv(gl.getUniformLocation(program, "uProjection"), false, projection.m);

    light.toShader(gl, program);

    // Bind texture
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(gl.getUniformLocation(program, "uTexture"), 0);

    const modelLocation = gl.getUniformLocation(program, "uModel");
    const textureLocation = gl.getUniformLocation(program, "uTexture");


    /*
    for (const prim of modelPrimitives) {
        // Put the GLB 5 units in front of the camera.
        const model = new Mat4().translate([0, 0, -5]);
        gl.uniformMatrix4fv(modelLocation, false, model.m);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, prim.texture);
        gl.uniform1i(textureLocation, 0);

        gl.bindVertexArray(prim.vao);

        if (prim.indexCount > 0) {
            gl.drawElements(gl.TRIANGLES, prim.indexCount, prim.indexType, 0);
        } else {
            gl.drawArrays(gl.TRIANGLES, 0, prim.vertexCount);
        }
    }*/

    // Draw the cubes
    for (let i=0; i<numCubes; i++) {
        // Calculate the model matrix
        const rotationsPerSecond = 1/3
        const angle = rotationsPerSecond * timestamp * 2 * Math.PI * 0.001;
        const model = new Mat4()
            .translate(cubes[i].position)
            .rotate([1, 1, 1], angle)
            .scale([0.5, 0.5, 0.5]);
        
        // Send the model matrix to the shaders
        gl.uniformMatrix4fv(gl.getUniformLocation(program, "uModel"), false, model.m);

        // Send object light properties to the shader
        gl.uniform1f(gl.getUniformLocation(program, "uKd"), cubes[i].kd);

        gl.bindVertexArray(cubeMesh);
        gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    }//
}

// --- MAIN LOOP ---
function gameLoop(timestamp) {
    if (lastTimestamp === 0) {
        lastTimestamp = timestamp;
    }

    const dt = (timestamp - lastTimestamp) * 0.001;
    lastTimestamp = timestamp

    processInput(dt);
    update(timestamp);
    render(timestamp);
    requestAnimationFrame(gameLoop);
}


// --- EXECUTION ---
requestAnimationFrame(gameLoop);