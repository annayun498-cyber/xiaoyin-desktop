'use strict';
// The face texture must be bound to unit 2 before init. Profiles stay local to this portrait.
function createEyelidRig({ portrait, canvas, clamp, mix, smooth, fill, line, glow, grad, dot }) {
  const { min, max, exp, sin } = Math;
  function blinkAt(time, peak, hold = 0.02, speed = 1) {
    return smooth(peak - 0.098 * speed, peak, time) * (1 - smooth(peak + hold, peak + hold + 0.135 * speed, time));
  }

  const eyes = [
    {
      x: 395,
      y: 504,
      ang: -0.185,
      s: 1,
      w: 97,
      ix: 52,
      iy: 0,
      mask: 'M396 504 C419 473 446 456 490 485 Q493 506 472 511 C454 514 431 524 418 520 Q403 517 396 504Z',
      iris: 'M417 492 C416 478 427 468 441 469 C468 463 478 486 475 502 C473 511 465 512 452 515 C435 519 417 509 417 492Z',
      skin: 'M380 498 Q378 483 399 469 Q420 449 446 452 Q456 454 463 462 Q473 469 484 475 L500 484 L495 530 Q465 536 419 543 Q400 541 388 518Z',
      hue: ['#f8b196', '#ffd0b7', '#ffccaf', '#ffb298']
    },
    {
      x: 672,
      y: 473,
      ang: -0.024,
      s: -1,
      w: 86,
      ix: 49,
      iy: 4,
      mask: 'M670 473 C649 452 615 440 587 476 L589 491 Q595 502 614 500 Q663 507 670 473Z',
      iris: 'M596 480 C596 462 606 452 620 452 C640 452 651 461 651 477 C651 492 642 501 627 500 C608 500 596 494 596 480Z',
      skin: 'M578 475 Q608 425 635 433 Q653 433 672 446 Q681 454 686 463 L684 480 Q676 515 642 521 Q604 520 580 506Z',
      hue: ['#ffb79b', '#ffceae', '#ffbba1', '#f59a89']
    }
  ];
  function eyeLocal(ctx, eye) {
    ctx.translate(eye.x, eye.y);
    ctx.rotate(eye.ang);
    ctx.scale(eye.s, 1);
  }

  // Measured in the 1024 x 1536 illustration. Each profile follows the painted
  // lash root, the lower waterline and the border between fringe and eyelid.
  // Sample the original strand colours once. No contour is switched at blink time.
  const lidProfiles = [
    {
      box: [364, 444, 132, 88],
      outer: 395,
      inner: 490,
      top: [
        [364, 508],
        [379, 507],
        [389, 507],
        [395, 504],
        [400, 499],
        [408, 490],
        [418, 481],
        [427, 476],
        [436, 473],
        [446, 471.7],
        [455, 472],
        [465, 473.7],
        [475, 477.2],
        [484, 481.3],
        [491, 485.1],
        [496, 487]
      ],
      lower: [
        [395, 504],
        [400, 511.5],
        [408, 517.5],
        [419, 521],
        [429, 521.5],
        [443, 520.1],
        [456, 516.7],
        [470, 513.2],
        [478, 510],
        [484, 502],
        [490, 485.1]
      ],
      limit: [
        [364, 503],
        [376, 497],
        [382, 484],
        [390, 480],
        [393, 473],
        [400, 472],
        [407, 469],
        [416, 463],
        [422, 460],
        [431, 457],
        [433, 451.8],
        [438, 456],
        [444, 455],
        [451, 456.3],
        [460, 459],
        [469, 461],
        [478, 465],
        [484, 471],
        [491, 481],
        [496, 484]
      ],
      outerY: 509,
      innerY: 493,
      arc: 11,
      skin: [
        [364, 158, 72, 49],
        [379, 164, 78, 50],
        [388, 232, 143, 111],
        [399, 252, 165, 132],
        [416, 255, 183, 149],
        [443, 255, 196, 165],
        [471, 255, 198, 170],
        [495, 252, 199, 177]
      ]
    },
    {
      box: [580, 428, 124, 85],
      outer: 672,
      inner: 586,
      top: [
        [580, 480],
        [585, 477.8],
        [591, 472.5],
        [597, 467],
        [605, 461.1],
        [612, 457.5],
        [623, 454.4],
        [633, 454.1],
        [643, 455.4],
        [654, 459],
        [663, 464.7],
        [672, 473.4],
        [678, 474],
        [689, 472.6],
        [704, 469.6]
      ],
      lower: [
        [586, 477],
        [590, 488],
        [599, 496.7],
        [606, 500.2],
        [624, 501.2],
        [637, 501.4],
        [648, 499],
        [659, 493.5],
        [667, 486],
        [672, 473.4]
      ],
      limit: [
        [580, 469],
        [586, 461],
        [592, 455],
        [601, 450],
        [609, 445],
        [620, 439],
        [630, 438],
        [637, 438.5],
        [645, 438],
        [654, 435],
        [658, 439],
        [663, 444],
        [671, 448],
        [682, 448],
        [688, 455],
        [694, 464],
        [704, 467]
      ],
      outerY: 480,
      innerY: 485,
      arc: 10.5,
      skin: [
        [580, 255, 206, 178],
        [594, 255, 201, 174],
        [614, 255, 191, 158],
        [642, 255, 184, 151],
        [662, 252, 169, 133],
        [674, 241, 144, 113],
        [684, 196, 99, 63],
        [704, 178, 82, 52]
      ]
    }
  ];
  function lidProfileAt(points, x, channel = 1) {
    let i = 0;
    while (i < points.length - 2 && x > points[i + 1][0]) i++;
    const a = points[i],
      b = points[i + 1],
      m = points[max(i - 1, 0)],
      n = points[min(i + 2, points.length - 1)];
    const w = b[0] - a[0],
      u = clamp((x - a[0]) / w),
      v = 1 - u;
    return (
      mix(a[channel], b[channel], u * u * (3 - 2 * u)) +
      u * v * w * ((v * (b[channel] - m[channel])) / (b[0] - m[0]) - (u * (n[channel] - a[channel])) / (n[0] - a[0]))
    );
  }
  // The bangs stay in front of the fold. Continue only their occluded tips,
  // never lift the hair with a moving lash.
  function flyaways(ctx, left) {
    if (left) {
      fill(ctx, 'M390 453 Q393 467 413 475 Q401 468 397 458 Z', '#b14d31bd');
      fill(ctx, 'M399 452 Q400 469 417 471 Q407 469 403 458Z', '#c86548a8');
      line(ctx, 'M395 458 Q397 469 410 474 M402 457 Q405 468 419 470', '#85332267', 0.89);
      line(ctx, 'M409 457 Q412 463 421 466 M422 456 Q424 463 429 465', '#a34c2f33', 0.91);
      fill(ctx, 'M434 453 Q440 465 453 466 Q444 462 437 453Z', '#c3593670');
      line(ctx, 'M440 454 Q445 463 451 464 M449 455 Q455 464 470 464 M472 451 Q469 463 457 468', '#943f2547', 0.94);
      line(ctx, 'M382 481 Q382 505 405 532 M378 491 Q377 510 392 523', '#7e321f82', 1);
    } else {
      line(ctx, 'M623 435 Q623 444 615 449 M634 434 Q634 440 626 448', '#ab412947', 0.9);
      fill(ctx, 'M657 430 Q651 448 638 451 Q651 448 661 436Z', '#bc513278');
      fill(ctx, 'M659 433 Q659 445 665 451 Q663 444 664 436Z', '#9c482b80');
      line(ctx, 'M656 433 Q651 448 640 451 M661 437 Q654 449 646 451 M659 435 Q660 448 670 454', '#8c3a2454', 1);
      line(ctx, 'M686 451 Q693 467 679 500 M690 450 Q695 476 686 489', '#8c3623ac', 0.98);
    }
  }
  function prepareLashes(eye, profile) {
    const [X, Y, W, H] = profile.box,
      S = 2,
      w = W * S,
      h = H * S;
    const surface = canvas(w, h),
      ctx = surface.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(portrait, X, Y, W, H, 0, 0, w, h);
    const original = ctx.getImageData(0, 0, w, h).data;
    const left = eye.s > 0;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.setTransform(S, 0, 0, S, -X * S, -Y * S);
    ctx.filter = 'blur(0.72px)';
    flyaways(ctx, left);
    ctx.restore();
    const hair = ctx.getImageData(0, 0, w, h).data;
    const cols = [];
    for (let i = 0; i < w; i++) {
      const x = X + (i + 0.5) / S,
        u = (x - profile.outer) / (profile.inner - profile.outer),
        a = clamp(u);
      const top = lidProfileAt(profile.top, x),
        lo = lidProfileAt(profile.lower, x);
      const bottom = u > 0 && u < 1 ? max(top, lo) : top;
      const limit = lidProfileAt(profile.limit, x);
      const shape = 4 * a * (1 - a),
        sides = smooth(-0.24, 0.08, u) * smooth(1.065, 0.945, u);
      const cheek = smooth(-0.1, 0.09, u) * smooth(1.03, 0.8, u);
      const skin = [1, 2, 3].map(channel => lidProfileAt(profile.skin, x, channel));
      // Keep strands crossing the forehead in the still layer. Isolate
      // only the pigment of the upper fringe and the lower lashes.
      const ink = new Float32Array(h * 4),
        cover = new Float32Array(h * 4);
      const fadeX = smooth(X, X + 9, x) * smooth(X + W, X + W - 8, x);
      for (let j = 0; j < h; j++) {
        const y = Y + (j + 0.5) / S,
          b = j * 4,
          z = 4 * (j * w + i);
        const r = original[z],
          g = original[z + 1],
          blue = original[z + 2];
        const shade = smooth(skin[0] - 7, skin[0] - 86, r);
        const upper = smooth(limit - 1, limit + 1.6, y) * smooth(top + 1.25, top - 0.26, y);
        const lower = smooth(bottom - 1.4, bottom + 0.67, y) * smooth(bottom + 8, bottom + 2, y) * cheek;
        ink[b] = r;
        ink[b + 1] = g;
        ink[b + 2] = blue;
        ink[b + 3] = max(upper * max(shade, 0.96 * smooth(top - 7, top - 2, y)), lower * shade);
        const base = left ? 520 - 0.09 * (x - 425) : 500 + 0.02 * (x - 624);
        const warm = smooth(base - 27, base + 5, y) * smooth(-0.2, 0.1, u);
        const hot = exp(-(((y - base + 4) / 12) ** 2)) * cheek;
        const fold = exp(-(((y - top + 4) / 10) ** 2)) * sides;
        const shine = exp(-(((y - top - 12) / 12) ** 2)) * shape;
        const near = smooth(0.44, 1, u);
        const grain = (sin(x * 2.5 + y * 4.9) + sin(x * 4.61 - y * 3.8)) * 0.91;
        cover[b] = mix(skin[0] - fold * 1.8, 251, warm) + grain;
        cover[b + 1] = mix(skin[1] - fold * 16 + shine * 6, 165 + near * 18, warm) - hot * 6 + grain;
        cover[b + 2] = mix(skin[2] - fold * 13 + shine * 5, 137 + near * 18, warm) - hot * 4 + grain;
        for (let z0 = 0; z0 < 3; z0++) cover[b + z0] = mix(cover[b + z0], hair[z + z0], hair[z + 3] / 255);
        const topMask = smooth(limit - 3, limit + 2.2, y);
        const tail = smooth(-0.13, 0.032, u) * smooth(0.43, 0.19, u);
        const floor = mix(bottom, base, tail);
        const end = smooth(floor + 11, floor + 5, y);
        cover[b + 3] = fadeX * topMask * end;
      }
      const corner = mix(profile.outerY, profile.innerY, a);
      const close = corner + shape * profile.arc - 3.8 * smooth(0.07, -0.2, u) + 2.3 * smooth(0.96, 1.12, u);
      cols.push({ top, bottom, ink, cover, shape, sides, cheek, close, u });
    }
    return { surface, ctx, w, h, X, Y, W, H, S, cols, edges: new Float32Array(w), frame: ctx.createImageData(w, h) };
  }
  // A few tapered tips rotate outwards with the closing lashes. Their
  // roots are sampled from the deforming edge instead of the neutral pose.
  function flutterTips(ctx, eye, blink, edges) {
    const sign = eye.s,
      corner = sign > 0 ? 395 : 672;
    ctx.save();
    ctx.translate(corner, 0);
    ctx.scale(sign, 1);
    ctx.globalAlpha = 0.83 * smooth(0.06, 0.73, blink);
    for (const [x, w, l, h] of [
      [2.1, 3.9, 10.3, 6.9],
      [7, 3.1, 8.2, 8.8],
      [13.3, 2.7, 5.8, 7.6],
      [21.6, 1.9, 4.6, 6.2]
    ]) {
      let root = edges[Math.round((corner + x * sign - eye.fringe.X) * 2)] - 2;
      const tip = root - h + 1.17 * (1 - blink);
      ctx.beginPath();
      ctx.moveTo(x + w, root);
      ctx.quadraticCurveTo(x - l * 0.69, root - 1, x - l, tip);
      ctx.quadraticCurveTo(x - l * 0.26, root - 2, x + w, root - 2.1);
      ctx.closePath();
      ctx.fillStyle = x > 10 ? '#732713' : '#571f13';
      ctx.fill();
    }
    ctx.restore();
  }
  // Use the existing WebGL2 context to composite at the original face texture resolution.
  // If the extra pass is unavailable, blinkLayer below still has the full Canvas2D path.
  let lidPass = null;
  function createLidPass(gl, program) {
    const faceTexture = gl.getParameter(gl.TEXTURE_BINDING_2D);
    const fbo = gl.createFramebuffer(),
      prog = gl.createProgram(),
      maps = gl.createTexture(),
      topTex = gl.createTexture();
    function compile(type, src) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const msg = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw Error(msg);
      }
      gl.attachShader(prog, shader);
      gl.deleteShader(shader);
    }
    try {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, faceTexture, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
        throw Error('Face framebuffer unavailable');
      compile(
        gl.VERTEX_SHADER,
        `#version 300 es
  void main(){
   vec2 uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
   gl_Position=vec4(uv*2.0-1.0,0.0,1.0);
  }`
      );
      compile(
        gl.FRAGMENT_SHADER,
        `#version 300 es
  precision highp float;
  precision highp int;
  uniform highp sampler2D profiles;
  uniform sampler2D details;
  uniform vec3 pose;
  uniform ivec2 base;
  uniform ivec4 boxL,boxR;
  out vec4 color;
  float ramp(float a,float b,float x){
   float t=clamp((x-a)/(b-a),0.,1.);
   return t*t*(3.-2.*t);
  }
  vec4 lid(ivec2 pos,ivec4 rect,int shift,float blink){
   ivec2 local=pos-rect.xy;
   if(blink<=.0001||any(lessThan(local,ivec2(0)))||any(greaterThanEqual(local,rect.zw)))return vec4(0.);
   int i=local.x+shift;
   vec4 cover=texelFetch(profiles,ivec2(i,2+rect.w+local.y),0);
   if(cover.a<=0.)return vec4(0.);
   vec4 p=texelFetch(profiles,ivec2(i,0),0),s=texelFetch(profiles,ivec2(i,1),0);
   float hi=p.x,lo=p.y,shape=p.z,sides=p.w,cheek=s.x,nearY=s.y,u=s.z;
   float smile=pose.z;
   float contact=nearY+shape*(2.4-smile*28.)-(1.3+smile)*(1.-clamp(u,0.,1.));
   float shut=mix(hi,contact,blink),rise=mix(lo,contact,blink*(.17+.83*blink));
   float y=341.+(float(pos.y)+.5)*.5;
   float under=y-shut,above=max(shut,rise)-y;
   float lift=ramp(0.,4.2,abs(shut-hi)+blink*4.);
   float lowLift=ramp(0.,3.3,abs(rise-lo)+blink*3.);
   float cap=ramp(1.,-.35,under),baseSkin=ramp(.8,-.44,above);
   float skin=min(1.,cap*lift+baseSkin*lowLift);
   float shadow=ramp(7.,0.,under)*ramp(-2.,0.,under)*lift*.36*(1.-baseSkin)*sides;
   if(skin+shadow<=0.)return vec4(0.);
   float thick=1.-blink*(mix(.66,.53,ramp(.10,.47,u))+.074*ramp(.7,.94,u));
   bool upper=under<.7;
   float source=(upper?hi+under/thick:lo-above)-341.;
   float f=clamp(source*2.-float(rect.y)-.5,0.,float(rect.w)-1.002);
   int n=2+int(f);
   vec4 ink=mix(texelFetch(profiles,ivec2(i,n),0),texelFetch(profiles,ivec2(i,n+1),0),fract(f));
   float residue=(1.-blink*.61*ramp(-6.,-14.,under/thick)*ramp(.36,.10,u))*(1.-blink*.84*ramp(.846,1.058,u));
   float soften=1.-ramp(.27,.91,blink);
   float amount=ink.a*(upper?residue:soften);
   float crease=shut-10.-4.*shape;
   float creaseShadow=sides*shape*ramp(1.6,0.,abs(y-crease))*blink*.136;
   float water=cheek*ramp(1.67,.08,abs(above+.35))*soften*.44;
   float warm=sides*ramp(12.,1.,abs(under+3.))*blink*.147+water;
   float v=(1.-amount)*(1.-creaseShadow-warm);
   float a=skin+shadow*(1.-skin);
   vec3 shade=vec3(142.,56.,33.);
   vec3 rgb=mix(shade,v*cover.rgb+amount*ink.rgb+(1.-v-amount)*shade,skin/a);
   // Match ImageData's eight-bit straight colour and premultiplied alpha.
   float alpha=roundEven(255.*a*cover.a)/255.;
   return vec4(roundEven(clamp(rgb,0.,255.))*alpha/255.,alpha);
  }
  void main(){
   ivec2 pos=ivec2(gl_FragCoord.xy);
   vec4 tips=texelFetch(details,pos-base,0);
   vec4 layer=pos.x<boxR.x ? lid(pos,boxL,0,pose.x) : lid(pos,boxR,boxL.z,pose.y);
   color=tips+layer*(1.-tips.a);
  }`
      );
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      // Static lash and skin data. Rows 0 and 1 are the per-column profile.
      const layers = eyes.map(eye => eye.fringe);
      const width = layers[0].w + layers[1].w,
        height = 2 + 2 * max(layers[0].h, layers[1].h);
      const data = new Float32Array(width * height * 4);
      let offset = 0;
      for (const layer of layers) {
        const { cols, w, h, X, Y } = layer;
        gl.uniform4i(gl.getUniformLocation(prog, offset ? 'boxR' : 'boxL'), (X - 338) * 2, (Y - 341) * 2, w, h);
        for (let i = 0; i < w; i++) {
          const { top, bottom, shape, sides, cheek, close, u, ink, cover } = cols[i];
          const b = (i + offset) * 4;
          data.set([top, bottom, shape, sides], b);
          data.set([cheek, close, u, 0], b + width * 4);
          for (let j = 0; j < h; j++) {
            const idx = b + (j + 2) * width * 4;
            for (let n = 0; n < 4; n++) {
              data[idx + n] = ink[4 * j + n];
              data[idx + h * width * 4 + n] = cover[4 * j + n];
            }
          }
        }
        offset += w;
      }
      function bind(tex, unit, name) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(gl.getUniformLocation(prog, name), unit);
        for (const param of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
          gl.texParameteri(gl.TEXTURE_2D, param, gl.NEAREST);
      }
      bind(maps, 3, 'profiles');
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, height, 0, gl.RGBA, gl.FLOAT, data);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      // The lash tips and tear trail are still paths; composite them above the lids.
      const x = 360,
        y = 419,
        w = 704,
        h = 368,
        ox = (x - 338) * 2,
        oy = (y - 341) * 2;
      const overlay = canvas(w, h),
        ctx = overlay.getContext('2d');
      ctx.setTransform(2, 0, 0, 2, -2 * x, -2 * y);
      bind(topTex, 4, 'details');
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      if (!ctx || gl.getError() !== gl.NO_ERROR) throw Error('Eye texture init failed');
      const poseUniform = gl.getUniformLocation(prog, 'pose');
      gl.uniform2i(gl.getUniformLocation(prog, 'base'), ox, oy);
      return {
        ctx,
        enabled: false,
        begin(pose) {
          this.enabled = pose.left > 0.0001 || pose.right > 0.0001;
          if (this.enabled) ctx.clearRect(x, y, w / 2, h / 2);
        },
        draw(pose) {
          if (!this.enabled) return;
          gl.activeTexture(gl.TEXTURE4);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, overlay);
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
          gl.viewport(ox, oy, w, h);
          gl.useProgram(prog);
          gl.uniform3f(poseUniform, clamp(pose.left), clamp(pose.right), clamp(pose.happy));
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
          gl.useProgram(program);
          gl.activeTexture(gl.TEXTURE2);
        }
      };
    } catch (err) {
      gl.deleteProgram(prog);
      gl.deleteFramebuffer(fbo);
      gl.deleteTexture(maps);
      gl.deleteTexture(topTex);
      console.warn('沿用画布眨眼', err);
      return null;
    } finally {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE2);
    }
  }

  function blinkLayer(ctx, eye, blink, pose) {
    if (blink <= 0.0001) return;
    const { surface, ctx: bufferCtx, w, h, X, Y, W, H, S, cols, frame } = eye.fringe;
    const dst = frame.data,
      smile = clamp(pose.happy),
      edges = eye.fringe.edges;
    if (lidPass?.enabled) {
      for (let i = 0; i < w; i++) {
        const { top, close, shape, u } = cols[i];
        edges[i] = mix(top, close + shape * (2.4 - smile * 28) - (1.3 + smile) * (1 - clamp(u)), blink);
      }
      flutterTips(lidPass.ctx, eye, blink, edges);
      return;
    }
    if (eye.fringe.lastK === blink && eye.fringe.lastSmile === smile) {
      ctx.drawImage(surface, X, Y, W, H);
      flutterTips(ctx, eye, blink, edges);
      return;
    }
    eye.fringe.lastK = blink;
    eye.fringe.lastSmile = smile;
    for (let i = 0; i < w; i++) {
      const { top, bottom, ink, cover, shape, sides, cheek, close, u } = cols[i];
      const contact = close + shape * (2.4 - smile * 28) - (1.3 + smile) * (1 - clamp(u));
      const shut = mix(top, contact, blink);
      edges[i] = shut;
      const rise = mix(bottom, contact, blink * (0.17 + 0.83 * blink));
      const low = max(shut, rise);
      const height = shut - top;
      const compress = mix(0.66, 0.53, smooth(0.1, 0.47, u)) + 0.074 * smooth(0.7, 0.94, u);
      const thickness = 1 - blink * compress;
      const lift = smooth(0, 4.2, Math.abs(height) + blink * 4);
      const lowLift = smooth(0, 3.3, Math.abs(rise - bottom) + blink * 3);
      const soften = 1 - smooth(0.27, 0.91, blink);
      const crease = shut - 10 - 4 * shape;
      for (let j = 0; j < h; j++) {
        const b = j * 4,
          d = 4 * (j * w + i);
        dst[d + 3] = 0;
        if (!cover[b + 3]) continue;
        const y = Y + (j + 0.5) / S;
        const under = y - shut;
        const above = low - y;
        const cap = smooth(1, -0.35, under);
        const floor = smooth(0.8, -0.44, above);
        const skin = min(1, cap * lift + floor * lowLift);
        const shadow = smooth(7, 0, under) * smooth(-2, 0, under) * lift * 0.36 * (1 - floor) * sides;
        if (!skin && !shadow) continue;
        const upper = under < 0.7;
        const source = (upper ? top + under / thickness : bottom - above) - Y;
        const f = clamp(source * S - 0.5, 0, h - 1.002),
          q = f | 0,
          t = f - q,
          n = q * 4;
        const paint = mix(ink[n + 3], ink[n + 7], t);
        const residue =
          (1 - blink * 0.61 * smooth(-6, -14, under / thickness) * smooth(0.36, 0.1, u)) *
          (1 - blink * 0.84 * smooth(0.846, 1.058, u));
        const amount = paint * (upper ? residue : soften);
        const creaseShadow = sides * shape * smooth(1.6, 0, Math.abs(y - crease)) * blink * 0.136;
        const water = cheek * smooth(1.67, 0.08, Math.abs(above + 0.35)) * soften * 0.44;
        const warm = sides * smooth(12, 1, Math.abs(under + 3)) * blink * 0.147 + water;
        const v = (1 - amount) * (1 - creaseShadow - warm);
        const a = skin + shadow * (1 - skin);
        const u0 = skin / a;
        for (let channel = 0; channel < 3; channel++) {
          const pigment = mix(ink[n + channel], ink[n + 4 + channel], t);
          const shade = channel === 0 ? 142 : channel === 1 ? 56 : 33;
          const rgb = v * cover[b + channel] + amount * pigment + (1 - v - amount) * shade;
          dst[d + channel] = mix(shade, rgb, u0);
        }
        dst[d + 3] = 255 * a * cover[b + 3];
      }
    }
    bufferCtx.putImageData(frame, 0, 0);
    ctx.drawImage(surface, X, Y, W, H);
    flutterTips(ctx, eye, blink, edges);
  }

  function drawEye(ctx, eye, pose, blink) {
    const w = eye.w,
      s = eye.s,
      dx = pose.gx * 9.2,
      dy = pose.gy * 5.45;
    // Keep gaze, catchlights and the opening identical to the original idle face.
    ctx.save();
    ctx.clip(new Path2D(eye.mask));
    ctx.save();
    eyeLocal(ctx, eye);
    ctx.fillStyle = grad(ctx, 0, -24, 0, 26, '#c78672', '#edc1b1', '#ffe5d3', '#ffeddc');
    ctx.fillRect(-4, -41, 104, 80);
    glow(ctx, 3, 4, 29, 35, '#aa49359c');
    glow(ctx, w + 2, 5, 27, 36, '#ffbe9ed6');
    ctx.restore();
    ctx.save();
    ctx.translate(dx, dy);
    ctx.translate(eye.x + s * eye.ix, eye.y + eye.iy);
    const amp = 1 + pose.spark * 0.045 - 0.147 * pose.em.w + 0.013 * pose.em.a;
    ctx.scale(amp, amp + 0.09 + 0.043 * pose.em.a - 0.095 * pose.em.w + 0.054 * pose.em.h);
    ctx.translate(-eye.x - s * eye.ix, -eye.y - eye.iy);
    ctx.clip(new Path2D(eye.iris));
    ctx.drawImage(portrait, 0, 0);
    ctx.save();
    eyeLocal(ctx, eye);
    glow(ctx, eye.ix, 22, 19, 11, '#ffb24faa');
    ctx.restore();
    ctx.restore();
    ctx.save();
    eyeLocal(ctx, eye);
    ctx.translate(s * dx, dy);
    let shine = 0.46 + 0.36 * sin(pose.time * 4.5 + 1);
    dot(ctx, eye.ix - 6 * s, eye.iy + 14, 1.35, 1.6, 'rgba(255,254,221,' + shine + ')');
    glow(ctx, eye.ix + 5 * s, eye.iy - 11, 8, 7, 'rgba(255,247,230,' + shine * 0.39 + ')');
    ctx.restore();
    if (pose.em.s + pose.em.j + pose.em.a > 0.02) {
      ctx.save();
      eyeLocal(ctx, eye);
      ctx.translate(s * dx, dy);
      ctx.globalAlpha = pose.em.s + 0.75 * pose.em.j + 0.43 * pose.em.a;
      dot(ctx, eye.ix - 12 * s, eye.iy - 7, 2.7, 2.7, '#fffcf4');
      dot(ctx, eye.ix + 11 * s, eye.iy + 8, 1.8, 1.65, '#fff9df');
      ctx.restore();
    }
    ctx.save();
    eyeLocal(ctx, eye);
    line(ctx, 'M0 0 C22 -31 ' + (w - 25) + ' -33 ' + w + ' 0', '#6f241c40', 9);
    ctx.restore();
    ctx.restore();
    blinkLayer(ctx, eye, clamp(blink), pose);
  }
  function init(gl, program) {
    eyes.forEach((eye, index) => {
      eye.fringe = prepareLashes(eye, lidProfiles[index]);
    });
    lidPass = createLidPass(gl, program);
  }

  // Draw tear highlights on top of the lashes on either rendering path.
  function paintEyes(ctx, pose) {
    lidPass?.begin(pose);
    drawEye(ctx, eyes[0], pose, pose.left);
    drawEye(ctx, eyes[1], pose, pose.right);
    return lidPass?.enabled ? lidPass.ctx : ctx;
  }

  function composite(pose) {
    lidPass?.draw(pose);
  }
  return { init, blinkAt, paintEyes, composite };
}
