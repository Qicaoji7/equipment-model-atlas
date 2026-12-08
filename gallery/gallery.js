(() => {
  const get = id => document.getElementById(id);
  const gallery = get('gallery'), region = get('region'), date = get('date'), dialog = get('detail');
  const names = {visible:'可见光真彩色',infrared:'热红外亮温'};
  let band = 'both', opener;
  function make(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function link(text, href, cls) {
    const a = make('a', cls, text);
    a.href = href;
    return a;
  }
  function image(src, alt, large, eager) {
    const img = make('img');
    img.src = src; img.alt = alt; img.width = large ? 800 : 360; img.height = large ? 560 : 252;
    img.loading = eager ? 'eager' : 'lazy'; img.decoding = 'async';
    return img;
  }
  function inspect(obs, button) {
    opener = button;
    get('details-title').textContent = obs.region+' · '+obs.date;
    const figures = make('div','orig-grid');
    Object.entries(names).forEach(([key,name]) => {
      const product = obs.bands[key], f = make('figure','orig'), cap = make('figcaption');
      const raw = link('',product.src);
      raw.target = '_blank'; raw.rel = 'noopener'; raw.setAttribute('aria-label','打开原尺寸'+name);
      raw.append(image(product.src,obs.region+' '+name,true,true));
      cap.append(make('b','',name),link('原尺寸 PNG',product.src),link('NASA 源图',product.source));
      f.append(raw,cap); figures.append(f);
    });
    const meta = make('div','meta');
    const bounds = obs.bbox.split(',');
    meta.append(make('p','','观测范围（经度 / 纬度）　'+bounds[0]+'° 至 '+bounds[2]+'° / '+bounds[1]+'° 至 '+bounds[3]+'°'));
    if (obs.hasRun) meta.append(link('查看本组资料的三项图文实测记录','ocean.html'));
    else meta.append(make('p','','本组收录两张观测原图，尚无本组的模型运行记录。'));
    get('body').replaceChildren(figures,meta);
    dialog.showModal(); dialog.scrollTop = 0;
  }
  function render() {
    const matches = oceanObservations.filter(o => (!region.value || o.region === region.value) && (!date.value || o.date === date.value));
    const keys = band === 'both' ? Object.keys(names) : [band];
    const count = get('count');
    count.textContent = matches.length+' 组观测 · '+matches.length*keys.length+' 张影像';
    const cards = matches.map((o,i) => {
      const card = make('article','observation'), btn = make('button','observe'), pair = make('div','pair'+(keys.length===1?' single':''));
      btn.type='button'; btn.setAttribute('aria-label','放大 '+o.region+' '+o.date+' 观测原图');
      keys.forEach(key => {
        const fig=make('div','pic');
        fig.append(image(o.bands[key].thumb,o.region+' '+o.date+' '+names[key],false,i<3),make('span','',names[key]));
        pair.append(fig);
      });
      const cap=make('div','caption'), stamp=make('time','',o.date); stamp.dateTime=o.date;
      cap.append(make('strong','',o.region),stamp); btn.append(pair,cap);
      btn.addEventListener('click',() => inspect(o,btn)); card.append(btn);
      if(o.hasRun)card.append(link('查看该组图文实测','ocean.html','run'));
      return card;
    });
    gallery.replaceChildren(...cards);
    if (!cards.length) gallery.append(make('p','','当前筛选条件下没有影像。'));
  }
  function selectBand(value) {
    band = value;
    document.querySelectorAll('[data-band]').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.band===value)));
    render();
  }
  for(const value of new Set(oceanObservations.map(o=>o.region))) region.add(new Option(value,value));
  for(const value of [...new Set(oceanObservations.map(o=>o.date))].sort().reverse()) date.add(new Option(value,value));
  region.addEventListener('change',render);date.addEventListener('change',render);
  document.querySelectorAll('[data-band]').forEach(b=>b.addEventListener('click',()=>selectBand(b.dataset.band)));
  get('reset').addEventListener('click',()=>{region.value='';date.value='';selectBand('both');});
  get('close').addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>opener?.focus());
  render();
})();
