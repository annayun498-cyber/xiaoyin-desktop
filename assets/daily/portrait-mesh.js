'use strict';

// The props layer uses the same transform and coordinates to anchor the cup to the mouth.
function createPortraitMesh({ actor, portrait, canvas, face, paintFace, eyelids, key, mix, clamp, smooth }) {
  const { sin, cos } = Math;
  // Headband is the socket for two independent articulated ear meshes.
  const earPaths = [
    'M62 -5 H460 L430 128 Q314 164 256 291 L239 291 L202 240 L159 151Z',
    'M593 -5 L632 94 L622 143 Q696 189 748 282 Q773 290 797 311 L925 154 L924 -5Z'
  ];
  let gl,
    program,
    coords,
    vertexBuffer,
    vertices = [],
    indices = [];
  const viewScale = 1080 / 1110,
    centerX = 514,
    centerY = 570;
  // Keep the hair's secondary motion inside the long locks. The garment
  // and the base of the neck follow one shared upper-body transform.
  const seam = [
    [0, 752],
    [354, 751],
    [421, 675],
    [465, 691],
    [489, 702],
    [548, 729],
    [610, 701],
    [632, 677],
    [665, 731],
    [721, 765],
    [1024, 776]
  ];
  const leftCurve = [
    [560, 344],
    [688, 366],
    [770, 374],
    [819, 400],
    [864, 394],
    [907, 364],
    [957, 317],
    [1004, 297],
    [1065, 289],
    [1110, 307],
    [1159, 346],
    [1190, 389],
    [1229, 394],
    [1282, 360]
  ];
  const leftRadius = [
    [561, 86],
    [664, 69],
    [772, 53],
    [822, 38],
    [870, 36],
    [916, 37],
    [965, 29],
    [1016, 20],
    [1070, 14],
    [1110, 17],
    [1148, 26],
    [1200, 31],
    [1250, 19]
  ];
  const rightCurve = [
    [560, 738],
    [658, 700],
    [709, 671],
    [762, 670],
    [801, 706],
    [822, 735],
    [842, 753],
    [884, 752]
  ];
  const rightRadius = [
    [567, 82],
    [680, 41],
    [714, 25],
    [766, 20],
    [791, 26],
    [829, 14],
    [863, 7]
  ];
  const outerEdge = [
    [609, 178],
    [727, 163],
    [765, 150],
    [800, 123],
    [869, 109],
    [945, 86],
    [1039, 69],
    [1120, 65],
    [1180, 55],
    [1267, 82]
  ];
  function strandWeight(x, y, points, width, low, start, end, high) {
    if (y <= low || y >= high) return 0;
    return smooth(low, start, y) * smooth(high, end, y) * smooth(key(y, width), 0, Math.abs(x - key(y, points)));
  }
  function addGrid(x0, x1, y0, y1, step, layer) {
    let start = vertices.length,
      nx = Math.ceil((x1 - x0) / step),
      ny = Math.ceil((y1 - y0) / step);
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        let x = mix(x0, x1, i / nx),
          y = mix(y0, y1, j / ny);
        let id = start + j * (nx + 1) + i,
          side = x < 516 ? -1 : 1,
          d = Math.abs(x - 520);
        if (j * i) indices.push(id - nx - 2, id - nx - 1, id, id, id - 1, id - nx - 2);
        let neckD = Math.abs(x - 550),
          cut = key(x, seam),
          jawline = 662 - 0.48 * neckD;
        let head = 1 - smooth(mix(jawline, 534, smooth(75, 220, neckD)), cut, y);
        let lockL = strandWeight(x, y, leftCurve, leftRadius, 575, 742, 1132, 1261);
        let lockR = strandWeight(x, y, rightCurve, rightRadius, 551, 702, 786, 856);
        let face = smooth(292, 440, x) * smooth(765, 649, x) * smooth(198, 438, y) * smooth(696, 623, y);
        let ribbon = smooth(220, 316, d) * smooth(420, 620, y) * smooth(669, 597, y);
        let ear =
          layer === 1
            ? smooth(315, 107, y + 0.54 * (x - 226))
            : layer === 2
              ? smooth(318, 98, y - 0.88 * (x - 791))
              : 0;
        let rim = Math.min(x, 1024 - x),
          limit = key(y, outerEdge);
        let back = smooth(limit, limit - 73, rim) * smooth(502, 722, y) * smooth(1324, 978, y);
        let bang = smooth(168, 335, y) * smooth(505, 420, y) * smooth(153, 78, Math.abs(x - 527));
        let brow = smooth(359, 388, y) * smooth(448, 408, y) * smooth(159, 119, d);
        let eye =
          smooth(470, 499, y) * smooth(541, 513, y) * smooth(375, 405, x) * smooth(512, 477, x) +
          smooth(445, 483, y) * smooth(519, 495, y) * smooth(567, 590, x) * smooth(691, 660, x);
        let jaw = smooth(568, 658, y) * smooth(710, 677, y) * smooth(109, 50, Math.abs(x - 556));
        let ahoge = smooth(117, 59, y) * smooth(439, 483, x) * smooth(651, 607, x);
        // Measure position along each brow from temple to bridge of nose.
        const towards = x < 530 ? (x - 380) / 103 : (676 - x) / 98;
        const span = smooth(-0.23, 0.16, towards) * smooth(1.25, 0.985, towards);
        const arc = x < 530 ? 422 - 42 * towards + 16 * towards * towards : 400 - 48 * towards + 38 * towards * towards;
        const browZone = span * smooth(arc - 69, arc - 9, y) * smooth(arc + 68, arc + 4, y);
        const tilt = browZone * (clamp(towards) * 2 - 1);
        const mid = x < 530 ? 495 - (x - 445) * 0.16 : 477 + (x - 621) * 0.061;
        const orbit = span * smooth(mid - 74, mid - 29, y) * smooth(mid + 61, mid + 19, y);
        const upper = orbit * smooth(15, -22, y - mid),
          lower = orbit * smooth(-6, 18, y - mid);
        const cant = (clamp(towards) * 2 - 1) * orbit;
        const cheek =
          (x < 531 ? -1 : 1) * smooth(68, 8, Math.abs(x - (x < 531 ? 410 : 673))) * smooth(73, 10, Math.abs(y - 555));
        // Push out the lower cheek, outside the orbit. Keep the eye contour intact.
        const cheekAir =
          side *
          smooth(88, 9, Math.abs(x - (side < 0 ? 436 : 661))) *
          smooth(74, 8, Math.abs(y - (side < 0 ? 583 : 567)));
        const lidEdge = orbit * smooth(0.35, 1.01, towards) * smooth(7, -19, y - mid);
        vertices.push({
          x,
          y,
          layer,
          side,
          d,
          cheekAir,
          lidEdge,
          browZone,
          tilt,
          upper,
          lower,
          cant,
          cheek,
          head,
          lockL,
          lockR,
          face,
          ribbon,
          ear,
          back,
          bang,
          brow,
          eye,
          jaw,
          ahoge
        });
      }
  }
  function transform(vertex, pose, cosAngle, sinAngle) {
    let { x, y, head, side } = vertex;
    let X = x,
      Y = y;
    if (vertex.layer) {
      let left = vertex.layer === 1;
      // Let the ear tip flick without lifting the root from the headphone band.
      const root = left ? smooth(323, 418, x) * smooth(52, 106, y) : smooth(709, 640, x) * smooth(76, 127, y);
      const dr = (left ? pose.exL : pose.exR) * vertex.ear * (1 - root * clamp(pose.em.a * 1.18)),
        cosEar = cos(dr),
        sinEar = sin(dr);
      let a = left ? 305 : 736,
        b = 212,
        dx = x - a,
        dy = y - b;
      X = a + cosEar * dx - sinEar * dy;
      Y = b + sinEar * dx + cosEar * dy;
    }
    const t = pose.time,
      strength = pose.strength;
    // One rotation and translation for the shoulders, collar, cuffs and bow.
    const trunkSin = sin(strength * pose.roll),
      trunkCos = cos(strength * pose.roll) - 1;
    const bx = strength * pose.shiftX + (X - 528) * trunkCos - (Y - 1282) * trunkSin;
    const by = strength * pose.shiftY + (X - 528) * trunkSin + (Y - 1282) * trunkCos;
    // Hold the head's original keyed rotation, pitch and facial timing.
    // Transfer waist motion at the spine, not independently per facial point.
    const neckX = strength * pose.shiftX + 589 * trunkSin;
    const neckY = strength * pose.shiftY - 589 * trunkCos;
    const px = X - 532,
      py = Y - 489;
    const hx = px * (cosAngle - 1) - py * sinAngle + pose.yaw * 7 + neckX;
    const hy = px * sinAngle + py * (cosAngle - 1) + pose.pitch * 13 - pose.nod * 0.8 + neckY * 0.79;
    X += mix(bx, hx, head);
    Y += mix(by, hy, head);
    X += (18 * pose.yaw - 2 * pose.pitch) * vertex.face - pose.yaw * 4 * vertex.brow;
    Y += vertex.face * (pose.pitch * 9 + 2.7 * pose.happy) - vertex.eye * (pose.happy * 3.6 - pose.spark * 2.4);
    if (pose.lowerLid && vertex.layer === 0) Y += pose.lowerLid * (11.2 * vertex.upper + 0.63 * vertex.lower);
    Y += vertex.brow * (pose.brow + (x > 520 ? -3 : 2.2) * pose.puzzle) + vertex.jaw * (5 * pose.open);
    if (vertex.layer === 0 && pose.em && pose.em.feel > 0.00001 && y > 291 && y < 642) {
      const { a, s, h, j, w, huff, feel } = pose.em;
      Y += vertex.tilt * pose.browTilt + (vertex.browZone - vertex.brow) * pose.brow * feel;
      Y +=
        vertex.upper * ((1.8 + 1.4 * huff) * a + 3 * s + 5 * h + 2.1 * j - 6.9 * w) +
        vertex.lower * (-0.85 * a - 1.9 * h - 4.5 * j + 2.3 * w);
      Y += vertex.cant * (2.85 * a - 6.9 * s - 2 * h);
      Y += vertex.lidEdge * a * 4.1;
      X += vertex.cheek * (s * 1.7) + vertex.cheekAir * pose.em.pout * (side < 0 ? 12.5 : 14.3);
      Y -= Math.abs(vertex.cheekAir) * pose.em.pout * 1.25;
    }
    X -= vertex.jaw * pose.open * clamp((x - 552) / 52, -1, 1) * 1.05;
    X += vertex.bang * (pose.flutter * 23 - 12 * pose.angle + sin(t * 3.25) * 0.9 - 3 * pose.swing);
    X += vertex.ahoge * (pose.flutter * 57 - 35 * pose.angle + sin(t * 3.345) * 4.3 - 8 * pose.swing);
    Y += vertex.ahoge * (sin(t * 4.9) * 3.1 - pose.pitch * 5);
    const pend = sin(t * 3.25 + side * 0.97 - y * 0.0051);
    const flow = pose.flutter * 23 + pend * 1.3 - 16 * pose.angle - 4.7 * pose.swing;
    X += (vertex.lockL + 0.72 * vertex.lockR) * flow + vertex.back * (flow * 1.26 + pend);
    Y += vertex.back * (-1.5 * pend + side * pose.angle * 22);
    X += vertex.ribbon * (pose.flutter * 70 + pend * 4 - 18 * pose.angle - 6 * pose.swing);
    Y += vertex.ribbon * (-2.7 * side * pend);
    // A small perspective change on the head as she leans in.
    const depth = 0.33 * (pose.zoom - 1) * head;
    X += (x - 530) * depth;
    Y += (y - 620) * depth;
    return [(X - centerX) * viewScale + 540, (Y - centerY) * viewScale + 675];
  }
  function shader(type, source) {
    let s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program, s);
  }
  function setTex(unit, uniform, img) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (let t of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, t, gl.LINEAR);
    for (let t of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, t, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.uniform1i(gl.getUniformLocation(program, uniform), unit);
  }
  function init() {
    gl = actor.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      antialias: false
    });
    if (!gl) throw Error('请在浏览器中打开图形加速以启用 WebGL 2');
    program = gl.createProgram();
    shader(
      gl.VERTEX_SHADER,
      '#version 300 es\nlayout(location=0) in vec2 xy; layout(location=1) in vec3 uv;out vec3 v;void main(){v=uv;gl_Position=vec4(xy/vec2(540.,-675.)+vec2(-1,1),0,1);}'
    );
    shader(
      gl.FRAGMENT_SHADER,
      '#version 300 es\nprecision highp float;in vec3 v;uniform sampler2D hair,ears,moving;out vec4 frag;void main(){vec2 u=v.xy/vec2(1024.,1536.); vec2 f=(v.xy-vec2(338.,341.))/vec2(384.,320.);vec4 a=texture(hair,u);if(v.z>.5)a=texture(ears,u);else if(f.x>.01&&f.x<.99&&f.y>.01&&f.y<.99) a=texture(moving,f);float k=clamp((a.a-.034)*1.09,0.,1.);frag=a*(k/max(a.a,.0001));}'
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    addGrid(116, 490, 0, 331, 5, 1);
    addGrid(538, 944, 0, 344, 5, 2);
    addGrid(0, 1024, 0, 1536, 7, 0);
    coords = new Float32Array(vertices.length * 5);
    vertices.forEach((v, i) => coords.set([v.x, v.y, v.layer], i * 5 + 2));
    vertexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, coords, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 20, 8);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices), gl.STATIC_DRAW);
    let front = canvas(1024, 1536),
      rear = canvas(1024, 1536),
      frontCtx = front.getContext('2d'),
      rearCtx = rear.getContext('2d');
    frontCtx.drawImage(portrait, 0, 0);
    frontCtx.globalCompositeOperation = 'destination-out';
    rearCtx.drawImage(portrait, 0, 0);
    rearCtx.globalCompositeOperation = 'destination-in';
    let path = new Path2D(earPaths.join(' '));
    frontCtx.fill(path);
    rearCtx.fill(path);
    rearCtx.globalCompositeOperation = 'destination-over';
    rearCtx.save();
    rearCtx.lineWidth = 13;
    rearCtx.strokeStyle = '#a25440';
    rearCtx.clip(
      new Path2D(
        'M240 275 Q312 138 431 111 L432 139 Q318 175 255 300Z M630 133 Q738 199 769 285 L751 298 Q706 194 610 150Z'
      )
    );
    rearCtx.stroke(new Path2D('M255 291 Q314 164 423 131 M630 149 Q699 192 748 282'));
    rearCtx.restore();
    setTex(0, 'hair', front);
    setTex(1, 'ears', rear);
    setTex(2, 'moving', face);
    eyelids.init(gl, program);
  }
  function paint(pose) {
    paintFace(pose);
    gl.activeTexture(gl.TEXTURE2);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, face);
    eyelids.composite(pose);
    let a = cos(pose.angle),
      b = sin(pose.angle);
    for (let i = 0; i < vertices.length; i++) {
      let [x, y] = transform(vertices[i], pose, a, b);
      coords[5 * i] = x;
      coords[5 * i + 1] = y;
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, coords);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
  }

  return { init, paint, vertices, transform, viewScale, centerX, centerY };
}
