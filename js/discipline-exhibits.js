import { classInk, classTint, plotBase } from './class-colors.js';
import { element as el, link } from './data.js';
import { keepPoints } from './point-motion.js';

const svgNS = 'http://www.w3.org/2000/svg';
const palette = ['#0072b2', '#d55e00', '#6750a4', '#475569', '#087f71'];
const format = new Intl.NumberFormat('en', { maximumFractionDigits: 4 });
const svg = (name, attributes = {}, text) => {
  const node = document.createElementNS(svgNS, name);
  Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
  if (text != null) node.textContent = text;
  return node;
};
const fetchJSON = async path => {
  const response = await fetch(path);
  if (!response.ok) throw new Error(path);
  return response.json();
};
const stats = values => el('div', { class: 'stat-grid' }, Object.entries(values ?? {}).map(([label, value]) =>
  el('span', {}, label + ' · ' + format.format(value))));
const line = (x1, y1, x2, y2, color = '#d9dee4', extra = {}) => svg('line', { x1, x2, y1, y2, stroke: color, ...extra });
const text = (x, y, label, extra = {}) => svg('text', { x, y, fill: '#435064', 'font-size': 11, ...extra }, label);
const figure = (label, viewBox = '0 0 540 285') => svg('svg', { viewBox, role: 'img', 'aria-label': label, class: 'discipline-chart' });

function chartAxis(domain, probability, courseUnits) {
  const [initialMin, initialMax] = domain;
  if (probability && initialMin >= 0 && initialMax <= 1.1) {
    return { bounds: [0, 1], ticks: [0, .25, .5, .75, 1] };
  }
  const magnitude = 10 ** Math.floor(Math.log10((initialMax - initialMin || 1) / 4));
  const increment = courseUnits ? 5 : ([1, 2, 2.5, 5, 10].find(value => value * magnitude >= (initialMax - initialMin) / 4) ?? 10) * magnitude;
  const start = courseUnits ? 0 : Math.floor(initialMin / increment) * increment;
  const max = courseUnits ? Math.max(25, initialMax) : Math.ceil(initialMax / increment) * increment;
  const end = max === start ? start + increment : max;
  const ticks = Array.from({length: Math.floor((end - start) / increment + 1e-8) + 1}, (_, i) => start + i * increment);
  return { bounds: [start, end], ticks };
}

