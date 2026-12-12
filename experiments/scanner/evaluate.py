"""Run from any directory with Python, scikit-learn and Node installed."""
import argparse
import csv
import hashlib
import zipfile
import json
import subprocess
from pathlib import Path

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline

directory = Path(__file__).resolve().parent
with (directory / "cases.tsv").open(encoding="utf-8") as source:
    cases = list(csv.DictReader(source, delimiter="\t"))
train = [row for row in cases if row["split"] == "train"]
test = [row for row in cases if row["split"] == "test"]
assert len({row["message"].casefold() for row in cases}) == len(cases)
model = make_pipeline(TfidfVectorizer(ngram_range=(1, 2)), LogisticRegression(random_state=0))
model.fit([row["message"] for row in train], [int(row["label"]) for row in train])
parser = argparse.ArgumentParser(description="Evaluate the frozen classroom pilot")
parser.add_argument("--uci", type=Path, help="Original UCI SMS Spam Collection ZIP")
parser.add_argument("--review", type=Path, help="Independently labeled classroom TSV")
args = parser.parse_args()
if args.uci and args.review:
    parser.error("Choose one evaluation set per run.")
if args.uci:
    checksum = "1587ea43e58e82b14ff1f5425c88e17f8496bfcdb67a583dbff9eefaf9963ce3"
    if hashlib.sha256(args.uci.read_bytes()).hexdigest() != checksum:
        parser.error("Unexpected archive. Use the documented UCI release.")
    with zipfile.ZipFile(args.uci) as archive:
        lines = archive.read("SMSSpamCollection").decode("utf-8").splitlines()
    # Keep each unique text once. Never print the original SMS content.
    unique = {}
    for line in lines:
        label, text = line.split("\t", 1)
        unique.setdefault(text.strip().casefold(), {"message": text, "label": int(label == "spam")})
    test = list(unique.values())
    print("External spam check. Positive = spam, negative = ham.")
elif args.review:
    with args.review.open(encoding="utf-8-sig") as source:
        test = list(csv.DictReader(source, delimiter="\t"))
    if any(row.get("label") not in {"0", "1", "?"} for row in test):
        parser.error("Fill each label with 0, 1 or ? before running.")
    if not all(any(row["label"] == label for row in test) for label in ["0", "1"]):
        parser.error("Include both ordinary and suspicious examples.")
    existing = {row["message"].strip().casefold() for row in cases}
    for row in test:
        key = row["message"].strip().casefold()
        if not key or key in existing:
            parser.error("Review messages must be unique, fresh and nonempty.")
        existing.add(key)
messages = [row["message"] for row in test]
actual = [int(row["label"]) if row["label"] != "?" else None for row in test]
predictions = model.predict(messages)
# Call the shipped scanner so changes to its thresholds are reflected here.
script = """
const {scanMessage} = require('./src/safety');
const messages = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
console.log(JSON.stringify(messages.map(text => scanMessage(text).level !== 'Low')));
"""
result = subprocess.run(["node", "-e", script], cwd=directory.parents[1],
                        input=json.dumps(messages), capture_output=True, text=True, check=True)
rules = json.loads(result.stdout)
for name, guesses in [("Rules", rules), ("Classifier", predictions),
                      ("Either warns", [r or m for r, m in zip(rules, predictions)])]:
    missed = sum(label == 1 and not guess for label, guess in zip(actual, guesses))
    false_alarms = sum(label == 0 and bool(guess) for label, guess in zip(actual, guesses))
    print(f"{name}: {missed}/{actual.count(1)} positives missed, "
          f"{false_alarms}/{actual.count(0)} negatives flagged")
    if None in actual:
        warnings = sum(bool(guess) for label, guess in zip(actual, guesses) if label is None)
        print(f"  Ambiguous: {warnings}/{actual.count(None)} warned (excluded from errors)")
if not args.uci and not args.review:
    for message, label, rule, prediction in zip(messages, actual, rules, predictions):
        print(f"label={label} rules={int(rule)} model={prediction} | {message}")
