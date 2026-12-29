// Wallpaper Engine For OpenCode — OpenCode Desktop Rune GPU Fragment Shader
// Strictly uses verified Rune prelude from opencode-desktop.dll (Contract 1.22+):
//   RuneShaderUniforms { size, pixel_size, layer_offset, layer_size, scale, time, ... }
//   RuneShaderIn, u_rune, rune_sample_srgb, rune_from_srgb,
//   rune_tex0_srgb, rune_tex1_srgb, rune_tex_size, rune_param
//
// Smart responsive math:
//   - All viewport aspect ratios derive from physical `u_rune.pixel_size` (fallback `u_rune.size`).
//   - Texture fit modes (`fill`, `fit`, `stretch`, `tile`, `center`), focal anchor, rotation,
//     mirror, and aspect scale operate in isotropic (square-pixel) space so portrait (1080x1920),
//     laptop HiDPI (2560x1600 @ 1.5x), and ultrawide (3440x1440) never stretch or skew.
//   - All 7 procedural shaders & SDF mask shapes are aspect-corrected and DPR-aware.
//
// Uniform layout (64 floats, matches src/core/uniforms.ts & gui/constants.js slot-for-slot):
//   0: enabled, 1: mode (0..6 shaders, 7 texture), 2: compositeMode, 3: opacity
//   4: blur, 5: textProtection, 6: scrimOpacity, 7: tintStrength
//   8: brightness, 9: contrast, 10: saturation, 11: hueShift (rad)
//   12: vignette, 13: grain, 14: crtScanlines, 15: fit (0..4)
//   16: zoom, 17: panX, 18: panY, 19: shaderSpeed
//   20: shaderScale, 21: crossfade, 22: hasCrossfadeTex, 23: isDark
//   24..26: themeBg RGB, 27: activeClockFlag (0=paused)
//   28..30: primary shader / themeAccent RGB, 31: texAspect
//   32..34: tintColor RGB, 35: settingsYieldFlag
//   36..38: scrimColor RGB
//   39: rotationRad, 40: flipX, 41: flipY, 42: aspectScaleX, 43: aspectScaleY
//   44: maskShape (0..5), 45: maskRadius, 46: maskSoftness, 47: maskInset
//   48: frameBorderGlow, 49: vignetteRadius, 50: vignetteSoftness
//   51: temperature, 52: gamma, 53: chromaticAberration, 54: shaderComplexity
//   55..57: shaderSecondaryColor RGB, 58: glassSpecular, 59: anchorIndex (0..8)

fn awe_vp_size() -> vec2<f32> {
    let valid_px = u_rune.pixel_size.x > 1.0 && u_rune.pixel_size.y > 1.0;
    return max(select(u_rune.size, u_rune.pixel_size, valid_px), vec2<f32>(1.0));
}

fn awe_hash21(p: vec2<f32>) -> f32 {
    var q = fract(p * vec2<f32>(123.34, 456.21));
    q = q + vec2<f32>(dot(q, q + vec2<f32>(45.32)));
    return fract(q.x * q.y);
}

