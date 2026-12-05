//! Reproducible CPU/state benchmark; GPU and browser frame rates are separate.
use std::{fmt::Write, time::Instant};

fn main() {
    let mut source = String::from("mcguide 1\nminecraft: 26.3\ntitle: Measurement fixture\n");
    for step in 0..500 {
        writeln!(source, "begin\ntitle: Layer batch {}", step + 1).unwrap();
        source.push_str("+ stone @");
        for offset in 0..200 {
            let block = step * 200 + offset;
            write!(
                source,
                " {},{},{};",
                block % 100,
                block / 100 % 100,
                block / 10000
            )
            .unwrap();
        }
        source.push_str("\nend\n");
    }
    let started = Instant::now();
    let compiled = mcguide_core::compile(&source);
    let compile_ms = started.elapsed().as_secs_f64() * 1000.0;
    let guide = compiled.guide.expect("benchmark fixture must validate");
    let mut world = mcguide_engine::create_world(guide);
    let started = Instant::now();
    mcguide_engine::select_step(&mut world, 499).unwrap();
    let forward_ms = started.elapsed().as_secs_f64() * 1000.0;
    let started = Instant::now();
    let snapshot = mcguide_engine::snapshot(&mut world).unwrap();
    let snapshot_ms = started.elapsed().as_secs_f64() * 1000.0;
    assert_eq!(snapshot.blocks.len(), 100_000);
    let started = Instant::now();
    mcguide_engine::select_step(&mut world, 0).unwrap();
    let reverse_ms = started.elapsed().as_secs_f64() * 1000.0;
    assert_eq!(
        mcguide_engine::snapshot(&mut world).unwrap().blocks.len(),
        200
    );
    println!("100,000 blocks / 500 steps / {} source bytes", source.len());
    println!(
        "compile: {compile_ms:.1} ms; forward ECS: {forward_ms:.1} ms; snapshot: {snapshot_ms:.1} ms; reverse ECS: {reverse_ms:.1} ms"
    );
}
