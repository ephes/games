//! Darkness with pools of light: one quad over the whole view.

use bevy::{
    mesh::MeshVertexBufferLayoutRef,
    prelude::*,
    reflect::TypePath,
    render::render_resource::{
        AsBindGroup, BlendState, RenderPipelineDescriptor, ShaderType, SpecializedMeshPipelineError,
    },
    shader::ShaderRef,
    sprite_render::{AlphaMode2d, Material2d, Material2dKey, Material2dPipeline},
};

use super::painter::{self, z};

pub const MAX: usize = 64;

#[derive(ShaderType, Clone, Debug)]
pub struct Lights {
    dark: Vec4,
    info: Vec4,
    spots: [Vec4; MAX],
    colors: [Vec4; MAX],
}

#[derive(Asset, TypePath, AsBindGroup, Clone, Debug)]
pub struct LightMaterial {
    #[uniform(0)]
    lights: Lights,
}

impl Material2d for LightMaterial {
    fn fragment_shader() -> ShaderRef {
        painter::LIGHT.into()
    }
    fn alpha_mode(&self) -> AlphaMode2d {
        AlphaMode2d::Blend
    }
    fn specialize(
        _: &Material2dPipeline,
        descriptor: &mut RenderPipelineDescriptor,
        _: &MeshVertexBufferLayoutRef,
        _: Material2dKey<Self>,
    ) -> Result<(), SpecializedMeshPipelineError> {
        if let Some(fragment) = &mut descriptor.fragment {
            for target in fragment.targets.iter_mut().flatten() {
                target.blend = Some(BlendState::PREMULTIPLIED_ALPHA_BLENDING);
            }
        }
        Ok(())
    }
}

/// Lights of this frame, in level pixels with y pointing down.
#[derive(Resource)]
pub struct LightList {
    pub dark: Color,
    pub density: f32,
    spots: Vec<(Vec4, Vec4)>,
}

impl Default for LightList {
    fn default() -> Self {
        Self {
            dark: Color::BLACK,
            density: 0.5,
            spots: Vec::new(),
        }
    }
}

impl LightList {
    pub fn add(&mut self, x: f32, y: f32, radius: f32, strength: f32, color: Color, tint: f32) {
        let c = color.to_linear();
        self.spots.push((
            Vec4::new(x, -y, radius, strength),
            Vec4::new(c.red, c.green, c.blue, tint * 0.7),
        ));
    }
}

#[derive(Component)]
pub struct LightQuad;

pub fn setup(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<LightMaterial>>,
) {
    commands.spawn((
        LightQuad,
        Mesh2d(meshes.add(Rectangle::new(1.0, 1.0))),
        MeshMaterial2d(materials.add(LightMaterial {
            lights: Lights {
                dark: Vec4::ZERO,
                info: Vec4::ZERO,
                spots: [Vec4::ZERO; MAX],
                colors: [Vec4::ZERO; MAX],
            },
        })),
        Transform::from_xyz(0.0, 0.0, z::LIGHT),
    ));
}

pub fn upload(
    mut list: ResMut<LightList>,
    mut materials: ResMut<Assets<LightMaterial>>,
    quad: Single<(&MeshMaterial2d<LightMaterial>, &mut Transform), With<LightQuad>>,
    view: Res<super::view::View>,
) {
    let (material, mut transform) = quad.into_inner();
    transform.translation.x = view.center.x;
    transform.translation.y = -view.center.y;
    transform.scale = (view.size + 8.0).extend(1.0);
    let Some(mut material) = materials.get_mut(&material.0) else {
        return;
    };
    // The nearest lights win if there are too many.
    let center = Vec2::new(view.center.x, -view.center.y);
    let reach = view.size.length() / 2.0;
    let mut spots = std::mem::take(&mut list.spots);
    spots.retain(|(s, _)| s.xy().distance(center) < reach + s.z);
    if spots.len() > MAX {
        spots.sort_by(|a, b| {
            let d = |s: &Vec4| s.xy().distance_squared(center);
            d(&a.0).total_cmp(&d(&b.0))
        });
        spots.truncate(MAX);
    }
    let dark = list.dark.to_linear();
    material.lights.dark = Vec4::new(dark.red, dark.green, dark.blue, list.density);
    material.lights.info.x = spots.len() as f32;
    for (i, (spot, color)) in spots.iter().enumerate() {
        material.lights.spots[i] = *spot;
        material.lights.colors[i] = *color;
    }
    spots.clear();
    list.spots = spots;
}