fn awe_noise(p: vec2<f32>) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let u = f * f * (vec2<f32>(3.0) - vec2<f32>(2.0) * f);
    let a = awe_hash21(i);
    let b = awe_hash21(i + vec2<f32>(1.0, 0.0));
    let c = awe_hash21(i + vec2<f32>(0.0, 1.0));
    let d = awe_hash21(i + vec2<f32>(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

fn awe_fbm(p_in: vec2<f32>, complexity: f32) -> f32 {
    var p = p_in;
    var val = 0.0;
    var amp = 0.5;
    let octaves = u32(clamp(round(2.0 + complexity * 1.5), 2.0, 5.0));
    for (var i = 0u; i < octaves; i = i + 1u) {
        val = val + amp * awe_noise(p);
        p = mat2x2<f32>(1.6, 1.2, -1.2, 1.6) * p;
        amp = amp * 0.5;
    }
    return val;
}

fn awe_luma(c: vec3<f32>) -> f32 {
    return dot(c, vec3<f32>(0.2126, 0.7152, 0.0722));
}

fn awe_hue_rotate(c: vec3<f32>, angle: f32) -> vec3<f32> {
    let cos_a = cos(angle);
    let sin_a = sin(angle);
    let k = vec3<f32>(0.57735);
    return c * cos_a + cross(k, c) * sin_a + k * dot(k, c) * (1.0 - cos_a);
}

fn awe_anchor_dir(idx: f32) -> vec2<f32> {
    if (idx < 0.5) { return vec2<f32>(0.0, 0.0); }
    if (idx < 1.5) { return vec2<f32>(0.0, -1.0); }
    if (idx < 2.5) { return vec2<f32>(0.0, 1.0); }
    if (idx < 3.5) { return vec2<f32>(-1.0, 0.0); }
    if (idx < 4.5) { return vec2<f32>(1.0, 0.0); }
    if (idx < 5.5) { return vec2<f32>(-1.0, -1.0); }
    if (idx < 6.5) { return vec2<f32>(1.0, -1.0); }
    if (idx < 7.5) { return vec2<f32>(-1.0, 1.0); }
    return vec2<f32>(1.0, 1.0);
}

// Rotates, scales, mirrors, and pans inside square (aspect-corrected) coordinates so
// circles never turn into ovals and rotated images never shear on portrait/ultrawide screens.
fn awe_iso_transform(
    uv: vec2<f32>,
    vp_size: vec2<f32>,
    zoom: f32,
    scale_xy: vec2<f32>,
    pan: vec2<f32>,
    rot_rad: f32,
    flip_x: f32,
    flip_y: f32,
) -> vec2<f32> {
    let min_dim = max(min(vp_size.x, vp_size.y), 1.0);
    let aspect_vec = vp_size / min_dim;
    var p = (uv - vec2<f32>(0.5) - pan) * aspect_vec;
    if (abs(rot_rad) > 0.0005) {
        let ca = cos(-rot_rad);
        let sa = sin(-rot_rad);
        p = vec2<f32>(p.x * ca - p.y * sa, p.x * sa + p.y * ca);
    }
    p = p / max(vec2<f32>(zoom) * scale_xy, vec2<f32>(0.05));
    if (flip_x > 0.5) { p.x = -p.x; }
    if (flip_y > 0.5) { p.y = -p.y; }
    return p;
}

// 0: Aurora (isotropic coords, centered around y=0 so portrait & landscape both frame ribbons)
fn awe_shader_aurora(iso: vec2<f32>, t: f32, c_pri: vec3<f32>, c_sec: vec3<f32>, is_dark: f32, complexity: f32) -> vec3<f32> {
    let base = select(vec3<f32>(0.90, 0.94, 0.98), vec3<f32>(0.03, 0.05, 0.10), is_dark > 0.5);
    let p = vec2<f32>(iso.x * (1.5 + complexity * 0.45), iso.y * 1.45);
    let w1 = sin(p.x * 1.65 + t * 0.45 + awe_fbm(p + vec2<f32>(t * 0.12, 0.0), complexity) * (1.8 + complexity * 0.6));
    let w2 = sin(p.x * 2.35 - t * 0.35 + awe_fbm(p * 1.3 + vec2<f32>(0.0, t * 0.10), complexity) * 2.0);
    let band1 = exp(-abs(iso.y + 0.12 - w1 * 0.16) * 4.8);
    let band2 = exp(-abs(iso.y - 0.14 - w2 * 0.18) * 4.4);
    let c1 = mix(vec3<f32>(0.08, 0.78, 0.74), c_pri, 0.55);
    let c2 = mix(vec3<f32>(0.34, 0.30, 0.92), c_sec, 0.55);
    let glow = c1 * band1 * 0.78 + c2 * band2 * 0.68;
    return clamp(base + glow * select(0.45, 0.95, is_dark > 0.5), vec3<f32>(0.0), vec3<f32>(1.0));
}

// 1: Nebula
fn awe_shader_nebula(iso: vec2<f32>, t: f32, c_pri: vec3<f32>, c_sec: vec3<f32>, is_dark: f32, complexity: f32) -> vec3<f32> {
    let p = iso * (2.0 + complexity * 0.55);
    let q = vec2<f32>(awe_fbm(p + vec2<f32>(t * 0.08, -t * 0.05), complexity), awe_fbm(p + vec2<f32>(4.2, -t * 0.06), complexity));
    let r = awe_fbm(p + q * 1.8 + vec2<f32>(t * 0.04, 1.7), complexity);
    let c_deep = select(vec3<f32>(0.88, 0.87, 0.96), vec3<f32>(0.03, 0.02, 0.08), is_dark > 0.5);
    let c_mid = mix(vec3<f32>(0.38, 0.16, 0.68), c_pri, 0.58);
    let c_hot = mix(vec3<f32>(0.18, 0.66, 0.96), c_sec, 0.55);
    var col = mix(c_deep, c_mid, smoothstep(0.22, 0.72, r));
    col = mix(col, c_hot, smoothstep(0.56, 0.94, q.x * r * 1.45));
    let star_grid = floor((iso + vec2<f32>(4.0)) * (48.0 * max(complexity, 0.6)));
    let star_h = awe_hash21(star_grid);
    let star_twinkle = 0.5 + 0.5 * sin(t * 2.5 + star_h * 40.0);
    let star = step(0.992, star_h) * star_twinkle * select(0.15, 0.75, is_dark > 0.5);
    return clamp(col + vec3<f32>(star), vec3<f32>(0.0), vec3<f32>(1.0));
}

// 2: Matrix (aspect-consistent rectangular glyph cells across portrait & landscape)
fn awe_shader_matrix(iso: vec2<f32>, t: f32, c_pri: vec3<f32>, c_sec: vec3<f32>, complexity: f32) -> vec3<f32> {
    let density = clamp(complexity, 0.5, 2.0);
    let cell_scale = vec2<f32>(34.0 * density, 26.0 * density);
    let scaled = iso * cell_scale;
    let cell = floor(scaled);
    let f = fract(scaled);
    let col_seed = awe_hash21(vec2<f32>(cell.x, 7.13));
    let speed = 0.45 + col_seed * 1.35;
    let head = fract(t * 0.22 * speed + col_seed * 5.7);
    let dist = fract(head - (iso.y * 0.5 + 0.5));
    let trail = exp(-dist * 5.5) * step(0.08, dist + 0.08);
    let head_glow = exp(-dist * 32.0);
    let glyph_tick = floor(t * (2.5 + col_seed * 4.0));
    let glyph_on = step(0.35, awe_hash21(cell + vec2<f32>(glyph_tick, glyph_tick * 0.37)));
    let pad = smoothstep(0.08, 0.24, f.x) * smoothstep(0.92, 0.76, f.x) * smoothstep(0.08, 0.22, f.y) * smoothstep(0.92, 0.78, f.y);
    let rain_col = mix(vec3<f32>(0.06, 0.85, 0.46), c_pri, 0.45);
    let hi_col = mix(vec3<f32>(0.72, 1.0, 0.86), c_sec, 0.35);
    let base = vec3<f32>(0.01, 0.03, 0.02);
    let out_col = base + rain_col * (trail * 0.78 * glyph_on * pad) + hi_col * (head_glow * 0.9 * pad);
    return clamp(out_col, vec3<f32>(0.0), vec3<f32>(1.0));
}

// 3: Silk
fn awe_shader_silk(iso: vec2<f32>, t: f32, c_pri: vec3<f32>, c_sec: vec3<f32>, is_dark: f32, complexity: f32) -> vec3<f32> {
    let p = iso * (2.2 + complexity * 0.85);
    let warp = vec2<f32>(
        sin(p.y * 1.4 + t * 0.32) * 0.38,
        cos(p.x * 1.2 - t * 0.28) * 0.38,
    );
    let v = 0.5 + 0.5 * sin((p.x + warp.x) * 2.1 + (p.y + warp.y) * 1.7 + t * 0.25);
    let sheen = pow(v, 3.0);
    let base = select(vec3<f32>(0.92, 0.94, 0.97), vec3<f32>(0.04, 0.05, 0.09), is_dark > 0.5);
    let mid = mix(base, c_pri, select(0.18, 0.38, is_dark > 0.5));
    let hi = mix(c_sec, vec3<f32>(0.94, 0.97, 1.0), 0.5);
    return clamp(mix(mix(base, mid, v), hi, sheen * select(0.25, 0.48, is_dark > 0.5)), vec3<f32>(0.0), vec3<f32>(1.0));
}

// 4: Synthwave (perfectly circular sun & clean horizon grid at any aspect ratio)
fn awe_shader_synthwave(iso: vec2<f32>, raw_uv: vec2<f32>, t: f32, c_pri: vec3<f32>, c_sec: vec3<f32>, complexity: f32) -> vec3<f32> {
    let horizon = 0.54;
    let sky = mix(vec3<f32>(0.07, 0.03, 0.16), mix(vec3<f32>(0.36, 0.08, 0.42), c_sec * 0.65, 0.35), smoothstep(0.0, horizon, raw_uv.y));
    let sun_center = vec2<f32>(0.0, -0.10);
    let sun_d = length(iso - sun_center);
    let sun_mask = smoothstep(0.26, 0.245, sun_d);
    let sun_stripes = step(0.18, fract((iso.y + 0.28) * (13.0 + complexity * 4.0)));
    let sun_col = mix(c_pri, vec3<f32>(1.0, 0.80, 0.28), clamp((horizon - raw_uv.y) * 3.2, 0.0, 1.0));
    var col = mix(sky, sun_col, sun_mask * sun_stripes * step(raw_uv.y, horizon));
    if (raw_uv.y > horizon) {
        let z = 1.0 / max(raw_uv.y - horizon + 0.04, 0.04);
        let grid_freq = 0.9 + complexity * 0.35;
        let gx = abs(fract(iso.x * z * grid_freq + 0.5) - 0.5);
        let gy = abs(fract(z * 0.55 - t * 0.9) - 0.5);
        let line_x = 1.0 - smoothstep(0.02, 0.06, gx);
        let line_y = 1.0 - smoothstep(0.02, 0.07, gy);
        let grid = max(line_x, line_y);
        let grid_col = mix(c_pri, c_sec, 0.42);
        let ground = vec3<f32>(0.03, 0.01, 0.08);
        let fade = smoothstep(horizon, 0.98, raw_uv.y);
        col = ground + grid_col * grid * fade * 0.92;
    }
    let haz = exp(-abs(raw_uv.y - horizon) * 14.0);
    col = col + mix(c_pri, vec3<f32>(0.92, 0.22, 0.68), 0.4) * haz * 0.55;
    return clamp(col, vec3<f32>(0.0), vec3<f32>(1.0));
}

// 5: Bokeh (perfect circular optical discs on every monitor orientation)
fn awe_shader_bokeh(iso: vec2<f32>, t: f32, c_pri: vec3<f32>, c_sec: vec3<f32>, is_dark: f32, complexity: f32) -> vec3<f32> {
    var col = select(vec3<f32>(0.93, 0.91, 0.89), vec3<f32>(0.05, 0.04, 0.08), is_dark > 0.5);
    let count = u32(clamp(round(6.0 + complexity * 6.0), 5.0, 16.0));
    for (var i = 0u; i < count; i = i + 1u) {
        let fi = f32(i);
        let sx = awe_hash21(vec2<f32>(fi, 1.7)) - 0.5;
        let sy = awe_hash21(vec2<f32>(fi, 9.2)) - 0.5;
        let rad = 0.09 + awe_hash21(vec2<f32>(fi, 3.3)) * 0.16;
        let cx = sx * 1.45 + sin(t * (0.06 + (sx + 0.5) * 0.06) + fi) * 0.22;
        let cy = sy * 1.45 + cos(t * (0.05 + (sy + 0.5) * 0.05) + fi * 1.4) * 0.22;
        let d = length(iso - vec2<f32>(cx, cy));
        let disc = smoothstep(rad, rad * 0.72, d) * (0.62 + 0.38 * smoothstep(rad * 0.4, rad * 0.92, d));
        let tint_pick = mix(c_pri, c_sec, fract(fi * 0.37));
        col = col + tint_pick * disc * select(0.16, 0.26, is_dark > 0.5);
    }
    return clamp(col, vec3<f32>(0.0), vec3<f32>(1.0));
}

// 6: Breathing Mesh
fn awe_shader_mesh(iso: vec2<f32>, t: f32, c_pri: vec3<f32>, c_sec: vec3<f32>, is_dark: f32, complexity: f32) -> vec3<f32> {
    let base = select(vec3<f32>(0.95, 0.96, 0.99), vec3<f32>(0.04, 0.04, 0.07), is_dark > 0.5);
    let amp = 0.09 + complexity * 0.04;
    let p1 = vec2<f32>(-0.34 + sin(t * 0.25) * amp, -0.28 + cos(t * 0.22) * amp);
    let p2 = vec2<f32>(0.36 + cos(t * 0.21) * amp, 0.30 + sin(t * 0.27) * amp);
    let p3 = vec2<f32>(0.26 + sin(t * 0.18) * amp, -0.32 + cos(t * 0.19) * amp);
    let falloff = 2.8 + complexity * 0.85;
    let d1 = exp(-dot(iso - p1, iso - p1) * falloff);
    let d2 = exp(-dot(iso - p2, iso - p2) * (falloff * 0.92));
    let d3 = exp(-dot(iso - p3, iso - p3) * (falloff * 1.15));
    let c3 = mix(c_pri, c_sec, 0.5);
    let k = select(0.24, 0.42, is_dark > 0.5);
    return clamp(base + (c_pri * d1 + c_sec * d2 + c3 * d3) * k, vec3<f32>(0.0), vec3<f32>(1.0));
}

// Smart responsive texture UV mapping:
// Works accurately across landscape, portrait (1080x1920), ultrawide, and HiDPI windows.
fn awe_transform_tex_uv(
    uv: vec2<f32>,
    vp_size: vec2<f32>,
    tex_size: vec2<f32>,
    fit_mode: f32,
    zoom: f32,
    scale_xy: vec2<f32>,
    pan: vec2<f32>,
    rot_rad: f32,
    flip_x: f32,
    flip_y: f32,
    anchor_idx: f32,
) -> vec2<f32> {
    let win_aspect = max(vp_size.x / max(vp_size.y, 1.0), 0.05);
    let has_tex_dims = tex_size.x > 1.0 && tex_size.y > 1.0;
    let t_aspect = max(select(rune_param(31u), tex_size.x / max(tex_size.y, 1.0), has_tex_dims), 0.05);
    let adir = awe_anchor_dir(anchor_idx);

    // 1. Compute base UV span per fit mode (how much of the texture is visible at zoom=1)
    var span = vec2<f32>(1.0, 1.0);
    if (fit_mode < 0.5) {
        // fill / cover: keep aspect, crop overflow axis so the whole viewport is covered
        if (win_aspect > t_aspect) {
            span.y = t_aspect / win_aspect;
        } else {
            span.x = win_aspect / t_aspect;
        }
    } else if (fit_mode < 1.5) {
        // fit / contain: keep aspect, show full image with clean letterbox/pillarbox
        if (win_aspect > t_aspect) {
            span.x = win_aspect / t_aspect;
        } else {
            span.y = t_aspect / win_aspect;
        }
    } else if (fit_mode >= 2.5 && fit_mode < 3.5) {
        // tile: aspect-preserving repeating pattern
        span = vec2<f32>(win_aspect / t_aspect, 1.0);
    } else if (fit_mode >= 3.5) {
        // center: natural 1:1 physical pixel size (falls back to contain if texture dims missing)
        if (has_tex_dims) {
            span = vp_size / max(tex_size, vec2<f32>(1.0));
        } else if (win_aspect > t_aspect) {
            span.x = win_aspect / t_aspect;
        } else {
            span.y = t_aspect / win_aspect;
        }
    }

    // 2. Apply focal anchor shift flush to the chosen edge when cropping/letterboxing
    let anchor_shift = adir * (vec2<f32>(1.0) - span) * 0.5;

    // 3. Apply zoom, aspect scale, flip, and rotation in true square aspect space
    // Subtract pan so positive X visibly moves the wallpaper RIGHT and positive Y moves it DOWN.
    var q = (uv - vec2<f32>(0.5)) - pan;
    if (abs(rot_rad) > 0.0005) {
        let ca = cos(-rot_rad);
        let sa = sin(-rot_rad);
        let rq = vec2<f32>(q.x * win_aspect, q.y);
        let rot = vec2<f32>(rq.x * ca - rq.y * sa, rq.x * sa + rq.y * ca);
        q = vec2<f32>(rot.x / win_aspect, rot.y);
    }
    q = q / max(vec2<f32>(zoom) * scale_xy, vec2<f32>(0.05));
    if (flip_x > 0.5) { q.x = -q.x; }
    if (flip_y > 0.5) { q.y = -q.y; }

    var p = q * span + vec2<f32>(0.5) + anchor_shift;
    if (fit_mode >= 2.5 && fit_mode < 3.5) {
        p = fract(p);
    }
    return p;
}

fn awe_sample_tex0_blurred(uv: vec2<f32>, vp_size: vec2<f32>, blur_px: f32, ca_amt: f32) -> vec4<f32> {
    let base_uv = clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0));
    var col = rune_tex0_srgb(base_uv);
    let dpr = max(u_rune.scale, 1.0);
    if (blur_px > 0.05) {
        // Silky 2-ring Gaussian kernel (13 taps, exact normalized weights summing to 1.0)
        // Eliminates ringing/double-vision at higher blur radii on HiDPI displays.
        let r_outer = vec2<f32>(blur_px * dpr) / vp_size;
        let r_inner = r_outer * 0.48;
        let d_outer = r_outer * 0.7071;
        let c_lo = vec2<f32>(0.0);
        let c_hi = vec2<f32>(1.0);
        var acc = col * 0.16;
        // Inner ring (4 cardinal taps, 0.10 each = 0.40)
        acc = acc + rune_tex0_srgb(clamp(uv + vec2<f32>(r_inner.x, 0.0), c_lo, c_hi)) * 0.10;
        acc = acc + rune_tex0_srgb(clamp(uv - vec2<f32>(r_inner.x, 0.0), c_lo, c_hi)) * 0.10;
        acc = acc + rune_tex0_srgb(clamp(uv + vec2<f32>(0.0, r_inner.y), c_lo, c_hi)) * 0.10;
        acc = acc + rune_tex0_srgb(clamp(uv - vec2<f32>(0.0, r_inner.y), c_lo, c_hi)) * 0.10;
        // Outer ring (4 cardinal + 4 diagonal taps, 0.055 each = 0.44)
        acc = acc + rune_tex0_srgb(clamp(uv + vec2<f32>(r_outer.x, 0.0), c_lo, c_hi)) * 0.055;
        acc = acc + rune_tex0_srgb(clamp(uv - vec2<f32>(r_outer.x, 0.0), c_lo, c_hi)) * 0.055;
        acc = acc + rune_tex0_srgb(clamp(uv + vec2<f32>(0.0, r_outer.y), c_lo, c_hi)) * 0.055;
        acc = acc + rune_tex0_srgb(clamp(uv - vec2<f32>(0.0, r_outer.y), c_lo, c_hi)) * 0.055;
        acc = acc + rune_tex0_srgb(clamp(uv + vec2<f32>(d_outer.x, d_outer.y), c_lo, c_hi)) * 0.055;
        acc = acc + rune_tex0_srgb(clamp(uv + vec2<f32>(-d_outer.x, d_outer.y), c_lo, c_hi)) * 0.055;
        acc = acc + rune_tex0_srgb(clamp(uv + vec2<f32>(d_outer.x, -d_outer.y), c_lo, c_hi)) * 0.055;
        acc = acc + rune_tex0_srgb(clamp(uv + vec2<f32>(-d_outer.x, -d_outer.y), c_lo, c_hi)) * 0.055;
        col = acc;
    }
    if (ca_amt > 0.005) {
        let dir = (uv - vec2<f32>(0.5)) * (ca_amt * 0.012);
        let r = rune_tex0_srgb(clamp(uv + dir, vec2<f32>(0.0), vec2<f32>(1.0))).r;
        let b = rune_tex0_srgb(clamp(uv - dir, vec2<f32>(0.0), vec2<f32>(1.0))).b;
        col = vec4<f32>(mix(col.r, r, 0.7), col.g, mix(col.b, b, 0.7), col.a);
    }
    return col;
}

