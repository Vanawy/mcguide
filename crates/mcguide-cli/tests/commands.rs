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
    assert_eq!(report["step_count"], 4);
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
