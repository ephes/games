use bevy_rapier2d::rapier::geometry::CollisionEventFlags;

use super::*;
use climbing::{Climber, LadderBundle};
use ground_detection::{GroundDetection, GroundSensor};
use player::Player;
use std::collections::HashSet;

fn app() -> App {
    let mut app = App::new();
    app.add_message::<CollisionEvent>()
        .init_resource::<ButtonInput<KeyCode>>()
        // Reverse plugin order to exercise the declared dependencies.
        .add_plugins((
            player::PlayerPlugin,
            climbing::ClimbingPlugin,
            ground_detection::GroundDetectionPlugin,
        ));
    app
}

#[test]
fn climb_contacts_only_mark_changes_when_membership_changes() {
    #[derive(Resource, Default)]
    struct ChangedClimbers(Vec<Entity>);

    let mut app = App::new();
    app.add_message::<CollisionEvent>()
        .init_resource::<ChangedClimbers>()
        .add_systems(
            Update,
            (
                climbing::detect_climb_range,
                |changed: Query<Entity, Changed<Climber>>,
                 mut observed: ResMut<ChangedClimbers>| {
                    observed.0 = changed.iter().collect();
                },
            )
                .chain(),
        );
    let climber = app.world_mut().spawn(Climber::default()).id();
    let ladder = app.world_mut().spawn(LadderBundle::default()).id();
    let other = app.world_mut().spawn(LadderBundle::default()).id();
    let flags = CollisionEventFlags::empty();
    let check = |app: &mut App, changed, contacts: &[Entity]| {
        app.update();
        let expected_changes = if changed { &[climber][..] } else { &[] };
        assert_eq!(
            app.world().resource::<ChangedClimbers>().0,
            expected_changes
        );
        assert_eq!(
            app.world()
                .get::<Climber>(climber)
                .unwrap()
                .intersecting_climbables,
            contacts.iter().copied().collect(),
        );
    };

    check(&mut app, true, &[]);
    check(&mut app, false, &[]);
    app.world_mut()
        .write_message(CollisionEvent::Started(climber, ladder, flags));
    check(&mut app, true, &[ladder]);
    check(&mut app, false, &[ladder]);

    app.world_mut()
        .write_message(CollisionEvent::Started(ladder, climber, flags));
    app.world_mut()
        .write_message(CollisionEvent::Stopped(climber, other, flags));
    check(&mut app, false, &[ladder]);
    app.world_mut()
        .write_message(CollisionEvent::Started(other, climber, flags));
    check(&mut app, true, &[ladder, other]);
    app.world_mut().despawn(ladder);
    check(&mut app, true, &[other]);
    app.world_mut()
        .write_message(CollisionEvent::Stopped(other, climber, flags));
    check(&mut app, true, &[]);
    check(&mut app, false, &[]);
}

#[test]
fn replaced_ladder_collider_retires_old_contacts_and_queued_starts() {
    let mut app = app();
    let climber = app.world_mut().spawn(Climber::default()).id();
    let ladder = app.world_mut().spawn(LadderBundle::default()).id();
    let other = app.world_mut().spawn(LadderBundle::default()).id();
    let start = |app: &mut App, contact| {
        app.world_mut().write_message(CollisionEvent::Started(
            climber,
            contact,
            CollisionEventFlags::empty(),
        ));
    };
    let check_contacts = |app: &App, expected: &[Entity]| {
        assert_eq!(
            app.world()
                .get::<Climber>(climber)
                .unwrap()
                .intersecting_climbables,
            expected.iter().copied().collect(),
        );
    };

    start(&mut app, ladder);
    start(&mut app, other);
    app.update();
    check_contacts(&app, &[ladder, other]);

    for queued_old_start in [false, true] {
        let new_contact = app.world_mut().spawn(LadderBundle::default()).id();
        app.world_mut()
            .entity_mut(ladder)
            .remove::<Collider>()
            .insert(Collider::cuboid(8., 8.));
        if queued_old_start {
            start(&mut app, ladder);
        }
        start(&mut app, new_contact);
        app.update();
        check_contacts(&app, &[other, new_contact]);

        start(&mut app, ladder);
        app.update();
        check_contacts(&app, &[ladder, other, new_contact]);
        app.world_mut().despawn(new_contact);
    }
}

