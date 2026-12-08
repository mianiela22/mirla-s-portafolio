"""Generate the mathematics exhibits from the public UCI data and seeded simulations."""
import argparse
import json
from math import ceil, comb, log2

import numpy as np
import pandas as pd
from scipy import stats
from scipy.special import expit
from statsmodels.api import Logit, add_constant

from stage_writer import ROOT, writer

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--sources", default=ROOT.parent, type=type(ROOT))
args = parser.parse_args()
stage = writer("math")
rng = np.random.default_rng(7)
raw = pd.read_csv(args.sources / "student-dropout-prediction/data/data.csv", sep=";")
known = raw[raw.Target != "Enrolled"].copy()
y = known.Target.eq("Dropout").astype(int).to_numpy()
population = len(y)
observed = float(y.mean())
approved = known["Curricular units 1st sem (approved)"].to_numpy()

def xy(x, y):
    return np.column_stack((x, y)).round(7).tolist()

def trace(name, x, y, style="line", ids=None):
    series = dict(name=name, points=xy(x, y), style=style)
    if ids is not None:
        series["ids"] = ids.tolist()
    return series

def chart(series, x="", y="", stats=None, band=None, ranges=None):
    return dict(series=series, x=x, y=y, stats=stats or {}, band=band, ranges=ranges)

def hist(values, name, edges=25):
    counts, edges = np.histogram(values, bins=edges, density=True)
    return trace(name, (edges[1:] + edges[:-1]) / 2, counts, "bars")

sizes = np.arange(4)
urn = rng.hypergeometric(4, 6, 3, 10_000)
exact = np.array([comb(4, k) * comb(6, 3-k) / comb(10, 3) for k in sizes])
mean = float(sizes @ exact)
variance = float((sizes-mean)**2 @ exact)
urn_stats = {"Blue balls": 4, "Vermillion balls": 6, "Draws without replacement": 3}
for step, count in enumerate((10, len(urn), len(urn))):
    empirical = np.bincount(urn[:count], minlength=len(sizes)) / count
    series = [trace("Observed proportion", sizes, empirical, "bars")]
    if step:
        series.append(trace("Exact probability", sizes, exact, "points"))
    detail = urn_stats | {"Trials": count}
    if step == 2:
        detail |= {"Expected blue balls": mean, "Variance": variance}
        series.append(trace("Mean", [mean, mean], [0, max(exact)], "line"))
    stage(1, step, "math-chart", ["A small simulation", "Simulation versus exact probability", "Center and spread"][step],
          chart(series, "Blue balls drawn", "Probability", detail, band=[mean-np.sqrt(variance), mean+np.sqrt(variance)] if step == 2 else None),
          code=["", "exact = comb(4, k) * comb(6, 3-k) / comb(10, 3)", "mean = sizes @ exact\nvariance = (sizes-mean)**2 @ exact"][step])
base = rng.exponential(size=10_000)
squared = base**2
grid = np.linspace(.08, 8, 140)
stage(1, 3, "math-chart", "The distribution of a squared exponential",
      chart([hist(squared[squared < 8], "Simulation", np.linspace(0, 8, 34)),
             trace("Transformed density", grid, np.exp(-np.sqrt(grid)) / (2*np.sqrt(grid)))], "Value after squaring", "Density"),
      "The density line uses the CDF transformation. The displayed histogram is restricted to the plotted range.",
      "squared = base**2\ndensity = np.exp(-np.sqrt(grid)) / (2*np.sqrt(grid))")
grid = np.linspace(-3, 3, 31)
xx, yy = np.meshgrid(grid, grid)
density = stats.multivariate_normal(cov=[[1,.68],[.68,1]]).pdf(np.dstack((xx, yy)))
stage(1, 4, "heatmap", "A joint density and its marginals",
      dict(grid=density.round(6).tolist(), marginal=xy(grid, stats.norm.pdf(grid)), limits=[-3,3]),
      "Each margin is standard normal. The diagonal concentration in the joint density shows the two variables are dependent.",
      "density = stats.multivariate_normal(cov=[[1,.68],[.68,1]]).pdf(np.dstack((xx, yy)))")

