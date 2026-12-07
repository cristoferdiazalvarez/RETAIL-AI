import {describe,expect,it,vi} from 'vitest';
import {day,forecast,key,metrics,outfits,seed} from '../server/domain';
import {answer} from '../server/assistant';
const data=seed();
describe('commercial domain',()=>{
  it('seeds four stores, 100 products and at least six months of sales',()=>{
    expect(data.stores).toHaveLength(4);
    expect(data.products).toHaveLength(100);
    expect(new Set(data.sales.map(s=>s.day)).size).toBe(190);
  });
  it('calculates revenue, margin and period filters from recorded lines',()=>{
    const s=data.sales[0];
    const l=s.lines[0];
    const filtered={...data,sales:[s]};
    const summary=metrics(filtered,s.day,s.day,s.store,l.category);
    expect(summary).toMatchObject({revenue:l.revenue,profit:l.revenue-l.cost,count:1,units:l.quantity,average:l.revenue});
    expect(metrics(filtered,day(),day()).revenue).toBe(0);
    expect(metrics({...filtered,sales:[{...s,returned:day()}]},s.day,s.day).count).toBe(0);
  });
  it.each([7,15,30])('runs temporal backtesting and forecasts %i days',horizon=>{
    const f=forecast(data,horizon);
    expect(f.points).toHaveLength(horizon);
    expect(f.scores[f.model]).toBe(Math.min(...Object.values(f.scores)));
    expect(f.points.every(p=>p.low>=0&&p.high>=p.estimate&&p.estimate>=p.low)).toBe(true);
    expect(f.total).toBeGreaterThan(0);
  });
  it('keeps recommendations in budget and checks exact store variants',()=>{
    const prefs={budget:24000,store:'1',size:'M',shoe:'39',categories:['Camisas','Pantalones','Calzado'] as const,colors:['Negro'],style:'formal',event:'office',season:'winter'};
    const recommendations=outfits(data,{...prefs,categories:[...prefs.categories]});
    expect(recommendations.length).toBeGreaterThan(0);
    for(const result of recommendations){
      expect(result.total).toBeLessThanOrEqual(prefs.budget);
      expect(result.lines).toHaveLength(3);
      for(const l of result.lines) expect(data.stock[key(prefs.store,l.product.id,l.size,l.color)]).toBeGreaterThan(0);
    }
    expect(outfits(data,{...prefs,budget:100,categories:[...prefs.categories]})).toEqual([]);
  });
  it('answers bilingual supported queries using database-derived values',async()=>{
    expect((await answer(data,'¿Qué productos tienen poca rotación?')).intent).toBe('slow');
    const r=await answer(data,'How much revenue did we make this month?');
    expect(r.rows[0].value).toBe(metrics(data,day().slice(0,7)+'-01',day()).revenue);
    expect((await answer(data,'Produce SQL please')).intent).toBe('unknown');
  });
  it('uses the provider only for intent and falls back when the response is invalid',async()=>{
    vi.stubEnv('AI_BASE_URL','http://127.0.0.1:11434/v1');
    vi.stubEnv('AI_MODEL','test-model');
    vi.stubEnv('AI_API_KEY','test-value');
    const provider=vi.fn<typeof fetch>();
    vi.stubGlobal('fetch',provider);
    const completion=(content:string)=>new Response(JSON.stringify({choices:[{message:{content}}]}));
    try{
      provider.mockResolvedValueOnce(completion('{"intent":"month","revenue":999999999}'));
      provider.mockResolvedValueOnce(completion('{"intent":"invalid"}'));
      provider.mockResolvedValueOnce(completion('{"intent":"stores"}'));
      provider.mockResolvedValueOnce(completion('{"intent":"unknown"}'));
      const expected=metrics(data,day().slice(0,7)+'-01',day()).revenue;
      const question='How much revenue did we make this month?';
      expect(await answer(data,question)).toMatchObject({mode:'advanced',intent:'month',rows:[{value:expected}]});
      expect(await answer(data,question)).toMatchObject({mode:'demo',intent:'month',rows:[{value:expected}]});
      expect(await answer(data,question)).toMatchObject({mode:'demo',intent:'month',rows:[{value:expected}]});
      expect(await answer(data,'Write a song')).toMatchObject({mode:'advanced',intent:'unknown',rows:[]});
    }finally{
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });
});
