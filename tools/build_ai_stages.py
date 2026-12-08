"""Generate AI stages without relying on private work or fabricated runs."""
import argparse
import ast
import zlib
import base64
import heapq
import json
from collections import deque
from itertools import combinations, count
from pathlib import Path

import networkx as nx
import numpy as np
import pandas as pd
import spacy
from sklearn.datasets import make_moons
from sklearn.ensemble import AdaBoostClassifier, RandomForestClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.model_selection import GridSearchCV, train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.tree import DecisionTreeClassifier

from stage_writer import ROOT, writer
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--sources", type=Path, default=ROOT.parent)
parser.add_argument("--training", type=Path, help="Optional JSON export from the real training lab")
args = parser.parse_args()
stage = writer("ai")

points, classes = make_moons(n_samples=400, noise=.3, random_state=7)
train, test = train_test_split(np.arange(len(points)), stratify=classes, test_size=.28, random_state=7)
train_lookup = set(train)
axes = [[float(points[:,i].min()-.18),float(points[:,i].max()+.18)] for i in (0,1)]
grid_size = 120
xx, yy = np.meshgrid(*(np.linspace(*axis,grid_size) for axis in axes))
grid = np.column_stack((xx.ravel(), yy.ravel()))
normalized = ((points-np.array(axes)[:,0])/np.ptp(axes,axis=1)*1000).round().astype(int)
sample = [[int(px),int(py),int(y),int(i not in train_lookup)] for i,((px,py),y) in enumerate(zip(normalized,classes))]
def boundary(model, **meta):
    region = np.rint(model.predict_proba(grid)[:,1]*255).astype("uint8")
    predicted = model.predict(points)
    return dict(grid=base64.b64encode(zlib.compress(region)).decode(),size=grid_size,
        errors=base64.b64encode((predicted!=classes).astype("uint8")).decode(),
        train=float((predicted[train]==classes[train]).mean()),test=float((predicted[test]==classes[test]).mean()),**meta)
def fit(model):
    return model.fit(points[train],classes[train])
def export_boundary(step, title, regions, note, code="", **extra):
    # Reuse the point data when several boundaries appear in a single stage.
    encoded = base64.b64encode(zlib.compress(json.dumps(sample,separators=(",",":")).encode())).decode()
    stage(1,step,"boundary2d",title,dict(sample=encoded,axes=axes,regions=regions,**extra),note,code)
nearest=fit(KNeighborsClassifier(n_neighbors=1))
one=boundary(nearest,label="One neighbor")
export_boundary(0,"Perfect in training?",[one],"Simulated two-moons data. A jagged boundary can fit noise.",split=False)
export_boundary(1,"Show the unseen examples",[one],"Hollow markers are held-out cases. A cross marks a misclassified point.",
                "train, test = train_test_split(indices, stratify=classes, test_size=.28, random_state=7)",split=True)
search=GridSearchCV(KNeighborsClassifier(),{"n_neighbors":[1,5,11,19,31]},cv=5)
fit(search)
options=[]
for k,score in zip(search.cv_results_["param_n_neighbors"],search.cv_results_["mean_test_score"]):
    options.append(boundary(fit(KNeighborsClassifier(n_neighbors=int(k))),label=f"K = {k}",validation=float(score)))
# Pack the selected boundary first. Additional slider frames are fetched with this stage.
extras=ROOT/"data/ai/ch1_k.json"
extras.write_text(json.dumps(options,separators=(",",":"))+"\n")
recall = next(row for row in json.loads((ROOT / "data/verification.json").read_text())["metrics"]
              if row["label"] == "After semester 1 recall")
opening_model = options[list(search.cv_results_["param_n_neighbors"]).index(search.best_params_["n_neighbors"])]
opening = {
    "points": [[x, y, label] for x, y, label, _ in sample[:recall["denominator"]]],
    "grid": opening_model["grid"],
    "size": opening_model["size"],
    "model": opening_model["label"],
}
(ROOT / "data/ai/opening.json").write_text(json.dumps(opening, separators=(",", ":")) + "\n")
export_boundary(2,"Choose K on validation data",[options[0]],
    "Choose the number of neighbors using cross-validation on the training split.",
    "search = GridSearchCV(KNeighborsClassifier(), {'n_neighbors':[1,5,11,19,31]}, cv=5)",split=True,
    extra="data/ai/ch1_k.json",best=f"K = {search.best_params_['n_neighbors']}")
tree=fit(DecisionTreeClassifier(random_state=7))
forest=fit(RandomForestClassifier(n_estimators=80,random_state=7))
votes=np.array([estimator.predict(points[test]) for estimator in forest.estimators_])
vote_fraction=votes.mean(axis=0)
diversity=float((2*vote_fraction*(1-vote_fraction)).mean())
regions=[boundary(tree,label="One deep tree"),boundary(forest,label="Random forest")]
(ROOT/"data/ai/ch1_forest.json").write_text(json.dumps(regions,separators=(",",":"))+"\n")
export_boundary(3,"Averaging trees smooths the boundary",[regions[0]],
    "Diversity is mean disagreement between two tree votes. A forest averages decorrelated trees.",
    "forest = fit(RandomForestClassifier(n_estimators=80, random_state=7))",split=True,extra="data/ai/ch1_forest.json",
    stats={"Average tree test error":float((votes!=classes[test]).mean()),"Tree disagreement":diversity,
           "Forest test error":1-regions[1]["test"]})