numeric = raw[["Age at enrollment", "Admission grade", "Previous qualification (grade)", "Curricular units 1st sem (grade)", "Curricular units 2nd sem (grade)"]]
column = numeric.skew().abs().idxmax()
values = numeric[column].to_numpy()
truth = float(values.mean())
sample = rng.choice(values, 5)
stage(2, 0, "math-chart", "One sample from a skewed variable", chart(
    [hist(values, column), trace("One sample", sample, np.zeros(len(sample)), "points")], column, "Density",
    {"Sample mean": float(sample.mean()), "Sample size": len(sample)}))
means = {n: rng.choice(values, (1000,n)).mean(axis=1) for n in (5,10,30,100)}
recall = next(row for row in json.loads((ROOT / "data/verification.json").read_text())["metrics"]
              if row["label"] == "After semester 1 recall")
opening_n = 100
opening_means = means[opening_n][:recall["denominator"]]
opening_bins = 19
_, edges = np.histogram(opening_means, bins=opening_bins)
curve_x = np.linspace(edges[0], edges[-1], 64)
curve_y = stats.norm.pdf(curve_x, opening_means.mean(), opening_means.std(ddof=1)) * len(opening_means) * (edges[1] - edges[0])
normal_curve = xy((curve_x - edges[0]) / (edges[-1] - edges[0]), curve_y)
opening = {
    "bins": opening_bins,
    "observations": np.minimum(np.searchsorted(edges, opening_means, side="right")-1, opening_bins-1).tolist(),
    "normalCurve": normal_curve,
    "sampleSize": opening_n,
    "variable": column,
}
(ROOT / "data/math/opening.json").write_text(json.dumps(opening, separators=(",", ":")) + "\n", encoding="utf-8")
stage(2, 1, "math-chart", "A distribution of sample means",
      chart([hist(means[5], "Sample means")], column, "Density", {"Samples": len(means[5]), "Sample size": 5}),
      code="means = rng.choice(values, (1000, n)).mean(axis=1)")
stage(2, 2, "chart-options", "What changes as sample size grows?",
      [{"label": f"n = {n}", "chart": chart([hist(items, "Sample means")], column, "Density",
              {"Samples": len(items), "Standard deviation of means": float(items.std())})} for n,items in means.items()],
      code="means = {n: rng.choice(values, (1000,n)).mean(axis=1) for n in (5,10,30,100)}")
samples = np.random.default_rng(7).choice(values, (100,100))
center = samples.mean(axis=1)
margin = stats.t.ppf(.975, 99)*samples.std(axis=1, ddof=1)/10
coverage = ((center-margin<=truth)&(truth<=center+margin))
assert 90 <= coverage.sum() <= 99
stage(2, 3, "intervals", "Which intervals cover the population mean?",
      dict(intervals=np.column_stack((center-margin, center+margin, coverage)).tolist(), target=truth,
           stats={"Intervals containing the true mean": int(coverage.sum()), "Intervals simulated": len(coverage)}),
      "Each short line is a t interval. Blue intervals cover the population mean. Vermillion dashed intervals miss it.",
      "coverage = ((center-margin<=truth)&(truth<=center+margin))")
original = rng.choice(values, 30)
boot = rng.choice(original, (2000,len(original))).mean(axis=1)
low, high = np.quantile(boot, [.025,.975])
stage(2, 4, "math-chart", "Bootstrap estimates and a percentile interval",
      chart([hist(boot,"Bootstrap means")], column, "Density", {"Resamples": len(boot), "Lower bound": float(low), "Upper bound": float(high)}, [low,high]),
      code="boot = rng.choice(original, (2000,len(original))).mean(axis=1)\nlow, high = np.quantile(boot, [.025,.975])")

