use crate::{Position, Region, Span};

pub fn region(text: &str, span: Span, allow_ranges: bool) -> Result<Region, String> {
    let parts: Vec<_> = text.split("..").collect();
    if parts.len() > 2 || (parts.len() == 2 && !allow_ranges) {
        return Err("Ranges require `mcguide 2` and exactly two corners.".into());
    }
    let from = point(parts[0])?;
    let to = if parts.len() == 2 {
        point(parts[1])?
    } else {
        from
    };
    Ok(Region {
        min: Position(std::array::from_fn(|a| from.0[a].min(to.0[a]))),
        max: Position(std::array::from_fn(|a| from.0[a].max(to.0[a]))),
        identical_corners: parts.len() == 2 && from == to,
        span,
    })
}

fn point(text: &str) -> Result<Position, String> {
    let parts: Vec<_> = text.split(',').map(str::trim).collect();
    if parts.len() != 3 {
        return Err(format!(
            "Expected three integer coordinates; found `{}`.",
            text.trim()
        ));
    }
    let mut values = [0; 3];
    for (a, part) in parts.iter().enumerate() {
        let digits = part.strip_prefix(['+', '-']).unwrap_or(part);
        if digits.is_empty() || !digits.bytes().all(|c| c.is_ascii_digit()) {
            return Err(format!("Coordinate `{part}` must be an integer."));
        }
        values[a] = part.parse().map_err(|_| {
            format!(
                "Coordinate `{part}` must be between {} and {}.",
                i32::MIN,
                i32::MAX
            )
        })?;
    }
    Ok(Position(values))
}

/// Byte offsets are into the original prose, including any preceding slash run.
pub(crate) struct Candidate {
    pub start: usize,
    pub marker: usize,
    pub end: usize,
}

pub(crate) fn candidates(text: &str) -> Vec<Candidate> {
    let mut result = Vec::new();
    let mut i = 0;
    while i < text.len() {
        let c = text[i..].chars().next().unwrap();
        let boundary = i == 0
            || text[..i]
                .chars()
                .next_back()
                .is_some_and(|c| c.is_whitespace() || "([{\"'‘“".contains(c));
        if boundary && (c == '@' || c == '\\') {
            let start = i;
            let mut marker = i;
            while text.as_bytes().get(marker) == Some(&b'\\') {
                marker += 1;
            }
            if text.as_bytes().get(marker) == Some(&b'@') {
                let mut digit = marker + 1;
                if matches!(text.as_bytes().get(digit), Some(b'+' | b'-')) {
                    digit += 1;
                }
                if text.as_bytes().get(digit).is_some_and(u8::is_ascii_digit) {
                    let word_start = text[..start]
                        .rfind(char::is_whitespace)
                        .map_or(0, |p| p + 1);
                    let word_end = text[marker..]
                        .find(char::is_whitespace)
                        .map_or(text.len(), |p| marker + p);
                    let word = &text[word_start..word_end];
                    if !word.contains("://") && !word.to_ascii_lowercase().starts_with("mailto:") {
                        let end = text[marker..]
                            .char_indices()
                            .find(|(_, c)| c.is_whitespace() || "()[]{}\"'‘’“”!?;:…".contains(*c))
                            .map_or(text.len(), |(p, _)| marker + p);
                        result.push(Candidate { start, marker, end });
                        i = end;
                        continue;
                    }
                }
            }
        }
        i += c.len_utf8();
    }
    result
}

pub(crate) fn reference(text: &str, span: Span) -> Result<(Region, usize), String> {
    let body = &text[1..];
    for suffix in ["", ".,", ",.", ".", ","] {
        if let Some(value) = body.strip_suffix(suffix)
            && let Ok(bounds) = region(value, span, true)
        {
            return Ok((bounds, value.len() + 1));
        }
    }
    Err(format!(
        "Invalid coordinate reference `{text}`. Use @x,y,z or @x,y,z..x,y,z without spaces."
    ))
}
