use std::{env, fs, process::ExitCode};

fn main() -> ExitCode {
    let args = env::args().skip(1).collect::<Vec<_>>();
    if args.is_empty() || args.iter().any(|s| s == "--help" || s == "-h") {
        println!(
            "MCGuide\n\nUsage:\n  mcguide validate FILE [--json] [--budget N]\n  mcguide snapshot FILE STEP [--json] [--budget N]\n  mcguide migrate FILE [--budget N]\n\nSTEP is one-based. Migration writes source to stdout and never changes FILE. Budget metadata is not approval; --budget explicitly grants a limit. Validation errors exit 1; input/usage errors exit 2."
        );
        return ExitCode::SUCCESS;
    }
    let command = args[0].as_str();
    let mut positional = Vec::new();
    let mut budget = mcguide_core::DEFAULT_BUDGET;
    let mut index = 1;
    while index < args.len() {
        match args[index].as_str() {
            "--json" => {}
            "--budget" => {
                index += 1;
                let Some(value) = args
                    .get(index)
                    .and_then(|s| s.parse::<u64>().ok())
                    .filter(|n| *n > 0)
                else {
                    eprintln!("--budget requires a positive integer.");
                    return ExitCode::from(2);
                };
                budget = value;
            }
            flag if flag.starts_with("--") => {
                eprintln!("Unknown option: {flag}");
                return ExitCode::from(2);
            }
            _ => positional.push(&args[index]),
        }
        index += 1;
    }
    if !matches!(command, "validate" | "snapshot" | "migrate")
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
    if command == "migrate" {
        let migrated = mcguide_core::migrate(&source, budget);
        for notice in &migrated.notices {
            eprintln!("{notice}");
        }
        for d in &migrated.compilation.diagnostics {
            eprintln!(
                "{}:{} [{}] {}",
                d.span.line, d.span.column, d.code, d.message
            );
        }
        if let Some(source) = migrated.source {
            print!("{source}");
            return ExitCode::SUCCESS;
        }
        return ExitCode::from(1);
    }
    let result = mcguide_core::compile_with_budget(&source, budget);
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
                    "format": result.version,
                    "name": result.name,
                    "operations": result.operations,
                    "requested_budget": result.requested_budget,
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