p = np.linspace(.01,.99,220)
log_likelihood = y.sum()*np.log(p) + (population-y.sum())*np.log1p(-p)
relative = np.exp(log_likelihood-log_likelihood.max())
stage(3, 0, "math-chart", "A guessed dropout rate", chart([trace("Guess", [.5],[1],"points")], "Dropout probability", "", {"Guessed probability": .5}, ranges=[[0,1],[0,1.1]]))
stage(3, 1, "math-chart", "Let the observations set the estimate",
      chart([trace("Sample proportion",[observed],[1],"points")], "Dropout probability","",{"Sample proportion": observed, "Known outcomes": population}, ranges=[[0,1],[0,1.1]]),
      code="observed = float(y.mean())")
stage(3, 2, "math-chart", "Which probability best explains the observations?",
      chart([trace("Relative likelihood",p,relative)], "Dropout probability","Relative likelihood",{"Maximum-likelihood estimate": observed}),
      code="log_likelihood = y.sum()*np.log(p) + (population-y.sum())*np.log1p(-p)")
options = []
for n in (25,100,400,population):
    seq = n*(observed*np.log(p)+(1-observed)*np.log1p(-p))
    se = float(np.sqrt(observed*(1-observed)/n))
    options.append(dict(label=f"n = {n}", chart=chart([trace("Relative likelihood",p,np.exp(seq-seq.max()))], "Dropout probability","Relative likelihood",
                            {"Standard error": se}, [observed-1.96*se, observed+1.96*se])))
stage(3, 3, "chart-options", "More information narrows the uncertainty", options,
      "All curves use the same observed proportion to isolate the effect of sample size.",
      "se = np.sqrt(observed*(1-observed)/n)")
design = add_constant(approved)
fit = Logit(y, design).fit(disp=False)
x = np.linspace(approved.min(),approved.max(),100)
stage(3, 4, "math-chart", "Logistic likelihood with a predictor",
      chart([trace("Fitted probability",x,expit(fit.params[0]+fit.params[1]*x))], "First-semester units approved","Dropout probability",
            {"Odds ratio per unit": float(np.exp(fit.params[1])), "Coefficient standard error": float(fit.bse[1])}),
      "This is an original one-predictor fit to the project data.", "fit = Logit(y, add_constant(approved)).fit(disp=False)")
influence = fit.get_influence()
most = int(np.argmax(influence.cooks_distance[0]))
stage(3, 5, "math-chart", "Find the observation worth inspecting",
      chart([trace("Pearson residuals",fit.predict(),fit.resid_pearson,"points"),
             trace("Largest Cook's distance", [fit.predict()[most]], [fit.resid_pearson[most]], "points")],
            "Fitted probability","Pearson residual",{"Largest Cook’s distance": float(influence.cooks_distance[0][most])}),
      "An influential observation merits inspection before any decision to omit it.", "influence = fit.get_influence()\nmost = int(np.argmax(influence.cooks_distance[0]))")

groups = known.groupby(["Course", "Scholarship holder"], sort=True)
(code, scholarship), group = next((k,v) for k,v in groups if 20 <= len(v) < 40 and v.Target.nunique()==2)
group_y = group.Target.eq("Dropout").to_numpy()
weight = 20
alpha, beta = weight*observed, weight*(1-observed)
prior = trace("Prior",p,stats.beta.pdf(p,alpha,beta))
stage(4, 0, "math-chart", "One small group, one observed rate", chart([trace("Observed rate",[group_y.mean()],[1],"points")],
    "Dropout probability","",{"Course code": int(code), "Scholarship status (0/1)": int(scholarship), "Students":len(group_y),"Observed rate":float(group_y.mean())}, ranges=[[0,1],[0,1.1]]))
