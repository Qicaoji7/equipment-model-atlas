"use strict";
const $ = id => document.getElementById(id);
const modelNames = {M01:"信息补全",M02:"冲突识别与融合",M03:"任务推荐"};
const label = model => modelNames[model] ? model+" "+modelNames[model] : model;
const node = (tag, text, klass) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = String(text);
  if (klass) element.className = klass;
  return element;
};
const clean = value => typeof value === "string" ? value : JSON.stringify(value, null, 2);
let index = [], filtered = [], current = "", page = 0, generation = 0;
const size = 10, chunks = new Map(), detail = $("detail");
async function json(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("读取失败 "+response.status);
  return response.json();
}
function queryState(replace) {
  const url = new URL(location.href);
  [["q",$("query").value],["stage",$("stage").value],["model",$("model").value],["status",$("status").value],["id",current]].forEach(([k,v]) => v ? url.searchParams.set(k,v) : url.searchParams.delete(k));
  if (url.href !== location.href) history[replace ? "replaceState" : "pushState"]({}, "", url);
}
function pairs(object) {
  if (typeof object !== "object" || object === null) return node("div",clean(object),"txt");
  if (Array.isArray(object)) {
    if (object.every(x => x && typeof x === "object" && !Array.isArray(x))) return table(object);
    return node("pre",clean(object));
  }
  const dl = node("dl",undefined,"pairs");
  for (const [key,value] of Object.entries(object)) dl.append(node("dt",key),node("dd",value === null ? "空值" : clean(value)));
  return dl;
}
function table(rows) {
  if (!rows.length) return node("p","未记录登记行。","muted");
  const wrapper=node("div",undefined,"tbl"), tbl=node("table"), head=tbl.createTHead().insertRow(), keys=[...new Set(rows.flatMap(r=>Object.keys(r)))];
  keys.forEach(k=>head.append(node("th",k)));
  const body=tbl.createTBody();
  for(const row of rows) {
    const tr=body.insertRow();
    keys.forEach(k=>tr.append(node("td",row[k] === null || row[k] === undefined || row[k] === "" ? "—" : clean(row[k]))));
  }
  wrapper.append(tbl);
  return wrapper;
}
function cardPng(card,id) {
  const canvas=document.createElement("canvas"), ctx=canvas.getContext("2d");
  canvas.width=1160;
  const font = '28px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.font=font;
  const lines=(value,width) => {
    let result=[],line="";
    for (const ch of String(value)) {
      if (ch==="\n" || ctx.measureText(line+ch).width>width) { result.push(line); line=""; }
      if(ch!=="\n") line+=ch;
    }
    result.push(line); return result;
  };
  const rows=Object.entries(card).map(([k,v])=>[lines(k,255),lines(v===null?"空值":clean(v),735)]);
  canvas.height=182+rows.reduce((n,[k,v])=>n+Math.max(k.length,v.length)*37+18,0)+42;
  ctx.fillStyle="#f5f7f4"; ctx.fillRect(0,0,1160,canvas.height);
  ctx.fillStyle="#183f39";ctx.fillRect(0,0,1160,122);
  ctx.fillStyle="#fff";ctx.font='bold 43px "PingFang SC",sans-serif';ctx.fillText("设备资料卡",46,60);
  ctx.fillStyle="#daece4";ctx.font="22px monospace";ctx.fillText(id,48,98);
  ctx.fillStyle="#526764";ctx.font='21px sans-serif';ctx.fillText("图像输入字段",48,159);
  let y=182; rows.forEach(([key,value],i)=>{
    const h=Math.max(key.length,value.length)*37+18;
    ctx.fillStyle=i%2?"#f2f5f2":"#ffffff";ctx.fillRect(34,y,1092,h);
    ctx.font=font;ctx.fillStyle="#526764";key.forEach((s,j)=>ctx.fillText(s,52,y+36+j*37));
    ctx.fillStyle="#192e30";value.forEach((s,j)=>ctx.fillText(s,350,y+36+j*37)); y+=h;
  });
  return canvas.toDataURL("image/png");
}
function section(title, content) {
  const s=node("section",undefined,"fieldbox");s.append(node("h4",title),content);detail.append(s);
}
function resultText(r) {
  const p=r.prediction;
  if (!p) return r.rawOutput ? "归档输出未能解析" : "仅收录输入资料";
  if (r.model==="M01" && p.completions?.length) {
    return p.completions.map(c=>c.field+" → "+c.value+(c.evidence_source?"（依据 "+c.evidence_source+"）":"")).join("；");
  }
  if (r.model==="M02" && typeof p.has_conflict==="boolean") {
    return (p.has_conflict?"模型识别出冲突":"模型判断无冲突")+(r.reference && typeof r.reference.has_conflict==="boolean"? " · 参考标注"+(r.reference.has_conflict?"有冲突":"无冲突"):"");
  }
  if (r.model==="M03" && p.recommendations) return "推荐 "+p.recommendations.length+" 项 · "+p.recommendations.map(c=>c.field).join("、");
  return "已收录模型输出";
}
function readable(model,p) {
  const view=node("div");
  if(model==="M03" && Array.isArray(p.recommendations)) {
    view.append(table(p.recommendations.map((c,i)=>({"次序":i+1,"字段":c.field,"值":c.value,"来源":c.source}))));
  } else if(model==="M01" && p.completions?.length) {
    view.append(table(p.completions.map(c=>({"登记编号":c.record_id,"缺失字段":c.field,"补入值":c.value,"证据来源":c.evidence_source}))));
  } else if (model==="M02" && typeof p.has_conflict==="boolean") {
    view.append(node("p",p.has_conflict?"有冲突":"无冲突","txt"));
    if(p.conflicts?.length) view.append(table(p.conflicts.map(c=>({"登记编号":c.record_id,"字段":c.field,"各来源值":Object.entries(c.candidates||{}).map(([k,v])=>k+" "+v).join(" / ")}))));
  } else {view.append(pairs(p));}
  const raw=node("details");raw.append(node("summary","完整 JSON"),node("pre",clean(p)));view.append(raw);return view;
}
function showRecord(r) {
  detail.replaceChildren(node("h3",r.title||label(r.model)),node("div",[r.id,r.stage,label(r.model),r.status,r.purpose].filter(Boolean).join(" · "),"meta"));
  const strip=node("div",undefined,"preview");strip.append(node("span","结果摘要"),node("b",resultText(r)));
  const jump=node("button","查看模型结果");jump.onclick=()=>{const target=$("outputSection");target.focus({preventScroll:true});target.scrollIntoView({block:"start"});};strip.append(jump);detail.append(strip);
  section("S1　结构化登记表",table(r.rows||[])); section("S2　文字摘要",node("p",r.text||"未记录摘要。","txt"));
  const source=node("div");
  if (r.cardImage || r.card && Object.keys(r.card).length) {
    const url=r.cardImage||cardPng(r.card,r.id), btn=node("button",undefined,"cardthumb"), img=node("img");
    img.src=url;img.alt="查看 "+r.id+" 的资料卡";btn.append(img);
    const open=()=>{ $("zoomImage").src=url; $("zoom").showModal(); };
    btn.onclick=open;
    const actions=node("div",undefined,"cardActions"), enlarge=node("button","放大图卡"), save=node("a","下载 PNG");
    enlarge.onclick=open;save.href=url;save.download=r.id+".png"; actions.append(enlarge,save);source.append(btn,actions);
    if(!r.cardImage) source.append(node("small","图卡按归档输入字段重排，展示样本已作脱敏编码处理。","muted"));
  } else source.append(node("p","该条目未归档可展示的图卡。","muted"));
  section("S3　图像资料卡",source);
  section("模型输出",r.prediction!=null ? readable(r.model,r.prediction) : node("p",r.rawOutput?"请查看模型原始输出。":"该样本没有归档推理输出。","muted"));
  detail.lastElementChild.id="outputSection";detail.lastElementChild.tabIndex=-1;
  if(r.rawOutput) {const disclosure=node("details");disclosure.append(node("summary","模型原始输出"),node("pre",clean(r.rawOutput)));detail.append(disclosure);}
  section("参考答案",r.reference!=null?readable(r.model,r.reference):node("p","该条目没有公开参考答案。","muted"));
  if(r.comparison!=null) section("结果核对",pairs(r.comparison));
  if(r.confidence!=null) section("置信度记录",pairs(r.confidence));
  if(Number.isFinite(r.seconds))section("归档推理耗时",node("p",r.seconds+" 秒","muted"));
}
async function choose(row,push=false,scroll=false) {
  const seq=++generation;
  if(!row){current="";detail.replaceChildren(node("p","请选择其他筛选条件。"));queryState(true);return;}
  current=row[0];queryState(!push);renderList();
  detail.replaceChildren(node("p","正在读取 "+current+"…","muted"));
  if(scroll && window.matchMedia("(max-width:800px)").matches) $("record").scrollIntoView({block:"start"});
  try {
    const key=row[5];
    if(!chunks.has(key)){
      if(chunks.size>4) chunks.delete(chunks.keys().next().value);
      chunks.set(key,json("catalog/"+key).catch(error=>{ chunks.delete(key); throw error; }));
    }
    const data=await chunks.get(key);
    if(seq!==generation)return;
    const r=(Array.isArray(data)?data:data.items||data.records).find(x=>x.id===row[0]);
    if(!r)throw new Error("没有对应的样本详情");
    showRecord(r);
  } catch(error) {if(seq===generation)detail.replaceChildren(node("p","样本详情读取失败。"),Object.assign(node("button","重试"),{onclick:()=>choose(row)}));}
}
function renderList() {
  const items=$("samples");items.replaceChildren();
  for (const row of filtered.slice(page*size,(page+1)*size)) {
    const button=node("button",undefined,"entry");button.setAttribute("aria-current",String(row[0]===current));
    button.append(node("b",row[4]||row[0]),node("small",row[0]+" · "+row[2]+" · "+row[3]));button.onclick=()=>choose(row,true,true);
    const li=node("li");li.append(button);items.append(li);
  }
  if(!filtered.length)items.append(node("li","没有匹配的样本。","empty"));
  $("count").textContent=filtered.length.toLocaleString()+" / "+index.length.toLocaleString()+" 条";
  $("page").textContent=filtered.length?(page+1)+" / "+Math.ceil(filtered.length/size):"0 / 0";
  $("prev").disabled=page<=0;$("next").disabled=(page+1)*size>=filtered.length;
}
function filter(prefer="") {
  const q=$("query").value.trim().toLowerCase();
  filtered=index.filter(row=>
    (!$("stage").value||row[1]===$("stage").value)&&(!$("model").value||row[2]===$("model").value)&&(!$("status").value||($("status").value==="__archived"?row[3]!=="仅输入":row[3]===$("status").value))&&
    (!q||[row[0],row[1],row[2],modelNames[row[2]],row[3],row[4]].join(" ").toLowerCase().includes(q)));
  const position=prefer?filtered.findIndex(row=>row[0]===prefer):-1;
  page=position<0?0:Math.floor(position/size);renderList();choose(filtered[position<0?0:position]);
}
function fromUrl() {
  const params=new URLSearchParams(location.search);$("query").value=params.get("q")||"";
  ["stage","model","status"].forEach(k=>{$(k).value=params.get(k)||"";if($(k).selectedIndex===-1)$(k).value="";});
  filter(params.get("id"));
}
$("archived").onclick=()=>{ $("status").value="__archived";filter(); };
$("misses").onclick=()=>{ $("filters").reset();$("status").value="漏报";filter(); };
$("filters").onsubmit=e=>e.preventDefault();
["stage","model","status"].forEach(k=>$(k).onchange=()=>filter());$("query").oninput=()=>filter();
$("clear").onclick=()=>{$("filters").reset();filter();};
[["prev",-1],["next",1]].forEach(([id,dir])=>$(id).onclick=()=>{page+=dir;choose(filtered[page*size]);});
$("closeZoom").onclick=()=>$("zoom").close();
$("zoom").onclick=e=>{if(e.target===$("zoom"))$("zoom").close();};
window.addEventListener("popstate",fromUrl);
json("catalog/index.json").then(data=>{
  index=data.items;
  [["stage",1],["model",2],["status",3]].forEach(([key,col])=>{
    [...new Set(index.map(row=>row[col]))].forEach(v=>$(key).add(new Option(key==="model"?label(v):v,v)));
  });
  $("status").add(new Option("有归档输出","__archived"));
  fromUrl();
}).catch(()=>{$("count").textContent="索引读取失败";detail.replaceChildren(node("p","数据索引暂时无法读取，请刷新后重试。"));});
