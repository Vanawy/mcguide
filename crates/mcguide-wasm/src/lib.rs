use mcguide_engine::{EcsWorld, create_world, select_step as select, snapshot as render_snapshot};
use serde::Serialize;
use std::cell::RefCell;
use wasm_bindgen::prelude::*;

thread_local! { static STATE: RefCell<Option<EcsWorld>> = const { RefCell::new(None) }; }

fn value(data: &impl Serialize) -> Result<JsValue, JsValue> {
    data.serialize(&serde_wasm_bindgen::Serializer::json_compatible())
        .map_err(|error| JsValue::from_str(&error.to_string()))
}

/// Reader projection after placeholder substitution, with full neighbor context.
#[wasm_bindgen]
pub fn resolve_connections(input: JsValue) -> Result<JsValue, JsValue> {
    let input: mcguide_core::RenderStates = serde_wasm_bindgen::from_value(input)
        .map_err(|error| JsValue::from_str(&error.to_string()))?;
    value(&mcguide_core::resolve_connections(input))
}

/// Invalid source leaves the last valid ECS world untouched.
#[wasm_bindgen]
pub fn load_source(source: &str) -> Result<JsValue, JsValue> {
    load_with_budget(source, mcguide_core::DEFAULT_BUDGET as f64)
}

#[wasm_bindgen]
pub fn load_with_budget(source: &str, budget: f64) -> Result<JsValue, JsValue> {
    let result = mcguide_core::compile_with_budget(source, checked_budget(budget)?);
    if let Some(guide) = &result.guide {
        STATE.with(|state| {
            let mut world = create_world(guide.clone());
            let _ = select(&mut world, 0);
            *state.borrow_mut() = Some(world);
        });
    }
    value(&result)
}

fn checked_budget(budget: f64) -> Result<u64, JsValue> {
    if budget.is_finite()
        && budget >= 1.0
        && budget.fract() == 0.0
        && budget <= 9_007_199_254_740_991.0
    {
        Ok(budget as u64)
    } else {
        Err(JsValue::from_str("Budget must be a positive safe integer."))
    }
}

#[wasm_bindgen]
pub fn migrate_source(source: &str, budget: f64) -> Result<JsValue, JsValue> {
    value(&mcguide_core::migrate(source, checked_budget(budget)?))
}

#[wasm_bindgen]
pub fn migrate_and_load(source: &str, budget: f64) -> Result<JsValue, JsValue> {
    let result = mcguide_core::migrate(source, checked_budget(budget)?);
    if let Some(guide) = result
        .source
        .as_ref()
        .and(result.compilation.guide.as_ref())
    {
        STATE.with(|state| {
            let mut world = create_world(guide.clone());
            let _ = select(&mut world, 0);
            *state.borrow_mut() = Some(world);
        });
    }
    value(&result)
}

#[wasm_bindgen]
pub fn normalize_block(state: JsValue) -> Result<JsValue, JsValue> {
    let state: mcguide_core::BlockState =
        serde_wasm_bindgen::from_value(state).map_err(|e| JsValue::from_str(&e.to_string()))?;
    mcguide_core::registry()
        .validate(&state)
        .map_err(|e| JsValue::from_str(&e))?;
    value(&mcguide_core::registry().normalize(&state))
}

#[wasm_bindgen]
pub fn resource_counts(choices: JsValue, include_temporary: bool) -> Result<JsValue, JsValue> {
    let choices: mcguide_core::ReaderChoices =
        serde_wasm_bindgen::from_value(choices).map_err(|e| JsValue::from_str(&e.to_string()))?;
    STATE.with(|state| {
        let borrow = state.borrow();
        let world = borrow
            .as_ref()
            .ok_or_else(|| JsValue::from_str("No valid guide is loaded."))?;
        let report = mcguide_core::resource_summary(
            &world.resource::<mcguide_engine::Guide>().0,
            &choices,
            include_temporary,
        )
        .map_err(|e| JsValue::from_str(&e))?;
        value(&report)
    })
}

#[wasm_bindgen]
pub fn select_step(index: usize) -> Result<JsValue, JsValue> {
    STATE.with(|state| {
        let mut borrow = state.borrow_mut();
        let world = borrow
            .as_mut()
            .ok_or_else(|| JsValue::from_str("No valid guide is loaded."))?;
        select(world, index).map_err(|message| JsValue::from_str(&message))?;
        value(&render_snapshot(world))
    })
}

/// A browser selection includes resolved reader geometry, computed in its worker.
/// The logical snapshot export remains available to native/authoring consumers.
#[wasm_bindgen]
pub fn select_reader_step(index: usize, choices: JsValue) -> Result<JsValue, JsValue> {
    read_step(index, choices, false)
}

#[wasm_bindgen]
pub fn preview_reader_step(index: usize, choices: JsValue) -> Result<JsValue, JsValue> {
    read_step(index, choices, true)
}

fn read_step(index: usize, choices: JsValue, preview: bool) -> Result<JsValue, JsValue> {
    let choices: mcguide_core::ReaderChoices = serde_wasm_bindgen::from_value(choices)
        .map_err(|error| JsValue::from_str(&error.to_string()))?;
    // Reject invalid reader state before changing the logical selection.
    let choices =
        mcguide_core::normalize_choices(&choices).map_err(|error| JsValue::from_str(&error))?;
    STATE.with(|state| {
        let mut borrow = state.borrow_mut();
        let world = borrow
            .as_mut()
            .ok_or_else(|| JsValue::from_str("No valid guide is loaded."))?;
        let previous = world.resource::<mcguide_engine::Selection>().0.unwrap_or(0);
        select(world, index).map_err(|message| JsValue::from_str(&message))?;
        let result = mcguide_engine::reader_snapshot(world, &choices);
        if preview {
            select(world, previous).map_err(|message| JsValue::from_str(&message))?;
        }
        value(&result.map_err(|message| JsValue::from_str(&message))?)
    })
}

/// Capture a thumbnail snapshot without changing the user's selected step.
#[wasm_bindgen]
pub fn preview_step(index: usize) -> Result<JsValue, JsValue> {
    STATE.with(|state| {
        let mut borrow = state.borrow_mut();
        let world = borrow
            .as_mut()
            .ok_or_else(|| JsValue::from_str("No valid guide is loaded."))?;
        let previous = world.resource::<mcguide_engine::Selection>().0.unwrap_or(0);
        select(world, index).map_err(|message| JsValue::from_str(&message))?;
        let result = render_snapshot(world);
        select(world, previous).map_err(|message| JsValue::from_str(&message))?;
        value(&result)
    })
}

#[wasm_bindgen]
pub fn catalog() -> Result<JsValue, JsValue> {
    value(&mcguide_core::registry().catalog())
}

#[wasm_bindgen]
pub fn parse_text(text: &str) -> Result<JsValue, JsValue> {
    value(&mcguide_core::text_tokens(text, mcguide_core::registry()))
}

#[wasm_bindgen]
pub fn block_properties(id: &str) -> Result<JsValue, JsValue> {
    let id = if id.contains(':') {
        id.to_owned()
    } else {
        format!("minecraft:{id}")
    };
    value(&mcguide_core::registry().properties(&id))
}