stage(4, 1, "math-chart", "Bring in the overall rate", chart([prior], "Dropout probability","Density",
      {"Prior weight in students":weight,"Overall known-outcome rate":observed}),
      "The prior center uses the overall dataset. This is an empirical demonstration.",
      "alpha, beta = weight*observed, weight*(1-observed)")
posterior_sequence = []
for n in range(len(group_y)+1):
    successes = int(group_y[:n].sum())
    a,b = alpha+successes,beta+n-successes
    posterior_sequence.append(dict(label=f"{n} observed",chart=chart([prior,trace("Posterior",p,stats.beta.pdf(p,a,b))],
      "Dropout probability","Density",{"Dropouts observed": successes,"Posterior mean":float(a/(a+b))})))
stage(4, 2, "chart-options", "Watch each student update the posterior", posterior_sequence,
      code="a,b = alpha+successes,beta+n-successes\nposterior = stats.beta.pdf(p,a,b)")
n=len(group_y)
k=int(group_y.sum())
credible=stats.beta.ppf([.025,.975],alpha+k,beta+n-k)
confidence=stats.binomtest(k,n).proportion_ci(.95,method="wilson")
stage(4, 3, "intervals", "Two intervals, two interpretations",
      dict(intervals=[[float(credible[0]),float(credible[1]),True],[confidence.low,confidence.high,True]],
           labels=["Beta posterior credible interval", "Wilson confidence interval"], target=None, stats={}),
      "The credible interval contains posterior probability under the stated prior. The confidence procedure concerns coverage over repeated samples.",
      "credible = stats.beta.ppf([.025,.975],alpha+k,beta+n-k)\nconfidence = stats.binomtest(k,n).proportion_ci(.95,method='wilson')")

grade = known["Curricular units 1st sem (grade)"].to_numpy()
paired = np.column_stack((approved,grade))
centered = paired - paired.mean(axis=0)
cov = np.cov(centered,rowvar=False)
eigenvalues,eigenvectors = np.linalg.eigh(cov)
sample = rng.choice(len(grade),420,replace=False)
stage(5, 0, "math-chart", "Two features on their original axes", chart([trace("Student observations",approved[sample],grade[sample],"points",sample)],"Units approved","Average grade"))
rotated = centered @ eigenvectors[:,::-1]
angles = np.linspace(0,2*np.pi,90)
ellipse = np.column_stack((np.cos(angles),np.sin(angles))) * 2*np.sqrt(eigenvalues[::-1])
stage(5, 1, "chart-options", "Rotate into covariance directions", [
    dict(label="Original axes",chart=chart([trace("Centered observations",*centered[sample].T,"points",sample),
    trace("Covariance ellipse",*(ellipse @ eigenvectors[:,::-1].T).T),
    *[trace(f"Eigenvector {i+1}",[-v[0],v[0]],[-v[1],v[1]]) for i,v in enumerate((eigenvectors[:,::-1]*np.sqrt(eigenvalues[::-1])*2).T)]],
    "Centered units","Centered grade",{"Leading variance fraction":float(eigenvalues[-1]/eigenvalues.sum())})),
    dict(label="Principal axes",chart=chart([trace("Rotated observations",*rotated[sample].T,"points",sample),trace("Covariance ellipse",*ellipse.T)],
    "First component","Second component",{"Leading variance fraction":float(eigenvalues[-1]/eigenvalues.sum())}))],
    code="eigenvalues,eigenvectors = np.linalg.eigh(cov)\nrotated = centered @ eigenvectors[:,::-1]")
coef = np.linalg.lstsq(design,grade,rcond=None)[0]
fit_x = np.linspace(approved.min(),approved.max(),100)
residuals=[trace("Residual",[approved[i],approved[i]],[grade[i],design[i]@coef]) for i in sample[:16]]
stage(5, 2, "math-chart", "Least squares minimizes squared residuals",
      chart([trace("Student observations",approved[sample],grade[sample],"points",sample),
             trace("Least-squares fit",fit_x,coef[0]+coef[1]*fit_x),*residuals],
            "Units approved","Average grade",{"Slope":float(coef[1])}),
      code="coef = np.linalg.lstsq(design,grade,rcond=None)[0]")