#[test]
fn player_movement_marks_climber_changed_only_when_climbing_changes() {
    #[derive(Resource, Default)]
    struct ClimberChanged(bool);

    let mut app = app();
    app.init_resource::<ClimberChanged>().add_systems(
        PostUpdate,
        |changed: Query<(), (Changed<Climber>, With<Player>)>,
         mut observed: ResMut<ClimberChanged>| {
            observed.0 = !changed.is_empty();
        },
    );
    let ladder = app.world_mut().spawn(LadderBundle::default()).id();
    let player = app
        .world_mut()
        .spawn((
            Player,
            Velocity::zero(),
            Climber {
                climbing: false,
                intersecting_climbables: HashSet::from([ladder]),
            },
            GroundDetection::default(),
            GravityScale(1.),
        ))
        .id();
    let step = |app: &mut App, press: Option<KeyCode>| {
        let mut input = app.world_mut().resource_mut::<ButtonInput<KeyCode>>();
        input.clear();
        input.release_all();
        if let Some(key) = press {
            input.press(key);
        }
        app.update();
        (
            app.world().resource::<ClimberChanged>().0,
            app.world().get::<Climber>(player).unwrap().climbing,
        )
    };

    assert_eq!(step(&mut app, None), (true, false));
    assert_eq!(step(&mut app, None), (false, false));
    assert_eq!(step(&mut app, Some(KeyCode::KeyW)), (true, true));
    assert_eq!(step(&mut app, None), (false, true));
    assert_eq!(step(&mut app, None), (false, true));
    assert_eq!(step(&mut app, Some(KeyCode::Space)), (true, false));
    assert_eq!(step(&mut app, None), (false, false));
}

#[test]
fn removed_contacts_clear_ground_climbing_and_gravity() {
    for stopped in [false, true] {
        let mut app = app();
        let player = app
            .world_mut()
            .spawn((
                Player,
                Velocity::zero(),
                Climber::default(),
                GroundDetection::default(),
                GravityScale(1.),
            ))
            .id();
        app.world_mut()
            .entity_mut(player)
            .insert(Collider::cuboid(6., 14.));
        app.update();
        let sensor = assert_sensor(&mut app, player, Vec2::new(3., 2.), -14.);
        let ground = app.world_mut().spawn(Collider::cuboid(8., 8.)).id();
        let ladder = app.world_mut().spawn(LadderBundle::default()).id();
        app.world_mut().write_message(CollisionEvent::Started(
            ground,
            sensor,
            CollisionEventFlags::empty(),
        ));
        app.world_mut().write_message(CollisionEvent::Started(
            player,
            ladder,
            CollisionEventFlags::empty(),
        ));
        app.world_mut()
            .resource_mut::<ButtonInput<KeyCode>>()
            .press(KeyCode::KeyW);
        app.update();
        assert!(
            app.world()
                .get::<GroundDetection>(player)
                .unwrap()
                .on_ground
        );
        assert!(app.world().get::<Climber>(player).unwrap().climbing);
        assert_eq!(app.world().get::<GravityScale>(player).unwrap().0, 0.);
        app.world_mut().despawn(ground);
        app.world_mut().despawn(ladder);
        if stopped {
            app.world_mut().write_message(CollisionEvent::Stopped(
                sensor,
                ground,
                CollisionEventFlags::empty(),
            ));
            app.world_mut().write_message(CollisionEvent::Stopped(
                ladder,
                player,
                CollisionEventFlags::empty(),
            ));
        }
        app.update();
        assert!(app
            .world()
            .get::<GroundSensor>(sensor)
            .unwrap()
            .intersecting_ground_entities
            .is_empty());
        assert!(
            !app.world()
                .get::<GroundDetection>(player)
                .unwrap()
                .on_ground
        );
        let climber = app.world().get::<Climber>(player).unwrap();
        assert!(climber.intersecting_climbables.is_empty());
        assert!(!climber.climbing);
        assert_eq!(app.world().get::<GravityScale>(player).unwrap().0, 1.);
    }
}

#[test]
fn landing_allows_jump_in_the_observation_update() {
    for _ in 0..16 {
        let mut app = app();
        let player = app
            .world_mut()
            .spawn((
                Player,
                Velocity::zero(),
                Climber::default(),
                GroundDetection::default(),
                GravityScale(1.),
            ))
            .id();
        app.world_mut()
            .entity_mut(player)
            .insert(Collider::cuboid(6., 14.));
        app.update();
        let sensor = assert_sensor(&mut app, player, Vec2::new(3., 2.), -14.);
        let ground = app.world_mut().spawn(Collider::cuboid(8., 8.)).id();
        app.world_mut().write_message(CollisionEvent::Started(
            sensor,
            ground,
            CollisionEventFlags::empty(),
        ));
        app.world_mut()
            .resource_mut::<ButtonInput<KeyCode>>()
            .press(KeyCode::Space);
        app.update();
        assert_eq!(app.world().get::<Velocity>(player).unwrap().linvel.y, 500.);
    }
}

