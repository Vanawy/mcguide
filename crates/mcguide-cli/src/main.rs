use std::{env, fs, process::ExitCode};

fn main() -> ExitCode {
    let args = env::args().skip(1).collect::<Vec<_>>();
    if args.is_empty() || args.iter().any(|s| s == "--help" || s == "-h") {
        println!(
            "MCGuide\n\nUsage:\n  mcguide validate FILE [--json]\n  mcguide snapshot FILE STEP [--json]\n\nSTEP is one-based. Validation errors exit 1; input/usage errors exit 2."
        );
        return ExitCode::SUCCESS;
    }
    let command = args[0].as_str();
    let positional = args[1..]
        .iter()
        .filter(|s| s.as_str() != "--json")
        .collect::<Vec<_>>();
    if !matches!(command, "validate" | "snapshot")
        || positional.is_empty()
        || positional.len() != if command == "snapshot" { 2 } else { 1 }
    {
        eprintln!("Invalid arguments. Run `mcguide --help`.");
        return ExitCode::from(2);
    }
    let source = match fs::read_to_string(positional[0]) {
        Ok(s) => s,
        Err(error) => {
            eprintln!("Cannot read {}: {error}", positional[0]);
            return ExitCode::from(2);
        }
    };
    let result = mcguide_core::compile(&source);
    let valid = result.guide.is_some();
    if command == "validate" {
        if args.iter().any(|s| s == "--json") {
            println!(
                "{}",
                serde_json::to_string_pretty(&serde_json::json!({
                    "valid": valid,
                    "title": result.guide.as_ref().map(|guide| &guide.title),
                    "minecraft": result.guide.as_ref().map(|guide| &guide.minecraft),
                    "step_count": result.guide.as_ref().map(|guide| guide.steps.len()),
                    "diagnostics": result.diagnostics,
                }))
                .unwrap()
            );
        } else {
            for error in &result.diagnostics {
                eprintln!(
                    "{}:{}:{}: {:?} [{}] {}",
                    positional[0],
                    error.span.line,
                    error.span.column,
                    error.severity,
                    error.code,
                    error.message
                );
            }
            if let Some(guide) = result.guide {
                println!(
                    "Valid Java {} guide: {} steps — {}",
                    guide.minecraft,
                    guide.steps.len(),
                    guide.title
                );
            }
        }
        return if valid {
            ExitCode::SUCCESS
        } else {
            ExitCode::from(1)
        };
    }
    let Some(guide) = result.guide else {
        eprintln!(
            "{}",
            serde_json::to_string_pretty(&result.diagnostics).unwrap()
        );
        return ExitCode::from(1);
    };
    let Some(index) = positional[1]
        .parse::<usize>()
        .ok()
        .and_then(|n| n.checked_sub(1))
    else {
        eprintln!("STEP must be a positive integer.");
        return ExitCode::from(2);
    };
    let mut world = mcguide_engine::create_world(guide);
    if let Err(message) = mcguide_engine::select_step(&mut world, index) {
        eprintln!("{message}");
        return ExitCode::from(2);
    }
    println!(
        "{}",
        serde_json::to_string_pretty(&mcguide_engine::snapshot(&mut world)).unwrap()
    );
    ExitCode::SUCCESS
}
