async function loadGLB(gl, program, url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to load GLB: ${response.statusText}`);
  const buffer = await response.arrayBuffer();
  const dataView = new DataView(buffer);

  // 1. Validate GLB Header (12 bytes)
  const magic = dataView.getUint32(0, true);
  if (magic !== 0x46546C67) throw new Error("Invalid GLB file (bad magic header)");

  // 2. Read Chunks (JSON chunk = 0x4E4F534A, BIN chunk = 0x004E4942)
  let offset = 12;
  let json = null;
  let binBuffer = null;

  while (offset < buffer.byteLength) {
    const chunkLength = dataView.getUint32(offset, true);
    const chunkType = dataView.getUint32(offset + 4, true);
    const chunkData = buffer.slice(offset + 8, offset + 8 + chunkLength);

    if (chunkType === 0x4E4F534A) {
      json = JSON.parse(new TextDecoder().decode(chunkData));
    } else if (chunkType === 0x004E4942) {
      binBuffer = chunkData;
    }
    offset += 8 + chunkLength;
  }

  // Helper to extract typed array data from a glTF accessor
  function getAccessorData(accessorIndex) {
    const accessor = json.accessors[accessorIndex];
    const bufferView = json.bufferViews[accessor.bufferView];
    const byteOffset = (bufferView.byteOffset || 0) + (accessor.byteOffset || 0);

    const numComponents = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[accessor.type];
    const length = accessor.count * numComponents;

    const TypedArrayMap = {
      5120: Int8Array,
      5121: Uint8Array,
      5122: Int16Array,
      5123: Uint16Array,
      5125: Uint32Array,
      5126: Float32Array
    };

    const TypedArray = TypedArrayMap[accessor.componentType];
    return {
      data: new TypedArray(binBuffer, byteOffset, length),
      componentType: accessor.componentType,
      count: accessor.count,
      numComponents
    };
  }

  // Extract embedded textures
  const textures = [];
  if (json.images) {
    for (let i = 0; i < json.images.length; i++) {
      const imgDef = json.images[i];
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      // Fallback 1x1 white pixel while decoding
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));

      if (imgDef.bufferView !== undefined) {
        const bv = json.bufferViews[imgDef.bufferView];
        const imgBytes = new Uint8Array(binBuffer, bv.byteOffset || 0, bv.byteLength);
        const blob = new Blob([imgBytes], { type: imgDef.mimeType || "image/png" });
        const imgUrl = URL.createObjectURL(blob);

        const img = new Image();
        img.onload = () => {
          gl.bindTexture(gl.TEXTURE_2D, tex);
          // glTF UVs already have (0,0) at top-left, so do NOT flip Y
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          URL.revokeObjectURL(imgUrl);
        };
        img.src = imgUrl;
      }
      textures.push(tex);
    }
  }

  // Create a default 1x1 white texture for untextured materials
  const whiteTexture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, whiteTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));

  // Build VAOs for every mesh primitive
  const primitives = [];
  const posLoc = gl.getAttribLocation(program, "aPosition");
  const colLoc = gl.getAttribLocation(program, "aColour");
  const uvLoc  = gl.getAttribLocation(program, "aTexCoords");

  for (const mesh of json.meshes || []) {
    for (const prim of mesh.primitives) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);

      // Positions (Required)
      const posAcc = getAccessorData(prim.attributes.POSITION);
      const posVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, posVbo);
      gl.bufferData(gl.ARRAY_BUFFER, posAcc.data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 3, gl.FLOAT, false, 0, 0);

      // UVs (Optional â€” fallback to zeroes if missing)
      const uvVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, uvVbo);
      if (prim.attributes.TEXCOORD_0 !== undefined) {
        const uvAcc = getAccessorData(prim.attributes.TEXCOORD_0);
        gl.bufferData(gl.ARRAY_BUFFER, uvAcc.data, gl.STATIC_DRAW);
      } else {
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(posAcc.count * 2), gl.STATIC_DRAW);
      }
      gl.enableVertexAttribArray(uvLoc);
      gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 0, 0);

      // Material colour & texture lookup
      let baseColour = [1.0, 1.0, 1.0];
      let boundTexture = whiteTexture;
      let hasTexture = false;

      if (prim.material !== undefined && json.materials) {
        const mat = json.materials[prim.material];
        const pbr = mat.pbrMetallicRoughness;
        if (pbr) {
          if (pbr.baseColorFactor) {
            baseColour = [pbr.baseColorFactor[0], pbr.baseColorFactor[1], pbr.baseColorFactor[2]];
          }
          if (pbr.baseColorTexture !== undefined && json.textures) {
            const texInfo = json.textures[pbr.baseColorTexture.index];
            if (texInfo && textures[texInfo.source]) {
              boundTexture = textures[texInfo.source];
              hasTexture = true;
            }
          }
        }
      }

      // Vertex Colours (Use COLOR_0 if present, otherwise fill with material baseColour)
      const colVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, colVbo);
      if (prim.attributes.COLOR_0 !== undefined) {
        const colAcc = getAccessorData(prim.attributes.COLOR_0);
        gl.bufferData(gl.ARRAY_BUFFER, colAcc.data, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(colLoc);
        gl.vertexAttribPointer(colLoc, colAcc.numComponents, colAcc.componentType, true, 0, 0);
      } else {
        const colours = new Float32Array(posAcc.count * 3);
        for (let i = 0; i < posAcc.count; i++) {
          colours[i * 3 + 0] = baseColour[0];
          colours[i * 3 + 1] = baseColour[1];
          colours[i * 3 + 2] = baseColour[2];
        }
        gl.bufferData(gl.ARRAY_BUFFER, colours, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(colLoc);
        gl.vertexAttribPointer(colLoc, 3, gl.FLOAT, false, 0, 0);
      }

      // Indices (Optional â€” some GLBs use non-indexed drawArrays)
      let indexCount = 0;
      let indexType = null;
      if (prim.indices !== undefined) {
        const idxAcc = getAccessorData(prim.indices);
        const ebo = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idxAcc.data, gl.STATIC_DRAW);
        indexCount = idxAcc.count;
        indexType = idxAcc.componentType;
      }

      gl.bindVertexArray(null);

      primitives.push({
        vao,
        indexCount,
        indexType,
        vertexCount: posAcc.count,
        texture: boundTexture,
        hasTexture
      });
    }
  }

  return primitives;
}