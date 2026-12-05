use mcguide_engine::{EcsWorld, create_world, select_step as select, snapshot as render_snapshot};
use serde::Serialize;
use std::cell::RefCell;
use wasm_bindgen::prelude::*;

thread_local! { static STATE: RefCell<Option<EcsWorld>> = const { RefCell::new(None) }; }

fn value(data: &impl Serialize) -> Result<JsValue, JsValue> {
    data.serialize(&serde_wasm_bindgen::Serializer::json_compatible())
        .map_err(|error| JsValue::from_str(&error.to_string()))
}

/// Invalid source leaves the last valid ECS world untouched.
#[wasm_bindgen]
pub fn load_source(source: &str) -> Result<JsValue, JsValue> {
    let result = mcguide_core::compile(source);
    if let Some(guide) = &result.guide {
        STATE.with(|state| {
            let mut world = create_world(guide.clone());
            let _ = select(&mut world, 0);
            *state.borrow_mut() = Some(world);
        });
    }
    value(&result)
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
