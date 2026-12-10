"""Run from any directory with Python, scikit-learn and Node installed."""
import csv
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
messages = [row["message"] for row in test]
actual = [int(row["label"]) for row in test]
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
    print(f"{name}: {missed} of {sum(actual)} suspicious missed; "
          f"{false_alarms} of {len(actual)-sum(actual)} ordinary flagged")
for message, label, rule, prediction in zip(messages, actual, rules, predictions):
    print(f"label={label} rules={int(rule)} model={prediction} | {message}")