function chart(data) {
  const points = data.series.flatMap(series => series.points);
  const raw = data.ranges ? data.ranges.map(range => [...range]) : [0,1].map(axis => [
    Math.min(...points.map(point => point[axis])),
    Math.max(...points.map(point => point[axis])),
  ]);
  if (data.series.some(series => series.style === 'bars')) raw[1][0] = 0;
  if (data.band) {
    raw[0][0] = Math.min(raw[0][0], data.band[0]);
    raw[0][1] = Math.max(raw[0][1], data.band[1]);
  }
  const probability = label => /^(dropout probability|fitted probability|relative likelihood)$/i.test(label);
  const xAxis = chartAxis(raw[0], probability(data.x), /^(first-semester units approved)$/i.test(data.x));
  const yAxis = chartAxis(raw[1], probability(data.y) || (!data.y && probability(data.x)), false);
  const x = value => 58 + 458*(value - xAxis.bounds[0])/(xAxis.bounds[1]-xAxis.bounds[0]);
  const y = value => 237 - 206*(value - yAxis.bounds[0])/(yAxis.bounds[1]-yAxis.bounds[0]);
  const surface = figure('Chart of ' + (data.y || 'observations') + ' by ' + (data.x || 'parameter'));
  if (data.band) surface.append(svg('rect', {x:x(data.band[0]),y:31,width:x(data.band[1])-x(data.band[0]),height:206,fill:'#e9f4fb'}));
  for (const tick of xAxis.ticks) {
    const horizontal = x(tick);
    surface.append(line(horizontal,31,horizontal,237));
    surface.append(text(horizontal,254,format.format(tick || 0),{'text-anchor':'middle'}));
  }
  for (const tick of yAxis.ticks) {
    const vertical = y(tick);
    surface.append(line(58,vertical,516,vertical));
    surface.append(text(50,vertical+4,format.format(tick || 0),{'text-anchor':'end'}));
  }
  if (data.x) surface.append(text(284,275,data.x,{'text-anchor':'middle'}));
  if (data.y) surface.append(text(16,134,data.y,{'text-anchor':'middle',transform:'rotate(-90 16 134)'}));
  const names = [...new Set(data.series.map(series => series.name))];
  for (const serie of data.series) {
    const color = palette[names.indexOf(serie.name) % palette.length];
    if (serie.style === 'bars') {
      const barWidth = Math.max(2,458/Math.max(5,serie.points.length)*.85);
      serie.points.forEach(([a,b])=> surface.append(svg('rect',{x:Math.max(58,Math.min(516-barWidth,x(a)-barWidth/2)),y:y(b),width:barWidth,height:Math.max(0,237-y(b)),fill:color,opacity:.48})));
    } else if (serie.style === 'points') {
      const single = serie.points.length === 1;
      serie.points.forEach(([a,b],index)=>{
        const dot=svg('circle',{cx:x(a),cy:y(b),r:single?4.9:2.45,fill:single?'white':color,stroke:color,'stroke-width':single?2:0,opacity:single?1:.48});
        if (serie.ids) dot.dataset.point='pca-'+serie.ids[index];
        surface.append(dot);
      });
    } else {
      surface.append(svg('polyline',{points:serie.points.map(([a,b])=>x(a)+','+y(b)).join(' '),fill:'none',stroke:color,'stroke-width':1.9,
        'stroke-dasharray': names.indexOf(serie.name)===1?'5 3':''}));
      if (serie.style==='path') serie.points.forEach(([a,b]) => surface.append(svg('circle',{cx:x(a),cy:y(b),r:2.8,fill:color})));
    }
  }
  const urn = data.stats?.['Blue balls'] && el('div',{class:'urn',role:'img','aria-label':
    data.stats['Blue balls']+' blue balls and '+data.stats['Vermillion balls']+' vermillion balls'},
    Array.from({length:data.stats['Blue balls']+data.stats['Vermillion balls']},(_,i)=>
      el('i',{class:i<data.stats['Blue balls']?'urn-blue':'urn-vermillion','aria-hidden':'true'})));
  return el('div',{},urn,surface,el('div',{class:'chart-key'},names.map((name,i)=>el('span',{},
    el('i',{style:'background:'+palette[i%palette.length],'aria-hidden':'true'}),name))),stats(data.stats));
}

function options(items) {
  const target=el('div',{},chart(items[0].chart));
  const value=el('output',{},items[0].label);
  const slider=el('input',{type:'range',min:0,max:items.length-1,value:0,'aria-label':'Exhibit setting','aria-valuetext':items[0].label});
  slider.oninput=()=>{
    const item=items[Number(slider.value)];
    value.textContent=item.label;
    slider.setAttribute('aria-valuetext',item.label);
    const next = chart(item.chart);
    const finish = keepPoints(target.querySelector('svg'), next.querySelector('svg'));
    target.replaceChildren(next);
    finish();
  };
  return el('div',{},el('label',{class:'range-control'},'Exhibit setting ',value,slider),target);
}

function intervals(data) {
  const count=data.intervals.length;
  const lower=Math.min(...data.intervals.map(row=>row[0]));
  const upper=Math.max(...data.intervals.map(row=>row[1]));
  const x=value=> 42+460*(value-lower)/(upper-lower || 1);
  const surface=figure('Intervals, with a dashed marker at the population mean');
  if (data.target!=null) surface.append(line(x(data.target),22,x(data.target),244,'#455468',{'stroke-dasharray':'5 4'}));
  data.intervals.forEach(([a,b,covered],i)=>{
    const y=32+i*198/Math.max(1,count-1);
    surface.append(line(x(a),y,x(b),y,covered?palette[0]:palette[1],{'stroke-width':count>10?1.75:4,'stroke-dasharray':covered?'':'4 3'}));
    if (data.labels) surface.append(text(x(a),y+19,data.labels[i]));
    if (data.labels) surface.append(text(x(a),y+34,format.format(a)+' – '+format.format(b)));
  });
  const ticks=[lower,(lower+upper)/2,upper];
  ticks.forEach(at=>surface.append(text(x(at),272,format.format(at),{'text-anchor':'middle'})));
  return el('div',{},surface,stats(data.stats));
}

