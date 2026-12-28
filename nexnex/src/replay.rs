//! Recorded input: `<ticks><keys>` runs separated by spaces, e.g. `12R 30RJ`.

use crate::sim::Input;

const KEYS: [(char, u8); 6] = [
    ('L', Input::LEFT),
    ('R', Input::RIGHT),
    ('U', Input::UP),
    ('D', Input::DOWN),
    ('J', Input::JUMP),
    ('X', Input::SWAP),
];

pub fn encode(inputs: &[Input]) -> String {
    let mut out = String::new();
    let mut i = 0;
    while i < inputs.len() {
        let run = inputs[i..].iter().take_while(|k| **k == inputs[i]).count();
        if !out.is_empty() {
            out.push(' ');
        }
        out += &run.to_string();
        for (c, bit) in KEYS {
            if inputs[i].0 & bit != 0 {
                out.push(c);
            }
        }
        i += run;
    }
    out
}

pub fn decode(text: &str) -> Result<Vec<Input>, String> {
    let mut inputs = Vec::new();
    for word in text.split_whitespace() {
        let digits = word.trim_end_matches(|c: char| !c.is_ascii_digit());
        let run: usize = digits.parse().map_err(|_| format!("bad run {word}"))?;
        let mut keys = 0;
        for c in word[digits.len()..].chars() {
            keys |= KEYS
                .iter()
                .find(|(k, _)| *k == c)
                .ok_or(format!("bad key in {word}"))?
                .1;
        }
        inputs.extend(std::iter::repeat_n(Input(keys), run));
    }
    Ok(inputs)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trip() {
        let text = "12R 3RJ 1 40LX";
        assert_eq!(encode(&decode(text).unwrap()), text);
        assert!(decode("R12").is_err());
        assert!(decode("4Q").is_err());
    }
}
