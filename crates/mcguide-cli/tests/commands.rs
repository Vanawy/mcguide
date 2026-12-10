use std::{path::PathBuf, process::Command};

fn example() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../.agents/skills/mcguide/assets/example.mcguide")
}

#[test]
fn cli_reports_compact_validation_and_one_based_snapshots() {
    let validation = Command::new(env!("CARGO_BIN_EXE_mcguide"))
        .args(["validate", example().to_str().unwrap(), "--json"])
        .output()
        .unwrap();
    assert!(validation.status.success());
    let report: serde_json::Value = serde_json::from_slice(&validation.stdout).unwrap();
    assert_eq!(report["valid"], true);
    assert_eq!(report["step_count"], 5);
    assert_eq!(report["diagnostics"], serde_json::json!([]));
    assert!(
        report.get("guide").is_none(),
        "Validation must not dump the entire guide"
    );

    let snapshot = Command::new(env!("CARGO_BIN_EXE_mcguide"))
        .args(["snapshot", example().to_str().unwrap(), "3"])
        .output()
        .unwrap();
    assert!(snapshot.status.success());
    let snapshot: serde_json::Value = serde_json::from_slice(&snapshot.stdout).unwrap();
    assert_eq!(snapshot["blocks"].as_array().unwrap().len(), 4);
    assert_eq!(snapshot["removed"][0]["state"]["properties"]["axis"], "x");

    let out_of_range = Command::new(env!("CARGO_BIN_EXE_mcguide"))
        .args(["snapshot", example().to_str().unwrap(), "999"])
        .output()
        .unwrap();
    assert_eq!(out_of_range.status.code(), Some(2));
}

#[test]
fn migration_preserves_input_and_keeps_source_separate_from_notices() {
    use std::{
        fs,
        time::{SystemTime, UNIX_EPOCH},
    };
    let directory = std::env::temp_dir().join(format!(
        "mcguide-cli-{}-{}",
        std::process::id(),
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir(&directory).unwrap();
    let path = directory.join("legacy.mcguide");
    let source = "mcguide 1\r\nminecraft: 26.3\r\nbegin\r\ndescription: Literal @1,2,3\r\n+ stone @ 0,0,0\r\nend";
    fs::write(&path, source).unwrap();
    let migrate = || {
        Command::new(env!("CARGO_BIN_EXE_mcguide"))
            .arg("migrate")
            .arg(&path)
            .output()
            .unwrap()
    };
    let result = migrate();
    assert!(result.status.success());
    assert_eq!(
        String::from_utf8(result.stdout).unwrap(),
        source
            .replace("mcguide 1", "mcguide 2")
            .replace("@1,2,3", "\\@1,2,3")
            .replace("\r\n", "\n")
    );
    assert!(
        String::from_utf8(result.stderr)
            .unwrap()
            .contains("Migrated")
    );
    assert_eq!(fs::read_to_string(&path).unwrap(), source);
    fs::write(
        &path,
        source.replace("+ stone @ 0,0,0", "+ stone @ 0,0,0; 0,0,0"),
    )
    .unwrap();
    let rejected = migrate();
    assert_eq!(rejected.status.code(), Some(1));
    assert!(rejected.stdout.is_empty());
    fs::write(
        &path,
        "mcguide 2\nminecraft: 26.3\nrequested-budget: 2\nbegin\n+ stone @ 0,0,0..1,0,0\nend",
    )
    .unwrap();
    let validate = |budget| {
        Command::new(env!("CARGO_BIN_EXE_mcguide"))
            .arg("validate")
            .arg(&path)
            .args(["--budget", budget, "--json"])
            .output()
            .unwrap()
    };
    assert_eq!(validate("1").status.code(), Some(1));
    assert!(validate("2").status.success());
    fs::remove_dir_all(directory).unwrap();
}