boost=fit(AdaBoostClassifier(n_estimators=40,random_state=7,learning_rate=.5))
rounds=sorted({1,5,len(boost.estimators_)})
boost_frames=[]
for num, probabilities in enumerate(boost.staged_predict_proba(np.vstack((grid,points))),1):
    if num not in rounds:continue
    probs, observed=probabilities[:len(grid)],probabilities[len(grid):,1]
    predicted=observed>.5
    boost_frames.append(dict(grid=base64.b64encode(zlib.compress(np.rint(probs[:,1]*255).astype("uint8"))).decode(),size=grid_size,
        errors=base64.b64encode((predicted!=classes).astype("uint8")).decode(),
        train=float((predicted[train]==classes[train]).mean()),test=float((predicted[test]==classes[test]).mean()),label=f"Round {num}"))
(ROOT/"data/ai/ch1_boost.json").write_text(json.dumps(boost_frames,separators=(",",":"))+"\n")
export_boundary(4,"Focus on hard-to-classify examples",[boost_frames[0]],
    "This demonstration uses AdaBoost. The dropout project used XGBoost, a different boosting algorithm.",
    "boost = fit(AdaBoostClassifier(n_estimators=40,random_state=7,learning_rate=.5))",split=True,extra="data/ai/ch1_boost.json",emphasize=True)

training = args.training or args.sources / "nn-training-lab/portfolio-stages.json"
training_data=json.loads(training.read_text()) if training.is_file() else None
if training_data is not None:
    assert len(training_data)==6 and all(row.get("series") for row in training_data), "Provide six real lab-export stages"
for i in range(6):
    stage(2,i,"training" if training_data else "placeholder",
          "Neural network training" if training_data else "Training lab in progress",
          training_data[i] if training_data else {},
          "The Fashion-MNIST lab will supply these curves and predictions once its results are available." if not training_data else "")

# The standard AIMA Romania roads and Bucharest straight-line heuristic.
roads = [
    ("Arad","Zerind",75),("Arad","Sibiu",140),("Arad","Timisoara",118),("Zerind","Oradea",71),
    ("Oradea","Sibiu",151),("Timisoara","Lugoj",111),("Lugoj","Mehadia",70),("Mehadia","Drobeta",75),
    ("Drobeta","Craiova",120),("Craiova","Rimnicu Vilcea",146),("Craiova","Pitesti",138),
    ("Sibiu","Rimnicu Vilcea",80),("Sibiu","Fagaras",99),("Rimnicu Vilcea","Pitesti",97),
    ("Fagaras","Bucharest",211),("Pitesti","Bucharest",101),("Bucharest","Giurgiu",90),
    ("Bucharest","Urziceni",85),("Urziceni","Hirsova",98),("Hirsova","Eforie",86),
    ("Urziceni","Vaslui",142),("Vaslui","Iasi",92),("Iasi","Neamt",87),
]
heuristic=dict(zip(["Arad","Zerind","Oradea","Sibiu","Timisoara","Lugoj","Mehadia","Drobeta","Craiova","Rimnicu Vilcea","Fagaras","Pitesti","Bucharest","Giurgiu","Urziceni","Hirsova","Eforie","Vaslui","Iasi","Neamt"],
                   [366,374,380,253,329,244,241,242,160,193,176,100,0,77,80,151,161,199,226,234],strict=True))
coords=dict(zip(heuristic,[(7,35),(10,19),(17,8),(33,30),(7,56),(17,61),(16,73),(17,84),(32,86),
                          (38,49),(50,32),(52,57),(69,72),(66,91),(79,58),(91,64),(94,83),(84,38),(80,18),(68,11)],strict=True))
road_graph=nx.Graph()
road_graph.add_weighted_edges_from(roads)

def search_map(algorithm):
    order=count()
    best={}
    queue=[(0,next(order),0,["Arad"])]
    frames=[]
    while queue:
        _,_,cost,path=heapq.heappop(queue)
        city=path[-1]
        if city in best and (algorithm not in ("Uniform-cost","A*") or cost>=best[city]): continue
        best[city]=cost
        frames.append(dict(expanded=city,frontier=list(dict.fromkeys(item[3][-1] for item in sorted(queue) if item[3][-1] not in best))))
        if city=="Bucharest":
            return dict(path=path,cost=cost,frames=frames,algorithm=algorithm)
        for other, edge in road_graph[city].items():
            if other in path:continue
            total=cost+edge["weight"]
            priority={"Depth-first":-len(path),"Breadth-first":len(path),"Uniform-cost":total,
                      "Greedy":heuristic[other],"A*":total+heuristic[other]}[algorithm]
            heapq.heappush(queue,(priority,next(order),total,path+[other]))
    raise RuntimeError(algorithm)