// Isotropic signed-distance shape mask (< 0 inside, > 0 outside)
// Keeps rounded corner radii and border glow uniform in physical pixels across any aspect ratio.
fn awe_mask_sdf(uv: vec2<f32>, vp_size: vec2<f32>, shape: f32, inset: f32, radius: f32) -> f32 {
    let min_dim = max(min(vp_size.x, vp_size.y), 1.0);
    let aspect = vp_size / min_dim;
    let p = abs(uv - vec2<f32>(0.5)) * aspect;
    let half = max(aspect * 0.5 - vec2<f32>(inset), vec2<f32>(0.05));
    if (shape < 1.5) {
        // 1: rounded rect (uniform circular corners)
        let r = min(radius, min(half.x, half.y));
        let q = p - (half - vec2<f32>(r));
        return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0) - r;
    }
    if (shape < 2.5) {
        // 2: squircle (superellipse p=4)
        let n = p / half;
        let d4 = pow(pow(n.x, 4.0) + pow(n.y, 4.0), 0.25);
        return (d4 - 1.0) * min(half.x, half.y);
    }
    if (shape < 3.5) {
        // 3: ellipse fitted cleanly to viewport bounds
        let n = p / half;
        return (length(n) - 1.0) * min(half.x, half.y);
    }
    if (shape < 4.5) {
        // 4: diamond
        let n = p / half;
        return (n.x + n.y - 1.0) * min(half.x, half.y) * 0.7;
    }
    // 5: horizontal cinema band
    let band_half = max(half.y - radius * 0.5, 0.08);
    return p.y - band_half;
}