#[test]
fn ladder_up_keys_share_climb_precedence_and_space_exits() {
    for grounded in [false, true] {
        for up in [KeyCode::KeyW, KeyCode::ArrowUp] {
            for jump in [false, true] {
                let mut app = app();
                let ladder = app.world_mut().spawn(LadderBundle::default()).id();
                let player = app
                    .world_mut()
                    .spawn((
                        Player,
                        Velocity::linear(Vec2::new(0., -25.)),
                        Climber {
                            climbing: false,
                            intersecting_climbables: HashSet::from([ladder]),
                        },
                        GroundDetection {
                            on_ground: grounded,
                        },
                        GravityScale(1.),
                    ))
                    .id();
                app.world_mut()
                    .resource_mut::<ButtonInput<KeyCode>>()
                    .press(up);
                if jump {
                    app.world_mut()
                        .resource_mut::<ButtonInput<KeyCode>>()
                        .press(KeyCode::Space);
                }
                app.update();
                assert_eq!(
                    app.world().get::<Climber>(player).unwrap().climbing,
                    !jump,
                    "up={up:?}, grounded={grounded}, jump={jump}"
                );
                assert_eq!(
                    app.world().get::<Velocity>(player).unwrap().linvel.y,
                    if jump { 500. } else { 200. }
                );
                assert_eq!(
                    app.world().get::<GravityScale>(player).unwrap().0,
                    if jump { 1. } else { 0. }
                );
                // Holding up after a deliberate jump must not immediately re-enter.
                app.world_mut()
                    .resource_mut::<ButtonInput<KeyCode>>()
                    .clear();
                app.update();
                assert_eq!(app.world().get::<Climber>(player).unwrap().climbing, !jump);
            }
        }
    }
}

#[test]
fn up_away_from_ladders_only_jumps_from_ground() {
    for grounded in [false, true] {
        for key in [KeyCode::KeyW, KeyCode::ArrowUp, KeyCode::Space] {
            let mut app = app();
            let player = app
                .world_mut()
                .spawn((
                    Player,
                    Velocity::linear(Vec2::new(0., -25.)),
                    Climber::default(),
                    GroundDetection {
                        on_ground: grounded,
                    },
                    GravityScale(1.),
                ))
                .id();
            app.world_mut()
                .resource_mut::<ButtonInput<KeyCode>>()
                .press(key);
            app.update();
            assert!(!app.world().get::<Climber>(player).unwrap().climbing);
            assert_eq!(app.world().get::<GravityScale>(player).unwrap().0, 1.);
            assert_eq!(
                app.world().get::<Velocity>(player).unwrap().linvel.y,
                if grounded && key != KeyCode::KeyW {
                    500.
                } else {
                    -25.
                }
            );
        }
    }
}

#[test]
fn removed_ground_components_retire_sensors_and_queued_contacts() {
    for (remove_collider, immediate_reinsert) in [(true, false), (false, false), (false, true)] {
        let mut app = App::new();
        app.add_plugins((
            MinimalPlugins,
            TransformPlugin,
            RapierPhysicsPlugin::<NoUserData>::pixels_per_meter(100.),
            ground_detection::GroundDetectionPlugin,
            player::PlayerPlugin,
        ))
        .init_resource::<ButtonInput<KeyCode>>()
        .insert_resource(TimestepMode::Fixed {
            dt: 1. / 60.,
            substeps: 1,
        });
        let player = app
            .world_mut()
            .spawn((
                Player,
                Climber::default(),
                GroundDetection::default(),
                GravityScale(0.),
                Velocity::zero(),
                RigidBody::KinematicVelocityBased,
                Collider::cuboid(6., 14.),
                Transform::from_xyz(0., 20., 0.),
            ))
            .id();
        let floor = app
            .world_mut()
            .spawn((
                RigidBody::Fixed,
                ActiveCollisionTypes::all(),
                Collider::cuboid(20., 2.),
                Transform::from_xyz(0., 4., 0.),
            ))
            .id();
        for _ in 0..6 {
            app.update();
        }
        assert!(
            app.world()
                .get::<GroundDetection>(player)
                .unwrap()
                .on_ground
        );
        let old = assert_sensor(&mut app, player, Vec2::new(3., 2.), -14.);
        if remove_collider {
            app.world_mut().entity_mut(player).remove::<Collider>();
        } else {
            app.world_mut()
                .entity_mut(player)
                .remove::<GroundDetection>();
            if immediate_reinsert {
                app.world_mut()
                    .entity_mut(player)
                    .insert(GroundDetection::default());
            }
        }
        app.world_mut().write_message(CollisionEvent::Started(
            old,
            floor,
            CollisionEventFlags::empty(),
        ));
        app.world_mut()
            .resource_mut::<ButtonInput<KeyCode>>()
            .press(KeyCode::Space);
        app.update();
        assert!(app.world().get_entity(old).is_err());
        if !immediate_reinsert {
            assert_eq!(
                app.world_mut()
                    .query::<&GroundSensor>()
                    .iter(app.world())
                    .count(),
                0
            );
            if !remove_collider {
                app.world_mut()
                    .entity_mut(player)
                    .insert(GroundDetection::default());
            }
            app.world_mut().write_message(CollisionEvent::Started(
                old,
                floor,
                CollisionEventFlags::empty(),
            ));
            app.update();
        }
        if !remove_collider {
            let new = assert_sensor(&mut app, player, Vec2::new(3., 2.), -14.);
            assert_ne!(old, new);
            assert!(app
                .world()
                .get::<GroundSensor>(new)
                .unwrap()
                .intersecting_ground_entities
                .is_empty());
        }
        assert!(
            !app.world()
                .get::<GroundDetection>(player)
                .unwrap()
                .on_ground
        );
        assert_eq!(app.world().get::<Velocity>(player).unwrap().linvel.y, 0.);
    }
}

