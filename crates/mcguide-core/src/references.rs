use crate::{MarkerKind, Registry, TextToken, parser::valid_identifier, registry::label};

pub fn text_tokens(text: &str, registry: &Registry) -> Vec<TextToken> {
    let mut tokens = Vec::new();
    let mut rest = text;
    let mut plain = String::new();
    while let Some(open) = rest.find('[') {
        plain.push_str(&rest[..open]);
        rest = &rest[open + 1..];
        let Some(close) = rest.find(']') else {
            plain.push('[');
            break;
        };
        let name = &rest[..close];
        let mob = name.strip_prefix("mob:");
        let name = mob.unwrap_or(name);
        if !valid_identifier(name) {
            plain.push('[');
            continue;
        }
        if !plain.is_empty() {
            tokens.push(TextToken::Text {
                text: std::mem::take(&mut plain),
            });
        }
        let id = if name.contains(':') {
            name.into()
        } else {
            format!("minecraft:{name}")
        };
        let kind = if mob.is_some() {
            registry
                .validate_marker(MarkerKind::Mob, &id)
                .ok()
                .map(|_| "mob")
        } else {
            registry.reference_kind(&id)
        };
        tokens.push(TextToken::Reference {
            label: label(&id),
            id,
            kind: kind.unwrap_or("unknown").into(),
            known: kind.is_some(),
        });
        rest = &rest[close + 1..];
    }
    plain.push_str(rest);
    if !plain.is_empty() {
        tokens.push(TextToken::Text { text: plain });
    }
    tokens
}
