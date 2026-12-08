'use strict';
const byId = id => document.getElementById(id);
const names = {M01:'信息补全', M02:'冲突识别与融合', M03:'任务推荐'};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const jsonView = data => '<pre>'+esc(JSON.stringify(data,null,2))+'</pre>';
let current, source, lastFocus;

function selectCase(id) {
  current=samples.find(s=>s.id===id) || samples[0];
  const c=current, active=samples.filter(s=>s.model===c.model);
  const task=names[c.model];
  byId('pick').innerHTML=active.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.title)+'</option>').join('');
  byId('pick').value=c.id;
  document.querySelectorAll('[data-model]').forEach(b=>b.setAttribute('aria-pressed', String(b.dataset.model===c.model)));
  byId('task').textContent=task;
  byId('count').textContent=active.length+' 条可查看样本';
  byId('rid').textContent=c.card['档案ID']+' · '+c.card['资料版本日期'];
  byId('verdict').textContent=c.matched?'与标准答案一致':'资产编号漏报';
  byId('verdict').className='verdict'+(c.matched?'':' miss');
  const pred=c.predicted, ref=c.reference;
  let before, effect, why, measure;
  if(c.model==='M01') {
    const a=pred.completions[0];
    before='S1 登记表 · '+a.record_id+' 的'+a.field+'为空。';
    effect=a.field+'由空值补为 '+a.value;
    why=(a.evidence_source==='S3'?'图像资料卡':'文字摘要')+'给出了相同档案、相同版本的'+a.field+'。';
    measure='补全组可靠率 <strong>'+ (c.confidence*100).toFixed(2)+'%</strong> · 由验证集 40 / 40 平滑估计，同组样本共用该值。';
    source=a.evidence_source;
  } else if(c.model==='M02') {
    const r=ref.conflicts[0];
    before=r?'S1 登记表记录 '+r.candidates.S1+'，S3 资料卡记录 '+r.candidates.S3+'。':'登记表与图卡的资产编号均为 '+c.card['资产编号']+'。';
    effect=!c.matched?'模型漏报，保留了登记表编号':r?'识别出编号分歧，融合值留空':'来源一致，融合时保留编号';
    why=!c.matched?'标准答案要求保留两个候选值，等待核对。':r?'两种来源的候选值均保存在本次输出中。':'本组两份档案的五个业务字段均已核对。';
    measure='预测'+(pred.has_conflict?'有':'无')+'冲突组可靠率 <strong>'+(c.confidence*100).toFixed(2)+'%</strong> · 由验证集 '+(pred.has_conflict?'37 / 37':'40 / 43')+' 平滑估计，同组样本共用该值。';
    source='S3';
  } else {
    before='输入用途为'+c.title+'，从三份来源的 13 个候选字段中选择 5 项。';
    effect=c.title+'命中 5 / 5 项';
    why='下表按模型实际选择顺序排列。每项同时核对字段、值和来源。';
    measure='评分单位为推荐要素。该任务报告逐项命中结果，运行记录未提供校准概率。';
    source='S3';
  }
  byId('before').innerHTML='<b>输入条件</b>　'+esc(before);
  byId('effect').textContent=effect;byId('why').textContent=why;
  byId('comparison').innerHTML='<table><thead><tr><th>核对项</th><th>模型输出</th><th>标准答案</th></tr></thead><tbody>'+c.comparisons.map(([k,v,ref])=>'<tr><th scope="row">'+esc(k)+'</th><td class="'+(v===ref?'':'different')+'">'+esc(v)+'</td><td>'+esc(ref)+'</td></tr>').join('')+'</tbody></table>';
  byId('measure').innerHTML='<div class="measure">'+measure+'</div>';
  const route={M01:'图文输入联合生成补全记录',M02:'读取来源字段，逐字段判断并组装融合记录',M03:'基础模型读卡，LoRA 选择字段，按来源组装清单'};
  byId('record').open=false;
  byId('runtime').innerHTML='<p class="line">'+esc(route[c.model])+'。本条归档用时 '+c.seconds.toFixed(3)+' 秒。</p><p class="line">归档样本 '+esc(c.id)+'</p><div class="nested"><b>模型输出 JSON（脱敏）</b>'+jsonView(c.predicted)+'</div><details class="nested"><summary>标准答案 JSON（脱敏）</summary>'+jsonView(c.reference)+'</details>';
  renderSource();
}
function renderSource(){
  const c=current;
  document.querySelectorAll('[data-src]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.src===source)));
  let html;
  if(source==='S3'){
    const offset=Object.keys(c.card).filter(x=>!['档案ID','资料版本日期'].includes(x)).indexOf(c.focus);
    const relevant=c.model!=='M01'||c.predicted.completions[0].evidence_source==='S3';
    const overlay=relevant&&offset>=0?'<span class="glow" style="top:'+((209+72*offset)/618*100)+'%" aria-hidden="true"></span>':'';
    html='<button id="zoom" class="cardArea" aria-label="放大资料卡 PNG"><img src="'+esc(c.image)+'" width="1080" height="618" alt="'+esc(c.card['档案ID']+' 的图像资料卡')+'">'+overlay+'</button><div class="caption"><span>'+esc(relevant?('对应字段　'+c.focus+'　'+c.card[c.focus]):'本例的补全依据来自 S2 文字摘要。')+'</span><span>点击图像放大</span></div>';
  }else if(source==='S2'){
    html='<p class="line">S2.txt · 资料摘要</p><div class="txt">'+esc(c.text)+'</div>';
  }else{
    const cols=Array.from(new Set(c.rows.flatMap(Object.keys))).filter(k=>k!=='来源ID');
    html='<p class="line">S1.csv · 登记表（按字段对照）</p><table><thead><tr><th>字段</th>'+c.rows.map(r=>'<th>'+esc(r['档案ID'])+'</th>').join('')+'</tr></thead><tbody>'+cols.map(k=>'<tr><th>'+esc(k)+'</th>'+c.rows.map(r=>{const highlight=!r[k] || (c.model==='M02'&&c.reference.conflicts.some(x=>x.field===k&&x.record_id===r['档案ID']));return '<td class="'+(highlight?'flag':'')+'">'+esc(r[k]||'缺失')+'</td>'}).join('')+'</tr>').join('')+'</tbody></table>';
  }
  byId('source').innerHTML='<div class="sourceBody">'+html+'</div>';
  if(byId('zoom'))byId('zoom').onclick=()=>openDialog('图像资料卡 · '+c.card['档案ID'],'<img src="'+esc(c.image)+'" alt="'+esc(Object.entries(c.card).map(([k,v])=>k+' '+v).join('，'))+'"><p class="line">'+esc(Object.entries(c.card).map(([k,v])=>k+' '+v).join('　·　'))+'</p>');
}
function openDialog(title,html){
  lastFocus=document.activeElement;byId('dialogTitle').textContent=title;byId('dialogContent').innerHTML=html;byId('modal').showModal();byId('close').focus();
}
byId('close').onclick=()=>byId('modal').close();
byId('modal').addEventListener('close',()=>lastFocus?.focus());
byId('metricsOpen').onclick=()=>openDialog('独立测试的评分口径','<p>三项任务共 450 条测试输入，判定门槛均为 70%。此页精选 8 条记录，可逐条展开实际输出。</p><table><thead><tr><th>任务</th><th>评分单位</th><th>实测结果</th></tr></thead><tbody><tr><th>信息补全</th><td>2,000 个来源属性值中隐藏 100 个，逐空位评分</td><td>100 / 100</td></tr><tr><th>冲突识别</th><td>100 个正例和 100 个负例；识别 90 个正例，漏报 10 个，误报 0 个</td><td>190 / 200</td></tr><tr><th>任务推荐</th><td>每类用途 50 个输入，每个输入选 5 项；字段、值、来源均匹配计 1 项</td><td>三类各 250 / 250</td></tr></tbody></table><p>模型一和模型二采用验证集固定的分组可靠率。图卡依据测试资料重新排版，展示值和标准答案采用相同的编码映射。</p><p class="line">依据　《智能信息处理模型设计项目功能性能检测报告》表 4.2 和附件一，测试点 1–5。</p>');
document.querySelectorAll('[data-model]').forEach(b=>b.onclick=()=>selectCase(samples.find(s=>s.model===b.dataset.model).id));
document.querySelectorAll('[data-src]').forEach(b=>b.onclick=()=>{source=b.dataset.src;renderSource()});
byId('pick').onchange=e=>selectCase(e.target.value);
selectCase(samples[0].id);
document.querySelectorAll('[data-model]').forEach(b=>{b.disabled=false});