#[test]
fn collider_and_sensor_reinsertion_preserves_rapier_ownership() {
    for immediate in [false, true] {
        let mut app = App::new();
        app.add_plugins((
            MinimalPlugins,
            TransformPlugin,
            RapierPhysicsPlugin::<NoUserData>::pixels_per_meter(100.),
            ground_detection::GroundDetectionPlugin,
        ))
        .insert_resource(TimestepMode::Fixed {
            dt: 1. / 60.,
            substeps: 1,
        });
        let player = app
            .world_mut()
            .spawn((
                GroundDetection::default(),
                RigidBody::KinematicVelocityBased,
                Collider::cuboid(6., 14.),
                Transform::from_xyz(0., 20., 0.),
            ))
            .id();
        let floor = app
            .world_mut()
            .spawn((
                RigidBody::Fixed,
                ActiveCollisionTypes::all(),
                Collider::cuboid(20., 2.),
                Transform::from_xyz(0., 4., 0.),
            ))
            .id();
        for _ in 0..6 {
            app.update();
        }
        assert!(
            app.world()
                .get::<GroundDetection>(player)
                .unwrap()
                .on_ground
        );
        // No padding geometry: the BVH must survive collapsing from three leaves
        // to the single floor and growing back on every cycle.
        for _ in 0..4 {
            let old = assert_sensor(&mut app, player, Vec2::new(3., 2.), -14.);
            let old_body_shape = app.world().get::<RapierColliderHandle>(player).unwrap().0;
            let old_sensor_shape = app.world().get::<RapierColliderHandle>(old).unwrap().0;
            app.world_mut().entity_mut(player).remove::<Collider>();
            if !immediate {
                app.update();
                assert!(app.world().get_entity(old).is_err());
                assert!(
                    !app.world()
                        .get::<GroundDetection>(player)
                        .unwrap()
                        .on_ground
                );
            }
            app.world_mut()
                .entity_mut(player)
                .insert(Collider::cuboid(6., 14.));
            app.world_mut().write_message(CollisionEvent::Started(
                old,
                floor,
                CollisionEventFlags::empty(),
            ));
            app.update();
            let new = assert_sensor(&mut app, player, Vec2::new(3., 2.), -14.);
            assert_ne!(old, new);
            assert!(app.world().get_entity(old).is_err());
            let body_shape = app.world().get::<RapierColliderHandle>(player).unwrap().0;
            let sensor_shape = app.world().get::<RapierColliderHandle>(new).unwrap().0;
            assert_ne!(old_body_shape, body_shape);
            assert_ne!(old_sensor_shape, sensor_shape);
            let context = app
                .world_mut()
                .query::<&RapierContextColliders>()
                .single(app.world())
                .unwrap();
            assert_eq!(context.colliders.len(), 3);
            assert_eq!(context.entity2collider().len(), 3);
            assert!(!context.colliders.contains(old_body_shape));
            assert!(!context.colliders.contains(old_sensor_shape));
            assert_eq!(context.entity2collider().get(&player), Some(&body_shape));
            assert_eq!(context.entity2collider().get(&new), Some(&sensor_shape));
            assert!(!context.entity2collider().contains_key(&old));
            let body = app.world().get::<RapierRigidBodyHandle>(player).unwrap().0;
            assert_eq!(context.colliders[body_shape].parent(), Some(body));
            assert_eq!(context.colliders[sensor_shape].parent(), Some(body));
            assert!(
                !app.world()
                    .get::<GroundDetection>(player)
                    .unwrap()
                    .on_ground
            );
            for _ in 0..6 {
                app.update();
            }
            assert!(
                app.world()
                    .get::<GroundDetection>(player)
                    .unwrap()
                    .on_ground
            );
        }
    }
}

