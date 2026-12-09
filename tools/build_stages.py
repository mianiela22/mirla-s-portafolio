"""Build the public exhibits from the three sibling source repositories."""
import argparse
import json
import re
import sqlite3
from html import unescape
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, precision_score, recall_score, roc_auc_score, roc_curve
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.utils import shuffle

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--sources", type=Path, default=ROOT.parent)
args = parser.parse_args()
dropout = args.sources / "student-dropout-prediction"
bible = args.sources / "bible-nlp-analysis"
survivor = args.sources / "Data_Science_For_Everyone"
output = ROOT / "data"
stages = output / "stages"
stages.mkdir(exist_ok=True)

def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")

def read(path):
    return json.loads(path.read_text(encoding="utf-8"))

def records(frame):
    return json.loads(frame.to_json(orient="records"))

source = Path(__file__).read_text(encoding="utf-8")
def snippet(key):
    match = re.search(rf"^ *# --- {key} ---\n(.*?)^ *# --- end ---", source, re.M | re.S)
    if not match:
        raise ValueError(f"Missing snippet {key}")
    lines = match[1].strip("\n").splitlines()
    indent = min(len(line) - len(line.lstrip()) for line in lines if line.strip())
    return "\n".join(line[indent:] for line in lines)

def stage(chapter, index, kind, title, data, note=""):
    key = f"ch{chapter}_s{index}"
    write(stages / f"{key}.json", dict(kind=kind, title=title, data=data, note=note,
                                      snippet=snippet(key) if index else ""))

raw = pd.read_csv(dropout / "data/data.csv", sep=";")
# --- ch1_s1 ---
known = raw.loc[raw["Target"] != "Enrolled"].copy()
# --- end ---
X = known.drop(columns="Target")
y = known["Target"].eq("Dropout").astype(int)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=.2, random_state=42, stratify=y)
semester_one = [col for col in X if "1st sem" in col]
semester_two = [col for col in X if "2nd sem" in col]
economics = ["Unemployment rate", "Inflation rate", "GDP"]
enrollment = [col for col in X if col not in semester_one + semester_two + economics]
approved = "Curricular units 1st sem (approved)"
display = ["Course", "Admission grade", approved, "Target"]
z_columns = ["Admission grade", approved]

# --- ch1_s2 ---
display_scaler = StandardScaler().fit(known[z_columns])
scaled = display_scaler.transform(known[z_columns])
# --- end ---
scaled_rows = known[display].copy()
scaled_rows[z_columns] = scaled.round(2)
histograms = {}
for col, values in zip(z_columns, scaled.T):
    counts, edges = np.histogram(values, bins=10)
    histograms[col] = [[f"{left:.1f} to {right:.1f}", int(count)]
                       for left, right, count in zip(edges[:-1], edges[1:], counts)]
# Include examples from every outcome so readers can see the missing labels.
raw_sample = pd.concat([raw.loc[raw.Target.eq("Enrolled"), display].head(2),
                        raw.loc[raw.Target.eq("Dropout"), display].head(3),
                        raw.loc[raw.Target.eq("Graduate"), display].head(3)])
stage(1, 0, "table", "Student records as collected", dict(rows=records(raw_sample), counts=raw.Target.value_counts().to_dict()),
      "Real data, made messy on purpose. Every fix below is one I've applied in a real project.")
stage(1, 1, "table", "Keep the known outcomes", dict(rows=records(known[display].head(8)), counts=known.Target.value_counts().to_dict()))
stage(1, 2, "table", "Standardized features", dict(rows=records(scaled_rows.head(8)), counts=known.Target.value_counts().to_dict(), histograms=histograms),
      "Admission grade and approved units are expressed in standard deviations from their respective means.")

