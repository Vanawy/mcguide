use crate::{BlockState, MarkerKind};
use serde::{Deserialize, Serialize};
use std::{
    collections::{BTreeMap, BTreeSet},
    sync::OnceLock,
};

type PropertyValues = BTreeMap<String, Vec<String>>;
#[derive(Deserialize)]
struct BlockDefinition(PropertyValues, BTreeMap<String, String>);

pub struct Registry {
    blocks: BTreeMap<String, BlockDefinition>,
    items: BTreeSet<String>,
    mobs: BTreeSet<String>,
}

#[derive(Clone, Serialize)]
pub struct CatalogEntry {
    pub id: String,
    pub label: String,
    pub kind: &'static str,
}

pub fn registry() -> &'static Registry {
    static REGISTRY: OnceLock<Registry> = OnceLock::new();
    REGISTRY.get_or_init(|| Registry {
        mobs: serde_json::from_str::<Vec<String>>(include_str!("../data/26.3/mobs.json"))
            .expect("vendored mob registry must be valid")
            .into_iter()
            .map(|id| format!("minecraft:{id}"))
            .collect(),
        blocks: serde_json::from_str::<BTreeMap<String, BlockDefinition>>(include_str!(
            "../data/26.3/blocks.json"
        ))
        .expect("vendored block registry must be valid")
        .into_iter()
        .map(|(id, data)| (format!("minecraft:{id}"), data))
        .collect(),
        items: serde_json::from_str::<Vec<String>>(include_str!("../data/26.3/items.json"))
            .expect("vendored item registry must be valid")
            .into_iter()
            .map(|id| format!("minecraft:{id}"))
            .collect(),
    })
}

impl Registry {
    pub fn validate(&self, state: &BlockState) -> Result<(), String> {
        let definition = self.blocks.get(&state.id).ok_or_else(|| {
            format!(
                "Unknown Java 26.3 block `{}`. Build commands require a block ID, not an item ID.",
                state.id
            )
        })?;
        for (key, value) in &state.properties {
            let values = definition
                .0
                .get(key)
                .ok_or_else(|| format!("Block `{}` has no `{key}` property.", state.id))?;
            if !values.contains(value) {
                return Err(format!(
                    "Invalid `{key}={value}` for `{}`; allowed values: {}.",
                    state.id,
                    values.join(", ")
                ));
            }
        }
        if matches!(
            state.id.as_str(),
            "minecraft:air" | "minecraft:cave_air" | "minecraft:void_air"
        ) {
            return Err(
                "Air is an empty position; use `- expected_block @ x,y,z` to remove a block."
                    .into(),
            );
        }
        Ok(())
    }

    pub fn normalize(&self, state: &BlockState) -> BlockState {
        let mut properties = self
            .blocks
            .get(&state.id)
            .map(|d| d.1.clone())
            .unwrap_or_default();
        properties.extend(state.properties.clone());
        // Missing wire directions encode automatic connection intent. Keep that
        // intent reversible; the renderer projection resolves it from neighbors.
        if state.id == "minecraft:redstone_wire" {
            for key in ["north", "east", "south", "west"] {
                if !state.properties.contains_key(key) {
                    properties.remove(key);
                }
            }
        }
        BlockState {
            id: state.id.clone(),
            properties,
        }
    }

    pub(crate) fn default_property(&self, id: &str, key: &str) -> Option<&str> {
        self.blocks.get(id)?.1.get(key).map(String::as_str)
    }

    pub fn validate_marker(&self, kind: MarkerKind, id: &str) -> Result<(), String> {
        let entries = match kind {
            MarkerKind::Item => &self.items,
            MarkerKind::Mob => &self.mobs,
        };
        if entries.contains(id) {
            Ok(())
        } else {
            Err(format!(
                "Unknown {} `{id}` in the pinned Java 26.3 registry.",
                kind.name()
            ))
        }
    }

    pub fn reference_kind(&self, id: &str) -> Option<&'static str> {
        if self.items.contains(id) {
            Some("item")
        } else if self.blocks.contains_key(id) {
            Some("block")
        } else {
            None
        }
    }

    pub fn properties(&self, id: &str) -> Option<&PropertyValues> {
        self.blocks.get(id).map(|d| &d.0)
    }

    pub fn catalog(&self) -> Vec<CatalogEntry> {
        let mut entries = self
            .items
            .iter()
            .map(|id| CatalogEntry {
                id: id.clone(),
                label: label(id),
                kind: "item",
            })
            .collect::<Vec<_>>();
        entries.extend(self.blocks.keys().map(|id| CatalogEntry {
            id: id.clone(),
            label: label(id),
            kind: "block",
        }));
        entries.extend(self.mobs.iter().map(|id| CatalogEntry {
            id: id.clone(),
            label: label(id),
            kind: "mob",
        }));
        entries
    }
}

pub(crate) fn label(id: &str) -> String {
    id.strip_prefix("minecraft:")
        .unwrap_or(id)
        .split('_')
        .map(|word| {
            let mut chars = word.chars();
            chars
                .next()
                .map(|c| c.to_uppercase().collect::<String>() + chars.as_str())
                .unwrap_or_default()
        })
        .collect::<Vec<_>>()
        .join(" ")
}