#[test]
fn live_collider_replacement_refreshes_ground_contacts_and_jump_eligibility() {
    let mut app = App::new();
    app.add_plugins((
        MinimalPlugins,
        TransformPlugin,
        RapierPhysicsPlugin::<NoUserData>::pixels_per_meter(100.),
        ground_detection::GroundDetectionPlugin,
        player::PlayerPlugin,
    ))
    .init_resource::<ButtonInput<KeyCode>>()
    .insert_resource(TimestepMode::Fixed {
        dt: 1. / 60.,
        substeps: 1,
    });
    let player = app
        .world_mut()
        .spawn((
            Player,
            Climber::default(),
            GroundDetection::default(),
            GravityScale(0.),
            Velocity::zero(),
            RigidBody::KinematicVelocityBased,
            Collider::cuboid(6., 14.),
            Transform::from_xyz(0., 20., 0.),
        ))
        .id();
    app.world_mut().spawn((
        RigidBody::Fixed,
        ActiveCollisionTypes::all(),
        Collider::cuboid(20., 2.),
        Transform::from_xyz(0., 4., 0.),
    ));
    for _ in 0..6 {
        app.update();
    }
    assert!(
        app.world()
            .get::<GroundDetection>(player)
            .unwrap()
            .on_ground
    );
    let original = assert_sensor(&mut app, player, Vec2::new(3., 2.), -14.);
    app.world_mut()
        .entity_mut(player)
        .insert(Collider::cuboid(6., 14.));
    app.update();
    assert_eq!(
        assert_sensor(&mut app, player, Vec2::new(3., 2.), -14.),
        original
    );
    assert!(
        app.world()
            .get::<GroundDetection>(player)
            .unwrap()
            .on_ground
    );

    app.world_mut()
        .entity_mut(player)
        .insert(Collider::cuboid(10., 6.));
    app.update();
    let resized = assert_sensor(&mut app, player, Vec2::new(5., 2.), -6.);
    assert_ne!(original, resized);
    assert!(app.world().get_entity(original).is_err());
    assert!(
        !app.world()
            .get::<GroundDetection>(player)
            .unwrap()
            .on_ground
    );
    assert!(app
        .world()
        .get::<GroundSensor>(resized)
        .unwrap()
        .intersecting_ground_entities
        .is_empty());
    for _ in 0..6 {
        app.update();
    }
    assert_eq!(
        assert_sensor(&mut app, player, Vec2::new(5., 2.), -6.),
        resized
    );
    app.world_mut()
        .resource_mut::<ButtonInput<KeyCode>>()
        .press(KeyCode::Space);
    app.update();
    assert_eq!(app.world().get::<Velocity>(player).unwrap().linvel.y, 0.);
    app.world_mut()
        .resource_mut::<ButtonInput<KeyCode>>()
        .reset_all();

    // Only a new real overlap at the resized foot makes jumping available.
    let raised_ground = app
        .world_mut()
        .spawn((
            RigidBody::Fixed,
            ActiveCollisionTypes::all(),
            Collider::cuboid(20., 1.),
            Transform::from_xyz(0., 12., 0.),
        ))
        .id();
    for _ in 0..6 {
        app.update();
    }
    assert!(
        app.world()
            .get::<GroundDetection>(player)
            .unwrap()
            .on_ground
    );
    assert!(app
        .world()
        .get::<GroundSensor>(resized)
        .unwrap()
        .intersecting_ground_entities
        .contains(&raised_ground));
    app.world_mut()
        .resource_mut::<ButtonInput<KeyCode>>()
        .press(KeyCode::Space);
    app.update();
    assert_eq!(app.world().get::<Velocity>(player).unwrap().linvel.y, 500.);
    app.world_mut()
        .resource_mut::<ButtonInput<KeyCode>>()
        .reset_all();

    app.world_mut().entity_mut(player).insert((
        Collider::ball(8.),
        Velocity::zero(),
        Transform::from_xyz(0., 20., 0.),
    ));
    app.update();
    assert!(
        !app.world()
            .get::<GroundDetection>(player)
            .unwrap()
            .on_ground
    );
    assert_eq!(
        app.world_mut()
            .query::<&GroundSensor>()
            .iter(app.world())
            .count(),
        0
    );
    for _ in 0..3 {
        app.update();
    }
    assert!(
        !app.world()
            .get::<GroundDetection>(player)
            .unwrap()
            .on_ground
    );
    app.world_mut()
        .entity_mut(player)
        .insert(Collider::cuboid(6., 14.));
    for _ in 0..6 {
        app.update();
    }
    assert_sensor(&mut app, player, Vec2::new(3., 2.), -14.);
    assert!(
        app.world()
            .get::<GroundDetection>(player)
            .unwrap()
            .on_ground
    );
}