sample = known.sample(n=1500, random_state=42)[display].rename_axis("id").reset_index()
points = records(sample)
stage(2, 0, "scatter", "A scatterplot with too much going on", dict(points=points, color="program", radius=7, opacity=1, labels=False, clutter=True))
# --- ch2_s1 ---
color_by = "Target"
outcome_colors = {"Graduate": "#0072B2", "Dropout": "#D55E00"}
# --- end ---
# --- ch2_s2 ---
point_style = {"radius": 3, "opacity": .25}
# --- end ---
# --- ch2_s3 ---
axis_labels = ["Admission grade", "First-semester units approved"]
# --- end ---
# --- ch2_s4 ---
grid_style = {"clutter": False}
# --- end ---
for i in range(1, 5):
    stage(2, i, "scatter", "Admission grade and first-semester approvals",
          dict(points=points, color=color_by, colors=outcome_colors, radius=7, opacity=1,
               labels=axis_labels if i >= 3 else False, clutter=True)
          | (point_style if i >= 2 else {}) | (grid_style if i >= 4 else {}))

models = {}
curves = []
metrics = {}
metric_counts = {}
# --- ch3_s2 ---
scenarios = [("Enrollment", enrollment), ("After semester 1", enrollment + semester_one), ("After semester 2", list(X))]
# --- end ---
for label, fields in scenarios:
    scaler = StandardScaler().fit(X_train[fields])
    estimator = LogisticRegression(class_weight="balanced", max_iter=1000, random_state=42)
    estimator.fit(scaler.transform(X_train[fields]), y_train)
    standardized = scaler.transform(X_test[fields])
    predictions = estimator.predict_proba(standardized)[:, 1]
    predicted_labels = estimator.predict(standardized)
    auc = roc_auc_score(y_test, predictions)
    recall = recall_score(y_test, predicted_labels)
    precision = precision_score(y_test, predicted_labels)
    accuracy = accuracy_score(y_test, predicted_labels)
    metrics[label] = dict(auc=auc, recall=recall, precision=precision, accuracy=accuracy)
    true_positives = int(((predicted_labels == 1) & y_test.eq(1)).sum())
    metric_counts[label] = {
        "recall": (true_positives, int(y_test.sum())),
        "precision": (true_positives, int(predicted_labels.sum())),
        "accuracy": (int((predicted_labels == y_test).sum()), len(y_test)),
        "auc": (None, len(y_test)),
    }
    fpr, tpr, _ = roc_curve(y_test, predictions)
    curves.append(dict(label=label, auc=auc, points=np.column_stack([fpr, tpr]).round(5).tolist()))
    # --- ch4_s1 ---
    contributions = standardized * estimator.coef_[0]
    logits = contributions.sum(axis=1) + estimator.intercept_[0]
    # --- end ---
    np.testing.assert_allclose(1 / (1 + np.exp(-logits)), predictions, atol=1e-7, rtol=0)
    models[label] = dict(fields=fields, mean=scaler.mean_.tolist(), scale=scaler.scale_.tolist(),
                         weights=estimator.coef_[0].tolist(), intercept=float(estimator.intercept_[0]))
actual = [round(row["auc"], 3) for row in metrics.values()]
early = metrics["After semester 1"]
assert actual == [.824, .948, .973], f"Published AUC mismatch: {actual}"
assert round(early["recall"], 3) == .891, f"Published recall mismatch: {early['recall']}"

baseline_model = LogisticRegression(max_iter=1000, random_state=42)
scaler = StandardScaler().fit(X_train)
baseline_model.fit(scaler.transform(X_train), y_train)
initial_accuracy = baseline_model.score(scaler.transform(X_test), y_test)
# --- ch3_s1 ---
majority_accuracy = y_test.eq(0).mean()
# --- end ---
def metric(name, value, counts):
    found, total = counts
    return dict(label=name, value=round(float(value), 6), numerator=found, denominator=total)

initial = metric("Full-feature accuracy (unweighted)", initial_accuracy,
                 (round(initial_accuracy * len(y_test)), len(y_test)))
majority = metric("Majority baseline accuracy", majority_accuracy, (int(y_test.eq(0).sum()), len(y_test)))
semester_metrics = {
    key: metric(f"After semester 1 {key}", early[key], metric_counts["After semester 1"][key])
    for key in ("precision", "recall", "auc")
}
assert abs(semester_metrics["recall"]["numerator"] / semester_metrics["recall"]["denominator"] - early["recall"]) < 1e-12
stage(3, 0, "metrics", "The model got it right… often", {"Accuracy": initial})
stage(3, 1, "metrics", "Compare with a baseline", {
    "Always guess graduate": majority, "Precision": semester_metrics["precision"],
    "Recall": semester_metrics["recall"], "AUC": semester_metrics["auc"]},
    "Recall counts actual dropouts. Precision counts predicted dropouts. The majority baseline always guesses Graduate.")
