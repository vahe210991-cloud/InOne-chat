// Общий стенд для тестов ядра: настоящий сервер движка, клиенты, команды тестовому движку.
#![allow(dead_code)]
use std::io::{BufRead, BufReader, Write};
use std::process::{Child, ChildStdin, ChildStdout, Command, Stdio};

use mls_client::{connect, Client, Incoming, MemoryKeyStore};

pub const PW: &str = "пароль-проверки-1";

pub struct Engine {
    child: Child,
    stdin: Option<ChildStdin>,
    stdout: BufReader<ChildStdout>,
    pub base: String,
}

impl Engine {
    /// Команда тестовому движку (только в тестах): ответ одной строкой.
    pub fn command(&mut self, line: &str) -> String {
        let stdin = self.stdin.as_mut().expect("stdin движка");
        writeln!(stdin, "{line}").expect("команда движку");
        stdin.flush().expect("сброс буфера");
        let mut out = String::new();
        self.stdout.read_line(&mut out).expect("ответ движка");
        out.trim().to_string()
    }
}

impl Drop for Engine {
    fn drop(&mut self) {
        drop(self.stdin.take());
        let _ = self.child.wait();
    }
}

pub fn start_engine() -> Engine {
    let mut child = Command::new("node")
        .arg("tests/engine/start-engine.mjs")
        .current_dir(env!("CARGO_MANIFEST_DIR"))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::inherit())
        .spawn()
        .expect("запуск node");
    let stdin = child.stdin.take();
    let mut stdout = BufReader::new(child.stdout.take().expect("stdout"));
    let mut line = String::new();
    stdout.read_line(&mut line).expect("строка адреса");
    let base = line
        .trim()
        .strip_prefix("URL=")
        .expect("адрес сервера")
        .to_string();
    Engine {
        child,
        stdin,
        stdout,
        base,
    }
}

pub fn db(name: &str) -> String {
    // Test binaries may be rerun by CI on persistent runners. Include a per-call
    // nonce and remove every SQLite sidecar, not only the main database file,
    // so an old WAL/journal can never be paired with a newly generated key.
    static NEXT_DATABASE: std::sync::atomic::AtomicU64 =
        std::sync::atomic::AtomicU64::new(0);
    let nonce = NEXT_DATABASE.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let path = std::env::temp_dir().join(format!(
        "inone-client-test-{}-{nonce}-{name}.db",
        std::process::id()
    ));
    let base = path.to_string_lossy().to_string();
    for suffix in ["", "-wal", "-shm", "-journal"] {
        let artifact = format!("{base}{suffix}");
        if let Err(error) = std::fs::remove_file(&artifact) {
            if error.kind() != std::io::ErrorKind::NotFound {
                panic!("failed to clear stale test database artifact: {artifact}: {error}");
            }
        }
    }
    base
}

pub fn login(
    engine: &Engine,
    keys: &MemoryKeyStore,
    user: &str,
    device: &str,
    db_path: &str,
) -> Client {
    connect(&engine.base, user, PW, device, db_path, keys).expect("вход")
}

pub fn texts(items: &[Incoming]) -> Vec<String> {
    items
        .iter()
        .filter_map(|i| match i {
            Incoming::Text { text, .. } => Some(text.clone()),
            _ => None,
        })
        .collect()
}

pub fn unreadable(items: &[Incoming]) -> usize {
    items
        .iter()
        .filter(|i| matches!(i, Incoming::Unreadable { .. }))
        .count()
}
