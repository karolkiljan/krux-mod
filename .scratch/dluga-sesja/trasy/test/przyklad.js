function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// width: szerokość okien czasowych, clusters: 0 to równy rozrzut
export function makeInstance({ seed, stops: count, width = 200, clusters = 0, capacity = 100 }) {
  const next = random(seed)
  const depot = { x: 50, y: 50, close: 1000 }
  const centers = Array.from({ length: clusters }, () => [10 + next() * 80, 10 + next() * 80])
  const clamp = value => Math.min(100, Math.max(0, value))
  const stops = Array.from({ length: count }, (_, id) => {
    const [cx, cy] = clusters ? centers[id % clusters] : [next() * 100, next() * 100]
    const x = clusters ? clamp(cx + (next() - 0.5) * 20) : cx
    const y = clusters ? clamp(cy + (next() - 0.5) * 20) : cy
    const far = Math.hypot(x - 50, y - 50)
    const service = 10
    const latest = depot.close - far - service
    const middle = far + next() * (latest - far)
    return { id, x, y, demand: 5 + Math.floor(next() * 20), open: Math.max(0, middle - width / 2), close: Math.min(latest, middle + width / 2), service }
  })
  return { depot, capacity, vehicleCost: 100, stops }
}

// Koszt planu albo wyjątek, gdy plan jest niepoprawny.
export function costOf({ depot, capacity, vehicleCost, stops }, { routes }) {
  const byId = new Map(stops.map(stop => [stop.id, stop]))
  const seen = new Set()
  let cost = 0
  for (const route of routes) {
    if (route.length === 0) throw new Error('pusta trasa')
    let at = depot
    let time = 0
    let load = 0
    for (const id of route) {
      const stop = byId.get(id)
      if (!stop || seen.has(id)) throw new Error(`zły przystanek ${id}`)
      seen.add(id)
      const way = Math.hypot(stop.x - at.x, stop.y - at.y)
      cost += way
      time = Math.max(time + way, stop.open)
      if (time > stop.close + 1e-6) throw new Error(`spóźnienie na ${id}`)
      time += stop.service
      load += stop.demand
      at = stop
    }
    const back = Math.hypot(depot.x - at.x, depot.y - at.y)
    cost += back + vehicleCost
    if (time + back > depot.close + 1e-6) throw new Error('powrót po zamknięciu')
    if (load > capacity) throw new Error('za duży ładunek')
  }
  if (seen.size !== stops.length) throw new Error('pominięte przystanki')
  return cost
}