stage(3, 2, "roc", "How early can we intervene?", curves)
notebook = read(dropout / "notebooks/02_modeling.ipynb")
# --- ch3_s3 ---
notebook_output = "\n".join("".join(item.get("text", [])) for cell in notebook["cells"] for item in cell.get("outputs", []))
comparison = re.findall(r"^(Logistic Regression|Random Forest|XGBoost)\s+F1\s*=\s*([\d.]+)", notebook_output, re.M)
# --- end ---
assert len(comparison) == 3, "Missing cross-validation output in the source notebook"
stage(3, 3, "bars", "Cross-validation · mean F1", [[name, float(score)] for name, score in comparison], "Read from the executed modeling notebook.")

early_model = models["After semester 1"]
early_matrix = (X_test[early_model["fields"]].to_numpy() - early_model["mean"]) / early_model["scale"]
prob = 1 / (1 + np.exp(-(early_matrix @ early_model["weights"] + early_model["intercept"])))
orders = [int(prob.argmin()), int(prob.argmax()), int(np.abs(prob - .5).argmin())]
students = records(X_test.iloc[orders])
write(output / "model.json", models)
write(output / "students.json", students)
stage(4, 0, "model", "What does this score tell us?", dict(mode="score"))
stage(4, 1, "model", "What pushes this prediction up or down?", dict(mode="local"))
# Interventional SHAP for a linear model is w_i × (x_i − E[X_i]).
full_model = models["After semester 2"]
fields = full_model["fields"]
scale = np.asarray(full_model["scale"])
background = shuffle(X_train[fields].to_numpy(), n_samples=100, random_state=0)
# --- ch4_s2 ---
centered = (X_test[fields].to_numpy() - background.mean(axis=0)) / scale
mean_abs_shap = np.abs(centered * full_model["weights"]).mean(axis=0)
# --- end ---
ranked = sorted(zip(fields, mean_abs_shap), key=lambda row: -row[1])[:10]

def short_feature(name):
    return (name.replace("Curricular units 1st sem", "Semester 1")
                .replace("Curricular units 2nd sem", "Semester 2")
                .replace(" (", " ").replace(")", ""))

stage(4, 2, "shap", "Which features drive predictions overall?",
      [[short_feature(name), float(value)] for name, value in ranked],
      "Mean absolute SHAP value in log-odds. Recomputed on the held-out data for the full-feature logistic model.")
# --- ch4_s3 ---
model_options = [name for name in models if name != "Enrollment"]
# --- end ---
stage(4, 3, "model", "Compare the same student at different times", dict(mode="compare", options=model_options))

published = bible / "website/public/data"
raw_text = (bible / "data/raw/kjv_bible_raw.txt").read_text(encoding="utf-8").splitlines()
stage(5, 0, "text", "Project Gutenberg source file", "\n".join(raw_text[:40]), "This is the raw file, exactly as downloaded.")
# --- ch5_s1 ---
verses = pd.read_csv(bible / "data/processed/kjv_bible.csv")
# --- end ---
stage(5, 1, "table", "Books, chapters and verses", dict(rows=records(verses.head(8))))
# --- ch5_s2 ---
frequencies = read(published / "word_frequencies.json")["overall"]["top_50_no_stops"]
# --- end ---
stage(5, 2, "bars", "Most frequent words after removing stop words", [[row["word"], row["count"]] for row in frequencies[:30]])
# --- ch5_s3 ---
topics = read(published / "topic_modeling.json")
# --- end ---
stage(5, 3, "topics", "Topic mixtures by book", dict(labels=[t["default_label"] for t in topics["topics"]], books=topics["book_profiles"]))
# --- ch5_s4 ---
sentiment = read(published / "sentiment_analysis.json")["books"]
# --- end ---
stage(5, 4, "series", "Average VADER sentiment by book", [[name, row["avg_sentiment"]] for name, row in sentiment.items()])
tracker = read(published / "word_tracker.json")
write(output / "word-counts.json", {"books": tracker["book_order"], "words": tracker["all_words"] | {word: {item["book"]: item["count"] for item in counts} for word, counts in tracker["tracked_words"].items()}})

