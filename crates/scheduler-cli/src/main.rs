use scheduler_core::{Request, schedule};
use std::io::{self, Read};

fn main() {
    let mut input = String::new();
    if let Err(err) = io::stdin().read_to_string(&mut input) {
        eprintln!("failed to read request: {err}");
        std::process::exit(2);
    }
    let request: Request = match serde_json::from_str(&input) {
        Ok(v) => v,
        Err(err) => {
            eprintln!("invalid request: {err}");
            std::process::exit(2);
        }
    };
    println!(
        "{}",
        serde_json::to_string(&schedule(&request)).expect("serialize result")
    );
}
