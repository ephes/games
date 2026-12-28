//! NexNex: a platformer about trading places with light.
//!
//! [`level`] reads the LDtk project, [`sim`] holds the rules. Both are free of
//! Bevy, so levels can be played headless by tests and by the route solver.

pub mod decor;
pub mod level;
pub mod replay;
pub mod sim;