@fragment
fn fs_main(in: RuneShaderIn) -> @location(0) vec4<f32> {
    let ui_src = rune_sample_srgb(in.uv);
    let enabled = rune_param(0u);
    let opacity = rune_param(3u);

    if (enabled < 0.5 || opacity <= 0.001) {
        return rune_from_srgb(ui_src);
    }

    let vp_size = awe_vp_size();
    let dpr = max(u_rune.scale, 1.0);
    let mode = rune_param(1u);
    let composite_mode = rune_param(2u);
    let blur_px = rune_param(4u);
    let text_protection = rune_param(5u);
    let scrim_opacity = rune_param(6u);
    let tint_strength = rune_param(7u);
    let brightness = rune_param(8u);
    let contrast = rune_param(9u);
    let saturation = rune_param(10u);
    let hue_shift = rune_param(11u);
    let vignette = rune_param(12u);
    let grain = rune_param(13u);
    let crt = rune_param(14u);
    let fit_mode = rune_param(15u);
    let zoom = rune_param(16u);
    let pan = vec2<f32>(rune_param(17u), rune_param(18u));
    let speed = rune_param(19u);
    let scale = max(rune_param(20u), 0.25);
    let crossfade = clamp(rune_param(21u), 0.0, 1.0);
    let has_xfade = rune_param(22u);
    let is_dark = rune_param(23u);
    let theme_bg = vec3<f32>(rune_param(24u), rune_param(25u), rune_param(26u));
    let active_clock = rune_param(27u);
    let c_pri = vec3<f32>(rune_param(28u), rune_param(29u), rune_param(30u));
    let tint_col = vec3<f32>(rune_param(32u), rune_param(33u), rune_param(34u));
    let scrim_col = vec3<f32>(rune_param(36u), rune_param(37u), rune_param(38u));
    let rot_rad = rune_param(39u);
    let flip_x = rune_param(40u);
    let flip_y = rune_param(41u);
    let scale_xy = vec2<f32>(max(rune_param(42u), 0.5), max(rune_param(43u), 0.5));
    let mask_shape = rune_param(44u);
    let mask_radius = rune_param(45u);
    let mask_softness = max(rune_param(46u), 0.005);
    let mask_inset = rune_param(47u);
    let frame_glow = rune_param(48u);
    let vig_radius = max(rune_param(49u), 0.2);
    let vig_soft = max(rune_param(50u), 0.1);
    let temperature = rune_param(51u);
    let gamma = max(rune_param(52u), 0.5);
    let ca_amt = rune_param(53u);
    let complexity = clamp(rune_param(54u), 0.25, 2.0);
    let c_sec = vec3<f32>(rune_param(55u), rune_param(56u), rune_param(57u));
    let specular = rune_param(58u);
    let anchor_idx = rune_param(59u);

    let t = u_rune.time * speed * active_clock;
    let shader_pan = pan + awe_anchor_dir(anchor_idx) * 0.22;
    let iso = awe_iso_transform(in.uv, vp_size, scale * zoom, scale_xy, shader_pan, rot_rad, flip_x, flip_y);
    var wp = theme_bg;

    if (mode >= 6.5) {
        let t0_uv = awe_transform_tex_uv(in.uv, vp_size, rune_tex_size(0u), fit_mode, zoom, scale_xy, pan, rot_rad, flip_x, flip_y, anchor_idx);
        let in_bounds = t0_uv.x >= 0.0 && t0_uv.x <= 1.0 && t0_uv.y >= 0.0 && t0_uv.y <= 1.0;
        let is_tile = fit_mode >= 2.5 && fit_mode < 3.5;
        let cur = select(vec4<f32>(theme_bg, 1.0), awe_sample_tex0_blurred(t0_uv, vp_size, blur_px, ca_amt), in_bounds || is_tile);
        wp = mix(theme_bg, cur.rgb, clamp(cur.a, 0.0, 1.0));
        if (has_xfade > 0.5 && crossfade < 0.999) {
            let t1_uv = awe_transform_tex_uv(in.uv, vp_size, rune_tex_size(1u), fit_mode, zoom, scale_xy, pan, rot_rad, flip_x, flip_y, anchor_idx);
            let prev = rune_tex1_srgb(clamp(t1_uv, vec2<f32>(0.0), vec2<f32>(1.0)));
            wp = mix(mix(theme_bg, prev.rgb, clamp(prev.a, 0.0, 1.0)), wp, crossfade);
        }
    } else if (mode < 0.5) {
        wp = awe_shader_aurora(iso, t, c_pri, c_sec, is_dark, complexity);
    } else if (mode < 1.5) {
        wp = awe_shader_nebula(iso, t, c_pri, c_sec, is_dark, complexity);
    } else if (mode < 2.5) {
        wp = awe_shader_matrix(iso, t, c_pri, c_sec, complexity);
    } else if (mode < 3.5) {
        wp = awe_shader_silk(iso, t, c_pri, c_sec, is_dark, complexity);
    } else if (mode < 4.5) {
        wp = awe_shader_synthwave(iso, in.uv, t, c_pri, c_sec, complexity);
    } else if (mode < 5.5) {
        wp = awe_shader_bokeh(iso, t, c_pri, c_sec, is_dark, complexity);
    } else {
        wp = awe_shader_mesh(iso, t, c_pri, c_sec, is_dark, complexity);
    }

    // Subtle spectral edge fringe for procedural shaders when chromaticAberration > 0
    if (mode < 6.5 && ca_amt > 0.01) {
        let edge_d = length(in.uv - vec2<f32>(0.5));
        wp = wp + vec3<f32>(edge_d * ca_amt * 0.14, 0.0, -edge_d * ca_amt * 0.08) * vec3<f32>(c_pri.r, 1.0, c_sec.b);
    }

    // Color grading pipeline
    wp = wp * brightness;
    wp = (wp - vec3<f32>(0.5)) * contrast + vec3<f32>(0.5);
    let wp_luma = awe_luma(wp);
    wp = mix(vec3<f32>(wp_luma), wp, saturation);
    if (abs(temperature) > 0.001) {
        wp = wp + vec3<f32>(temperature * 0.09, temperature * 0.02, -temperature * 0.09);
    }
    if (abs(gamma - 1.0) > 0.005) {
        wp = pow(max(wp, vec3<f32>(0.0)), vec3<f32>(1.0 / gamma));
    }
    if (abs(hue_shift) > 0.001) {
        wp = awe_hue_rotate(wp, hue_shift);
    }
    if (tint_strength > 0.001) {
        wp = mix(wp, tint_col, tint_strength);
    }
    if (scrim_opacity > 0.001) {
        wp = mix(wp, scrim_col, scrim_opacity);
    }
    if (specular > 0.001) {
        let diag = (1.0 - in.uv.y) * 0.65 + (1.0 - in.uv.x) * 0.35;
        let sheen_band = pow(clamp(diag, 0.0, 1.0), 3.0) + exp(-abs((in.uv.x + in.uv.y) - 0.52) * 8.0) * 0.35;
        wp = wp + vec3<f32>(0.92, 0.96, 1.0) * (sheen_band * specular * 0.38);
    }
    if (vignette > 0.001) {
        // Aspect-balanced vignette so portrait and ultrawide screens fade smoothly from edges
        let d_vig = length((in.uv - vec2<f32>(0.5)) * vec2<f32>(1.0, 1.0));
        let v_edge = smoothstep(vig_radius, max(vig_radius - vig_soft, 0.01), d_vig);
        wp = wp * mix(1.0, v_edge, vignette);
    }
    if (crt > 0.001) {
        let scan = 1.0 - 0.16 * crt * (0.5 + 0.5 * sin((in.pos.y / dpr) * 3.14159));
        wp = wp * scan;
    }
    if (grain > 0.001) {
        let n = awe_hash21(floor(in.pos.xy / dpr) + vec2<f32>(u_rune.time * 13.0 * active_clock, 3.7)) - 0.5;
        wp = wp + vec3<f32>(n * grain);
    }
    wp = clamp(wp, vec3<f32>(0.0), vec3<f32>(1.0));

    // Aspect-corrected shape masking & border glow
    var shape_mask = 1.0;
    if (mask_shape >= 0.5) {
        let sdf = awe_mask_sdf(in.uv, vp_size, mask_shape, mask_inset, mask_radius);
        shape_mask = 1.0 - smoothstep(-mask_softness, mask_softness, sdf);
        if (frame_glow > 0.001) {
            let glow_ring = exp(-abs(sdf) * (36.0 / max(mask_softness * 10.0, 0.4)));
            wp = clamp(wp + mix(c_pri, tint_col, 0.5) * (glow_ring * frame_glow * 0.85), vec3<f32>(0.0), vec3<f32>(1.0));
            shape_mask = max(shape_mask, glow_ring * frame_glow * 0.72);
        }
    }

    // UI compositing against active theme background to preserve sharp text, icons & borders
    let bg_diff = length(ui_src.rgb - theme_bg);
    var blend = opacity * shape_mask;

    if (composite_mode < 0.5) {
        let fg_mask = smoothstep(0.035, 0.24, bg_diff);
        blend = blend * (1.0 - fg_mask * text_protection);
    } else if (composite_mode < 1.5) {
        let px = vec2<f32>(1.5 * dpr) / vp_size;
        let d_max = max(
            max(length(rune_sample_srgb(in.uv + vec2<f32>(px.x, 0.0)).rgb - theme_bg),
                length(rune_sample_srgb(in.uv - vec2<f32>(px.x, 0.0)).rgb - theme_bg)),
            max(length(rune_sample_srgb(in.uv + vec2<f32>(0.0, px.y)).rgb - theme_bg),
                length(rune_sample_srgb(in.uv - vec2<f32>(0.0, px.y)).rgb - theme_bg)),
        );
        let edge_mask = smoothstep(0.03, 0.20, max(bg_diff, d_max));
        blend = blend * (1.0 - edge_mask * max(text_protection, 0.55));
    } else if (composite_mode < 2.5) {
        let key_mask = 1.0 - smoothstep(0.02, 0.14, bg_diff);
        blend = blend * key_mask;
    } else {
        let fg_mask = smoothstep(0.08, 0.45, bg_diff);
        blend = blend * (1.0 - fg_mask * text_protection * 0.6);
    }

    let final_rgb = clamp(mix(ui_src.rgb, wp, clamp(blend, 0.0, 1.0)), vec3<f32>(0.0), vec3<f32>(1.0));
    return rune_from_srgb(vec4<f32>(final_rgb, 1.0));
}
