import bevy_sprite_render::mesh2d::vertex_output::VertexOutput;
@if(SRGB_OUTPUT)
import bevy_render::color_operations::linear_to_srgb;

struct Lights {
    // Colour of the dark and how dense it is.
    dark: vec4<f32>,
    // Number of lights, time.
    info: vec4<f32>,
    // Position, radius, strength.
    spots: array<vec4<f32>, 64>,
    // Colour and how much it tints.
    colors: array<vec4<f32>, 64>,
}

@group(constants::MATERIAL_BIND_GROUP) @binding(0) var<uniform> lights: Lights;

fn bayer(p: vec2<i32>) -> f32 {
    let x = u32(p.x) & 3u;
    let y = u32(p.y) & 3u;
    let a = x ^ y;
    let v = ((a & 1u) << 3u) | ((y & 1u) << 2u) | ((a & 2u)) | ((y & 2u) >> 1u);
    return (f32(v) + 0.5) / 16.0 - 0.5;
}

@fragment
fn fragment(in: VertexOutput) -> @location(0) vec4<f32> {
    // Light falls on whole game pixels, in dithered steps.
    let cell = floor(in.world_position.xy);
    let at = cell + 0.5;
    var light = 0.0;
    var tint = vec3(0.0);
    let count = i32(lights.info.x);
    for (var i = 0; i < count; i++) {
        let spot = lights.spots[i];
        let d = distance(at, spot.xy) / spot.z;
        if d < 1.0 {
            let f = (1.0 - d * d) * (1.0 - d * d) * spot.w;
            light += f;
            tint += lights.colors[i].rgb * lights.colors[i].a * f;
        }
    }
    let steps = 9.0;
    let d = bayer(vec2<i32>(cell)) * 0.8;
    light = clamp(floor(light * steps + 0.5 + d) / steps, 0.0, 1.0);
    let dark = lights.dark.a * (1.0 - light);
    // Premultiplied: darkens by alpha and adds the glow on top.
    var color = lights.dark.rgb * dark + tint * (0.75 + 0.25 * light);
@if(SRGB_OUTPUT)
    color = linear_to_srgb(color);
    return vec4(color, dark);
}