// LDtk scales an entity by authored size / tile size (0.75 for the shipped
// Player), and Rapier then marks the body's collider changed.
#[test]
fn scaled_player_stands_on_real_ground_and_jumps() {
    for scale in [0.5, 0.75, 1., 2.] {
        let mut app = App::new();
        app.add_plugins((
            MinimalPlugins,
            TransformPlugin,
            RapierPhysicsPlugin::<NoUserData>::pixels_per_meter(100.),
            ground_detection::GroundDetectionPlugin,
            player::PlayerPlugin,
        ))
        .init_resource::<ButtonInput<KeyCode>>()
        .insert_resource(TimestepMode::Fixed {
            dt: 1. / 60.,
            substeps: 1,
        });
        app.world_mut().spawn((
            RigidBody::Fixed,
            Collider::cuboid(100., 8.),
            Transform::from_xyz(0., -8., 0.),
        ));
        let player = app
            .world_mut()
            .spawn((
                Player,
                Climber::default(),
                GroundDetection::default(),
                Velocity::zero(),
                RigidBody::Dynamic,
                LockedAxes::ROTATION_LOCKED,
                Collider::cuboid(6., 14.),
                Transform::from_xyz(0., 14. * scale + 1., 0.).with_scale(Vec3::splat(scale)),
            ))
            .id();
        for _ in 0..60 {
            app.update();
        }
        assert!(
            app.world()
                .get::<GroundDetection>(player)
                .unwrap()
                .on_ground,
            "scale {scale}: resting player is not grounded"
        );
        let sensor = assert_sensor(&mut app, player, Vec2::new(3., 2.) * scale, -14.);
        // Reinserting the authored shape keeps the matching sensor.
        app.world_mut()
            .entity_mut(player)
            .insert(Collider::cuboid(6., 14.));
        for _ in 0..3 {
            app.update();
        }
        assert_eq!(
            assert_sensor(&mut app, player, Vec2::new(3., 2.) * scale, -14.),
            sensor
        );
        app.world_mut()
            .resource_mut::<ButtonInput<KeyCode>>()
            .press(KeyCode::Space);
        app.update();
        assert!(
            app.world().get::<Velocity>(player).unwrap().linvel.y > 400.,
            "scale {scale}: grounded player did not jump"
        );
    }
}

fn assert_sensor(app: &mut App, player: Entity, half_extents: Vec2, y: f32) -> Entity {
    let (entity, sensor, collider, transform, parent) = app
        .world_mut()
        .query::<(Entity, &GroundSensor, &Collider, &Transform, &ChildOf)>()
        .single(app.world())
        .unwrap();
    assert_eq!(sensor.ground_detection_entity, player);
    assert_eq!(parent.parent(), player);
    assert_eq!(collider.as_cuboid().unwrap().half_extents(), half_extents);
    assert_eq!(transform.translation, Vec3::new(0., y, 0.));
    entity
}

#[test]
fn contact_changes_do_not_republish_climbing_gravity() {
    for base in [2.5, 0.] {
        let mut app = app();
        let ladder = app.world_mut().spawn(LadderBundle::default()).id();
        let other = app.world_mut().spawn(LadderBundle::default()).id();
        let body = app
            .world_mut()
            .spawn((
                Climber {
                    climbing: true,
                    intersecting_climbables: HashSet::from([ladder]),
                },
                GravityScale(base),
            ))
            .id();
        let gravity_state = |app: &App| {
            let entity = app.world().entity(body);
            let gravity = entity.get_ref::<GravityScale>().unwrap();
            (gravity.0, gravity.last_changed())
        };

        app.update();
        let suppressed = gravity_state(&app);
        assert_eq!(suppressed.0, 0.);
        let flags = CollisionEventFlags::empty();
        for (event, expected_contact) in [
            (CollisionEvent::Started(body, other, flags), true),
            (CollisionEvent::Stopped(body, other, flags), false),
        ] {
            app.world_mut().write_message(event);
            app.update();
            assert_eq!(
                app.world()
                    .get::<Climber>(body)
                    .unwrap()
                    .intersecting_climbables
                    .contains(&other),
                expected_contact
            );
            assert_eq!(gravity_state(&app), suppressed);
        }

        app.world_mut().get_mut::<Climber>(body).unwrap().climbing = false;
        app.update();
        let restored = gravity_state(&app);
        assert_eq!(restored.0, base);
        assert_eq!(restored.1 != suppressed.1, base != 0.);
    }
}

#[test]
fn contact_change_preserves_an_intervening_gravity_base() {
    let mut app = app();
    let ladder = app.world_mut().spawn(LadderBundle::default()).id();
    let body = app
        .world_mut()
        .spawn((
            Climber {
                climbing: true,
                ..default()
            },
            GravityScale(2.5),
        ))
        .id();
    app.update();
    assert_eq!(app.world().get::<GravityScale>(body).unwrap().0, 0.);

    app.world_mut().get_mut::<GravityScale>(body).unwrap().0 = 0.75;
    app.world_mut().write_message(CollisionEvent::Started(
        body,
        ladder,
        CollisionEventFlags::empty(),
    ));
    app.update();
    assert_eq!(app.world().get::<GravityScale>(body).unwrap().0, 0.);

    app.world_mut().get_mut::<Climber>(body).unwrap().climbing = false;
    app.update();
    assert_eq!(app.world().get::<GravityScale>(body).unwrap().0, 0.75);
}

