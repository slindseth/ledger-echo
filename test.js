const test=require('node:test'),assert=require('node:assert/strict')
const {cases,run,decode,examples}=require('./agent')
const instant=async()=>{}
for(const [i,[title,,,,expected]] of cases.entries())test(title,async()=>{
 const spans=[]
 const tracer=(op,name,attrs,fn)=>{spans.push({op,name,attrs});return fn(data=>Object.assign(attrs,data))}
 const before=await run(i,false,undefined,instant),after=await run(i,true,tracer,instant)
 assert.equal(before.decision,['review','clear','clear','review','review','block','review'][i])
 assert.equal(after.decision,expected)
 assert.equal(after.repeat,0)
 assert.equal(spans.length,1+after.calls+after.tools)
 assert.equal(spans.filter(s=>s.op==='chat').reduce((sum,s)=>sum+s.attrs['gen_ai.usage.input_tokens']+s.attrs['gen_ai.usage.output_tokens'],0),after.tokens)
 console.log(title,...[before,after].map(r=>[r.decision,r.calls,r.tools,r.tokens,r.repeat].join('/')))
})
test('demonstrations',()=>{for(const [words,action] of examples)assert.equal(decode(words.join(' ')).action,action)})
test('unknown context',()=>assert.equal(decode('??').action,'review'))
test('unavailable service never clears',()=>assert.rejects(run(0,true,undefined,async()=>{throw Error('offline')}),/offline/))
test('collision ends before status lookup',async()=>{
 const tools=[]
 await run(2,true,(op,name,attrs,fn)=>{
   if(op==='execute_tool')tools.push(attrs['gen_ai.tool.name'])
   return fn(()=>{})
 },instant)
 assert.deepEqual(tools,['lookup_normalized'])
})