function heatmap(data) {
  const surface=figure('Bivariate density with normal marginal densities');
  const step=215/data.grid.length;
  const max=Math.max(...data.grid.flat());
  data.grid.forEach((row,i)=>row.forEach((value,j)=>{
    surface.append(svg('rect',{x:158+step*j,y:37+step*(data.grid.length-1-i),width:step+.2,height:step+.2,fill:palette[0],opacity:Math.max(.02,value/max)}));
  }));
  const shape=data.marginal.map(([x,y],i)=>[158+i*215/(data.marginal.length-1),35-y*71]);
  const side=data.marginal.map(([x,y],i)=>[377+y*74,251-i*215/(data.marginal.length-1)]);
  for(const path of [shape,side])surface.append(svg('polyline',{points:path.map(value=>value.join(',')).join(' '),fill:'none',stroke:palette[0],'stroke-width':2}));
  surface.append(text(261,273,'First variable',{'text-anchor':'middle'}),text(130,143,'Second variable',{transform:'rotate(-90 130 143)','text-anchor':'middle'}));
  return surface;
}

const bytes = value => Uint8Array.from(atob(value), char=>char.charCodeAt(0));

const inflate = async value => new Uint8Array(await new Response(
  new Blob([bytes(value)]).stream().pipeThrough(new DecompressionStream('deflate')),
).arrayBuffer());

async function boundary(data) {
  const sample = JSON.parse(new TextDecoder().decode(await inflate(data.sample)));
  const canvas=el('canvas',{width:480,height:295,role:'img','aria-label':'Simulated points over the model decision regions'});
  const tools=el('div',{class:'chart-controls'});
  const controls=el('div',{class:'stat-grid'});
  const outer=el('div',{},tools,canvas,el('p',{class:'exhibit-note'},data.split?
    'Filled = training · hollow = test · cross = test error. Circles and diamonds distinguish the two classes.':'Circles and diamonds distinguish the two classes.'),controls,stats(data.stats));
  const source=el('select',{'aria-label':'Model or iteration'});
  const w=480,h=295;
  const ratio=Math.min(2,Math.max(1,devicePixelRatio||1));
  canvas.width=w*ratio;canvas.height=h*ratio;
  const ctx=canvas.getContext('2d');
  ctx.setTransform(ratio,0,0,ratio,0,0);
  let regions=data.regions;
  let drawVersion = 0;
  async function draw(model) {
    const version = ++drawVersion;
    const grid=await inflate(model.grid);
    if (version !== drawVersion) return;
    const pixel=w/model.size, height=h/model.size;
    for(let y=0;y<model.size;y++)for(let x=0;x<model.size;x++){
      ctx.fillStyle='rgb('+classTint(grid[y*model.size+x]).join(',')+')';
      ctx.fillRect(x*pixel,h-(y+1)*height,pixel+.6,height+.6);
    }
    const errors=bytes(model.errors);
    sample.forEach(([x,y,cls,isTest],i)=>{
      const px=x*w/1000,py=h-y*h/1000;
      const error=data.split&&isTest&&errors[i];
      const r=data.emphasize&&errors[i]?4.7:3.05;
      ctx.beginPath();
      if(cls) {
        ctx.moveTo(px,py-r);ctx.lineTo(px+r,py);ctx.lineTo(px,py+r);ctx.lineTo(px-r,py);ctx.closePath();
      } else ctx.arc(px,py,r,0,2*Math.PI);
      ctx.strokeStyle=classInk[cls];ctx.lineWidth=1.1;
      ctx.fillStyle=data.split&&isTest?plotBase():classInk[cls];
      ctx.fill();ctx.stroke();
      if(error){
        ctx.strokeStyle=document.body.dataset.theme==='light'?'#6c2a00':'#ffd2b8';ctx.beginPath();ctx.moveTo(px-4,py-4);ctx.lineTo(px+4,py+4);ctx.moveTo(px+4,py-4);ctx.lineTo(px-4,py+4);ctx.stroke();
      }
    });
    const rates={"Train accuracy":model.train,"Test accuracy":model.test};
    if (model.validation!=null) rates["Validation accuracy"]=model.validation;
    controls.replaceChildren(...Object.entries(rates).map(([label,rate])=>el('span',{},label+' · '+(rate*100).toFixed(1)+'%')));
  }
  source.onchange=()=>draw(regions[Number(source.value)]);
  await draw(regions[0]);
  if(data.extra){
    fetchJSON(data.extra).then(result=>{
      regions=result;
      source.replaceChildren(...regions.map((region,index)=>el('option',{value:index},region.label)));
      const selected=regions.findIndex(region=>region.label===data.best);
      source.value=String(selected>=0?selected:0);
      tools.replaceChildren(el('label',{},'Show ',source));
      draw(regions[Number(source.value)]);
    }).catch(()=>tools.replaceChildren(el('p',{class:'exhibit-note'},'Other model states could not load.')));
  }
  return outer;
}