#[test]
fn removing_climber_restores_owned_gravity_before_rapier_step() {
    let mut app = App::new();
    app.add_plugins((
        MinimalPlugins,
        TransformPlugin,
        RapierPhysicsPlugin::<NoUserData>::pixels_per_meter(100.),
        climbing::ClimbingPlugin,
    ))
    .insert_resource(TimestepMode::Fixed {
        dt: 1. / 60.,
        substeps: 1,
    });
    let body = app
        .world_mut()
        .spawn((
            Climber {
                climbing: true,
                ..default()
            },
            GravityScale(2.5),
            RigidBody::Dynamic,
            Collider::cuboid(6., 14.),
            Velocity::zero(),
            Transform::default(),
        ))
        .id();
    app.update();
    assert_eq!(app.world().get::<GravityScale>(body).unwrap().0, 0.);
    app.world_mut().entity_mut(body).remove::<Climber>();
    app.update();
    assert_eq!(app.world().get::<GravityScale>(body).unwrap().0, 2.5);
    assert!(app.world().get::<Velocity>(body).unwrap().linvel.y < 0.);

    // Re-add and leave normally; preserve the pre-climb nondefault setting.
    app.world_mut().entity_mut(body).insert(Climber {
        climbing: true,
        ..default()
    });
    app.update();
    app.world_mut().get_mut::<Climber>(body).unwrap().climbing = false;
    app.update();
    assert_eq!(app.world().get::<GravityScale>(body).unwrap().0, 2.5);
    // An unrelated gravity override while climbing belongs to its own author.
    app.world_mut().get_mut::<Climber>(body).unwrap().climbing = true;
    app.update();
    app.world_mut().get_mut::<GravityScale>(body).unwrap().0 = 0.75;
    app.world_mut().entity_mut(body).remove::<Climber>();
    app.update();
    assert_eq!(app.world().get::<GravityScale>(body).unwrap().0, 0.75);
    app.world_mut().entity_mut(body).insert(Climber {
        climbing: true,
        ..default()
    });
    app.update();
    // Removal plus readdition before the next system run starts fresh ownership.
    app.world_mut().entity_mut(body).remove::<Climber>();
    app.world_mut().entity_mut(body).insert(Climber {
        climbing: true,
        ..default()
    });
    app.update();
    assert_eq!(app.world().get::<GravityScale>(body).unwrap().0, 0.);
    app.world_mut().entity_mut(body).remove::<Climber>();
    app.update();
    assert_eq!(app.world().get::<GravityScale>(body).unwrap().0, 0.75);
    app.world_mut().entity_mut(body).insert(Climber {
        climbing: true,
        ..default()
    });
    app.update();
    app.world_mut().despawn(body);
    app.update();
    assert!(app.world().get_entity(body).is_err());
}

#[test]
fn gravity_component_generations_reacquire_only_the_new_base() {
    for same_frame in [false, true] {
        let mut app = App::new();
        app.add_plugins((
            MinimalPlugins,
            TransformPlugin,
            RapierPhysicsPlugin::<NoUserData>::pixels_per_meter(100.),
        ))
        .init_resource::<climbing::GravityInsertions>()
        .add_observer(climbing::observe_gravity_insert)
        .add_systems(Update, climbing::ignore_gravity_if_climbing)
        .insert_resource(TimestepMode::Fixed {
            dt: 1. / 60.,
            substeps: 1,
        });
        // A non-player Climber is not dirtied every frame by player controls.
        let body = app
            .world_mut()
            .spawn((
                Climber {
                    climbing: true,
                    ..default()
                },
                GravityScale(2.5),
                RigidBody::Dynamic,
                Collider::cuboid(6., 14.),
                Velocity::zero(),
                Transform::default(),
            ))
            .id();
        app.update();
        assert_eq!(app.world().get::<GravityScale>(body).unwrap().0, 0.);
        app.world_mut().entity_mut(body).remove::<GravityScale>();
        if !same_frame {
            app.update();
            assert!(app.world().get::<GravityScale>(body).is_none());
        }
        app.world_mut().entity_mut(body).insert(GravityScale(0.75));
        app.world_mut().entity_mut(body).insert(Velocity::zero());
        app.update();
        assert_eq!(app.world().get::<GravityScale>(body).unwrap().0, 0.);
        assert_eq!(app.world().get::<Velocity>(body).unwrap().linvel.y, 0.);
        app.world_mut().get_mut::<Climber>(body).unwrap().climbing = false;
        app.update();
        assert_eq!(app.world().get::<GravityScale>(body).unwrap().0, 0.75);
        assert!(app.world().get::<Velocity>(body).unwrap().linvel.y < 0.);

        // Inserting over an existing component is a new generation too;
        // ordinary mutable writes from another feature are not insertions.
        app.world_mut().get_mut::<Climber>(body).unwrap().climbing = true;
        app.update();
        app.world_mut().entity_mut(body).insert(GravityScale(1.5));
        app.update();
        assert_eq!(app.world().get::<GravityScale>(body).unwrap().0, 0.);
        app.world_mut().get_mut::<Climber>(body).unwrap().climbing = false;
        app.update();
        assert_eq!(app.world().get::<GravityScale>(body).unwrap().0, 1.5);

        // Simultaneously retiring both components cannot restore the old base
        // into the new generation, including a legitimate zero base.
        app.world_mut().get_mut::<Climber>(body).unwrap().climbing = true;
        app.update();
        app.world_mut()
            .entity_mut(body)
            .remove::<(GravityScale, Climber)>();
        app.world_mut().entity_mut(body).insert((
            GravityScale(0.),
            Climber {
                climbing: true,
                ..default()
            },
        ));
        app.update();
        app.world_mut().entity_mut(body).remove::<Climber>();
        app.update();
        assert_eq!(app.world().get::<GravityScale>(body).unwrap().0, 0.);

        app.world_mut().entity_mut(body).insert(Climber {
            climbing: true,
            ..default()
        });
        app.update();
        app.world_mut().get_mut::<GravityScale>(body).unwrap().0 = 1.25;
        app.world_mut().entity_mut(body).remove::<Climber>();
        app.update();
        assert_eq!(app.world().get::<GravityScale>(body).unwrap().0, 1.25);
        app.world_mut().entity_mut(body).remove::<GravityScale>();
        app.update();
        assert!(app.world().get::<GravityScale>(body).is_none());
        app.world_mut().despawn(body);
        app.update();
        assert!(app.world().get_entity(body).is_err());
    }
}

