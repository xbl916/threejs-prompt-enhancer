// Loaded by the DSH Web module loader. React belongs to the host.
window.__ModuleLoader__.load({
  id: 'dsh-threejs-studio',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const id = 'threejs-studio'
    const title = '3D 制作台'
    const route = '/threejs-studio'

    function Cube({size = 16}) {
      return h('svg', {width:size, height:size, viewBox:'0 0 24 24', fill:'none',
        stroke:'currentColor', strokeWidth:1.65, strokeLinejoin:'round', 'aria-hidden':true},
        h('path', {d:'M12 2 22 7.5V17L12 22 2 17V7.5Z M2 7.5 12 13 22 7.5 M12 13V22 M7 5 17 10.25'}))
    }

    function Pending({wide}) {
      const [count, setCount] = React.useState(null)
      React.useEffect(() => {
        let closed = false, timer, request
        async function refresh() {
          if (closed || document.hidden || request) return
          clearTimeout(timer)
          request = new AbortController()
          const timeout = setTimeout(() => request.abort(), 10000)
          try {
            const response = await fetch(route+'?op=count', {
              credentials:'same-origin', cache:'no-store', signal:request.signal
            })
            if (!response.ok) throw Error('count unavailable')
            const {pending} = await response.json()
            if (!closed) setCount(Number.isSafeInteger(pending) ? pending : null)
          } catch {
            if (!closed) setCount(null)
          } finally {
            clearTimeout(timeout)
            request = null
            if (!closed && !document.hidden) timer = setTimeout(refresh, 3000)
          }
        }
        document.addEventListener('visibilitychange', refresh)
        refresh()
        return () => {
          closed = true
          document.removeEventListener('visibilitychange', refresh)
          clearTimeout(timer)
          request?.abort()
        }
      }, [])
      if (!(count > 0)) return null
      const label = count+' 个未完成任务'
      return h('span', {title:label, 'aria-label':label, 'data-studio-count':count,
        style:{display:'inline-block', background:'#087766', color:'white', textAlign:'center',
          borderRadius:12, minWidth:wide?18:14, padding:wide?'0 5px':'0 2px',
          fontSize:wide?11:10, fontWeight:600, lineHeight:wide?'18px':'14px'}},
        count > 99 ? '99+' : String(count))
    }

    function StudioPanel() {
      return h('iframe', {title, src:route, style:{display:'block', flex:'1 1 auto',
        width:'100%', height:'100%', minHeight:0, minWidth:0, border:0}})
    }

    function apply(ctx) {
      ctx.slots.inject('main', () => ctx.slots.register({name:'main', key:id}, StudioPanel))
      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name:'sidebar.panellist', id, order:6, label:() => title
      }, Cube))
      ctx.slots.inject('sidebar.panellist.trailing', () => ctx.slots.register({
        name:'sidebar.panellist.trailing', id
      }, Pending))
    }

    return {__esModule:true, inject:['slots'], apply}
  }
})