function graph(data) {
  const surface=figure(data.algorithm ? 'Romania road map' : 'Entity network','0 0 540 345');
  const status=el('p',{class:'exhibit-note',role:'status','aria-live':'polite'});
  const point=name=>[29+4.8*data.nodes[name][0],19+3.05*data.nodes[name][1]];
  const edges=new Map();
  const nodes=new Map();
  function paint(path, current) {
    const route=new Set(path);
    for(const [key,node] of edges){
      const [a,b]=key.split('|');
      const included=path.some((name,i)=>name===a&&path[i+1]===b||name===b&&path[i+1]===a);
      node.setAttribute('stroke',included?palette[0]:'#aab7c5');
      node.setAttribute('stroke-width',included?'4':'1.3');
    }
    for(const [name,node] of nodes){
      node.setAttribute('fill',name===current?palette[1]:route.has(name)?palette[0]:'#fff');
      node.setAttribute('r',name===current?'6':'4.5');
    }
  }
  for(const [a,b,cost] of data.edges){
    const [x1,y1]=point(a),[x2,y2]=point(b);
    const edge=line(x1,y1,x2,y2);
    edge.append(svg('title',{},a+' – '+b+': '+cost+(data.algorithm?' km':' co-occurrences')));
    surface.append(edge);
    edges.set(a+'|'+b,edge);
    if(data.algorithm) surface.append(text((x1+x2)/2,(y1+y2)/2-3,cost,{'text-anchor':'middle','font-size':9,stroke:'#fff','stroke-width':2,'paint-order':'stroke'}));
  }
  for(const name of Object.keys(data.nodes)){
    const [x,y]=point(name);
    const node=svg('circle',{cx:x,cy:y,r:4.5,stroke:'#435064','stroke-width':1.5});
    nodes.set(name,node);
    surface.append(node,text(x+7,y-5,name,{class:'map-city'+(['Arad','Bucharest'].includes(name)?' map-endpoint':''),'font-size':9,stroke:'#fff','stroke-width':2.4,'paint-order':'stroke'}));
  }
  const controls=el('div',{class:'chart-controls'});
  if(data.frames){
    const result=data.path.join(' → ')+' · '+data.cost+' km';
    const next=el('button',{type:'button',class:'mini-button'},'Replay search');
    let index=-1;
    next.onclick=()=>{
      index+=1;
      if(index>=data.frames.length){index=-1;paint(data.path);status.textContent=result;next.textContent='Replay search';return;}
      const frame=data.frames[index];
      paint([],frame.expanded);
      status.textContent='Expanded '+frame.expanded+'. Frontier: '+(frame.frontier.join(', ')||'empty')+'.';
      next.textContent=index+1===data.frames.length?'Show route':'Next expansion';
    };
    controls.append(next);
    status.textContent=result;
    paint(data.path);
    return el('div',{},controls,surface,status,stats({"Route cost (km)":data.cost,"Nodes expanded":data.frames.length}),stats(data.comparison));
  }
  if(data.paths){
    const names=Object.keys(data.nodes);
    const select=label=>el('select',{'aria-label':label},names.map(name=>el('option',{},name)));
    const from=select('Start entity'),to=select('End entity');
    from.value=names.find(name=>Object.keys(data.paths[name]??{}).length)??names[0];
    to.value=Object.keys(data.paths[from.value]??{})[0]??names[1];
    const update=()=>{
      const route=from.value===to.value?[from.value]:data.paths[from.value]?.[to.value];
      paint(route??[]);
      status.textContent=route? route.join(' → ')+' · '+(route.length-1)+' links.':'No connection in this excerpt.';
    };
    from.onchange=to.onchange=update;
    controls.append(el('label',{},'Start ',from),el('label',{},'End ',to));
    update();
  }else paint([]);
  return el('div',{},controls,surface,status);
}