routes=[search_map(name) for name in ("Depth-first","Breadth-first","Uniform-cost","Greedy","A*")]
assert routes[2]["cost"]==routes[4]["cost"]==nx.shortest_path_length(road_graph,"Arad","Bucharest",weight="weight")
assert routes[3]["cost"]>routes[4]["cost"]
assert routes[0]["cost"]>routes[4]["cost"]
for i, route in enumerate(routes):
    stage(3,i,"graphsearch",route["algorithm"]+" · Arad to Bucharest",
          dict(nodes=coords,edges=roads,**route,comparison={r["algorithm"]:len(r["frames"]) for r in routes} if i==4 else {}),
          "Road lengths and straight-line estimates are from the standard AIMA Romania example. The map is schematic.",
          code=["","priority = len(path)","priority = total","priority = heuristic[other]","priority = total + heuristic[other]"][i])

verses=pd.read_csv(args.sources/"bible-nlp-analysis/data/processed/kjv_bible.csv")
excerpt=verses.loc[(verses.book=="John") & (verses.chapter==1) & verses.verse.between(35,44)]
texts=excerpt.text.tolist()
references=[f"John {chapter}:{verse}" for chapter,verse in zip(excerpt.chapter,excerpt.verse)]
source_script = args.sources / "bible-nlp-analysis/scripts/step11_cross_testament.py"
config = ast.parse(source_script.read_text())
stopwords = next(ast.literal_eval(item.value) for item in config.body if isinstance(item, ast.Assign)
                 and any(isinstance(name, ast.Name) and name.id == "TFIDF_STOP" for name in item.targets))
model=TfidfVectorizer(stop_words=stopwords,min_df=1,ngram_range=(1,2),token_pattern=r"\b[a-zA-Z]{3,}\b")
features=model.fit_transform(verses.text)
words=model.get_feature_names_out()
ot,nt=[np.asarray(features[verses.testament.eq(part).to_numpy()].mean(axis=0)).ravel() for part in ("Old Testament","New Testament")]
dictionary={word:[round(float(ot[i]),5),round(float(nt[i]),5)] for i,word in enumerate(words) if ot[i] or nt[i]}
nlp=spacy.load("en_core_web_sm")
documents=list(nlp.pipe(texts))
marks=[[dict(word=t.text,space=t.whitespace_,pos=t.pos_,entity=t.ent_type_,weights=dictionary.get(t.lower_,[0,0])) for t in doc] for doc in documents]
for i,mode in enumerate(("raw","tfidf","tags")):
    stage(4,i,"textmark",["An excerpt, before analysis","Which terms distinguish the two corpora?","Mark grammatical roles and entities"][i],
         dict(mode=mode,refs=references,verses=marks),
         "The weights compare mean verse-level TF-IDF per testament using the source project’s tokenizer and stop words. POS and named entities are independent spaCy demo annotations." if i else "Ten verses from the public-domain King James Bible.",
         ["","features = model.fit_transform(corpus)","documents = list(nlp.pipe(texts))"][i])
entity_graph=nx.Graph()
for doc in documents:
    people=sorted({entity.text for entity in doc.ents if entity.label_ in ("PERSON","GPE","LOC","ORG")})
    entity_graph.add_nodes_from(people)
    for a,b in combinations(people,2):
        entity_graph.add_edge(a,b,weight=entity_graph.get_edge_data(a,b,default={"weight":0})["weight"]+1)
layout=nx.circular_layout(entity_graph,scale=40,center=(50,50))
paths={source:{target:path for target,path in nx.single_source_dijkstra_path(entity_graph,source,weight=lambda a,b,d:1).items() if target!=source} for source in entity_graph}
assert any(paths.values()),"The excerpt must form at least one connection"
for i in (3,4):
    stage(4,i,"graphsearch", "Entity co-occurrence" if i==3 else "Find the shortest entity connection",
          dict(nodes={key:pos.round(3).tolist() for key,pos in layout.items()},edges=[(a,b,d["weight"]) for a,b,d in entity_graph.edges(data=True)], paths=paths if i==4 else None),
          "Links indicate co-occurrence within a verse. They are not assertions about a relationship in the world.",
          ["entity_graph.add_edge(a,b,weight=previous_count+1)","nx.single_source_dijkstra_path(entity_graph,source,weight=lambda a,b,d:1)"][i-3])
for i,item in enumerate(json.loads((ROOT/"data/llm_chapter.json").read_text())):
    stage(5,i,"chatcard","Illustrative example",item)
print("AI exhibits generated. UCS/A* cost:",routes[4]["cost"],"| greedy:",routes[3]["cost"])