#[test]
fn replaced_ladder_collider_reopens_contact_with_real_physics() {
    #[derive(Resource)]
    struct Replace(Option<Entity>);

    fn replace_ladder_collider(mut commands: Commands, mut replace: ResMut<Replace>) {
        if let Some(ladder) = replace.0.take() {
            commands
                .entity(ladder)
                .remove::<Collider>()
                .insert(Collider::cuboid(8., 8.));
        }
    }

    // Without GroundDetectionPlugin, so ladder retirement alone must give the
    // replacement a new Rapier collider. Replace before the update, after the
    // control systems, and after physics.
    for when in ["before update", "after control", "after physics"] {
        let mut app = App::new();
        app.add_plugins((
            MinimalPlugins,
            TransformPlugin,
            RapierPhysicsPlugin::<NoUserData>::pixels_per_meter(100.),
            climbing::ClimbingPlugin,
        ))
        .insert_resource(Replace(None))
        .insert_resource(TimestepMode::Fixed {
            dt: 1. / 60.,
            substeps: 1,
        });
        if when == "after control" {
            app.add_systems(
                Update,
                replace_ladder_collider.after(crate::ControlSet::Gravity),
            );
        } else if when == "after physics" {
            app.add_systems(Last, replace_ladder_collider);
        }
        let climber = app
            .world_mut()
            .spawn((
                Climber::default(),
                RigidBody::KinematicVelocityBased,
                Collider::cuboid(6., 14.),
                Transform::from_xyz(0., 20., 0.),
            ))
            .id();
        let mut ladder = LadderBundle::default();
        ladder.sensor_bundle.collider = Collider::cuboid(8., 8.);
        ladder.sensor_bundle.active_events = ActiveEvents::COLLISION_EVENTS;
        let ladder = app
            .world_mut()
            .spawn((
                ladder,
                RigidBody::Fixed,
                ActiveCollisionTypes::all(),
                Transform::from_xyz(0., 20., 0.),
            ))
            .id();
        let in_range = |app: &mut App| {
            app.update();
            app.world()
                .get::<Climber>(climber)
                .unwrap()
                .intersecting_climbables
                .contains(&ladder)
        };
        for _ in 0..5 {
            in_range(&mut app);
        }
        assert!(in_range(&mut app), "{when}");
        let old_handle = app.world().get::<RapierColliderHandle>(ladder).unwrap().0;
        if when == "before update" {
            app.world_mut()
                .entity_mut(ladder)
                .remove::<Collider>()
                .insert(Collider::cuboid(8., 8.));
        } else {
            app.world_mut().resource_mut::<Replace>().0 = Some(ladder);
            assert!(in_range(&mut app), "{when}");
        }
        assert!(!in_range(&mut app), "{when}");
        assert!(in_range(&mut app), "{when}");
        let new_handle = app.world().get::<RapierColliderHandle>(ladder).unwrap().0;
        assert_ne!(new_handle, old_handle, "{when}");
    }
}