function markedText(data) {
  const container=el('div',{class:'marked-verses'});
  const controls=el('div',{class:'chart-controls'});
  const select=el('select',{'aria-label':'TF-IDF corpus'},el('option',{value:0},'Old Testament'),el('option',{value:1},'New Testament'));
  const display=()=>{
    container.replaceChildren(...data.verses.map((verse,i)=>el('p',{},
      el('strong',{},data.refs[i]+' '),
      verse.map(token=>{
        if(data.mode==='raw')return token.word+token.space;
        if(data.mode==='tfidf'){
          const weight=token.weights[Number(select.value)];
          return el('span',{style:'font-size:'+(1+Math.min(weight*11,.68))+'em',title:'TF-IDF '+format.format(weight)},token.word+token.space);
        }
        return el('span',{class:token.entity?'entity-token':'',title:token.pos},token.word,
          token.entity?el('small',{},' ['+token.entity+']'):el('small',{},' · '+token.pos),token.space);
      }))));
  };
  select.onchange=display;
  if(data.mode==='tfidf')controls.append(el('label',{},'Corpus ',select));
  display();
  return el('div',{},controls,container);
}

async function proof(data) {
  const target=el('ol',{class:'proof-math'});
  let katex;
  try { katex=(await import('https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/katex.mjs')).default; } catch { /* TeX remains readable as plain text. */ }
  for(const [i,formula] of data.math.entries()){
    const label=data.lines[i];
    const equation=el('span',{class:'equation'},formula);
    if(katex){
      const sheet=document.querySelector('[data-katex]')??el('link',{rel:'stylesheet',href:'https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/katex.min.css','data-katex':''});
      if(!sheet.isConnected)document.head.append(sheet);
      katex.render(formula,equation,{output:'mathml',throwOnError:false});
    }
    target.append(el('li',{},label?el('p',{},label):null,equation));
  }
  return target;
}

export async function renderDisciplineExhibit({kind,data}) {
  switch(kind){
    case 'math-chart': return chart(data);
    case 'chart-options': return options(data);
    case 'intervals': return intervals(data);
    case 'heatmap': return heatmap(data);
    case 'boundary2d': return boundary(data);
    case 'graphsearch': return graph(data);
    case 'textmark': return markedText(data);
    case 'proof': return proof(data);
    case 'training': return el('div',{}, chart(data), data.images?.map(image=>el('figure',{},el('img',{src:image.src,alt:image.label}),el('figcaption',{},image.prediction)))??[]);
    case 'placeholder': return el('p',{},'Fashion-MNIST curves and test predictions will appear when the training lab results are available.');
    case 'chatcard': return el('div',{class:'chat-exhibit'},el('p',{},el('strong',{},'Prompt'),data.prompt),
      el('p',{},el('strong',{},'Illustrative answer'),data.answer),
      data.sources?el('div',{class:'chart-key'},data.sources.map(([label,url])=>link(label,url,'source-chip'))):null,
      el('dl',{},el('dt',{},'Data handling'),el('dd',{},data.mode),el('dt',{},'Resource use'),el('dd',{},data.cost)),el('p',{class:'exhibit-note'},data.note));
  }
  return null;
}
