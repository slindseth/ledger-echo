// A tiny conditional language model over a closed vocabulary of actions.
// Learn next-token logits from short demonstration dialogues. No hosted LLM.
const demos = {
  search:['new invoice','start invoice','invoice queued'],
  retry:['empty result','no result','lookup empty'],
  inspect:['possible match','match found','candidate found'],
  clear:['verified open','open balance','confirmed unpaid'],
  block:['verified paid','already paid','settled paid'],
  review:['multiple records','ambiguous records','unknown status','conflict found']
}
const vocab=Object.keys(demos)
const tokenize=s=>s.toLowerCase().match(/[a-z0-9]+/g)||[]
const examples=vocab.flatMap(label=>demos[label].map(s=>[tokenize(s),label]))
const weights=new Map(examples.flatMap(([words])=>words.map(w=>[w,new Float64Array(vocab.length)])))
function logits(words){
  const scores=new Float64Array(vocab.length)
  for(const w of words.slice(-2)) weights.get(w)?.forEach((v,i)=>scores[i]+=v)
  return scores
}
for(let epoch=0;epoch<100;epoch++) for(const [words,label] of examples){
  const p=logits(words).map(Math.exp), sum=p.reduce((a,b)=>a+b)
  for(const w of words) p.forEach((v,i)=>weights.get(w)[i]+=.12*(Number(vocab[i]===label)-v/sum))
}
function decode(history){
  const words=tokenize(history), scores=logits(words)
  const action=scores.some(x=>x!==0)?vocab[scores.indexOf(Math.max(...scores))]:'review'
  return {action,input:words.length,output:1}
}
const cases=[
  ['Separator drift','AC-071','USD',129000,'block'],
  ['Open invoice','BN-202','USD',84000,'clear'],
  ['Two matching records','CX-333','EUR',45000,'review'],
  ['Missing reference','QZ-999','USD',32000,'review'],
  ['Currency conflict','AC-071','EUR',129000,'review'],
  ['Exact duplicate','AC071','USD',129000,'block'],
  ['Amount mismatch','BN-202','USD',84100,'review']
]
const ledger=[['AC071','USD',129000,'paid'],['BN-202','USD',84000,'open'],['CX333','EUR',45000,'paid'],['CX-333','EUR',45000,'open']]
const normalize=s=>s.replace(/[- ]/g,'')
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function run(id,fixed,trace=(_op,_name,_attrs,fn)=>fn(()=>{}),pause=wait){
  const [title,ref,currency,cents,expected]=cases[id]
  const mode=fixed?'guarded':'baseline', agent='Ledger Echo '+mode
  const span=(op,name,attrs,fn)=>trace(op,name,{'gen_ai.operation.name':op,'gen_ai.agent.name':agent,'case.id':id,'case.name':title,'policy':mode,...attrs},fn)
  return span('invoke_agent','invoke_agent '+agent,{},async finish=>{
    const start=performance.now(), steps=[]
    let history='check '+ref+' '+currency+' '+cents+' new invoice',calls=0,tokens=0,tools=0,repeat=0,row,decision='review'
    const model='echo-bigram-v1'
    const modelCall=async()=>{
      const t=performance.now()
      const prediction=await span('chat','chat '+model,{'gen_ai.request.model':model,'gen_ai.provider.name':'local','gen_ai.input.messages':JSON.stringify([{role:'user',parts:[{type:'text',content:history}]}])},set=>{
        const pred=decode(history)
        set({'gen_ai.response.model':model,'gen_ai.usage.input_tokens':pred.input,'gen_ai.usage.output_tokens':pred.output,'gen_ai.output.messages':JSON.stringify([{role:'assistant',parts:[{type:'text',content:pred.action}]}])})
        return pred
      })
      calls++;tokens+=prediction.input+prediction.output
      steps.push(['Model',prediction.action,prediction.input+' in · 1 out',performance.now()-t])
      return prediction.action
    }
    for(let turn=0;turn<4;turn++){
      const action=await modelCall()
      if(['block','clear','review'].includes(action)){decision=action;break}
      if(action==='retry'&&fixed)break
      const inspect=action==='inspect',tool=inspect?'check_status':fixed?'lookup_normalized':'lookup_exact'
      if(action==='retry')repeat++
      const t=performance.now()
      const result=await span('execute_tool','execute_tool '+tool,{'gen_ai.tool.name':tool,'lookup.repeated':action==='retry','gen_ai.tool.call.id':'step-'+turn},async set=>{
        await pause(inspect?25:80) // simulated service latency, identical in both arms
        let answer
        if(inspect) answer=row&&row[1]===currency&&row[2]===cents?'verified '+row[3]:'unknown status'
        else{
          const hits=ledger.filter(([key])=>fixed?normalize(key)===normalize(ref):key===ref)
          row=hits.length===1?hits[0]:undefined
          answer=hits.length>1?'multiple records':row?'match found':'empty result'
        }
        set({'gen_ai.tool.output':answer,'ledger.observation':answer})
        return answer
      })
      tools++
      steps.push(['Tool',tool,result,performance.now()-t])
      history+=' '+action+' '+result
    }
    const ms=performance.now()-start
    finish({'ledger.decision':decision,'ledger.repeats':repeat,'ledger.tokens':tokens,'ledger.correct':decision===expected,'ledger.tools':tools})
    return {mode,title,decision,expected,calls,tools,tokens,repeat,ms,steps}
  })
}
if(typeof module!=='undefined')module.exports={cases,run,decode,examples}