h = np.array([[4.,1.],[1.,2.]])
descent = [np.array([2.5,2.5])]
for _ in range(12):
    descent.append(descent[-1]-.19*(h@descent[-1]))
contours = []
eigen, vectors = np.linalg.eigh(h)
for radius in (.5,1.,2.,3.,4.):
    ring=(np.column_stack((np.cos(angles),np.sin(angles)))*radius/np.sqrt(eigen)) @ vectors.T
    contours.append(trace("Loss contour",*ring.T))
stage(5, 3, "math-chart", "Gradient descent in a convex bowl",
      chart([*contours,trace("Gradient steps",*np.array(descent).T,"path")],"Parameter one","Parameter two",
            {"Smallest Hessian eigenvalue":float(eigen[0]),"Largest Hessian eigenvalue":float(eigen[1])}),
      code="descent.append(descent[-1]-.19*(h@descent[-1]))")
constraint = np.ones(2)
normal = np.linalg.solve(h,constraint)
optimum = normal/(constraint@normal)
level = np.sqrt(optimum@h@optimum)
touch=(np.column_stack((np.cos(angles),np.sin(angles)))*level/np.sqrt(eigen)) @ vectors.T
stage(5, 4, "math-chart", "The constrained optimum touches a contour",
      chart([*contours,trace("Tangent contour",*touch.T),trace("Constraint",[-1,2],[2,-1]),trace("Optimum", [optimum[0]],[optimum[1]],"points")],
            "Parameter one","Parameter two",{"Objective at constrained optimum":float(.5*optimum@h@optimum)}),
      code="normal = np.linalg.solve(h,constraint)\noptimum = normal/(constraint@normal)")

recurrence=[0]
for n in range(1,6):
    recurrence.append(recurrence[-1]+n)
stage(6, 0, "proof", "A pattern is a conjecture", dict(
    math=[r"a_0=0,\quad a_n=a_{n-1}+n",r"a_n=\frac{n(n+1)}{2}"], lines=[f"First values: {', '.join(map(str,recurrence[1:]))}."]))
stage(6, 1, "proof", "Induction makes the pattern general", dict(
    math=[r"a_0=0=\frac{0\cdot1}{2}",r"a_k=\frac{k(k+1)}{2}",r"a_{k+1}=a_k+(k+1)=\frac{(k+1)(k+2)}{2}"],
    lines=["Base case", "Induction hypothesis", "Inductive step"]),
    code="recurrence.append(recurrence[-1]+n)")
stage(6, 2, "chart-options", "An epsilon band and its matching delta", [
    dict(label=f"ε = {eps}",chart=chart([trace("f(x) = 2x",[-1,1],[-2,2]),trace("Upper tolerance",[-1,1],[eps,eps]),
      trace("Lower tolerance",[-1,1],[-eps,-eps])],"x","f(x)",{"Epsilon":eps,"Delta":eps/2},[-eps/2,eps/2]))
    for eps in (1,.5,.25,.1)],"Choose δ = ε/2. Then |x| < δ implies |2x| < ε.",
    "delta = eps / 2")
n=np.geomspace(10,10**6,30).astype(int)
binary=[ceil(log2(size+1)) for size in n]
stage(6, 3, "math-chart", "How worst-case comparisons grow",
      chart([trace("Linear search",np.log10(n),np.log10(n)),trace("Binary search",np.log10(n),np.log10(binary))],
            "log₁₀ input size","log₁₀ comparisons",
            {"Largest input":int(n[-1]),"Linear comparisons":int(n[-1]),"Binary comparisons":binary[-1]}),
      "Binary search requires sorted data.",
      "binary = [ceil(log2(size+1)) for size in n]")
print("Math exhibits generated. Confidence intervals covering the population mean:", int(coverage.sum()))