raw_dir = survivor / "data/raw"
people, vote_history = [read(raw_dir / f"{name}.json") for name in ("castaways", "vote_history")]
season = next(row["version_season"] for row in people)
people = {row["castaway_id"]: (row["castaway"], row["original_tribe"]) for row in people if row["version_season"] == season}
votes = [(row["castaway_id"], row["vote"], row.get("voted_out_id")) for row in vote_history
         if row["version_season"] == season and row.get("vote") and not row.get("nullified")]
connection = sqlite3.connect(":memory:")
connection.executescript("CREATE TABLE castaways (id, name, tribe); CREATE TABLE votes (voter_id, vote, eliminated_id);")
connection.executemany("INSERT INTO castaways VALUES (?, ?, ?)", [(key, *row) for key, row in people.items()])
connection.executemany("INSERT INTO votes VALUES (?, ?, ?)", votes)
tables = {"castaways": [dict(id=key, name=row[0], tribe=row[1]) for key, row in people.items()],
          "votes": [dict(voter_id=key, vote=vote, eliminated_id=out) for key,vote,out in votes]}
stage(6, 0, "tables", f"Survivor · {season} source tables", [rows[:6] for rows in tables.values()])
# --- ch6_s1 ---
join = "SELECT name, tribe, vote FROM votes JOIN castaways ON voter_id = id"
joined = connection.execute(join).fetchmany(8)
# --- end ---
stage(6, 1, "table", "Votes with castaway names and tribes", dict(rows=[dict(zip(("Name","Tribe","Vote"), item)) for item in joined]))
# --- ch6_s2 ---
aggregation = "SELECT vote, COUNT(*) AS n FROM votes GROUP BY vote ORDER BY n DESC"
tally = connection.execute(aggregation).fetchall()
# --- end ---
stage(6, 2, "bars", "Recorded votes by recipient", tally)
values = [metric(f"{label} {key}", value, metric_counts[label][key])
          for label, results in metrics.items() for key, value in results.items()]
values.extend([metric("Student records", len(raw), (None, None)),
               metric("Known outcomes", len(known), (None, None)), majority, initial])
write(output / "verification.json", dict(tables=tables, metrics=values))
# --- ch6_s3 ---
verify_sql = "SELECT label, value FROM metrics ORDER BY label"
# --- end ---
stage(6, 3, "console", "Verify the evidence", verify_sql)
stage(7, 0, "roc", "The technical result", curves, "The classifier discriminates between the positive and negative classes across thresholds. The first-semester operating point favors sensitivity.")
# --- ch7_s1 ---
finding = f"This model catches {early['recall']:.0%} of at-risk students while there's still time to help them."
# --- end ---
assert f"{early['recall']:.0%}" in finding
stage(7, 1, "finding", "What an advisor needs to know", dict(message=finding, recall=semester_metrics["recall"]))
# --- ch7_s2 ---
lesson = survivor / "chapters/00-day-one.html"
lesson_html = lesson.read_text(encoding="utf-8")
check = re.search(r'<div class="check"(.*?)<p class="fb">', lesson_html, re.S)[1]
# --- end ---
lesson_check = {
    "question": unescape(re.search(r'<p class="q">(.*?)</p>', check)[1]),
    "options": [(key, unescape(label)) for key, label in re.findall(r'<button class="opt" data-k="(.*?)">(.*?)</button>', check)],
    "answer": re.search(r'data-answer="(.*?)"', check)[1],
    "feedback": {result: unescape(re.search(fr'data-{result}="(.*?)"', check)[1]) for result in ("right", "wrong")},
    "url": "https://github.com/mianiela22/Data_Science_For_Everyone/blob/survivor-data-module/chapters/00-day-one.html",
}
stage(7, 2, "lesson", "Data science through Survivor", lesson_check)
# --- ch7_s3 ---
topics = ["The environmental impact of AI", "Running language models locally"]
# --- end ---
stage(7, 3, "workshop", "Graduate consulting at Rice University", topics)

print("Verified published AUCs:", actual, "| semester-one recall:", round(early["recall"], 3))
