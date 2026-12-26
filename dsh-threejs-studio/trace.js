// Only use DSH's public stream blocks. No provider metadata, signatures or request prompts.
export function newTrace(id, role, limit, model, inputChars) {
  return {id, role, model, limit, inputChars, started: Date.now(), revision: 0, reasoning:'', text:'', usage:{}}
}

export function record(t, chunk) {
  if(chunk.type==='usage') {
    for(const k of ['inputTokens','outputTokens','reasoningTokens','totalTokens','cacheReadTokens','cacheWriteTokens']){
      const n=chunk.usage?.[k]
      if(Number.isSafeInteger(n)&&n>=0)t.usage[k]=n
    }
    return
  }
  if(chunk.type==='finish'){t.finish=chunk.reason?.kind;return}
  const end=chunk.type==='block-end'
  const kind=end?chunk.block.type:chunk.type==='text-delta'?'text':chunk.type==='reasoning-delta'?'reasoning':null
  if(kind!=='text'&&kind!=='reasoning')return
  const value=end?chunk.block.text:chunk.text
  if(typeof value!=='string')return
  // The final assembled block replaces its own deltas, even for interleaved indexes.
  if(!t.blocks)Object.defineProperty(t,'blocks',{value:new Map()})
  const key=kind+':'+(chunk.index??0)
  let block=t.blocks.get(key)
  if(!block){
    block={kind,value:'',start:t[kind].length}
    t.blocks.set(key,block)
  }
  const prior=block.value
  const next=end?value:prior+value
  if(next===prior)return
  const i=block.start+prior.length
  if(i===t[kind].length&&(!end||next.startsWith(prior)))t[kind]+=next.slice(prior.length)
  else{
    t[kind]=t[kind].slice(0,block.start)+next+t[kind].slice(i)
    let after=false
    for(const b of t.blocks.values()){
      if(after&&b.kind===kind)b.start+=next.length-prior.length
      if(b===block)after=true
    }
    t.revision++
  }
  block.value=next
}

export function portion(t,q){
  const offset=k=>Number(q.get(k))
  const reset=t.id!==q.get('cursor')||t.revision!==offset('rev')||
    ['reasoning','text'].some(k=>!Number.isSafeInteger(offset(k))||offset(k)<0||offset(k)>t[k].length)
  const part=k=>t[k].slice(reset?0:offset(k))
  return {...t,reset,reasoning:part('reasoning'),text:part('text')}
}
